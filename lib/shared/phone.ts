// O'zbekiston telefon raqamlari: +998 90 123 45 67

export function normalizePhone(input: string): string {
  let d = (input || '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  if (d.startsWith('8') && d.length === 12 && !d.startsWith('998')) d = d.slice(1);
  return d ? '+' + d : '';
}

export function isValidPhone(input: string): boolean {
  const d = normalizePhone(input).slice(1);
  if (d.startsWith('998')) return d.length === 12;
  return d.length >= 10 && d.length <= 15; // xorijiy raqamlar
}

export function fmtPhone(input: string): string {
  const d = (input || '').replace(/\D/g, '');
  if (d.startsWith('998') && d.length === 12) {
    return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10, 12)}`;
  }
  return d ? '+' + d : '';
}

/** Kiritish paytida maska: "90 123 45 67" (998 dan keyingi qism) */
export function maskLocal(input: string): string {
  const d = (input || '').replace(/\D/g, '').slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return parts.join(' ');
}

/** Davlat raqami: "01 A 123 BC" ko'rinishiga yaqinlashtirish */
export function fmtPlate(input: string): string {
  return (input || '')
    .toUpperCase()
    .replace(/[^0-9A-Z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
}
