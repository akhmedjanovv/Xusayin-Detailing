// O'zbekistonda ommabop avtomobillar va ularning taxminiy turi (mijozga yordam uchun)
import type { CarClassKey } from './types';
import { CAR_PHOTO, CLASS_PHOTO } from './carPhotoIndex';

type M = [string, CarClassKey];

const MODELS: M[] = [
  // Chevrolet / Ravon / Daewoo
  ['Chevrolet Cobalt', 'sedan'], ['Chevrolet Gentra', 'sedan'], ['Chevrolet Nexia 3', 'sedan'],
  ['Chevrolet Lacetti', 'sedan'], ['Chevrolet Spark', 'sedan'], ['Chevrolet Malibu', 'sedan'],
  ['Chevrolet Malibu 2', 'sedan'], ['Chevrolet Onix', 'sedan'], ['Chevrolet Monza', 'sedan'],
  ['Chevrolet Tracker', 'crossover'], ['Chevrolet Tracker 2', 'crossover'], ['Chevrolet Equinox', 'crossover'],
  ['Chevrolet Captiva', 'crossover'], ['Chevrolet Trailblazer', 'crossover'], ['Chevrolet Traverse', 'crossover'],
  ['Chevrolet Tahoe', 'crossover'], ['Chevrolet Damas', 'crossover'], ['Chevrolet Orlando', 'crossover'],
  ['Daewoo Nexia', 'sedan'], ['Daewoo Matiz', 'sedan'], ['Ravon R2', 'sedan'], ['Ravon R4', 'sedan'],
  // BYD
  ['BYD Chazor', 'sedan'], ['BYD Han', 'sedan'], ['BYD Seal', 'sedan'], ['BYD Qin Plus', 'sedan'],
  ['BYD Destroyer 05', 'sedan'], ['BYD Seagull', 'sedan'], ['BYD Song Plus', 'crossover'],
  ['BYD Song Pro', 'crossover'], ['BYD Yuan Plus', 'crossover'], ['BYD Tang', 'crossover'], ['BYD Sealion 7', 'crossover'],
  // Xitoy brendlari
  ['Chery Tiggo 4 Pro', 'crossover'], ['Chery Tiggo 7 Pro', 'crossover'], ['Chery Tiggo 8 Pro', 'crossover'],
  ['Chery Arrizo 8', 'sedan'], ['Haval Jolion', 'crossover'], ['Haval H6', 'crossover'], ['Haval Dargo', 'crossover'],
  ['Haval H9', 'crossover'], ['Tank 300', 'crossover'], ['Tank 500', 'crossover'], ['Geely Coolray', 'crossover'],
  ['Geely Monjaro', 'crossover'], ['Geely Tugella', 'crossover'], ['Geely Emgrand', 'sedan'],
  ['Changan CS55 Plus', 'crossover'], ['Changan UNI-K', 'crossover'], ['Changan Eado', 'sedan'],
  ['Li Auto L7', 'crossover'], ['Li Auto L9', 'crossover'], ['Zeekr 001', 'sedan'], ['Zeekr 7X', 'crossover'],
  ['Voyah Free', 'crossover'], ['Hongqi H5', 'sedan'], ['Hongqi HS5', 'crossover'], ['Jetour Dashing', 'crossover'],
  ['Exeed RX', 'crossover'], ['Leapmotor C11', 'crossover'], ['Tesla Model 3', 'sedan'], ['Tesla Model Y', 'crossover'],
  // Koreya
  ['Kia K5', 'sedan'], ['Kia K8', 'sedan'], ['Kia Cerato', 'sedan'], ['Kia Sportage', 'crossover'],
  ['Kia Seltos', 'crossover'], ['Kia Sorento', 'crossover'], ['Kia Mohave', 'crossover'], ['Kia Carnival', 'crossover'],
  ['Hyundai Sonata', 'sedan'], ['Hyundai Elantra', 'sedan'], ['Hyundai Accent', 'sedan'], ['Hyundai Creta', 'crossover'],
  ['Hyundai Tucson', 'crossover'], ['Hyundai Santa Fe', 'crossover'], ['Hyundai Palisade', 'crossover'], ['Hyundai Staria', 'crossover'],
  // Yaponiya
  ['Toyota Camry', 'sedan'], ['Toyota Corolla', 'sedan'], ['Toyota RAV4', 'crossover'], ['Toyota Highlander', 'crossover'],
  ['Toyota Land Cruiser 300', 'crossover'], ['Toyota Land Cruiser Prado', 'crossover'], ['Toyota Sequoia', 'crossover'], ['Toyota Alphard', 'crossover'],
  ['Lexus ES', 'sedan'], ['Lexus NX', 'crossover'], ['Lexus RX', 'crossover'], ['Lexus GX', 'crossover'], ['Lexus LX', 'crossover'],
  ['Nissan Patrol', 'crossover'], ['Mitsubishi Pajero', 'crossover'],
  // Yevropa
  ['Mercedes-Benz C-Class', 'sedan'], ['Mercedes-Benz E-Class', 'sedan'], ['Mercedes-Benz S-Class', 'sedan'],
  ['Mercedes-Benz GLC', 'crossover'], ['Mercedes-Benz GLE', 'crossover'], ['Mercedes-Benz GLS', 'crossover'],
  ['Mercedes-Benz G-Class', 'crossover'], ['Mercedes-Benz V-Class', 'crossover'], ['BMW 3 Series', 'sedan'],
  ['BMW 5 Series', 'sedan'], ['BMW 7 Series', 'sedan'], ['BMW X3', 'crossover'], ['BMW X5', 'crossover'],
  ['BMW X6', 'crossover'], ['BMW X7', 'crossover'], ['Audi A6', 'sedan'], ['Audi Q7', 'crossover'], ['Porsche Cayenne', 'crossover'],
  ['Range Rover', 'crossover'], ['Range Rover Sport', 'crossover'], ['Volkswagen Polo', 'sedan'], ['Volkswagen ID.4', 'crossover'],
  ['Volkswagen ID.6', 'crossover'], ['Volkswagen Tiguan', 'crossover'], ['Skoda Octavia', 'sedan'],
  ['Lada Vesta', 'sedan'], ['Lada Granta', 'sedan'], ['Lada Niva', 'crossover'],
];

/** Mashina turlari (tartib bilan). Eski «suv» va «minivan» endi «crossover» hisoblanadi. */
export const CAR_CLASS_KEYS: CarClassKey[] = ['sedan', 'crossover'];

export function normalizeClass(k: unknown): CarClassKey | null {
  if (k === 'sedan' || k === 'crossover') return k;
  if (k === 'suv' || k === 'minivan') return 'crossover';
  return null;
}

// Mahalliy yozilishlar (kirill, o'zbekcha, qisqa nomlar) — qidiruv va rasm topish uchun
const ALIASES: Record<string, string[]> = {
  'Chevrolet Cobalt': ['kobalt', 'кобальт'],
  'Chevrolet Gentra': ['jentra', 'жентра'],
  'Chevrolet Nexia 3': ['nexia r3', 'нексия 3', 'neksiya 3'],
  'Daewoo Nexia': ['нексия', 'neksiya'],
  'Chevrolet Lacetti': ['lasetti', 'lachetti', 'ласетти', 'лачетти'],
  'Chevrolet Spark': ['спарк'],
  'Chevrolet Malibu': ['малибу'],
  'Chevrolet Malibu 2': ['малибу 2'],
  'Chevrolet Onix': ['oniks', 'оникс'],
  'Chevrolet Monza': ['монза'],
  'Chevrolet Tracker': ['treker', 'трекер'],
  'Chevrolet Tracker 2': ['treker 2', 'трекер 2'],
  'Chevrolet Equinox': ['ekvinoks', 'эквинокс'],
  'Chevrolet Captiva': ['kaptiva', 'каптива'],
  'Chevrolet Tahoe': ['taxo', 'тахо'],
  'Chevrolet Damas': ['дамас'],
  'Daewoo Matiz': ['матиз'],
  'Toyota Camry': ['kamri', 'камри'],
  'Toyota Land Cruiser 300': ['land cruiser', 'lc300', 'ленд крузер'],
  'Toyota Land Cruiser Prado': ['prado', 'прадо'],
  'Hyundai Sonata': ['соната'],
  'Hyundai Elantra': ['элантра'],
  'Mercedes-Benz C-Class': ['c class', 'c180', 'c200', 'c300'],
  'Mercedes-Benz E-Class': ['e class', 'e200', 'e220', 'e300', 'e350'],
  'Mercedes-Benz S-Class': ['s class', 's350', 's450', 's500', 's580', 'maybach'],
  'Mercedes-Benz G-Class': ['g class', 'gelik', 'гелик', 'g63', 'g500'],
  'Lada Niva': ['niva', 'нива'],
};

function norm(s: string) {
  return s.toLowerCase().replace(/ё/g, 'е').replace(/[^a-z0-9а-я]/g, '');
}

const CLASS_OF = new Map(MODELS.map(([name, cls]) => [name, cls]));
/** Har bir model uchun qidiruv kalitlari: to'liq nom, markasiz nom, mahalliy yozilishlar */
const KEYS: { name: string; keys: string[] }[] = MODELS.map(([name]) => {
  const short = norm(name.split(' ').slice(1).join(' '));
  const keys = [norm(name), /^\d+$/.test(short) ? '' : short, ...(ALIASES[name] || []).map(norm)];
  return { name, keys: [...new Set(keys.filter(Boolean))] };
});
const KEY_INDEX = new Map<string, string>();
for (const e of KEYS) for (const k of e.keys) if (!KEY_INDEX.has(k)) KEY_INDEX.set(k, e.name);

/** Kiritilgan matndan katalogdagi modelni topadi («Cobalt 2020», «малибу 2», «Kia K5 GT»). */
export function findModel(text: string | null | undefined): string | null {
  if (!text) return null;
  const words = text.toLowerCase().replace(/ё/g, 'е').split(/[^a-z0-9а-я]+/).filter(Boolean).slice(0, 10);
  let best: string | null = null;
  let bestLen = 0;
  // so'zlar ketma-ketligi kalitga teng bo'lsa (so'z chegarasida), eng uzun mos kalit yutadi
  for (let i = 0; i < words.length; i++) {
    let joined = '';
    for (let j = i; j < words.length; j++) {
      joined += words[j];
      const hit = KEY_INDEX.get(joined);
      if (hit && joined.length > bestLen) {
        best = hit;
        bestLen = joined.length;
      }
    }
  }
  return best;
}

export function suggestModels(query: string, limit = 6): string[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const e of KEYS) {
    if (e.keys.some((k) => k.startsWith(q))) starts.push(e.name);
    else if (e.keys.some((k) => k.includes(q))) contains.push(e.name);
  }
  return [...starts, ...contains].slice(0, limit);
}

export function guessClass(model: string): CarClassKey | null {
  const m = findModel(model);
  return m ? CLASS_OF.get(m) || null : null;
}

/** Mashina rasmi manzili: avval model bo'yicha, topilmasa — tur bo'yicha umumiy rasm */
export function carPhotoSrc(model?: string | null, cls?: string | null): string | null {
  const m = findModel(model);
  const file = (m && CAR_PHOTO[m]) || CLASS_PHOTO[normalizeClass(cls) || 'sedan'];
  return file ? `/cars/${file}.webp` : null;
}
