// Bo'sh vaqtlarni hisoblash (server va mijozda bir xil ishlaydi).
// Har bir yozuv bir yoki bir nechta "blok" ([boshlanish, tugash] UTC ms) egallaydi.
// Bir vaqtning o'zida egallangan bloklar soni boks sonidan oshmasligi kerak.
import type { Block, DayAvailability, Settings } from './types';
import { MINUTE, addDays, dowOf, localDateStr, localTimeStr, minutesOf, toUtcMs } from './time';

type Sched = Settings['schedule'];

export function workWindow(s: Sched, dateStr: string): [number, number] | null {
  if (s.closedDates?.includes(dateStr)) return null;
  const day = s.days[dowOf(dateStr)];
  if (!day || day.off) return null;
  if (minutesOf(day.close) <= minutesOf(day.open)) return null;
  return [toUtcMs(dateStr, day.open), toUtcMs(dateStr, day.close)];
}

/**
 * Yozuv egallaydigan bloklar.
 * Xizmat bir ish kuniga sig'sa — o'sha kuni tugashi shart.
 * Sig'masa (masalan, 2 kunlik polirovka) — keyingi ish kunlariga davom etadi.
 */
export function computeBlocks(s: Sched, startMs: number, durationMin: number): Block[] | null {
  if (!(durationMin > 0)) return null;
  const dateStr = localDateStr(startMs);
  const win = workWindow(s, dateStr);
  if (!win) return null;
  const [open, close] = win;
  if (startMs < open || startMs >= close) return null;
  let remaining = durationMin * MINUTE;
  if (remaining <= close - open) {
    if (startMs + remaining > close) return null;
    return [[startMs, startMs + remaining]];
  }
  const blocks: Block[] = [];
  let cur = startMs;
  let curClose = close;
  let d = dateStr;
  for (let guard = 0; guard < 120 && remaining > 0; guard++) {
    const take = Math.min(remaining, curClose - cur);
    if (take > 0) {
      blocks.push([cur, cur + take]);
      remaining -= take;
    }
    if (remaining <= 0) break;
    let next: [number, number] | null = null;
    for (let i = 0; i < 60 && !next; i++) {
      d = addDays(d, 1);
      next = workWindow(s, d);
    }
    if (!next) return null;
    [cur, curClose] = next;
  }
  return remaining > 0 ? null : blocks;
}

/** [s, e) oralig'ida bir vaqtda eng ko'p nechta blok kesishadi */
export function maxOverlap(existing: Block[], s: number, e: number): number {
  const rel = existing.filter(([a, b]) => a < e && b > s);
  if (!rel.length) return 0;
  const points = [s, ...rel.map(([a]) => a).filter((a) => a > s && a < e)];
  let max = 0;
  for (const p of points) {
    let c = 0;
    for (const [a, b] of rel) if (a <= p && b > p) c++;
    if (c > max) max = c;
  }
  return max;
}

export function fits(existing: Block[], blocks: Block[], capacity: number): boolean {
  const cap = Math.max(1, capacity);
  return blocks.every(([s, e]) => maxOverlap(existing, s, e) < cap);
}

export function dayAvailability(
  s: Sched,
  dateStr: string,
  durationMin: number,
  existing: Block[],
  nowMs: number,
): DayAvailability {
  const win = workWindow(s, dateStr);
  if (!win) return { date: dateStr, closed: true, slots: [] };
  const [open, close] = win;
  const step = Math.max(5, s.slotStep || 30) * MINUTE;
  const earliest = nowMs + (s.minLeadMin || 0) * MINUTE;
  const slots: DayAvailability['slots'] = [];
  for (let t = open; t < close; t += step) {
    if (t < earliest) continue;
    const blocks = computeBlocks(s, t, durationMin);
    if (!blocks) continue;
    if (!fits(existing, blocks, s.boxes)) continue;
    slots.push({ time: localTimeStr(t), endAt: new Date(blocks[blocks.length - 1][1]).toISOString() });
  }
  return { date: dateStr, closed: false, slots };
}

export function availability(
  s: Sched,
  fromDate: string,
  days: number,
  durationMin: number,
  existing: Block[],
  nowMs: number,
): DayAvailability[] {
  const out: DayAvailability[] = [];
  for (let i = 0; i < days; i++) out.push(dayAvailability(s, addDays(fromDate, i), durationMin, existing, nowMs));
  return out;
}

/**
 * Tanlangan vaqt hali ham bo'shmi? Bo'sh bo'lsa — bloklarni qaytaradi.
 * staff: xodimlar uchun "kamida N daqiqa oldin" va "necha kun oldinga" cheklovlari qo'llanmaydi.
 */
export function checkSlot(
  s: Sched,
  startMs: number,
  durationMin: number,
  existing: Block[],
  nowMs: number,
  opts: { staff?: boolean } = {},
): Block[] | null {
  if (!opts.staff) {
    if (startMs < nowMs + (s.minLeadMin || 0) * MINUTE - MINUTE) return null;
    const lastDay = addDays(localDateStr(nowMs), Math.max(1, s.horizonDays || 30));
    if (localDateStr(startMs) > lastDay) return null;
  }
  const blocks = computeBlocks(s, startMs, durationMin);
  if (!blocks || !fits(existing, blocks, s.boxes)) return null;
  return blocks;
}
