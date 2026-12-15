// Birinchi ishga tushishda namunaviy xizmatlar (admin paneldan o'zgartiriladi)
import type { Querier } from './db';

type SeedService = {
  category: string;
  name: string;
  short: string;
  description: string;
  durationMin: number;
  prices: [number, number, number, number];
  popular?: boolean;
};

export const SAMPLE_SERVICES: SeedService[] = [
  {
    category: 'wash',
    name: 'Detailing yuvish',
    short: "Ikki fazali xavfsiz yuvish, disklar va eshik oralig'i",
    description:
      "Ikki fazali kontaktsiz va qo'lda yuvish\nDisk va shinalarni maxsus vosita bilan tozalash\nEshik oralig'i va bo'sag'alarni artish\nMikrofibra sochiq bilan quritish",
    durationMin: 60,
    prices: [120_000, 150_000, 180_000, 200_000],
    popular: true,
  },
  {
    category: 'interior',
    name: 'Salonni kimyoviy tozalash',
    short: "O'rindiqlar, shift, pol va bagaj — to'liq tozalash",
    description:
      "O'rindiqlar, shift va pol gilamlarini chuqur yuvish\nPanel va plastik qismlarni tozalash hamda himoya qilish\nNoxush hidni yo'qotish\nBagaj bo'limini tozalash",
    durationMin: 300,
    prices: [800_000, 1_000_000, 1_200_000, 1_400_000],
    popular: true,
  },
  {
    category: 'polish',
    name: 'Yengil polirovka (1 bosqich)',
    short: "Yaltiroqlikni tiklash, mayda chiziqlarni yo'qotish",
    description:
      "Kuzovni chuqur yuvish va loy bilan tozalash\nBir bosqichli silliqlovchi polirovka\nMayda chiziq va xiralikni yo'qotish\nHimoya mumi bilan qoplash",
    durationMin: 360,
    prices: [1_500_000, 1_800_000, 2_100_000, 2_400_000],
  },
  {
    category: 'polish',
    name: 'Abraziv polirovka (3 bosqich)',
    short: "Chuqur chiziqlar va dog'larni yo'qotish, oynadek yaltiroqlik",
    description:
      "Lak qalinligini o'lchash\nUch bosqichli abraziv polirovka\nChuqur chiziq, gologramma va dog'larni yo'qotish\nYakuniy himoya qatlami",
    durationMin: 1320,
    prices: [3_000_000, 3_600_000, 4_200_000, 4_800_000],
    popular: true,
  },
  {
    category: 'ceramic',
    name: 'Keramik qoplama 9H',
    short: '2 qatlamli keramika: 2–3 yil himoya va chuqur yaltiroqlik',
    description:
      "Tayyorlov: yuvish, dekontaminatsiya va yengil polirovka\nIkki qatlam 9H keramik qoplama\nSuv va kirni itaruvchi (gidrofob) effekt\n2–3 yilgacha himoya",
    durationMin: 600,
    prices: [3_500_000, 4_200_000, 5_000_000, 5_800_000],
    popular: true,
  },
  {
    category: 'film',
    name: 'Antigravi plyonka — old qism',
    short: 'Kapot, bamper, faralar va oynalar ustuni',
    description:
      "Kapot, old bamper va faralar\nOyna ustunlari va ko'zgular\nPoliuretan PPF plyonka\nToshlar va chiziqlardan himoya",
    durationMin: 600,
    prices: [4_000_000, 4_800_000, 5_500_000, 6_000_000],
  },
  {
    category: 'film',
    name: "Antigravi plyonka — to'liq kuzov",
    short: "Butun kuzovni ko'rinmas plyonka bilan himoyalash",
    description:
      "Butun kuzovga poliuretan PPF plyonka\nO'z-o'zini tiklovchi qatlam\nRangni quyosh va kimyoviy ta'sirdan saqlaydi\nProfessional o'rnatish",
    durationMin: 2640,
    prices: [18_000_000, 22_000_000, 26_000_000, 28_000_000],
  },
  {
    category: 'tint',
    name: 'Oynalarni tonirovka qilish',
    short: 'Sifatli plyonka, ruxsat etilgan darajada',
    description: "Yon va orqa oynalarga plyonka\nIssiqlik va UV nurlardan himoya\nQonuniy talablarga mos daraja",
    durationMin: 180,
    prices: [600_000, 700_000, 800_000, 900_000],
  },
  {
    category: 'interior',
    name: "Charm o'rindiqlar parvarishi",
    short: 'Tozalash va charm uchun konditsioner',
    description: "Charmni maxsus vosita bilan tozalash\nNamlovchi konditsioner surtish\nYorilish va qurishdan himoya",
    durationMin: 180,
    prices: [500_000, 600_000, 700_000, 800_000],
  },
  {
    category: 'extra',
    name: "Motor bo'limini yuvish",
    short: 'Xavfsiz yuvish va konservatsiya',
    description: "Elektr qismlarni himoyalab yuvish\nPlastik qismlarni konservatsiya qilish",
    durationMin: 90,
    prices: [250_000, 300_000, 350_000, 400_000],
  },
  {
    category: 'extra',
    name: 'Faralarni polirovka qilish',
    short: 'Xiralashgan faralarga tiniqlikni qaytarish',
    description: "Xiralik va sarg'ishlikni yo'qotish\nUV himoya laki",
    durationMin: 90,
    prices: [300_000, 300_000, 350_000, 350_000],
  },
];

export async function seedIfEmpty(q: Querier) {
  await q.query(`INSERT INTO settings (id, data) VALUES (1, '{}'::jsonb) ON CONFLICT (id) DO NOTHING`);
  const seeded = await q.query(`SELECT 1 FROM meta WHERE key = 'seeded'`);
  if (seeded.length) return;
  const cnt = await q.query<{ c: number }>(`SELECT count(*)::int AS c FROM services`);
  if (!cnt[0] || cnt[0].c === 0) {
    let sort = 0;
    for (const s of SAMPLE_SERVICES) {
      const [sedan, crossover, suv, minivan] = s.prices;
      await q.query(
        `INSERT INTO services (category, name, short, description, duration_min, prices, popular, sort)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)`,
        [s.category, s.name, s.short, s.description, s.durationMin, JSON.stringify({ sedan, crossover, suv, minivan }), !!s.popular, sort++],
      );
    }
  }
  await q.query(`INSERT INTO meta (key, value) VALUES ('seeded', 'true'::jsonb) ON CONFLICT (key) DO NOTHING`);
}

/** Kirim-chiqim uchun boshlang'ich bo'limlar (bir marta; keyin egasi o'zgartiradi) */
export const FIN_DEFAULT_CATEGORIES: { kind: 'expense' | 'income'; name: string; icon: string }[] = [
  { kind: 'expense', name: 'Materiallar', icon: 'package' },
  { kind: 'expense', name: 'Ish haqi', icon: 'users' },
  { kind: 'expense', name: 'Ijara', icon: 'building' },
  { kind: 'expense', name: 'Kommunal', icon: 'zap' },
  { kind: 'expense', name: 'Jihozlar', icon: 'wrench' },
  { kind: 'expense', name: 'Reklama', icon: 'megaphone' },
  { kind: 'expense', name: 'Soliq', icon: 'landmark' },
  { kind: 'expense', name: 'Boshqa', icon: 'ellipsis' },
  { kind: 'income', name: 'Mahsulot sotuvi', icon: 'cart' },
  { kind: 'income', name: 'Boshqa kirim', icon: 'wallet' },
];

export async function seedFinance(q: Querier) {
  const done = await q.query(`SELECT 1 FROM meta WHERE key = 'fin_seeded'`);
  if (done.length) return;
  const cnt = await q.query<{ c: number }>(`SELECT count(*)::int AS c FROM fin_categories`);
  if (!cnt[0] || cnt[0].c === 0) {
    let sort = 0;
    for (const c of FIN_DEFAULT_CATEGORIES) {
      await q.query(`INSERT INTO fin_categories (kind, name, icon, sort) VALUES ($1, $2, $3, $4)`, [c.kind, c.name, c.icon, sort++]);
    }
  }
  await q.query(`INSERT INTO meta (key, value) VALUES ('fin_seeded', 'true'::jsonb) ON CONFLICT (key) DO NOTHING`);
}
