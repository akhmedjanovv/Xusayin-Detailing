// Vaqt bilan ishlash: studiya Toshkent vaqtida ishlaydi (UTC+5, yozgi vaqt yo'q).

export const TZ_OFFSET_MIN = 300;
const TZ_MS = TZ_OFFSET_MIN * 60_000;
export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY_MS = 86_400_000;

export const MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr',
];
export const MONTHS_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
export const WEEKDAYS = ['dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba', 'yakshanba'];
export const WEEKDAYS_SHORT = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

const pad = (n: number) => String(n).padStart(2, '0');

function toMs(d: Date | string | number): number {
  if (typeof d === 'number') return d;
  if (typeof d === 'string') return new Date(d).getTime();
  return d.getTime();
}

/** Toshkent vaqtidagi qismlar. dow: 0 = dushanba ... 6 = yakshanba */
export function localParts(d: Date | string | number) {
  const t = new Date(toMs(d) + TZ_MS);
  const jsDow = t.getUTCDay(); // 0 = yakshanba
  return {
    y: t.getUTCFullYear(),
    m: t.getUTCMonth(),
    d: t.getUTCDate(),
    hh: t.getUTCHours(),
    mm: t.getUTCMinutes(),
    dow: (jsDow + 6) % 7,
  };
}

export function localDateStr(d: Date | string | number): string {
  const p = localParts(d);
  return `${p.y}-${pad(p.m + 1)}-${pad(p.d)}`;
}

export function localTimeStr(d: Date | string | number): string {
  const p = localParts(d);
  return `${pad(p.hh)}:${pad(p.mm)}`;
}

export function todayStr(now: number = Date.now()): string {
  return localDateStr(now);
}

export function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function hhmm(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Toshkent sanasi + vaqtidan UTC millisekund */
export function toUtcMs(dateStr: string, timeStr: string = '00:00'): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d, 0, 0) + minutesOf(timeStr) * MINUTE - TZ_MS;
}

export function addDays(dateStr: string, n: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export function dowOf(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export function diffDays(a: string, b: string): number {
  return Math.round((toUtcMs(a) - toUtcMs(b)) / DAY_MS);
}

export function isValidDateStr(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function isValidTimeStr(s: unknown): s is string {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

// ---------- Formatlash ----------

/** "15-dekabr" */
export function fmtDay(d: Date | string | number): string {
  const p = typeof d === 'string' && isValidDateStr(d) ? partsOfDateStr(d) : localParts(d);
  return `${p.d}-${MONTHS[p.m]}`;
}

function partsOfDateStr(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return { y, m: m - 1, d, dow: dowOf(s) };
}

/** "15-dekabr, dushanba" */
export function fmtDate(d: Date | string | number, withWeekday = true): string {
  const p = typeof d === 'string' && isValidDateStr(d) ? partsOfDateStr(d) : localParts(d);
  const base = `${p.d}-${MONTHS[p.m]}`;
  return withWeekday ? `${base}, ${WEEKDAYS[p.dow]}` : base;
}

/** "15-dek" */
export function fmtDateShort(d: Date | string | number): string {
  const p = typeof d === 'string' && isValidDateStr(d) ? partsOfDateStr(d) : localParts(d);
  return `${p.d}-${MONTHS_SHORT[p.m]}`;
}

/** "Bugun", "Ertaga", yoki "15-dekabr, dushanba" */
export function relDay(dateStr: string, now: number = Date.now()): string {
  const diff = diffDays(dateStr, todayStr(now));
  if (diff === 0) return 'Bugun';
  if (diff === 1) return 'Ertaga';
  if (diff === -1) return 'Kecha';
  return fmtDate(dateStr);
}

/** "Bugun, 10:00" / "15-dekabr, dushanba · 10:00" */
export function fmtWhen(iso: string, now: number = Date.now()): string {
  const ds = localDateStr(iso);
  const rel = relDay(ds, now);
  return `${rel}, ${localTimeStr(iso)}`;
}

export function fmtDuration(min: number, dayLen = 660): string {
  if (min <= 0) return '—';
  if (min >= dayLen * 0.9) {
    const days = Math.round((min / dayLen) * 2) / 2;
    return `~${String(days).replace('.', ',')} kun`;
  }
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h && m) return `${h} soat ${m} daq`;
  if (h) return `${h} soat`;
  return `${m} daqiqa`;
}

export function hoursUntil(iso: string, now: number = Date.now()): number {
  return (toMs(iso) - now) / HOUR;
}
