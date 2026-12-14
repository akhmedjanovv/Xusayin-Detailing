// Pul summalarini formatlash: 1 500 000 so'm

export function fmtNum(n: number): string {
  const s = Math.round(Math.abs(n)).toString();
  const grouped = s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (n < 0 ? '−' : '') + grouped;
}

export function fmtMoney(n: number): string {
  return `${fmtNum(n)} so'm`;
}

/** "1,5 mln" kabi qisqa ko'rinish (grafiklar uchun) */
export function fmtCompact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000_000) return `${trim(n / 1_000_000_000)} mlrd`;
  if (a >= 1_000_000) return `${trim(n / 1_000_000)} mln`;
  if (a >= 1_000) return `${trim(n / 1_000)} ming`;
  return String(Math.round(n));
}

function trim(x: number): string {
  return (Math.round(x * 10) / 10).toString().replace('.', ',');
}

/** Faqat raqamlarni qoldiradi */
export function digits(s: string): string {
  return (s || '').replace(/\D/g, '');
}

/** Kiritilgan summani son sifatida o'qish */
export function parseAmount(s: string): number {
  const d = digits(s);
  return d ? Math.min(Number(d), 9_999_999_999) : 0;
}

export function roundTo(n: number, step = 1000): number {
  return Math.round(n / step) * step;
}

/** Reyting: 4,9 (o'zbekcha o'nlik vergul bilan) */
export function fmtRating(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1).replace('.', ',');
}
