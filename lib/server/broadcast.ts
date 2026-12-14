// Ommaviy xabar: barcha mijozlarga bot orqali yuborish (bosqichma-bosqich)
import { one, q } from './db';
import { bad, esc, notFound, str } from './http';
import type { Auth } from './auth';
import { imageBlob, imageUrl } from './images';
import { hasBot, tg, tgMultipart, TgError, webAppButton } from './telegram';

const STEP = 20;

export async function recipientsCount(): Promise<number> {
  const r = await one<{ c: number }>(`SELECT count(*)::int AS c FROM users WHERE can_message AND NOT blocked_bot`);
  return r?.c ?? 0;
}

function body(text: string, hasPhoto: boolean) {
  const t = esc(text.trim());
  return hasPhoto ? t.slice(0, 1000) : t.slice(0, 3800);
}

async function sendOne(
  chatId: number,
  b: { text: string; image_id: string | null; photo_file_id: string | null; with_button: boolean },
): Promise<string | null> {
  const kb = b.with_button ? { inline_keyboard: [[webAppButton('🚗 Ilovani ochish')]] } : undefined;
  if (b.image_id) {
    if (b.photo_file_id) {
      await tg('sendPhoto', { chat_id: chatId, photo: b.photo_file_id, caption: body(b.text, true), parse_mode: 'HTML', reply_markup: kb });
      return b.photo_file_id;
    }
    const blob = await imageBlob(b.image_id);
    if (!blob) throw new Error('Rasm topilmadi');
    const fields: Record<string, string | Blob> = { chat_id: String(chatId), photo: blob, caption: body(b.text, true), parse_mode: 'HTML' };
    if (kb) fields.reply_markup = JSON.stringify(kb);
    const m = await tgMultipart<{ photo: { file_id: string }[] }>('sendPhoto', fields);
    return m.photo?.[m.photo.length - 1]?.file_id ?? null;
  }
  await tg('sendMessage', { chat_id: chatId, text: body(b.text, false), parse_mode: 'HTML', reply_markup: kb, link_preview_options: { is_disabled: true } });
  return null;
}

export async function createBroadcast(auth: Auth, input: Record<string, unknown>) {
  if (!hasBot()) throw bad('Bot ulanmagan');
  const text = str(input.text, 3800);
  if (text.length < 2) throw bad('Xabar matnini yozing');
  const running = await one(`SELECT id FROM broadcasts WHERE status = 'sending'`);
  if (running) throw bad('Boshqa xabar hali yuborilmoqda. U tugashini kuting.');
  const total = await recipientsCount();
  if (!total) throw bad("Hozircha xabar olishga rozi bo'lgan mijozlar yo'q");
  const r = await q(
    `INSERT INTO broadcasts (text, image_id, with_button, total, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [text, str(input.imageId, 40) || null, input.withButton !== false, total, auth.user.id],
  );
  return mapBroadcast(r[0]);
}

export async function testBroadcast(auth: Auth, input: Record<string, unknown>) {
  if (!hasBot()) throw bad('Bot ulanmagan');
  const text = str(input.text, 3800);
  if (text.length < 2) throw bad('Xabar matnini yozing');
  await sendOne(auth.user.id, { text, image_id: str(input.imageId, 40) || null, photo_file_id: null, with_button: input.withButton !== false });
}

export async function stepBroadcast(id: number) {
  const b = await one(`SELECT * FROM broadcasts WHERE id = $1`, [id]);
  if (!b) throw notFound();
  if (b.status !== 'sending') return mapBroadcast(b);
  const users = await q<{ id: number }>(
    `SELECT id FROM users WHERE can_message AND NOT blocked_bot AND id > $1 ORDER BY id LIMIT $2`,
    [b.cursor, STEP],
  );
  let sent = 0;
  let failed = 0;
  let cursor = Number(b.cursor);
  let fileId: string | null = b.photo_file_id;
  const started = Date.now();
  let broke = false;
  for (const u of users) {
    if (Date.now() - started > 40_000) {
      broke = true;
      break;
    }
    try {
      const fid = await sendOne(Number(u.id), { ...b, photo_file_id: fileId } as never);
      if (fid && !fileId) {
        fileId = fid;
        await q(`UPDATE broadcasts SET photo_file_id = $2 WHERE id = $1`, [id, fid]);
      }
      sent++;
    } catch (e) {
      if (e instanceof TgError && e.code === 429 && (e.retryAfter ?? 99) <= 10) {
        await new Promise((r) => setTimeout(r, (e.retryAfter ?? 1) * 1000));
        broke = true;
        break; // shu foydalanuvchini keyingi bosqichda qayta urinamiz
      }
      failed++;
      if (e instanceof TgError && (e.code === 403 || /chat not found|blocked|deactivated/i.test(e.message))) {
        await q(`UPDATE users SET blocked_bot = true, can_message = false WHERE id = $1`, [u.id]);
      }
    }
    cursor = Number(u.id);
    await new Promise((r) => setTimeout(r, 45));
  }
  const finished = !broke && users.length < STEP;
  const r = await q(
    `UPDATE broadcasts SET sent = sent + $2, failed = failed + $3, cursor = $4,
       status = CASE WHEN $5 THEN 'done' ELSE status END,
       finished_at = CASE WHEN $5 THEN now() ELSE finished_at END
     WHERE id = $1 RETURNING *`,
    [id, sent, failed, cursor, finished],
  );
  return mapBroadcast(r[0]);
}

export async function cancelBroadcast(id: number) {
  await q(`UPDATE broadcasts SET status = 'cancelled', finished_at = now() WHERE id = $1 AND status = 'sending'`, [id]);
}

export async function listBroadcasts() {
  const rows = await q(`SELECT * FROM broadcasts ORDER BY id DESC LIMIT 30`);
  return rows.map(mapBroadcast);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapBroadcast(r: any) {
  return {
    id: Number(r.id),
    text: r.text as string,
    imageUrl: imageUrl(r.image_id),
    withButton: !!r.with_button,
    status: r.status as 'sending' | 'done' | 'cancelled',
    total: Number(r.total),
    sent: Number(r.sent),
    failed: Number(r.failed),
    createdAt: r.created_at as string,
    finishedAt: (r.finished_at as string) || null,
  };
}
