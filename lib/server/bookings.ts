// Yozuvlar: yaratish, zakalat, bekor qilish, ko'chirish, admin amallari
import type { Block, Booking, BookingItem, BookingStatus, CarClassKey, DepositStatus, Settings } from '../shared/types';
import { ACTIVE_STATUSES } from '../shared/status';
import { addDays, isValidDateStr, isValidTimeStr, localDateStr, MINUTE, todayStr, toUtcMs } from '../shared/time';
import { availability, checkSlot, computeBlocks } from '../shared/schedule';
import { cancelInfo, depositActive, depositBounds } from '../shared/policy';
import { isValidPhone, normalizePhone, fmtPlate } from '../shared/phone';
import { normalizeClass } from '../shared/cars';
import { one, q, tx, type Querier, type Row } from './db';
import { bad, conflict, forbidden, notFound, str, int } from './http';
import { getSettings } from './settings';
import { isStaff, type Auth, displayName } from './auth';
import { imageUrl, saveImage } from './images';
import { notifyClient, notifyStaffNew, notifyStaffReceipt, notifyStaffText, refreshStaffMessages } from './notify';
import { esc } from './http';
import { fmtMoney } from '../shared/money';
import { fmtDate, localTimeStr } from '../shared/time';

const LOCK_KEY = 777001;

export const BOOKING_COLS = `id, user_id, client_name, client_phone, car_model, car_class, car_plate, car_color, items, total,
  duration_min, start_at, end_at, blocks, status, deposit_amount, deposit_status, receipt_image_id, deposit_note,
  hold_expires_at, comment, admin_note, cancel_reason, cancelled_by, source, created_at, updated_at`;

export function mapBooking(r: Row): Booking {
  return {
    id: Number(r.id),
    userId: r.user_id === null || r.user_id === undefined ? null : Number(r.user_id),
    clientName: r.client_name,
    clientPhone: r.client_phone,
    carModel: r.car_model,
    carClass: r.car_class,
    carPlate: r.car_plate,
    carColor: r.car_color,
    items: r.items || [],
    total: Number(r.total),
    durationMin: Number(r.duration_min),
    startAt: r.start_at,
    endAt: r.end_at,
    blocks: r.blocks || [],
    status: r.status,
    depositAmount: Number(r.deposit_amount),
    depositStatus: r.deposit_status,
    receiptImageId: r.receipt_image_id || null,
    receiptUrl: imageUrl(r.receipt_image_id, 'receipt'),
    depositNote: r.deposit_note || '',
    holdExpiresAt: r.hold_expires_at || null,
    comment: r.comment || '',
    adminNote: r.admin_note || '',
    cancelReason: r.cancel_reason || '',
    cancelledBy: r.cancelled_by || '',
    source: r.source,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

async function log(qq: Querier, bookingId: number, actor: string, action: string, note = '') {
  await qq.query(`INSERT INTO booking_log (booking_id, actor, action, note) VALUES ($1, $2, $3, $4)`, [bookingId, actor, action, note]);
}

function actorName(auth: Auth): string {
  return displayName(auth.user) || `ID ${auth.user.id}`;
}

/** Muddati o'tgan band qilishlarni yopish */
export async function expireHolds() {
  await q(
    `UPDATE bookings SET status = 'expired',
       deposit_status = CASE WHEN deposit_status IN ('pending', 'rejected') THEN 'none' ELSE deposit_status END,
       updated_at = now()
     WHERE status = 'awaiting_payment' AND hold_expires_at IS NOT NULL AND hold_expires_at < now()`,
  );
}

/** Zakalat o'chirilganda: to'lov kutayotgan yozuvlar oddiy tasdiqlashga o'tadi (mijoz yo'qotmaydi) */
export async function releaseUnpaidHolds() {
  const rows = await tx(async (tq) => {
    const r = await tq.query(
      `UPDATE bookings SET status = 'pending', deposit_status = 'none', deposit_amount = 0, hold_expires_at = NULL, updated_at = now()
       WHERE status = 'awaiting_payment' AND (hold_expires_at IS NULL OR hold_expires_at > now()) AND deposit_status = 'pending'
       RETURNING ${BOOKING_COLS}`,
    );
    for (const row of r) await log(tq, Number(row.id), 'tizim', 'deposit_off');
    return r.map(mapBooking);
  });
  for (const b of rows) await safe(() => notifyStaffNew(b));
  return rows.length;
}

/** Band vaqt bloklari (berilgan oraliqda) */
export async function busyBlocks(qq: Querier, fromMs: number, toMs: number, excludeId = 0): Promise<Block[]> {
  const rows = await qq.query<{ blocks: Block[] }>(
    `SELECT blocks FROM bookings
     WHERE status = ANY($1::text[])
       AND NOT (status = 'awaiting_payment' AND hold_expires_at IS NOT NULL AND hold_expires_at < now())
       AND start_at < $3 AND end_at > $2 AND id <> $4`,
    [ACTIVE_STATUSES, new Date(fromMs).toISOString(), new Date(toMs).toISOString(), excludeId],
  );
  return rows.flatMap((r) => r.blocks || []);
}

async function loadServices(ids: number[]) {
  const clean = Array.from(new Set(ids.map(Number).filter((x) => Number.isInteger(x) && x > 0))).slice(0, 12);
  if (!clean.length) throw bad('Kamida bitta xizmat tanlang');
  const rows = await q<{ id: number; name: string; duration_min: number; prices: Record<string, number> }>(
    `SELECT id, name, duration_min, prices FROM services WHERE id = ANY($1::int[]) AND active ORDER BY sort, id`,
    [clean],
  );
  if (rows.length !== clean.length) throw bad("Tanlangan xizmatlardan biri endi mavjud emas. Sahifani yangilang.");
  return rows;
}

function buildItems(rows: Awaited<ReturnType<typeof loadServices>>, carClass: CarClassKey): BookingItem[] {
  return rows.map((r) => ({
    serviceId: Number(r.id),
    name: r.name,
    price: Number(r.prices?.[carClass] ?? 0),
    durationMin: Number(r.duration_min),
  }));
}

export async function getAvailability(serviceIds: number[], carClass: CarClassKey, excludeId = 0) {
  const s = await getSettings();
  const rows = await loadServices(serviceIds);
  const durationMin = rows.reduce((a, r) => a + Number(r.duration_min), 0);
  const now = Date.now();
  const from = todayStr(now);
  const days = Math.max(1, s.schedule.horizonDays) + 1;
  const blocks = await busyBlocks({ query: q }, now - 7 * 86_400_000, toUtcMs(addDays(from, days + 90)), excludeId);
  return {
    durationMin,
    total: buildItems(rows, carClass).reduce((a, i) => a + i.price, 0),
    days: availability(s.schedule, from, days, durationMin, blocks, now),
  };
}

// ---------- Mijoz amallari ----------

export interface CreateInput {
  car: { model: string; carClass: CarClassKey; plate?: string; color?: string };
  serviceIds: number[];
  date: string;
  time: string;
  name: string;
  phone: string;
  comment?: string;
}

function validateCreate(input: CreateInput) {
  // Eski ilova versiyasidan «suv»/«minivan» kelsa — krossover
  const carClass = normalizeClass(input?.car?.carClass);
  if (!carClass) throw bad('Mashina turini tanlang');
  const model = str(input.car.model, 60);
  if (!model) throw bad('Mashina modelini kiriting');
  if (!isValidDateStr(input.date) || !isValidTimeStr(input.time)) throw bad("Sana yoki vaqt noto'g'ri");
  const name = str(input.name, 80);
  if (name.length < 2) throw bad('Ismingizni kiriting');
  if (!isValidPhone(input.phone)) throw bad("Telefon raqamini to'g'ri kiriting");
  return {
    carClass,
    model,
    plate: fmtPlate(str(input.car.plate, 16)),
    color: str(input.car.color, 30),
    name,
    phone: normalizePhone(input.phone),
    comment: str(input.comment, 500),
  };
}

export async function createBooking(auth: Auth, input: CreateInput): Promise<Booking> {
  const v = validateCreate(input);
  const s = await getSettings();
  const rows = await loadServices(input.serviceIds);
  const items = buildItems(rows, v.carClass);
  const total = items.reduce((a, i) => a + i.price, 0);
  const durationMin = items.reduce((a, i) => a + i.durationMin, 0);
  const startMs = toUtcMs(input.date, input.time);
  const now = Date.now();

  const open = await one<{ unpaid: number; active: number }>(
    `SELECT count(*) FILTER (WHERE status = 'awaiting_payment' AND hold_expires_at > now())::int AS unpaid,
            count(*) FILTER (WHERE status = ANY($2::text[]) AND start_at > now())::int AS active
     FROM bookings WHERE user_id = $1`,
    [auth.user.id, ACTIVE_STATUSES],
  );
  if ((open?.unpaid ?? 0) >= 2) throw conflict("Sizda to'lanmagan yozuvlar bor. Avval ularni yakunlang yoki bekor qiling.", 'too_many_unpaid');
  if ((open?.active ?? 0) >= 6) throw conflict("Faol yozuvlaringiz juda ko'p. Studiya bilan bog'laning.", 'too_many_active');

  const needDeposit = depositActive(s) && total > 0;
  const status: BookingStatus = needDeposit ? 'awaiting_payment' : 'pending';
  const depositStatus: DepositStatus = needDeposit ? 'pending' : 'none';
  const bounds = depositBounds(s, total);
  const depositAmount = needDeposit ? bounds.fixed ?? bounds.min : 0;

  const booking = await tx(async (tq) => {
    await tq.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const existing = await busyBlocks(tq, startMs - 7 * 86_400_000, startMs + 120 * 86_400_000);
    const blocks = checkSlot(s.schedule, startMs, durationMin, existing, now);
    if (!blocks) throw conflict("Afsuski, bu vaqt hozirgina band bo'ldi. Boshqa vaqtni tanlang.", 'slot_taken');
    const endMs = blocks[blocks.length - 1][1];
    const r = await tq.query(
      `INSERT INTO bookings (user_id, client_name, client_phone, car_model, car_class, car_plate, car_color, items, total,
         duration_min, start_at, end_at, blocks, status, deposit_amount, deposit_status, hold_expires_at, comment, source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, $17, $18, 'app')
       RETURNING ${BOOKING_COLS}`,
      [
        auth.user.id, v.name, v.phone, v.model, v.carClass, v.plate, v.color, JSON.stringify(items), total, durationMin,
        new Date(startMs).toISOString(), new Date(endMs).toISOString(), JSON.stringify(blocks), status, depositAmount, depositStatus,
        needDeposit ? new Date(now + s.deposit.holdMin * MINUTE).toISOString() : null, v.comment,
      ],
    );
    const b = mapBooking(r[0]);
    await log(tq, b.id, 'client', 'created');
    return b;
  });

  // Profil: telefon va mashina
  await q(`UPDATE users SET phone = $2 WHERE id = $1`, [auth.user.id, v.phone]).catch(() => {});
  const car = await one(`SELECT id FROM cars WHERE user_id = $1 AND lower(model) = lower($2) AND plate = $3`, [auth.user.id, v.model, v.plate]);
  if (!car) {
    await q(`INSERT INTO cars (user_id, model, car_class, plate, color) VALUES ($1, $2, $3, $4, $5)`, [
      auth.user.id, v.model, v.carClass, v.plate, v.color,
    ]).catch(() => {});
  }

  if (status === 'pending') await safe(() => notifyStaffNew(booking));
  return booking;
}

async function safe(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    console.warn('[notify]', (e as Error).message);
  }
}

export async function getBooking(id: number): Promise<Booking | null> {
  const r = await one(`SELECT ${BOOKING_COLS} FROM bookings WHERE id = $1`, [id]);
  return r ? mapBooking(r) : null;
}

export async function getBookingFor(auth: Auth, id: number): Promise<Booking> {
  const b = await getBooking(id);
  if (!b) throw notFound('Yozuv topilmadi');
  if (b.userId !== auth.user.id && !isStaff(auth.role)) throw forbidden();
  return withExtras(b);
}

export async function withExtras(b: Booking): Promise<Booking> {
  const photos = await q<{ image_id: string }>(`SELECT image_id FROM booking_photos WHERE booking_id = $1 ORDER BY id`, [b.id]);
  b.photos = photos.map((p) => ({ id: p.image_id, url: imageUrl(p.image_id, 'report')! }));
  const rv = await one(`SELECT id, rating, text, reply, created_at FROM reviews WHERE booking_id = $1`, [b.id]);
  b.review = rv
    ? { id: rv.id, bookingId: b.id, authorName: b.clientName, rating: rv.rating, text: rv.text, reply: rv.reply, visible: true, createdAt: rv.created_at }
    : null;
  return b;
}

export async function listMyBookings(auth: Auth): Promise<Booking[]> {
  await expireHolds();
  const rows = await q(
    `SELECT ${BOOKING_COLS} FROM bookings WHERE user_id = $1
     ORDER BY CASE WHEN status = ANY($2::text[]) THEN 0 ELSE 1 END, start_at DESC LIMIT 100`,
    [auth.user.id, ACTIVE_STATUSES],
  );
  const list = rows.map(mapBooking);
  const reviewed = await q<{ booking_id: number }>(
    `SELECT booking_id FROM reviews WHERE booking_id = ANY($1::int[])`,
    [list.map((b) => b.id)],
  );
  const set = new Set(reviewed.map((r) => Number(r.booking_id)));
  for (const b of list) b.review = set.has(b.id) ? ({ id: 0 } as Booking['review']) : null;
  return list;
}

export async function submitReceipt(auth: Auth, id: number, bytes: Buffer, mime: string, amountRaw: number): Promise<Booking> {
  const s = await getSettings();
  const cur = await getBooking(id);
  if (!cur || cur.userId !== auth.user.id) throw notFound('Yozuv topilmadi');
  if (!['awaiting_payment', 'payment_review', 'expired'].includes(cur.status)) {
    throw conflict("Bu yozuv uchun chek yuklab bo'lmaydi");
  }
  if (cur.status === 'expired' && cur.depositStatus !== 'none') throw conflict("Bu yozuv uchun chek yuklab bo'lmaydi");
  const bounds = depositBounds(s, cur.total);
  const amount = bounds.fixed ?? amountRaw;
  if (!depositActive(s) || amount <= 0) throw bad("Zakalat talab qilinmaydi");
  if (amount < bounds.min) throw bad(`Zakalat kamida ${fmtMoney(bounds.min)} bo'lishi kerak`);
  if (amount > bounds.max) throw bad(`Zakalat jami summadan (${fmtMoney(bounds.max)}) oshmasligi kerak`);

  const imageId = await saveImage(bytes, mime, 'receipt');
  const updated = await tx(async (tq) => {
    await tq.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    const r0 = await tq.query(`SELECT ${BOOKING_COLS} FROM bookings WHERE id = $1`, [id]);
    const b = mapBooking(r0[0]);
    const holdExpired = b.status === 'expired' || (b.holdExpiresAt && new Date(b.holdExpiresAt).getTime() < Date.now());
    if (holdExpired) {
      const startMs = new Date(b.startAt).getTime();
      const existing = await busyBlocks(tq, startMs - 7 * 86_400_000, startMs + 120 * 86_400_000, b.id);
      if (startMs <= Date.now() || !checkSlot(s.schedule, startMs, b.durationMin, existing, Date.now(), { staff: true })) {
        throw conflict("Afsuski, band qilish muddati tugadi va bu vaqt boshqa mijozga berildi. Yangi vaqt tanlang.", 'slot_taken');
      }
    }
    const r = await tq.query(
      `UPDATE bookings SET status = 'payment_review', deposit_status = 'submitted', deposit_amount = $2,
         receipt_image_id = $3, hold_expires_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING ${BOOKING_COLS}`,
      [id, amount, imageId],
    );
    await log(tq, id, 'client', 'receipt', fmtMoney(amount));
    return mapBooking(r[0]);
  });
  if (cur.receiptImageId && cur.receiptImageId !== imageId) {
    await q(`DELETE FROM images WHERE id = $1`, [cur.receiptImageId]).catch(() => {});
  }
  await safe(() => notifyStaffReceipt(updated));
  return updated;
}

export async function cancelByClient(auth: Auth, id: number, reason: string): Promise<Booking> {
  const s = await getSettings();
  const b = await getBooking(id);
  if (!b || b.userId !== auth.user.id) throw notFound('Yozuv topilmadi');
  const info = cancelInfo(s, b);
  if (!info.canCancel) throw conflict("Bu yozuvni bekor qilib bo'lmaydi");
  const dep: DepositStatus = info.hasDeposit ? (info.depositBack ? 'refund_due' : 'kept') : 'none';
  const r = await q(
    `UPDATE bookings SET status = 'cancelled', deposit_status = $2, cancel_reason = $3, cancelled_by = 'client',
       cancelled_at = now(), hold_expires_at = NULL, updated_at = now()
     WHERE id = $1 RETURNING ${BOOKING_COLS}`,
    [id, dep, str(reason, 300)],
  );
  const nb = mapBooking(r[0]);
  await log({ query: q }, id, 'client', 'cancelled', reason);
  if (b.status !== 'awaiting_payment') {
    const depLine =
      dep === 'refund_due'
        ? `\n💸 <b>Zakalatni qaytarish kerak: ${fmtMoney(nb.depositAmount)}</b>`
        : dep === 'kept'
          ? `\n💳 Zakalat qoida bo'yicha qaytarilmaydi (${fmtMoney(nb.depositAmount)})`
          : '';
    await safe(() =>
      notifyStaffText(
        `🚫 <b>Mijoz yozuvni bekor qildi · #${id}</b>\n\n👤 ${esc(nb.clientName)}\n📅 ${fmtDate(localDateStr(nb.startAt))} · ${localTimeStr(nb.startAt)}${reason ? `\n💬 ${esc(reason)}` : ''}${depLine}`,
        nb,
      ),
    );
    await safe(() => refreshStaffMessages(nb));
  }
  return nb;
}

export async function reschedule(auth: Auth, id: number, date: string, time: string, opts: { admin?: boolean; force?: boolean } = {}) {
  const s = await getSettings();
  const b = await getBooking(id);
  if (!b) throw notFound('Yozuv topilmadi');
  if (!opts.admin) {
    if (b.userId !== auth.user.id) throw notFound('Yozuv topilmadi');
    if (!cancelInfo(s, b).canReschedule) throw conflict("Bu yozuvni ko'chirib bo'lmaydi");
  } else if (!ACTIVE_STATUSES.includes(b.status)) {
    throw conflict("Faqat faol yozuvni ko'chirish mumkin");
  }
  if (!isValidDateStr(date) || !isValidTimeStr(time)) throw bad("Sana yoki vaqt noto'g'ri");
  const startMs = toUtcMs(date, time);
  const updated = await tx(async (tq) => {
    await tq.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    let blocks: Block[] | null;
    if (opts.force) {
      blocks = computeBlocks(s.schedule, startMs, b.durationMin) || [[startMs, startMs + b.durationMin * MINUTE]];
    } else {
      const existing = await busyBlocks(tq, startMs - 7 * 86_400_000, startMs + 120 * 86_400_000, b.id);
      blocks = checkSlot(s.schedule, startMs, b.durationMin, existing, Date.now(), { staff: !!opts.admin });
    }
    if (!blocks) throw conflict("Bu vaqt band. Boshqa vaqtni tanlang.", 'slot_taken');
    const r = await tq.query(
      `UPDATE bookings SET start_at = $2, end_at = $3, blocks = $4::jsonb, reminded_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING ${BOOKING_COLS}`,
      [id, new Date(startMs).toISOString(), new Date(blocks[blocks.length - 1][1]).toISOString(), JSON.stringify(blocks)],
    );
    await log(tq, id, opts.admin ? actorName(auth) : 'client', 'rescheduled', `${localDateStr(b.startAt)} ${localTimeStr(b.startAt)} → ${date} ${time}`);
    return mapBooking(r[0]);
  });
  if (opts.admin) await safe(() => notifyClient(updated, 'rescheduled'));
  else
    await safe(() =>
      notifyStaffText(
        `🔁 <b>Yozuv ko'chirildi · #${id}</b>\n\n👤 ${esc(updated.clientName)}\nYangi vaqt: <b>${fmtDate(localDateStr(updated.startAt))} · ${localTimeStr(updated.startAt)}</b>\nOldin: ${fmtDate(localDateStr(b.startAt))} · ${localTimeStr(b.startAt)}`,
        updated,
      ),
    );
  return updated;
}

export async function addReview(auth: Auth, id: number, rating: number, text: string) {
  const b = await getBooking(id);
  if (!b || b.userId !== auth.user.id) throw notFound('Yozuv topilmadi');
  if (b.status !== 'done') throw conflict('Baho faqat xizmatdan keyin qoldiriladi');
  const r = Math.max(1, Math.min(5, int(rating)));
  const t = str(text, 1000);
  const exists = await one(`SELECT id FROM reviews WHERE booking_id = $1`, [id]);
  if (exists) throw conflict('Siz bu yozuv uchun allaqachon baho qoldirgansiz');
  const author = displayName(auth.user) || b.clientName;
  await q(`INSERT INTO reviews (booking_id, user_id, author_name, rating, text) VALUES ($1, $2, $3, $4, $5)`, [id, auth.user.id, author, r, t]);
  await safe(() =>
    notifyStaffText(`⭐️ <b>Yangi sharh</b> · ${'★'.repeat(r)}${'☆'.repeat(5 - r)}\n\n${t ? `«${esc(t)}»\n` : ''}— ${esc(author)}, #${id}`),
  );
}

// ---------- Admin amallari ----------

export type AdminAction =
  | 'payment_ok'
  | 'payment_reject'
  | 'confirm'
  | 'start'
  | 'done'
  | 'cancel'
  | 'no_show'
  | 'refunded'
  | 'keep_deposit';

const MASTER_ACTIONS: AdminAction[] = ['start', 'done'];

export async function adminAction(
  auth: Auth,
  id: number,
  action: AdminAction,
  payload: { reason?: string; refund?: boolean; silent?: boolean } = {},
): Promise<Booking> {
  if (auth.role === 'master' && !MASTER_ACTIONS.includes(action)) throw forbidden();
  const s = await getSettings();
  const b = await getBooking(id);
  if (!b) throw notFound('Yozuv topilmadi');
  const reason = str(payload.reason, 300);
  const set: string[] = [];
  const vals: unknown[] = [id];
  const put = (col: string, val: unknown) => {
    vals.push(val);
    set.push(`${col} = $${vals.length}`);
  };
  let clientEvent: Parameters<typeof notifyClient>[1] | null = null;

  switch (action) {
    case 'payment_ok':
      if (!['payment_review', 'awaiting_payment', 'expired'].includes(b.status) && b.depositStatus !== 'submitted') {
        throw conflict(`To'lov allaqachon ko'rib chiqilgan (${b.status === 'confirmed' ? 'tasdiqlangan' : b.status})`, 'already');
      }
      put('deposit_status', 'confirmed');
      set.push('deposit_paid_at = now()', 'hold_expires_at = NULL');
      if (['payment_review', 'awaiting_payment', 'expired', 'pending'].includes(b.status)) {
        put('status', 'confirmed');
        clientEvent = 'confirmed';
      }
      break;
    case 'payment_reject':
      if (b.status !== 'payment_review') throw conflict("To'lov allaqachon ko'rib chiqilgan", 'already');
      put('deposit_status', 'rejected');
      put('status', 'awaiting_payment');
      put('hold_expires_at', new Date(Date.now() + s.deposit.holdMin * MINUTE).toISOString());
      put('deposit_note', reason);
      clientEvent = 'payment_rejected';
      break;
    case 'confirm':
      if (!['pending', 'awaiting_payment', 'payment_review', 'expired'].includes(b.status)) throw conflict('Yozuv allaqachon tasdiqlangan', 'already');
      put('status', 'confirmed');
      set.push('hold_expires_at = NULL');
      if (b.depositStatus === 'pending') put('deposit_status', 'none');
      clientEvent = 'confirmed';
      break;
    case 'start':
      if (!['confirmed', 'pending', 'payment_review'].includes(b.status)) throw conflict("Bu holatda ishni boshlab bo'lmaydi");
      put('status', 'in_progress');
      clientEvent = 'started';
      break;
    case 'done':
      if (!['in_progress', 'confirmed', 'pending'].includes(b.status)) throw conflict("Bu holatda yakunlab bo'lmaydi");
      put('status', 'done');
      set.push('done_at = now()');
      clientEvent = 'done';
      break;
    case 'cancel': {
      if (['cancelled', 'done', 'expired', 'no_show'].includes(b.status)) throw conflict('Yozuv allaqachon yopilgan', 'already');
      put('status', 'cancelled');
      put('cancelled_by', 'studio');
      put('cancel_reason', reason);
      set.push('cancelled_at = now()', 'hold_expires_at = NULL');
      const paid = ['confirmed', 'submitted'].includes(b.depositStatus) && b.depositAmount > 0;
      put('deposit_status', paid ? (payload.refund === false ? 'kept' : 'refund_due') : 'none');
      clientEvent = 'cancelled';
      break;
    }
    case 'no_show': {
      if (!['confirmed', 'pending', 'payment_review'].includes(b.status)) throw conflict("Bu holatda «kelmadi» deb belgilab bo'lmaydi");
      put('status', 'no_show');
      const paid = ['confirmed', 'submitted'].includes(b.depositStatus) && b.depositAmount > 0;
      if (paid) put('deposit_status', 'kept');
      break;
    }
    case 'refunded':
      if (!['refund_due', 'confirmed', 'kept', 'submitted'].includes(b.depositStatus)) throw conflict("Qaytariladigan zakalat yo'q");
      put('deposit_status', 'refunded');
      clientEvent = 'refunded';
      break;
    case 'keep_deposit':
      if (!['refund_due', 'confirmed', 'submitted'].includes(b.depositStatus)) throw conflict("Ushlab qolinadigan zakalat yo'q");
      put('deposit_status', 'kept');
      break;
    default:
      throw bad("Noma'lum amal");
  }
  set.push('updated_at = now()');
  const r = await q(`UPDATE bookings SET ${set.join(', ')} WHERE id = $1 RETURNING ${BOOKING_COLS}`, vals);
  const nb = mapBooking(r[0]);
  await log({ query: q }, id, actorName(auth), action, reason);
  if (clientEvent && !payload.silent) await safe(() => notifyClient(nb, clientEvent!, { reason }));
  await safe(() => refreshStaffMessages(nb, actorName(auth)));
  return nb;
}

export interface AdminCreateInput extends CreateInput {
  force?: boolean;
  depositPaid?: number;
  status?: 'confirmed' | 'pending';
}

export async function adminCreateBooking(auth: Auth, input: AdminCreateInput): Promise<Booking> {
  const v = validateCreate(input);
  const s = await getSettings();
  const rows = await loadServices(input.serviceIds);
  const items = buildItems(rows, v.carClass);
  const total = items.reduce((a, i) => a + i.price, 0);
  const durationMin = items.reduce((a, i) => a + i.durationMin, 0);
  const startMs = toUtcMs(input.date, input.time);
  const deposit = Math.max(0, Math.min(total, int(input.depositPaid)));
  const b = await tx(async (tq) => {
    await tq.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    let blocks: Block[] | null;
    if (input.force) {
      blocks = computeBlocks(s.schedule, startMs, durationMin) || [[startMs, startMs + durationMin * MINUTE]];
    } else {
      const existing = await busyBlocks(tq, startMs - 7 * 86_400_000, startMs + 120 * 86_400_000);
      blocks = checkSlot(s.schedule, startMs, durationMin, existing, Date.now(), { staff: true });
    }
    if (!blocks) throw conflict('Bu vaqt band yoki ish vaqtidan tashqarida. «Baribir yozish» ni yoqing.', 'slot_taken');
    const r = await tq.query(
      `INSERT INTO bookings (user_id, client_name, client_phone, car_model, car_class, car_plate, car_color, items, total,
         duration_min, start_at, end_at, blocks, status, deposit_amount, deposit_status, deposit_paid_at, comment, source)
       VALUES (NULL, $1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12::jsonb, 'confirmed', $13, $14, $15, $16, 'admin')
       RETURNING ${BOOKING_COLS}`,
      [
        v.name, v.phone, v.model, v.carClass, v.plate, v.color, JSON.stringify(items), total, durationMin,
        new Date(startMs).toISOString(), new Date(blocks[blocks.length - 1][1]).toISOString(), JSON.stringify(blocks),
        deposit, deposit > 0 ? 'confirmed' : 'none', deposit > 0 ? new Date().toISOString() : null, v.comment,
      ],
    );
    const nb = mapBooking(r[0]);
    await log(tq, nb.id, actorName(auth), 'created');
    return nb;
  });
  // Agar shu raqamli Telegram mijozi bo'lsa — bog'lash
  const u = await one<{ id: number }>(`SELECT id FROM users WHERE phone = $1 LIMIT 1`, [v.phone]);
  if (u) {
    await q(`UPDATE bookings SET user_id = $2 WHERE id = $1`, [b.id, u.id]);
    b.userId = Number(u.id);
    await safe(() => notifyClient(b, 'confirmed'));
  }
  return b;
}

export async function adminUpdate(id: number, body: Record<string, unknown>): Promise<Booking> {
  const b = await getBooking(id);
  if (!b) throw notFound('Yozuv topilmadi');
  const fields: [string, unknown][] = [];
  if ('adminNote' in body) fields.push(['admin_note', str(body.adminNote, 1000)]);
  if ('clientName' in body) fields.push(['client_name', str(body.clientName, 80) || b.clientName]);
  if ('clientPhone' in body && isValidPhone(String(body.clientPhone))) fields.push(['client_phone', normalizePhone(String(body.clientPhone))]);
  if ('carModel' in body) fields.push(['car_model', str(body.carModel, 60)]);
  if ('carPlate' in body) fields.push(['car_plate', fmtPlate(str(body.carPlate, 16))]);
  if ('total' in body) fields.push(['total', Math.max(0, int(body.total))]);
  if ('depositAmount' in body) fields.push(['deposit_amount', Math.max(0, int(body.depositAmount))]);
  if (!fields.length) return b;
  const sets = fields.map(([c], i) => `${c} = $${i + 2}`).join(', ');
  const r = await q(`UPDATE bookings SET ${sets}, updated_at = now() WHERE id = $1 RETURNING ${BOOKING_COLS}`, [id, ...fields.map((f) => f[1])]);
  return mapBooking(r[0]);
}

export async function bookingLog(id: number) {
  return q<{ at: string; actor: string; action: string; note: string }>(
    `SELECT at, actor, action, note FROM booking_log WHERE booking_id = $1 ORDER BY at, id`,
    [id],
  );
}

export type AdminFilter = 'action' | 'today' | 'upcoming' | 'unpaid' | 'past' | 'cancelled' | 'date' | 'all';

export async function adminList(filter: AdminFilter, search: string, date?: string): Promise<Booking[]> {
  await expireHolds();
  const where: string[] = [];
  const vals: unknown[] = [];
  const add = (sql: string, ...v: unknown[]) => {
    let s2 = sql;
    for (const x of v) {
      vals.push(x);
      s2 = s2.replace('?', `$${vals.length}`);
    }
    where.push(s2);
  };
  let order = 'start_at ASC';
  const today = todayStr();
  switch (filter) {
    case 'action':
      where.push(`(status IN ('payment_review', 'pending') OR deposit_status = 'refund_due')`);
      // Avval cheklar, keyin tasdiq kutayotganlar, so'ng qaytariladigan zakalatlar — har birida eng yaqini birinchi
      order = `CASE WHEN status = 'payment_review' THEN 0 WHEN status = 'pending' THEN 1 ELSE 2 END, start_at ASC`;
      break;
    case 'today':
      add(`start_at < ? AND end_at >= ?`, new Date(toUtcMs(addDays(today, 1))).toISOString(), new Date(toUtcMs(today)).toISOString());
      where.push(`status NOT IN ('expired', 'awaiting_payment')`);
      break;
    case 'upcoming':
      where.push(`start_at >= now()`, `status IN ('payment_review', 'pending', 'confirmed', 'in_progress')`);
      break;
    case 'unpaid':
      where.push(`status = 'awaiting_payment'`);
      order = 'created_at DESC';
      break;
    case 'past':
      where.push(`(start_at < now() OR status IN ('done', 'no_show'))`, `status NOT IN ('expired', 'awaiting_payment', 'cancelled')`);
      order = 'start_at DESC';
      break;
    case 'cancelled':
      where.push(`status IN ('cancelled', 'expired', 'no_show')`);
      order = 'updated_at DESC';
      break;
    case 'date':
      if (date && isValidDateStr(date)) {
        add(`start_at < ? AND end_at > ?`, new Date(toUtcMs(addDays(date, 1))).toISOString(), new Date(toUtcMs(date)).toISOString());
        where.push(`status NOT IN ('expired', 'cancelled')`);
      }
      break;
    default:
      order = 'start_at DESC';
  }
  const sq = search.trim();
  if (sq) {
    const d = sq.replace(/\D/g, '');
    const idNum = /^#?\d{1,7}$/.test(sq) ? Number(sq.replace('#', '')) : 0;
    vals.push(`%${sq}%`);
    const p = `$${vals.length}`;
    const conds = [`client_name ILIKE ${p}`, `car_model ILIKE ${p}`, `car_plate ILIKE ${p}`];
    if (d.length >= 4) {
      vals.push(`%${d}%`);
      conds.push(`client_phone LIKE $${vals.length}`);
    }
    if (idNum) {
      vals.push(idNum);
      conds.push(`id = $${vals.length}`);
    }
    where.push(`(${conds.join(' OR ')})`);
  }
  const rows = await q(
    `SELECT ${BOOKING_COLS} FROM bookings ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT 200`,
    vals,
  );
  return rows.map(mapBooking);
}

export function deadlineOf(b: Booking, s: Settings) {
  return cancelInfo(s, b);
}
