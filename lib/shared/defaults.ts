import type { Settings, AccentKey } from './types';

export const DEFAULT_SETTINGS: Settings = {
  studio: {
    name: 'Xusayin Detailing',
    tagline: 'Avtomobilingizga premium parvarish',
    about:
      "Polirovka, keramik qoplama, salonni kimyoviy tozalash va himoya plyonkasi. Har bir mashinaga professional yondashuv va sifat kafolati.",
    address: '',
    landmark: '',
    mapUrl: '',
    phone: '',
    phone2: '',
    telegram: '',
    instagram: '',
    logoImageId: null,
  },
  theme: { accent: 'gold' },
  schedule: {
    days: Array.from({ length: 7 }, () => ({ open: '09:00', close: '20:00', off: false })),
    slotStep: 30,
    boxes: 2,
    horizonDays: 30,
    minLeadMin: 60,
    closedDates: [],
  },
  deposit: {
    enabled: true,
    mode: 'custom',
    min: 50_000,
    percent: 30,
    fixed: 100_000,
    cardNumber: '',
    cardHolder: '',
    bank: '',
    holdMin: 30,
    note: '',
  },
  cancel: {
    mode: 'refund',
    hours: 24,
    text: '',
  },
  notify: {
    reminders: true,
    reviewRequest: true,
  },
  carClasses: [
    { key: 'sedan', name: 'Sedan', hint: 'Cobalt, Gentra, Malibu, Onix, K5' },
    { key: 'crossover', name: 'Krossover', hint: 'Tracker, Equinox, Tucson, Tahoe' },
  ],
  categories: [
    { key: 'wash', name: 'Yuvish', icon: 'droplets' },
    { key: 'polish', name: 'Polirovka', icon: 'sparkles' },
    { key: 'ceramic', name: 'Keramika', icon: 'shield' },
    { key: 'interior', name: 'Salon', icon: 'armchair' },
    { key: 'film', name: 'Plyonka', icon: 'layers' },
    { key: 'tint', name: 'Tonirovka', icon: 'sun' },
    { key: 'extra', name: "Qo'shimcha", icon: 'wrench' },
  ],
};

/** chart — grafik ustunlari uchun to'q fonda tekshirilgan (dataviz validator) variant */
export const ACCENTS: Record<AccentKey, { name: string; accent: string; accent2: string; ink: string; chart: string }> = {
  gold: { name: 'Oltin', accent: '#D9AE5F', accent2: '#F4D896', ink: '#1A1306', chart: '#BB9141' },
  red: { name: 'Qizil', accent: '#FF4D4D', accent2: '#FF8A7A', ink: '#FFFFFF', chart: '#FF4D4D' },
  blue: { name: "Ko'k", accent: '#3D8BFF', accent2: '#7DB4FF', ink: '#FFFFFF', chart: '#3D8BFF' },
  emerald: { name: 'Zumrad', accent: '#2FD08C', accent2: '#7CEBB9', ink: '#04140C', chart: '#07B475' },
  violet: { name: 'Binafsha', accent: '#9C7DFF', accent2: '#C3B0FF', ink: '#FFFFFF', chart: '#9C7DFF' },
  silver: { name: 'Kumush', accent: '#C9CED6', accent2: '#F1F3F6', ink: '#0C0D0F', chart: '#5E9DDC' },
};

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Saqlangan sozlamalarni standartlar bilan birlashtirish (yangi kalitlar avtomatik qo'shiladi) */
export function mergeSettings(stored: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const out = deepMerge(base as unknown as Record<string, unknown>, isObj(stored) ? stored : {});
  const s = out as unknown as Settings;
  // Mashina turlari faqat ikkita (sedan, krossover); eski «Jip/SUV» va «Miniven» olib tashlangan.
  // Nom/izohni tahrirlash oynasi yo'q: bazadagi eski nusxa emas, doim joriy standart qiymatlar.
  s.carClasses = base.carClasses.map((d) => ({ ...d }));
  // Hafta kunlari doim 7 ta bo'lsin
  const days = Array.isArray(s.schedule.days) ? s.schedule.days : [];
  s.schedule.days = Array.from({ length: 7 }, (_, i) => ({ ...DEFAULT_SETTINGS.schedule.days[i], ...(days[i] || {}) }));
  return s;
}

function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (v === undefined) continue;
    if (isObj(v) && isObj(a[k])) out[k] = deepMerge(a[k] as Record<string, unknown>, v);
    else out[k] = v;
  }
  return out;
}

export function workDayLength(s: Settings): number {
  const lens = s.schedule.days
    .filter((d) => !d.off)
    .map((d) => {
      const [oh, om] = d.open.split(':').map(Number);
      const [ch, cm] = d.close.split(':').map(Number);
      return ch * 60 + cm - (oh * 60 + om);
    })
    .filter((x) => x > 0);
  return lens.length ? Math.max(...lens) : 660;
}
