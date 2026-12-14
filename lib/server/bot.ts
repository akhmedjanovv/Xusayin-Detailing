// Telegram bot: webhook, buyruqlar, tugmalar va avtomatik sozlash
import crypto from 'node:crypto';
import type { Role } from '../shared/types';
import { fmtPhone } from '../shared/phone';
import { getMeta, one, q, setMeta } from './db';
import { esc, HttpError } from './http';
import { getSettings } from './settings';
import { isOwner, upsertUser, displayName, type Auth, type TgUser, ownerIds } from './auth';
import { adminAction, getBooking } from './bookings';
import { sendText, staffRecipients, refreshStaffMessages } from './notify';
import { appUrl, hasBot, tg, webAppButton, webhookSecret } from './telegram';

/* eslint-disable @typescript-eslint/no-explicit-any */

export async function botInfo(): Promise<{ username: string; name: string } | null> {
  const cached = await getMeta<{ username: string; name: string }>('bot_info');
  if (cached?.username) return cached;
  if (!hasBot()) return null;
  try {
    const me = await tg<{ username: string; first_name: string }>('getMe');
    const info = { username: me.username, name: me.first_name };
    await setMeta('bot_info', info);
    return info;
  } catch {
    return null;
  }
}

/** Botni sozlash: webhook, menyu tugmasi, buyruqlar. Faqat manzil o'zgarganda qayta bajariladi. */
export async function ensureBotSetup(force = false): Promise<{ ok: boolean; steps: string[] }> {
  const steps: string[] = [];
  if (!hasBot()) return { ok: false, steps: ["BOT_TOKEN yo'q"] };
  const url = appUrl();
  if (!url.startsWith('https://')) return { ok: false, steps: ["HTTPS manzil yo'q (lokal muhit)"] };
  const done = await getMeta<{ url: string; v: number }>('bot_setup');
  if (!force && done?.url === url && done.v === 2) return { ok: true, steps: ['allaqachon sozlangan'] };
  const s = await getSettings();
  try {
    const me = await tg<{ username: string; first_name: string }>('getMe');
    await setMeta('bot_info', { username: me.username, name: me.first_name });
    steps.push(`bot: @${me.username}`);
    await tg('setWebhook', {
      url: `${url}/api/telegram/webhook`,
      secret_token: webhookSecret(),
      allowed_updates: ['message', 'callback_query', 'my_chat_member'],
      max_connections: 20,
    });
    steps.push('webhook');
    await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Yozilish', web_app: { url } } });
    steps.push('menu');
    await tg('setMyCommands', {
      commands: [
        { command: 'start', description: 'Ilovani ochish' },
        { command: 'yozuvlarim', description: 'Mening yozuvlarim' },
        { command: 'aloqa', description: 'Manzil va telefon' },
        { command: 'id', description: 'Telegram ID raqamim' },
      ],
    });
    steps.push('commands');
    const desc = await tg<{ description: string }>('getMyDescription').catch(() => ({ description: 'x' }));
    if (!desc.description) {
      await tg('setMyDescription', {
        description: `${s.studio.name} — ${s.studio.tagline}.\n\nPolirovka, keramika, salonni kimyoviy tozalash va himoya plyonkasi. Narxlarni ko'ring va qulay vaqtga onlayn yoziling.`,
      });
      await tg('setMyShortDescription', { short_description: `${s.studio.name}: onlayn yozilish va narxlar` });
      steps.push('description');
    }
    await setMeta('bot_setup', { url, v: 2, at: new Date().toISOString() });
    return { ok: true, steps };
  } catch (e) {
    steps.push(`xato: ${(e as Error).message}`);
    return { ok: false, steps };
  }
}

async function roleOf(id: number): Promise<Role> {
  if (isOwner(id)) return 'owner';
  const r = await one<{ role: Role }>(`SELECT role FROM users WHERE id = $1`, [id]);
  return r?.role || 'client';
}

async function welcome(from: TgUser) {
  const s = await getSettings();
  const role = await roleOf(from.id);
  const name = esc(from.first_name || 'mehmon');
  const text =
    `Assalomu alaykum, ${name}! 👋\n\n<b>${esc(s.studio.name)}</b> — ${esc(s.studio.tagline.toLowerCase())}.\n\n` +
    `Pastdagi tugma orqali xizmatlar va narxlarni ko'ring hamda o'zingizga qulay vaqtga onlayn yoziling.`;
  const kb = [[webAppButton('🚗 Ilovani ochish')]];
  if (role !== 'client') kb.push([webAppButton('🛠 Admin panel', 'open=admin')]);
  await sendText(from.id, text, kb);
}

async function staffJoin(from: TgUser, token: string) {
  const inv = await one<{ role: Role; expires_at: string; used_by: number | null; created_by: number | null }>(
    `SELECT role, expires_at, used_by, created_by FROM staff_invites WHERE token = $1`,
    [token],
  );
  if (!inv || inv.used_by || new Date(inv.expires_at).getTime() < Date.now()) {
    await sendText(from.id, "⚠️ Taklif havolasi eskirgan yoki allaqachon ishlatilgan. Studiya egasidan yangi havola so'rang.");
    return welcome(from);
  }
  if (!isOwner(from.id)) await q(`UPDATE users SET role = $2 WHERE id = $1`, [from.id, inv.role]);
  await q(`UPDATE staff_invites SET used_by = $2, used_at = now() WHERE token = $1`, [token, from.id]);
  const roleName = inv.role === 'admin' ? 'Administrator' : 'Usta';
  const s = await getSettings();
  await sendText(
    from.id,
    `✅ Siz <b>${esc(s.studio.name)}</b> jamoasiga <b>${roleName}</b> sifatida qo'shildingiz!\n\nAdmin panelni pastdagi tugma orqali oching.`,
    [[webAppButton('🛠 Admin panelni ochish', 'open=admin')]],
  );
  for (const id of ownerIds()) {
    if (id !== from.id) await sendText(id, `👥 Jamoaga yangi a'zo qo'shildi: <b>${esc(displayName(from) || 'ID ' + from.id)}</b> — ${roleName}`);
  }
}

async function forwardToStaff(from: TgUser, text: string) {
  const u = await one<{ phone: string }>(`SELECT phone FROM users WHERE id = $1`, [from.id]);
  const who = `${esc(displayName(from) || 'Mijoz')}${from.username ? ` (@${esc(from.username)})` : ''}${u?.phone ? ` · ${esc(fmtPhone(u.phone))}` : ''}`;
  const kb = from.username ? [[{ text: '✉️ Javob yozish', url: `https://t.me/${from.username}` }]] : undefined;
  for (const id of await staffRecipients()) {
    if (id === from.id) continue;
    await sendText(id, `💬 <b>Botga xabar</b>\n\n${who}:\n«${esc(text.slice(0, 1500))}»`, kb);
  }
}

async function onMessage(m: any) {
  const from: TgUser | undefined = m.from;
  if (!from || m.chat?.type !== 'private' || (m.from as any).is_bot) return;
  await upsertUser(from);
  await q(`UPDATE users SET can_message = true, blocked_bot = false WHERE id = $1`, [from.id]);
  if (m.contact?.phone_number && m.contact.user_id === from.id) {
    const phone = '+' + String(m.contact.phone_number).replace(/\D/g, '');
    await q(`UPDATE users SET phone = $2 WHERE id = $1`, [from.id, phone]);
    return;
  }
  const text: string = (m.text || '').trim();
  if (!text) return;
  const [cmd, arg] = text.split(/\s+/, 2);
  const command = cmd.toLowerCase().replace(/@.*$/, '');
  if (command === '/start') {
    if (arg?.startsWith('staff_')) return staffJoin(from, arg.slice(6));
    return welcome(from);
  }
  if (command === '/id') {
    return sendText(from.id, `🆔 Sizning Telegram ID raqamingiz: <code>${from.id}</code>`);
  }
  if (command === '/yozuvlarim') {
    return sendText(from.id, "📋 Yozuvlaringizni ilovada ko'ring:", [[webAppButton('📋 Mening yozuvlarim', 'open=bookings')]]);
  }
  if (command === '/aloqa') {
    const s = await getSettings();
    const lines = [`<b>${esc(s.studio.name)}</b>`];
    if (s.studio.address) lines.push(`📍 ${esc(s.studio.address)}${s.studio.landmark ? ` (${esc(s.studio.landmark)})` : ''}`);
    if (s.studio.phone) lines.push(`📞 ${esc(fmtPhone(s.studio.phone))}`);
    const kb = s.studio.mapUrl ? [[{ text: "📍 Xaritada ko'rish", url: s.studio.mapUrl }]] : undefined;
    return sendText(from.id, lines.join('\n'), kb);
  }
  if (command === '/admin') {
    const role = await roleOf(from.id);
    if (role === 'client') return welcome(from);
    return sendText(from.id, '🛠 Admin panel:', [[webAppButton('🛠 Admin panelni ochish', 'open=admin')]]);
  }
  if (text.startsWith('/')) return welcome(from);
  const role = await roleOf(from.id);
  if (role === 'client') {
    await forwardToStaff(from, text);
    await sendText(from.id, "✅ Xabaringiz administratorga yetkazildi. Tez orada javob beramiz.\n\nOnlayn yozilish uchun pastdagi tugmani bosing.", [
      [webAppButton('🚗 Ilovani ochish')],
    ]);
  }
}

async function onCallback(cq: any) {
  const from: TgUser = cq.from;
  const data: string = cq.data || '';
  const [kind, act, idStr] = data.split(':');
  const id = Number(idStr);
  const role = await roleOf(from.id);
  const answer = (text: string, alert = false) =>
    tg('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert }).catch(() => {});
  if (role !== 'owner' && role !== 'admin') return answer("Bu amal uchun ruxsat yo'q", true);
  const auth: Auth = { user: from, role };
  try {
    if (kind === 'pay' && act === 'ok') {
      await adminAction(auth, id, 'payment_ok');
      return answer("✅ To'lov tasdiqlandi. Mijozga xabar yuborildi.");
    }
    if (kind === 'pay' && act === 'no') {
      await adminAction(auth, id, 'payment_reject', { reason: "To'lov topilmadi yoki chek noaniq" });
      return answer("❌ Rad etildi. Mijozdan chekni qayta yuklash so'raldi.");
    }
    if (kind === 'bk' && act === 'ok') {
      await adminAction(auth, id, 'confirm');
      return answer('✅ Yozuv tasdiqlandi');
    }
    if (kind === 'bk' && act === 'no') {
      await adminAction(auth, id, 'cancel', { reason: 'Studiya tomonidan bekor qilindi' });
      return answer('Yozuv bekor qilindi');
    }
    return answer("Noma'lum amal");
  } catch (e) {
    const b = await getBooking(id).catch(() => null);
    if (b) await refreshStaffMessages(b).catch(() => {});
    return answer(e instanceof HttpError ? e.message : 'Xatolik yuz berdi', true);
  }
}

async function onChatMember(u: any) {
  const id = u.from?.id;
  const st = u.new_chat_member?.status;
  if (!id || u.chat?.type !== 'private') return;
  if (st === 'kicked') await q(`UPDATE users SET blocked_bot = true, can_message = false WHERE id = $1`, [id]);
  if (st === 'member') {
    await upsertUser(u.from);
    await q(`UPDATE users SET blocked_bot = false, can_message = true WHERE id = $1`, [id]);
  }
}

export async function handleUpdate(update: any) {
  if (update.message) return onMessage(update.message);
  if (update.callback_query) return onCallback(update.callback_query);
  if (update.my_chat_member) return onChatMember(update.my_chat_member);
}

export function checkWebhookSecret(req: Request): boolean {
  const got = req.headers.get('x-telegram-bot-api-secret-token') || '';
  const exp = webhookSecret();
  return got.length === exp.length && crypto.timingSafeEqual(Buffer.from(got), Buffer.from(exp));
}

export async function createInvite(auth: Auth, role: 'admin' | 'master') {
  const token = crypto.randomBytes(9).toString('base64url');
  await q(`INSERT INTO staff_invites (token, role, created_by, expires_at) VALUES ($1, $2, $3, now() + interval '7 days')`, [
    token,
    role,
    auth.user.id,
  ]);
  const info = await botInfo();
  if (!info) throw new HttpError(503, 'Bot hali ulanmagan', 'bot_not_configured');
  return { token, link: `https://t.me/${info.username}?start=staff_${token}` };
}

