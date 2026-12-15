// Barcha API so'rovlari shu yerda yo'naltiriladi: /api/...
import { after } from 'next/server';
import type { Bootstrap, Role, Settings } from '../shared/types';
import { normalizeClass } from '../shared/cars';
import { cancelInfo, depositActive } from '../shared/policy';
import { isValidPhone, normalizePhone } from '../shared/phone';
import { DbNotConfigured, dbKind, one, q } from './db';
import { HttpError, bad, forbidden, int, json, notFound, readJson, str, bool } from './http';
import { authenticate, isStaff, ownerIds, requireRole, upsertUser, type Auth } from './auth';
import { getSettings, saveSettings } from './settings';
import {
  addReview, adminAction, adminCreateBooking, adminList, adminUpdate, bookingLog, cancelByClient, createBooking,
  expireHolds, getAvailability, getBooking, getBookingFor, listMyBookings, mapBooking, BOOKING_COLS, releaseUnpaidHolds, reschedule,
  submitReceipt, withExtras, type AdminAction, type AdminFilter,
} from './bookings';
import {
  createPortfolio, createService, deletePortfolio, deleteService, listClients, listPortfolio, listReviews, listServices,
  mapPortfolio, ratingDistribution, ratingSummary, reorder, updatePortfolio, updateReview, updateService,
} from './catalog';
import { imageUrl, readImageBody, saveImage, serveImage } from './images';
import { botInfo, checkWebhookSecret, createInvite, ensureBotSetup, handleUpdate } from './bot';
import { notifyClient, sendPhotoReport } from './notify';
import { cancelBroadcast, createBroadcast, listBroadcasts, recipientsCount, stepBroadcast, testBroadcast } from './broadcast';
import { dashboard, getStats } from './stats';
import {
  createFinCategory, createFinEntry, deleteFinCategory, deleteFinEntry, financeReport, listFinCategories, updateFinCategory, updateFinEntry,
} from './finance';
import { runDaily } from './cron';
import { hasBot } from './telegram';
import { esc } from './http';

type Level = 'none' | 'user' | Role;

interface Ctx {
  req: Request;
  url: URL;
  params: Record<string, string>;
  auth: Auth;
}

type Handler = (ctx: Ctx) => Promise<unknown>;

interface Route {
  method: string;
  re: RegExp;
  keys: string[];
  level: Level;
  handler: Handler;
}

const routes: Route[] = [];

function add(method: string, path: string, level: Level, handler: Handler) {
  const keys: string[] = [];
  const re = new RegExp(
    '^' +
      path.replace(/\/:(\w+)/g, (_, k) => {
        keys.push(k);
        return '/([^/]+)';
      }) +
      '/?$',
  );
  routes.push({ method, re, keys, level, handler });
}

const id = (c: Ctx, k = 'id') => {
  const n = Number(c.params[k]);
  if (!Number.isInteger(n) || n <= 0) throw bad("ID noto'g'ri");
  return n;
};

// ---------------- Tizim ----------------

add('GET', '/health', 'none', async () => {
  let db = 'ok';
  let kind = '';
  try {
    kind = await dbKind();
    await one('SELECT 1');
  } catch (e) {
    db = e instanceof DbNotConfigured ? 'not_configured' : `error: ${(e as Error).message}`;
  }
  return { ok: db === 'ok' && hasBot(), db, dbKind: kind, bot: hasBot() ? 'configured' : 'missing', owners: ownerIds().length };
});

add('GET', '/public/info', 'none', async () => {
  const s = await getSettings().catch(() => null);
  const info = await botInfo().catch(() => null);
  return {
    name: s?.studio.name || 'Xusayin Detailing',
    tagline: s?.studio.tagline || '',
    accent: s?.theme.accent || 'gold',
    botUsername: info?.username || '',
  };
});

add('GET', '/img/:id', 'none', async (c) => serveImage(c.params.id, c.url.searchParams.get('s')));

add('POST', '/telegram/webhook', 'none', async (c) => {
  if (!checkWebhookSecret(c.req)) throw forbidden();
  const update = await readJson(c.req);
  try {
    await handleUpdate(update);
  } catch (e) {
    console.error('[webhook]', e);
  }
  return { ok: true };
});

add('GET', '/cron/daily', 'none', async (c) => {
  const secret = process.env.CRON_SECRET;
  const authz = c.req.headers.get('authorization') || '';
  if (!secret || authz !== `Bearer ${secret}`) throw forbidden();
  return { ok: true, report: await runDaily() };
});

// ---------------- Mijoz ----------------

add('GET', '/bootstrap', 'user', async ({ auth }) => {
  await upsertUser(auth.user);
  const [settings, services, rating, info, me, cars] = await Promise.all([
    getSettings(),
    listServices(),
    ratingSummary(),
    botInfo(),
    one(`SELECT * FROM users WHERE id = $1`, [auth.user.id]),
    q(`SELECT id, model, car_class, plate, color FROM cars WHERE user_id = $1 ORDER BY id DESC`, [auth.user.id]),
  ]);
  await expireHolds();
  const ab = await one(
    `SELECT ${BOOKING_COLS} FROM bookings WHERE user_id = $1
       AND status IN ('awaiting_payment', 'payment_review', 'pending', 'confirmed', 'in_progress')
       AND end_at > now() - interval '12 hours'
     ORDER BY start_at LIMIT 1`,
    [auth.user.id],
  );
  if (isStaff(auth.role)) after(() => ensureBotSetup().then(() => undefined).catch(() => undefined));
  const data: Bootstrap = {
    me: {
      id: auth.user.id,
      firstName: me?.first_name || auth.user.first_name || '',
      lastName: me?.last_name || '',
      username: me?.username || '',
      photoUrl: me?.photo_url || '',
      phone: me?.phone || '',
      role: auth.role,
      canMessage: !!me?.can_message && !me?.blocked_bot,
    },
    settings,
    services,
    rating,
    botUsername: info?.username || '',
    cars: cars.map((r) => ({ id: Number(r.id), model: r.model, carClass: r.car_class, plate: r.plate, color: r.color })),
    activeBooking: ab ? mapBooking(ab) : null,
    serverTime: new Date().toISOString(),
  };
  return data;
});

add('GET', '/availability', 'user', async ({ url, auth }) => {
  const services = (url.searchParams.get('services') || '').split(',').map(Number);
  const cls = normalizeClass(url.searchParams.get('class')) || 'sedan';
  const exclude = int(url.searchParams.get('exclude'));
  if (exclude) {
    const b = await getBooking(exclude);
    if (!b || (b.userId !== auth.user.id && !isStaff(auth.role))) throw notFound();
  }
  return getAvailability(services, cls, exclude);
});

add('GET', '/bookings', 'user', async ({ auth }) => ({ items: await listMyBookings(auth) }));
add('POST', '/bookings', 'user', async ({ req, auth }) => createBooking(auth, await readJson(req)));
add('GET', '/bookings/:id', 'user', async (c) => getBookingFor(c.auth, id(c)));

add('POST', '/bookings/:id/receipt', 'user', async (c) => {
  const { bytes, mime } = await readImageBody(c.req);
  return submitReceipt(c.auth, id(c), bytes, mime, int(c.url.searchParams.get('amount')));
});

add('POST', '/bookings/:id/cancel', 'user', async (c) => {
  const body = await readJson(c.req);
  return cancelByClient(c.auth, id(c), str(body.reason, 300));
});

add('POST', '/bookings/:id/reschedule', 'user', async (c) => {
  const body = await readJson(c.req);
  return reschedule(c.auth, id(c), str(body.date, 10), str(body.time, 5));
});

add('POST', '/bookings/:id/review', 'user', async (c) => {
  const body = await readJson(c.req);
  await addReview(c.auth, id(c), int(body.rating), str(body.text, 1000));
  return { ok: true };
});

add('GET', '/portfolio', 'user', async () => ({ items: (await listPortfolio()).map(withPortfolioUrls) }));

add('GET', '/reviews', 'user', async () => ({
  summary: await ratingSummary(),
  dist: await ratingDistribution(),
  items: await listReviews(false, 100),
}));

add('PATCH', '/me', 'user', async ({ req, auth }) => {
  const body = await readJson(req);
  if ('phone' in body) {
    const p = str(body.phone, 30);
    if (p && !isValidPhone(p)) throw bad("Telefon raqamini to'g'ri kiriting");
    await q(`UPDATE users SET phone = $2 WHERE id = $1`, [auth.user.id, p ? normalizePhone(p) : '']);
  }
  return { ok: true };
});

add('POST', '/me/write-access', 'user', async ({ req, auth }) => {
  const body = await readJson(req);
  if (bool(body.allowed)) await q(`UPDATE users SET can_message = true, blocked_bot = false WHERE id = $1`, [auth.user.id]);
  return { ok: true };
});

add('DELETE', '/me/cars/:id', 'user', async (c) => {
  await q(`DELETE FROM cars WHERE id = $1 AND user_id = $2`, [id(c), c.auth.user.id]);
  return { ok: true };
});

function withPortfolioUrls(p: ReturnType<typeof mapPortfolio>) {
  return { ...p, beforeUrl: imageUrl(p.beforeImageId), afterUrl: imageUrl(p.afterImageId) };
}

// ---------------- Xodimlar (usta va undan yuqori) ----------------

add('GET', '/admin/dashboard', 'master', async () => {
  await expireHolds();
  const [d, today, rating] = await Promise.all([dashboard(), adminList('today', ''), ratingSummary()]);
  return { ...d, todayList: today, rating };
});

add('GET', '/admin/bookings', 'master', async ({ url, auth }) => {
  let filter = (url.searchParams.get('filter') || 'upcoming') as AdminFilter;
  if (auth.role === 'master' && !['today', 'upcoming', 'date', 'past'].includes(filter)) filter = 'upcoming';
  return { items: await adminList(filter, url.searchParams.get('q') || '', url.searchParams.get('date') || undefined) };
});

add('GET', '/admin/bookings/:id', 'master', async (c) => {
  const b = await getBooking(id(c));
  if (!b) throw notFound('Yozuv topilmadi');
  const s = await getSettings();
  const [full, logRows, user, history] = await Promise.all([
    withExtras(b),
    bookingLog(b.id),
    b.userId ? one(`SELECT id, username, can_message, blocked_bot FROM users WHERE id = $1`, [b.userId]) : null,
    q<{ c: number; done: number }>(
      `SELECT count(*)::int AS c, count(*) FILTER (WHERE status = 'done')::int AS done FROM bookings
       WHERE (user_id = $1 OR client_phone = $2) AND status NOT IN ('expired')`,
      [b.userId ?? 0, b.clientPhone],
    ),
  ]);
  return {
    booking: full,
    log: logRows,
    client: {
      username: user?.username || '',
      reachable: !!user?.can_message && !user?.blocked_bot,
      bookings: history[0]?.c ?? 0,
      visits: history[0]?.done ?? 0,
    },
    policy: cancelInfo(s, b),
  };
});

add('POST', '/admin/bookings/:id/action', 'master', async (c) => {
  const body = await readJson(c.req);
  const action = str(body.action, 30) as AdminAction;
  return adminAction(c.auth, id(c), action, {
    reason: str(body.reason, 300),
    refund: body.refund === undefined ? undefined : bool(body.refund),
    silent: bool(body.silent),
  });
});

add('POST', '/admin/bookings/:id/photos', 'master', async (c) => {
  const b = await getBooking(id(c));
  if (!b) throw notFound();
  const cnt = await one<{ c: number }>(`SELECT count(*)::int AS c FROM booking_photos WHERE booking_id = $1`, [b.id]);
  if ((cnt?.c ?? 0) >= 10) throw bad("Eng ko'pi 10 ta rasm");
  const { bytes, mime } = await readImageBody(c.req);
  const imageId = await saveImage(bytes, mime, 'report');
  await q(`INSERT INTO booking_photos (booking_id, image_id) VALUES ($1, $2)`, [b.id, imageId]);
  return { id: imageId, url: imageUrl(imageId, 'report') };
});

add('DELETE', '/admin/bookings/:id/photos/:image', 'master', async (c) => {
  await q(`DELETE FROM booking_photos WHERE booking_id = $1 AND image_id = $2 AND NOT sent`, [id(c), c.params.image]);
  await q(`DELETE FROM images WHERE id = $1 AND file_id IS NULL AND id NOT IN (SELECT image_id FROM booking_photos)`, [c.params.image]);
  return { ok: true };
});

add('POST', '/admin/bookings/:id/photos/send', 'master', async (c) => {
  const body = await readJson(c.req);
  let b = await getBooking(id(c));
  if (!b) throw notFound();
  const rows = await q<{ image_id: string }>(`SELECT image_id FROM booking_photos WHERE booking_id = $1 AND NOT sent ORDER BY id`, [b.id]);
  if (!rows.length) throw bad('Avval rasmlarni yuklang');
  if (!b.userId) throw bad("Mijoz Telegram orqali yozilmagan — rasmlarni yuborib bo'lmaydi");
  if (bool(body.markDone) && b.status !== 'done') b = await adminAction(c.auth, b.id, 'done', { silent: false });
  const caption = `📸 <b>Foto-hisobot</b> · ${esc(b.carModel)}${body.caption ? `\n\n${esc(str(body.caption, 500))}` : ''}`;
  try {
    const n = await sendPhotoReport(b, rows.map((r) => r.image_id), caption);
    await q(`UPDATE booking_photos SET sent = true WHERE booking_id = $1`, [b.id]);
    return { ok: true, sent: n };
  } catch (e) {
    throw new HttpError(502, `Rasmlarni yuborib bo'lmadi: ${(e as Error).message}`);
  }
});

add('GET', '/admin/services', 'master', async () => ({ items: await listServices(true) }));

// ---------------- Administrator ----------------

add('POST', '/admin/bookings', 'admin', async ({ req, auth }) => adminCreateBooking(auth, await readJson(req)));
add('PATCH', '/admin/bookings/:id', 'admin', async (c) => adminUpdate(id(c), await readJson(c.req)));
add('POST', '/admin/bookings/:id/reschedule', 'admin', async (c) => {
  const body = await readJson(c.req);
  return reschedule(c.auth, id(c), str(body.date, 10), str(body.time, 5), { admin: true, force: bool(body.force) });
});
add('POST', '/admin/bookings/:id/notify', 'admin', async (c) => {
  const b = await getBooking(id(c));
  if (!b) throw notFound();
  await notifyClient(b, 'reminder');
  return { ok: true };
});

add('POST', '/admin/services', 'admin', async ({ req }) => createService(await readJson(req)));
add('POST', '/admin/services/reorder', 'admin', async ({ req }) => {
  await reorder('services', (await readJson(req)).ids);
  return { ok: true };
});
add('PATCH', '/admin/services/:id', 'admin', async (c) => updateService(id(c), await readJson(c.req)));
add('DELETE', '/admin/services/:id', 'admin', async (c) => {
  await deleteService(id(c));
  return { ok: true };
});

add('POST', '/admin/images', 'admin', async ({ req }) => {
  const { bytes, mime } = await readImageBody(req);
  const imageId = await saveImage(bytes, mime, 'public');
  return { id: imageId, url: imageUrl(imageId) };
});

add('GET', '/admin/portfolio', 'admin', async () => ({ items: (await listPortfolio()).map(withPortfolioUrls) }));
add('POST', '/admin/portfolio', 'admin', async ({ req }) => withPortfolioUrls(await createPortfolio(await readJson(req))));
add('POST', '/admin/portfolio/reorder', 'admin', async ({ req }) => {
  await reorder('portfolio', (await readJson(req)).ids);
  return { ok: true };
});
add('PATCH', '/admin/portfolio/:id', 'admin', async (c) => withPortfolioUrls(await updatePortfolio(id(c), await readJson(c.req))));
add('DELETE', '/admin/portfolio/:id', 'admin', async (c) => {
  await deletePortfolio(id(c));
  return { ok: true };
});

add('GET', '/admin/reviews', 'admin', async () => ({ items: await listReviews(true, 300), summary: await ratingSummary() }));
add('PATCH', '/admin/reviews/:id', 'admin', async (c) => {
  await updateReview(id(c), await readJson(c.req));
  return { ok: true };
});

add('GET', '/admin/clients', 'admin', async ({ url }) => ({ items: await listClients(url.searchParams.get('q') || '') }));
add('GET', '/admin/clients/bookings', 'admin', async ({ url }) => {
  const userId = int(url.searchParams.get('userId'));
  const phone = str(url.searchParams.get('phone'), 30);
  const rows = await q(
    `SELECT ${BOOKING_COLS} FROM bookings WHERE (user_id = $1 OR client_phone = $2) AND status <> 'expired' ORDER BY start_at DESC LIMIT 100`,
    [userId || 0, phone || '-'],
  );
  return { items: rows.map(mapBooking) };
});

add('GET', '/admin/stats', 'admin', async ({ url }) =>
  getStats(url.searchParams.get('from') || '', url.searchParams.get('to') || ''),
);

// Kirim-chiqim — faqat studiya egasi uchun
add('GET', '/admin/finance', 'owner', async ({ url }) =>
  financeReport(url.searchParams.get('unit') || 'month', url.searchParams.get('at') || ''),
);
add('GET', '/admin/finance/categories', 'owner', async () => ({ items: await listFinCategories() }));
add('POST', '/admin/finance/categories', 'owner', async ({ req }) => createFinCategory(await readJson(req)));
add('PATCH', '/admin/finance/categories/:id', 'owner', async (c) => updateFinCategory(id(c), await readJson(c.req)));
add('DELETE', '/admin/finance/categories/:id', 'owner', async (c) => deleteFinCategory(id(c)));
add('POST', '/admin/finance/entries', 'owner', async ({ req, auth }) => createFinEntry(auth, await readJson(req)));
add('PATCH', '/admin/finance/entries/:id', 'owner', async (c) => updateFinEntry(id(c), await readJson(c.req)));
add('DELETE', '/admin/finance/entries/:id', 'owner', async (c) => deleteFinEntry(id(c)));

add('GET', '/admin/broadcasts', 'admin', async () => ({ items: await listBroadcasts(), recipients: await recipientsCount() }));
add('POST', '/admin/broadcasts', 'admin', async ({ req, auth }) => createBroadcast(auth, await readJson(req)));
add('POST', '/admin/broadcasts/test', 'admin', async ({ req, auth }) => {
  await testBroadcast(auth, await readJson(req));
  return { ok: true };
});
add('POST', '/admin/broadcasts/:id/step', 'admin', async (c) => stepBroadcast(id(c)));
add('POST', '/admin/broadcasts/:id/cancel', 'admin', async (c) => {
  await cancelBroadcast(id(c));
  return { ok: true };
});

add('GET', '/admin/settings', 'admin', async () => getSettings(true));
add('PUT', '/admin/settings', 'admin', async ({ req, auth }) => {
  const body = (await readJson(req)) as unknown as Settings;
  const cur = await getSettings(true);
  // To'lov rekvizitlarini faqat egasi o'zgartiradi
  if (auth.role !== 'owner') body.deposit = { ...body.deposit, cardNumber: cur.deposit.cardNumber, cardHolder: cur.deposit.cardHolder, bank: cur.deposit.bank };
  validateSettings(body);
  const saved = await saveSettings(body);
  if (depositActive(cur) && !depositActive(saved)) await releaseUnpaidHolds();
  return saved;
});

add('POST', '/admin/bot/setup', 'admin', async () => ensureBotSetup(true));

// ---------------- Egasi ----------------

add('GET', '/admin/staff', 'admin', async () => {
  const owners = ownerIds();
  const rows = await q(
    `SELECT id, first_name, last_name, username, role, phone FROM users WHERE role IN ('admin', 'master') OR id = ANY($1::bigint[]) ORDER BY role, first_name`,
    [owners],
  );
  const known = new Set(rows.map((r) => Number(r.id)));
  const list = rows.map((r) => ({
    id: Number(r.id),
    name: [r.first_name, r.last_name].filter(Boolean).join(' ') || `ID ${r.id}`,
    username: r.username || '',
    role: (owners.includes(Number(r.id)) ? 'owner' : r.role) as Role,
  }));
  for (const o of owners) if (!known.has(o)) list.unshift({ id: o, name: `ID ${o}`, username: '', role: 'owner' });
  return { items: list.sort((a, b) => (a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : 0)) };
});
add('POST', '/admin/staff/invite', 'owner', async ({ req, auth }) => {
  const body = await readJson(req);
  const role = body.role === 'admin' ? 'admin' : 'master';
  return createInvite(auth, role);
});
add('PATCH', '/admin/staff/:id', 'owner', async (c) => {
  const body = await readJson(c.req);
  const role = ['admin', 'master', 'client'].includes(String(body.role)) ? String(body.role) : 'client';
  if (ownerIds().includes(id(c))) throw bad("Egasining rolini o'zgartirib bo'lmaydi");
  await q(`UPDATE users SET role = $2 WHERE id = $1`, [id(c), role]);
  return { ok: true };
});

function validateSettings(s: Settings) {
  if (!s?.studio?.name?.trim()) throw bad('Studiya nomini kiriting');
  const sch = s.schedule;
  if (!sch || !Array.isArray(sch.days) || sch.days.length !== 7) throw bad("Ish vaqti noto'g'ri");
  for (const d of sch.days) {
    if (!/^\d{2}:\d{2}$/.test(d.open) || !/^\d{2}:\d{2}$/.test(d.close)) throw bad("Ish vaqti formati noto'g'ri");
    if (!d.off && d.close <= d.open) throw bad("Yopilish vaqti ochilishdan keyin bo'lishi kerak");
  }
  sch.boxes = Math.min(50, Math.max(1, int(sch.boxes, 1)));
  sch.slotStep = [15, 20, 30, 45, 60, 90, 120].includes(int(sch.slotStep)) ? int(sch.slotStep) : 30;
  sch.horizonDays = Math.min(120, Math.max(1, int(sch.horizonDays, 30)));
  sch.minLeadMin = Math.min(7 * 24 * 60, Math.max(0, int(sch.minLeadMin, 60)));
  sch.closedDates = (sch.closedDates || []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).slice(0, 200);
  const dp = s.deposit;
  dp.min = Math.max(0, int(dp.min));
  dp.fixed = Math.max(0, int(dp.fixed));
  dp.percent = Math.min(100, Math.max(1, int(dp.percent, 30)));
  dp.holdMin = Math.min(24 * 60, Math.max(5, int(dp.holdMin, 30)));
  dp.cardNumber = str(dp.cardNumber, 40);
  s.cancel.hours = Math.min(14 * 24, Math.max(0, int(s.cancel.hours, 24)));
  if (!['refund', 'transfer', 'no_refund'].includes(s.cancel.mode)) s.cancel.mode = 'refund';
}

// ---------------- Dispatcher ----------------

export async function dispatch(req: Request, segments: string[]): Promise<Response> {
  const url = new URL(req.url);
  const path = '/' + segments.map(decodeURIComponent).join('/');
  const method = req.method.toUpperCase();
  let matchedPath = false;
  try {
    for (const r of routes) {
      const m = r.re.exec(path);
      if (!m) continue;
      matchedPath = true;
      if (r.method !== method) continue;
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => (params[k] = m[i + 1]));
      let auth = null as unknown as Auth;
      if (r.level !== 'none') {
        auth = await authenticate(req);
        if (r.level !== 'user') requireRole(auth, r.level);
      }
      const out = await r.handler({ req, url, params, auth });
      if (out instanceof Response) return out;
      return json(out ?? { ok: true });
    }
    if (matchedPath) return json({ error: "Bu usul qo'llab-quvvatlanmaydi" }, { status: 405 });
    return json({ error: 'Topilmadi' }, { status: 404 });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message, code: e.code }, { status: e.status });
    if (e instanceof DbNotConfigured) return json({ error: e.message, code: 'db_not_configured' }, { status: 503 });
    console.error('[api]', method, path, e);
    return json({ error: "Serverda xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring." }, { status: 500 });
  }
}
