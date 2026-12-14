# Xusayin Detailing — Telegram Mini App

Detailing studiyasi uchun onlayn yozilish ilovasi (Telegram Mini App): narxlar mashina turiga qarab, zakalat (kartaga o'tkazma + chek), admin panel, bot xabarnomalari, eslatmalar, statistika, portfolio va sharhlar.

## Loyiha nomi va deploy

- **Vercel loyiha nomi:** `xusayin-detailing`
- **Production manzil:** https://xusayin-detailing.vercel.app (agar Vercel boshqa manzil bersa — `vercel inspect` dagi production alias'ni yozing)
- **Deploy buyrug'i** (har doim aynan shu, loyiha papkasida):

  ```bash
  npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"
  ```

### Deploy tartibi

1. `npm run typecheck` va `npm run build` xatosiz o'tishi kerak.
2. Kerakli muhit o'zgaruvchilari Vercel'da (Production) borligini tekshiring: `npx vercel env ls --token "$VERCEL_TOKEN"`.
3. Deploy: `npx vercel deploy --prod --yes --token "$VERCEL_TOKEN"`.
4. Build oxirida `scripts/setup.mjs` avtomatik ishlaydi: bazani tekshiradi va botni sozlaydi (webhook, «Yozilish» menyu tugmasi, buyruqlar). Natijasini build logidan ko'ring: `npx vercel inspect <deployment-url> --logs --token "$VERCEL_TOKEN"` — `[setup]` qatorlari.
5. Tekshirish: `https://<manzil>/api/health` → `{"ok":true,"db":"ok","dbKind":"neon","bot":"configured","owners":1}`.

Muhit o'zgaruvchisi o'zgartirilsa, u faqat **keyingi deploy**dan keyin kuchga kiradi — qayta deploy qiling.

Bu sessiya muhitida Vercel tokeni tarmoq proksisi orqali qo'shiladi: `VERCEL_TOKEN` o'rniga istalgan soxta qiymat berish mumkin, proksi uni haqiqiysiga almashtiradi. Tokenni hech qachon chatda so'ramang va faylga yozmang.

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
- `lib/server/` — `auth` (initData HMAC, rollar), `bookings` (yozuv, zakalat, ko'chirish, bekor qilish, admin amallari), `notify` (bot xabarlari), `bot` (webhook, buyruqlar, taklif havolalari, `ensureBotSetup`), `cron` (kunlik eslatmalar), `stats`, `broadcast`, `images` (rasmlar bazada, `/api/img/:id`; chek/hisobot rasmlari imzoli `?s=`).
- `lib/shared/` — server va klient uchun umumiy: turlar, vaqt (Toshkent, UTC+5), pul formati, telefon, jadval/slot hisoblash, bekor qilish qoidasi (`policy.ts`: `cancelInfo`, `depositActive`, `depositBounds`).
- `components/nav.tsx` — ekranlar steki (Telegram BackButton/MainButton bilan bog'langan), `Page`.
- `components/screens/client/*` — mijoz ekranlari; `components/screens/admin/*` — admin panel (lazy).
- `components/screens/index.tsx` — ekranlar ro'yxati. Deep link: `?open=admin|admin-booking&id=|booking&id=|pay&id=|review&id=|bookings|book` yoki `startapp` parametri (`booking-12`).

## Muhim qoidalar

- Barcha foydalanuvchi matnlari **o'zbekcha (lotin)**. Apostrof — oddiy ASCII `'`, qo'sh tirnoq ichida: `"Yo'q"`. Tipografik ‘ ’ ishlatmang.
- Zakalat faqat `depositActive(settings)` bo'lsa so'raladi (yoqilgan **va** karta raqami kiritilgan). Zakalat o'chirilsa, to'lov kutayotgan yozuvlar `pending` ga o'tadi (`releaseUnpaidHolds`).
- Karta rekvizitlarini faqat `owner` o'zgartiradi (server tomonida tekshiriladi).
- Mijoz uchun vaqt cheklovlari (`minLeadMin`, `horizonDays`) xodimlarga qo'llanmaydi (`checkSlot(..., { staff: true })`).
- `refresh()` (lib/client/api.ts) ma'lumotni tozalamasdan qayta yuklaydi — tozalash butun navigatsiyani qayta boshlab yuboradi.
- Grafik ranglari `ACCENTS[..].chart` (to'q fonda tekshirilgan) → `--chart-1`.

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
