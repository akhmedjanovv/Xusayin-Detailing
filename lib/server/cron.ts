// Har kuni kechqurun (~19:00 Toshkent): eslatmalar, ertangi jadval, tozalash
import type { Booking } from '../shared/types';
import { addDays, fmtDate, localTimeStr, todayStr, toUtcMs } from '../shared/time';
import { q } from './db';
import { esc } from './http';
import { getSettings } from './settings';
import { BOOKING_COLS, expireHolds, mapBooking } from './bookings';
import { notifyClient, sendText, staffRecipients } from './notify';
import { stepBroadcast } from './broadcast';
import { webAppButton } from './telegram';

export async function runDaily() {
  const report: Record<string, unknown> = {};
  await expireHolds();
  const s = await getSettings();
  const tomorrow = addDays(todayStr(), 1);
  const a = new Date(toUtcMs(tomorrow)).toISOString();
  const b = new Date(toUtcMs(addDays(tomorrow, 1))).toISOString();

  const rows = await q(
    `SELECT ${BOOKING_COLS}, reminded_at FROM bookings
     WHERE start_at >= $1 AND start_at < $2 AND status IN ('confirmed', 'pending', 'payment_review')
     ORDER BY start_at`,
    [a, b],
  );
  const list: Booking[] = rows.map(mapBooking);

  let reminded = 0;
  if (s.notify.reminders) {
    for (let i = 0; i < rows.length; i++) {
      const bk = list[i];
      if (!bk.userId || rows[i].reminded_at) continue;
      try {
        await notifyClient(bk, 'reminder');
        await q(`UPDATE bookings SET reminded_at = now() WHERE id = $1`, [bk.id]);
        reminded++;
      } catch (e) {
        console.warn('[cron] reminder', bk.id, (e as Error).message);
      }
    }
  }
  report.reminded = reminded;

  // Xodimlarga ertangi jadval
  const lines = list.map(
    (bk) =>
      `<b>${localTimeStr(bk.startAt)}</b> · ${esc(bk.clientName)} — ${esc(bk.carModel)}\n      ${esc(bk.items.map((i) => i.name).join(', '))}`,
  );
  const text = list.length
    ? `📋 <b>Ertangi yozuvlar</b> — ${fmtDate(tomorrow)}\n\n${lines.join('\n\n')}\n\nJami: ${list.length} ta`
    : `📋 Ertaga (${fmtDate(tomorrow)}) hozircha yozuvlar yo'q.`;
  for (const id of await staffRecipients()) {
    await sendText(id, text, [[webAppButton('🛠 Admin panel', 'open=admin')]]);
  }
  report.tomorrow = list.length;

  // Tozalash: Telegram'ga yuklangan cheklar va foto-hisobotlarning nusxasini bazadan o'chirish
  await q(
    `UPDATE images SET data = NULL
     WHERE kind IN ('receipt', 'report') AND file_id IS NOT NULL AND data IS NOT NULL AND created_at < now() - interval '14 days'`,
  );
  // Yuborilmay qolgan eski foto-hisobot rasmlari
  await q(
    `DELETE FROM images WHERE kind = 'report' AND file_id IS NULL AND created_at < now() - interval '30 days'
       AND id NOT IN (SELECT image_id FROM booking_photos)`,
  );
  await q(`DELETE FROM staff_invites WHERE expires_at < now() - interval '7 days'`);
  await q(`DELETE FROM notif_msgs WHERE created_at < now() - interval '60 days'`);

  // To'xtab qolgan ommaviy xabarni davom ettirish
  const pending = await q<{ id: number }>(`SELECT id FROM broadcasts WHERE status = 'sending' ORDER BY id LIMIT 1`);
  if (pending[0]) {
    const started = Date.now();
    let st = await stepBroadcast(pending[0].id);
    while (st.status === 'sending' && Date.now() - started < 40_000) st = await stepBroadcast(pending[0].id);
    report.broadcast = st.status;
  }
  return report;
}
