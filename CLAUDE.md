# Xusayin Detailing — Telegram Mini App

Detailing studiyasi uchun onlayn yozilish ilovasi (Telegram Mini App): narxlar mashina turiga qarab, zakalat (kartaga o'tkazma + chek), admin panel, bot xabarnomalari, eslatmalar, statistika, portfolio va sharhlar.

## Loyiha nomi va deploy

- **Vercel loyiha nomi:** `xusayin-detailing` (jamoa/scope: `fatih-f2dc`, Hobby)
- **Production manzil:** https://xusayin-detailing.vercel.app
- **Deploy buyrug'i** (har doim aynan shu, loyiha papkasida):

  ```bash
  npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
  ```

### Deploy tartibi

0. Yangi klonda `.vercel/` bo'lmaydi (gitignore'da) — avval bog'lang:
   `npx vercel link --yes --scope fatih-f2dc --project xusayin-detailing --token "$VERCEL_TOKEN"`
1. `npm run typecheck` va `npm run build` xatosiz o'tishi kerak.
2. Kerakli muhit o'zgaruvchilari Vercel'da (Production) borligini tekshiring: `npx vercel env ls --token "$VERCEL_TOKEN"`.
3. Deploy: `npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"`.
4. Build oxirida `scripts/setup.mjs` avtomatik ishlaydi: bazani tekshiradi va botni sozlaydi (webhook, «Yozilish» menyu tugmasi, buyruqlar). Natijasini build logidan ko'ring: `npx vercel inspect <deployment-url> --logs --token "$VERCEL_TOKEN"` — `[setup]` qatorlari.
5. Tekshirish: `https://<manzil>/api/health` → `{"ok":true,"db":"ok","dbKind":"neon","bot":"configured","owners":1}`.

Muhit o'zgaruvchisi o'zgartirilsa, u faqat **keyingi deploy**dan keyin kuchga kiradi — qayta deploy qiling.

Vercel tokeni Claude Code'ning `Xusayin-Detailing` bulut muhitida saqlangan (api.vercel.com uchun) va tarmoq proksisi orqali qo'shiladi: `VERCEL_TOKEN` o'rniga istalgan soxta qiymat bering (masalan `VERCEL_TOKEN=dummyproxyinjected0000000`), proksi uni haqiqiysiga almashtiradi. Tokenni hech qachon chatda so'ramang va faylga yozmang. `VERCEL_TELEMETRY_DISABLED=1` qo'ying.

`Xusayin-Detailing` muhitida `xusayin-detailing.vercel.app` va Wikimedia (`commons.wikimedia.org`, `upload.wikimedia.org`, `en.wikipedia.org` — mashina rasmlari uchun) ochiq; boshqa `*.vercel.app` manzillari tarmoq siyosati bilan yopiq. `/api/health` ni shu yerdan tekshirish mumkin. Production bazasiga sinov ma'lumotlarini yozmang — `npm test` faqat lokal server uchun.

- `vercel.json` da `"framework": "nextjs"` qat'iy belgilangan: CLI orqali yaratilgan loyihada preset «Other» bo'lib qoladi.
- `.vercelignore` — lokal fayllar (`.data`, skrinshotlar va h.k.) Vercel'ga yuklanmaydi.
- Baza: Neon resursi `xusayin-db` (Frankfurt, bepul tarif), Production'ga ulangan (2026-12-14). Qayta yaratish kerak bo'lsa: `npx vercel integration add neon --billing-plan free_v3 --meta region=fra1 --meta auth=false -e production --no-env-pull --token "$VERCEL_TOKEN"`. Bundan oldin jamoada Neon shartlari qabul qilingan bo'lishi kerak (`vercel integration accept-terms neon`) — buni faqat egasining roziligi bilan qiling.

### Muhit o'zgaruvchilari (Vercel → Project → Settings → Environment Variables, Production)

| Nomi | Majburiy | Izoh |
|---|---|---|
| `BOT_TOKEN` | ha | @BotFather bergan token. Foydalanuvchi o'zi kiritadi (chatda so'ralmaydi). |
| `OWNER_IDS` | ha | Studiya egasining Telegram ID raqami (bir nechta bo'lsa vergul bilan). Botda `/id` buyrug'i ID'ni ko'rsatadi. |
| `DATABASE_URL` | ha | Neon Postgres. Vercel Marketplace'dagi Neon integratsiyasi avtomatik qo'shadi (`POSTGRES_URL` ham ishlaydi). |
| `CRON_SECRET` | tavsiya | Tasodifiy satr. Vercel Cron `/api/cron/daily` ni shu kalit bilan chaqiradi. |
| `APP_URL` | yo'q | Odatda kerak emas (`VERCEL_PROJECT_PRODUCTION_URL` ishlatiladi). Maxsus domen bo'lsa beriladi. |
| `DEV_AUTH`, `TELEGRAM_DRY_RUN`, `PGLITE_DIR` | faqat lokal | Production'da **hech qachon** qo'ymang. |

Baza jadvallari birinchi so'rovda avtomatik yaratiladi (`lib/server/schema.js`, `SCHEMA_VERSION`), boshlang'ich xizmatlar va sozlamalar `lib/server/seed.ts` dan.

## Texnologiyalar

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind v4 · motion · SWR · Neon Postgres (`@neondatabase/serverless`), lokalda PGlite.

## Tuzilma

- `app/api/[...path]/route.ts` → `lib/server/api.ts` — barcha API yo'llari bitta jadvalda (`add(method, path, level, handler)`), daraja: `none | user | master | admin | owner`.
- `lib/server/` — `auth` (initData HMAC, rollar), `bookings` (yozuv, zakalat, ko'chirish, bekor qilish, admin amallari), `notify` (bot xabarlari), `bot` (webhook, buyruqlar, taklif havolalari, `ensureBotSetup`), `cron` (kunlik eslatmalar), `stats`, `finance` (kirim-chiqim hisoboti), `broadcast`, `images` (rasmlar bazada, `/api/img/:id`; chek/hisobot rasmlari imzoli `?s=`).
- `lib/shared/` — server va klient uchun umumiy: turlar, vaqt (Toshkent, UTC+5), pul formati, telefon, jadval/slot hisoblash, bekor qilish qoidasi (`policy.ts`: `cancelInfo`, `depositActive`, `depositBounds`).
- `components/nav.tsx` — ekranlar steki (Telegram BackButton/MainButton bilan bog'langan), `Page`.
- `components/screens/client/*` — mijoz ekranlari; `components/screens/admin/*` — admin panel (lazy).
- `components/screens/index.tsx` — ekranlar ro'yxati. Deep link: `?open=admin|admin-booking&id=|booking&id=|pay&id=|review&id=|bookings|book` yoki `startapp` parametri (`booking-12`).

## Muhim qoidalar

- Barcha foydalanuvchi matnlari **o'zbekcha (lotin)**. Apostrof — oddiy ASCII `'`, qo'sh tirnoq ichida: `"Yo'q"`. Tipografik ‘ ’ ishlatmang.
- Zakalat faqat `depositActive(settings)` bo'lsa so'raladi (yoqilgan **va** karta raqami kiritilgan). Zakalat o'chirilsa, to'lov kutayotgan yozuvlar `pending` ga o'tadi (`releaseUnpaidHolds`).
- Karta rekvizitlarini faqat `owner` o'zgartiradi (server tomonida tekshiriladi).
- **Kirim-chiqim** (`lib/server/finance.ts`, `components/screens/admin/Finance.tsx`, API `/admin/finance*`) — faqat `owner`. Kirim avtomatik: `done` yozuvlarning `total`i (`start_at` kuni bo'yicha, Statistika bilan bir xil asos) + ushlab qolingan zakalat (`deposit_status = 'kept'`, `status <> 'done'`); qo'lda — `fin_entries` (chiqim va boshqa kirim, bo'limlari `fin_categories`). Ishlatilgan bo'lim o'chirilmaydi, arxivlanadi. Jadvallar `SCHEMA_VERSION = 4` da qo'shilgan; standart bo'limlar `seedFinance` (meta `fin_seeded`) bilan bir marta yoziladi. Grafik ranglari: kirim `#00a888`, chiqim `#e76624` (to'q fonda CVD tekshiruvidan o'tgan).
- Mijoz uchun vaqt cheklovlari (`minLeadMin`, `horizonDays`) xodimlarga qo'llanmaydi (`checkSlot(..., { staff: true })`).
- `refresh()` (lib/client/api.ts) ma'lumotni tozalamasdan qayta yuklaydi — tozalash butun navigatsiyani qayta boshlab yuboradi.
- Grafik ranglari `ACCENTS[..].chart` (to'q fonda tekshirilgan) → `--chart-1`.
- **Mashina turlari faqat ikkita: `sedan`, `crossover`** (`CAR_CLASS_KEYS`). Kiruvchi turlar `normalizeClass()` (`lib/shared/cars.ts`) orqali: eski `suv`/`minivan` → `crossover`, noma'lumi rad etiladi. `mergeSettings` `carClasses` ni doim `DEFAULT_SETTINGS` dagi qiymatga keltiradi (nom/izohni tahrirlash oynasi yo'q; bazada eski 4 turli nusxa qolgan bo'lishi mumkin). `SCHEMA_VERSION = 5` eski yozuv, mashina va narxlarni ko'chirgan.
- **Mashina rasmlari** — `public/cars/<slug>.webp` (480×240, fonsiz, hammasi oldi **chapga** qaragan, pastga tekislangan). `lib/shared/carPhotoIndex.ts` (model → fayl, `CLASS_PHOTO`: noma'lum model uchun tur rasmi) va `lib/shared/carPhotoCredits.ts` (muallif/litsenziya) **avtomatik yaratiladi** — qo'lda tahrirlamang: manba `scripts/car-photos/photos.json`, generator `scripts/car-photos/build.py` (Python + `rembg`, `scipy`, `pillow`; Wikimedia Commons'dan `thumb.php` orqali yuklaydi — Commons API tez-tez 429 beradi, sekin so'rang). Klientda `CarPhoto` (`components/ui/car.tsx`) → `carPhotoSrc(model, class)`; rasm yuklanmasa siluet. Model qidiruvi `findModel` (lotin/kirill sinonimlari `ALIASES`). Yangi model: `MODELS` (+kerak bo'lsa `ALIASES`) ga qo'shing, `photos.json` ga yozuv (fayl, muallif, litsenziya, `source`, `flip`, `matting`), `build.py` ni ishga tushiring va mashina chapga qaraganini ko'zdan kechiring. Fotolar CC BY/BY-SA: **«Rasmlar manbalari» ekrani (`photo-credits`, Profil pastida) majburiy** — olib tashlamang, yangi rasmning muallifini ham yozing.

## Lokal ishga tushirish va sinov

```bash
npm install
npm run build
BOT_TOKEN=123456:TEST_fake_token_for_local_only TELEGRAM_DRY_RUN=1 OWNER_IDS=1 DEV_AUTH=1 \
  CRON_SECRET=testcron PGLITE_DIR=/tmp/xd-test-db npx next start -p 3100
```

- Brauzerda: `http://localhost:3100/?dev=1` (egasi), `?dev=1001` (mijoz). `DEV_AUTH=1` faqat lokal uchun.
- API oqimi sinovi (toza baza bilan): `npm test` (`tests/api-flow.mjs`).
- `TELEGRAM_DRY_RUN=1` — bot xabarlari yuborilmaydi, server logiga yoziladi.

## Git

Ishlar `claude/sleepy-darwin-l609xm` branchida. Foydalanuvchi qo'llanmasi: `QOLLANMA.md`.
