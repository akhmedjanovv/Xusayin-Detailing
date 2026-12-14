// Bot orqali xabarlar: xodimlarga va mijozlarga
import type { Booking, Settings } from '../shared/types';
import { fmtDate, fmtWhen, localDateStr, localTimeStr } from '../shared/time';
import { fmtMoney } from '../shared/money';
import { fmtPhone } from '../shared/phone';
import { STATUS, DEPOSIT_STATUS } from '../shared/status';
import { q } from './db';
import { esc } from './http';
import { ownerIds } from './auth';
import { getSettings } from './settings';
import { hasBot, tg, tgMultipart, TgError, webAppButton, type InlineButton } from './telegram';
import { imageBlob, setImageFileId } from './images';

type Kb = InlineButton[][];

function className(s: Settings, key: string) {
  return s.carClasses.find((c) => c.key === key)?.name || key;
}

export function bookingLines(b: Booking, s: Settings, opts: { client?: boolean } = {}): string {
  const lines: string[] = [];
  if (!opts.client) lines.push(`👤 <b>${esc(b.clientName)}</b> · ${esc(fmtPhone(b.clientPhone))}`);
  const car = [esc(b.carModel || 'Avtomobil'), esc(className(s, b.carClass)), b.carPlate ? esc(b.carPlate) : '']
    .filter(Boolean)
    .join(' · ');
  lines.push(`🚗 ${car}`);
  lines.push(`🧴 ${b.items.map((i) => esc(i.name)).join(', ')}`);
  lines.push(`📅 ${fmtDate(localDateStr(b.startAt))} · <b>${localTimeStr(b.startAt)}</b>`);
  if (localDateStr(b.endAt) !== localDateStr(b.startAt)) {
    lines.push(`🏁 Tayyor bo'ladi: ${esc(fmtWhen(b.endAt))}`);
  }
  lines.push(`💰 Jami: <b>${fmtMoney(b.total)}</b>`);
  if (b.depositAmount > 0) lines.push(`💳 Zakalat: <b>${fmtMoney(b.depositAmount)}</b> — ${DEPOSIT_STATUS[b.depositStatus].label.toLowerCase()}`);
  if (!opts.client && b.comment) lines.push(`💬 ${esc(b.comment)}`);
  return lines.join('\n');
}

// ---------- Kimga yuborish ----------

export async function staffRecipients(): Promise<number[]> {
  const rows = await q<{ id: number }>(`SELECT id FROM users WHERE role = 'admin' AND NOT blocked_bot`);
  return Array.from(new Set([...ownerIds(), ...rows.map((r) => Number(r.id))]));
}

async function markBlocked(userId: number, e: unknown) {
  if (e instanceof TgError && (e.code === 403 || /chat not found|bot was blocked|user is deactivated/i.test(e.message))) {
    await q(`UPDATE users SET blocked_bot = true, can_message = false WHERE id = $1`, [userId]).catch(() => {});
  }
}

export async function sendText(chatId: number, text: string, kb?: Kb): Promise<number | null> {
  if (!hasBot() || !chatId) return null;
  try {
    const m = await tg<{ message_id: number }>('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}),
    });
    return m.message_id;
  } catch (e) {
    console.warn('[notify] sendMessage', chatId, (e as Error).message);
    await markBlocked(chatId, e);
    return null;
  }
}

async function sendPhotoBlob(chatId: number, photo: Blob | string, caption: string, kb?: Kb) {
  const fields: Record<string, string | Blob> = {
    chat_id: String(chatId),
    caption,
    parse_mode: 'HTML',
    photo,
  };
  if (kb) fields.reply_markup = JSON.stringify({ inline_keyboard: kb });
  return typeof photo === 'string'
    ? tg<{ message_id: number; photo: { file_id: string }[] }>('sendPhoto', { ...fields, reply_markup: kb ? { inline_keyboard: kb } : undefined })
    : tgMultipart<{ message_id: number; photo: { file_id: string }[] }>('sendPhoto', fields);
}

function adminOpen(b: Booking): InlineButton {
  return webAppButton('📱 Ilovada ochish', `open=admin-booking&id=${b.id}`);
}

function staffKeyboard(b: Booking): Kb {
  if (b.status === 'payment_review') {
    return [
      [
        { text: "✅ To'lov tasdiqlandi", callback_data: `pay:ok:${b.id}` },
        { text: '❌ Rad etish', callback_data: `pay:no:${b.id}` },
      ],
      [adminOpen(b)],
    ];
  }
  if (b.status === 'pending') {
    return [
      [
        { text: '✅ Tasdiqlash', callback_data: `bk:ok:${b.id}` },
        { text: '❌ Bekor qilish', callback_data: `bk:no:${b.id}` },
      ],
      [adminOpen(b)],
    ];
  }
  return [[adminOpen(b)]];
}

function staffText(b: Booking, s: Settings, kind: string, actor?: string): string {
  const title =
    kind === 'receipt'
      ? `💳 <b>Zakalat cheki · #${b.id}</b>`
      : kind === 'new'
        ? `🆕 <b>Yangi yozuv · #${b.id}</b>`
        : `📌 <b>Yozuv #${b.id}</b>`;
  const st = STATUS[b.status];
  const footer = ['payment_review', 'pending'].includes(b.status)
    ? kind === 'receipt'
      ? '\n\nChekni tekshirib, tasdiqlang 👇'
      : '\n\nYozuvni tasdiqlang 👇'
    : `\n\n${statusEmoji(b.status)} <b>${st.label}</b>${actor ? ` · ${esc(actor)}` : ''}`;
  return `${title}\n\n${bookingLines(b, s)}${footer}`;
}

function statusEmoji(s: string) {
  return (
    { confirmed: '✅', in_progress: '🛠', done: '✨', cancelled: '❌', expired: '⌛️', no_show: '🚫', awaiting_payment: '⏳' } as Record<string, string>
  )[s] || '📌';
}

async function rememberMsg(bookingId: number, chatId: number, messageId: number, kind: string, hasPhoto: boolean) {
  await q(`INSERT INTO notif_msgs (booking_id, chat_id, message_id, kind, has_photo) VALUES ($1, $2, $3, $4, $5)`, [
    bookingId,
    chatId,
    messageId,
    kind,
    hasPhoto,
  ]).catch(() => {});
}

/** Zakalatsiz yangi yozuv — xodimlarga */
export async function notifyStaffNew(b: Booking) {
  const s = await getSettings();
  const text = staffText(b, s, 'new');
  for (const id of await staffRecipients()) {
    const mid = await sendText(id, text, staffKeyboard(b));
    if (mid) await rememberMsg(b.id, id, mid, 'new', false);
  }
}

/** Chek yuborildi — xodimlarga rasm bilan */
export async function notifyStaffReceipt(b: Booking) {
  if (!hasBot()) return;
  const s = await getSettings();
  const caption = staffText(b, s, 'receipt');
  const blob = b.receiptImageId ? await imageBlob(b.receiptImageId) : null;
  let fileId: string | null = null;
  for (const id of await staffRecipients()) {
    try {
      if (blob || fileId) {
        const m = await sendPhotoBlob(id, fileId || blob!, caption, staffKeyboard(b));
        if (!fileId && m.photo?.length) {
          fileId = m.photo[m.photo.length - 1].file_id;
          if (b.receiptImageId) await setImageFileId(b.receiptImageId, fileId);
        }
        await rememberMsg(b.id, id, m.message_id, 'receipt', true);
      } else {
        const mid = await sendText(id, caption, staffKeyboard(b));
        if (mid) await rememberMsg(b.id, id, mid, 'receipt', false);
      }
    } catch (e) {
      console.warn('[notify] receipt', id, (e as Error).message);
      await markBlocked(id, e);
    }
  }
}

/** Holat o'zgarganda xodimlardagi eski xabarlarni yangilash (tugmalarni olib tashlash) */
export async function refreshStaffMessages(b: Booking, actor?: string) {
  if (!hasBot()) return;
  const s = await getSettings();
  const msgs = await q<{ chat_id: number; message_id: number; kind: string; has_photo: boolean }>(
    `SELECT chat_id, message_id, kind, has_photo FROM notif_msgs WHERE booking_id = $1`,
    [b.id],
  );
  await Promise.all(
    msgs.map(async (m) => {
      const text = staffText(b, s, m.kind, actor);
      const markup = { inline_keyboard: staffKeyboard(b) };
      try {
        if (m.has_photo) {
          await tg('editMessageCaption', { chat_id: m.chat_id, message_id: m.message_id, caption: text, parse_mode: 'HTML', reply_markup: markup });
        } else {
          await tg('editMessageText', {
            chat_id: m.chat_id,
            message_id: m.message_id,
            text,
            parse_mode: 'HTML',
            link_preview_options: { is_disabled: true },
            reply_markup: markup,
          });
        }
      } catch (e) {
        if (!/not modified/i.test((e as Error).message)) console.warn('[notify] refresh', (e as Error).message);
      }
    }),
  );
}

export async function notifyStaffText(text: string, b?: Booking) {
  for (const id of await staffRecipients()) await sendText(id, text, b ? [[adminOpen(b)]] : undefined);
}

// ---------- Mijozga ----------

function viewBtn(b: Booking, text = "📋 Yozuvni ko'rish"): InlineButton {
  return webAppButton(text, `open=booking&id=${b.id}`);
}

function mapBtn(s: Settings): InlineButton[] {
  return s.studio.mapUrl ? [{ text: '📍 Manzil', url: s.studio.mapUrl }] : [];
}

export type ClientEvent =
  | 'confirmed'
  | 'payment_rejected'
  | 'started'
  | 'done'
  | 'cancelled'
  | 'refunded'
  | 'reminder'
  | 'rescheduled';

export async function notifyClient(b: Booking, event: ClientEvent, extra: { reason?: string } = {}) {
  if (!b.userId) return;
  const s = await getSettings();
  const studio = esc(s.studio.name);
  let text = '';
  let kb: Kb = [[viewBtn(b)]];
  switch (event) {
    case 'confirmed':
      text = `✅ <b>Yozuvingiz tasdiqlandi!</b>\n\n${bookingLines(b, s, { client: true })}${s.studio.address ? `\n📍 ${esc(s.studio.address)}` : ''}\n\nSizni kutamiz!`;
      kb = [[viewBtn(b), ...mapBtn(s)]];
      break;
    case 'payment_rejected':
      text = `⚠️ <b>To'lov tasdiqlanmadi</b>\n\n${extra.reason ? `Sabab: ${esc(extra.reason)}\n\n` : ''}Iltimos, chekni qayta yuklang yoki studiya bilan bog'laning. Joy yana ${s.deposit.holdMin} daqiqa siz uchun band qilindi.`;
      kb = [[webAppButton('🧾 Chekni qayta yuklash', `open=pay&id=${b.id}`)]];
      break;
    case 'started':
      text = `🛠 <b>Ish boshlandi</b>\n\n${esc(b.carModel)} ustida ishlayapmiz. Tayyor bo'lishi bilan xabar beramiz.`;
      break;
    case 'done': {
      const rest = Math.max(0, b.total - (b.depositStatus === 'confirmed' ? b.depositAmount : 0));
      text = `✨ <b>Mashinangiz tayyor!</b>\n\n${esc(b.carModel)} ustida ish yakunlandi — olib ketishingiz mumkin.\n💰 Qolgan to'lov: <b>${fmtMoney(rest)}</b>`;
      if (s.notify.reviewRequest) {
        text += `\n\nXizmatimiz sizga yoqdimi? Fikringiz biz uchun juda muhim 🙏`;
        kb = [[webAppButton('⭐️ Baho berish', `open=review&id=${b.id}`)], ...(s.studio.mapUrl ? [mapBtn(s)] : [])];
      }
      break;
    }
    case 'cancelled': {
      let dep = '';
      if (b.depositStatus === 'refund_due') dep = `\n💳 Zakalat (${fmtMoney(b.depositAmount)}) qaytariladi.`;
      else if (b.depositStatus === 'kept') dep = `\n💳 Zakalat (${fmtMoney(b.depositAmount)}) qaytarilmaydi.`;
      text = `❌ <b>Yozuv bekor qilindi</b>\n\n📅 ${fmtDate(localDateStr(b.startAt))} · ${localTimeStr(b.startAt)}${extra.reason ? `\nSabab: ${esc(extra.reason)}` : ''}${dep}`;
      kb = [[webAppButton('📅 Yangi vaqtga yozilish', 'open=book')]];
      break;
    }
    case 'refunded':
      text = `💸 <b>Zakalat qaytarildi</b>\n\n${fmtMoney(b.depositAmount)} kartangizga qaytarildi. ${studio}ni tanlaganingiz uchun rahmat!`;
      break;
    case 'reminder':
      text = `⏰ <b>Eslatma</b>\n\nErtaga soat <b>${localTimeStr(b.startAt)}</b> da ${studio}da yozuvingiz bor.\n\n${bookingLines(b, s, { client: true })}${s.studio.address ? `\n📍 ${esc(s.studio.address)}` : ''}\n\nRejangiz o'zgargan bo'lsa, ilovada ko'chirishingiz mumkin.`;
      kb = [[viewBtn(b), ...mapBtn(s)]];
      break;
    case 'rescheduled':
      text = `🔁 <b>Yozuv vaqti o'zgardi</b>\n\nYangi vaqt: <b>${esc(fmtDate(localDateStr(b.startAt)))} · ${localTimeStr(b.startAt)}</b>`;
      break;
  }
  if (text) await sendText(b.userId, text, kb);
}

/** Foto-hisobotni mijozga albom qilib yuborish. Qaytaradi: yuborilgan rasmlar soni */
export async function sendPhotoReport(b: Booking, imageIds: string[], caption: string): Promise<number> {
  if (!b.userId) throw new Error('Mijoz Telegram orqali yozilmagan');
  if (!hasBot()) throw new Error('Bot ulanmagan');
  const ids = imageIds.slice(0, 10);
  const fields: Record<string, string | Blob> = { chat_id: String(b.userId) };
  const media: Record<string, unknown>[] = [];
  for (let i = 0; i < ids.length; i++) {
    const blob = await imageBlob(ids[i]);
    if (!blob) continue;
    fields[`p${i}`] = blob;
    media.push({ type: 'photo', media: `attach://p${i}`, ...(media.length === 0 ? { caption, parse_mode: 'HTML' } : {}) });
  }
  if (!media.length) return 0;
  fields.media = JSON.stringify(media);
  try {
    const msgs = await tgMultipart<{ photo?: { file_id: string }[] }[]>('sendMediaGroup', fields);
    for (let i = 0; i < msgs.length && i < ids.length; i++) {
      const p = msgs[i].photo;
      if (p?.length) await setImageFileId(ids[i], p[p.length - 1].file_id);
    }
    return media.length;
  } catch (e) {
    await markBlocked(b.userId, e);
    throw e;
  }
}
