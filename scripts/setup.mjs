// Vercel'da production build tugagach avtomatik ishlaydi:
// 1) ma'lumotlar bazasiga ulanishni tekshiradi,
// 2) Telegram botni sozlaydi (webhook, menyu tugmasi, buyruqlar).
// Xato bo'lsa ham build to'xtamaydi — natija build loglarida ko'rinadi.
import crypto from 'node:crypto';

const log = (...a) => console.log('[setup]', ...a);

async function main() {
  if (process.env.VERCEL_ENV !== 'production') {
    log("production emas — o'tkazib yuborildi");
    return;
  }
  const token = (process.env.BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const owners = (process.env.OWNER_IDS || process.env.ADMIN_IDS || '').trim();

  log(`manzil: https://${host}`);
  log(`OWNER_IDS: ${owners ? '✓ bor' : "✗ YO'Q"}`);

  // 1) Ma'lumotlar bazasi
  if (!dbUrl) {
    log("✗ DATABASE_URL yo'q — Neon bazasini ulang");
  } else {
    try {
      const { neon } = await import('@neondatabase/serverless');
      const sql = neon(dbUrl);
      const r = await sql.query('SELECT 1 AS ok');
      log(r?.[0]?.ok === 1 ? "✓ ma'lumotlar bazasi ulandi" : '? baza javobi kutilmagan');
    } catch (e) {
      log("✗ bazaga ulanib bo'lmadi:", e.message);
    }
  }

  // 2) Telegram bot
  if (!token) {
    log("✗ BOT_TOKEN yo'q — bot sozlanmadi (Vercel → Settings → Environment Variables)");
    return;
  }
  const api = async (method, params = {}) => {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(`${method}: ${data.description}`);
    return data.result;
  };
  try {
    const me = await api('getMe');
    log(`✓ bot: @${me.username}`);
    const url = `https://${host}`;
    const secret = crypto.createHash('sha256').update(`webhook:${token}`).digest('hex').slice(0, 48);
    await api('setWebhook', {
      url: `${url}/api/telegram/webhook`,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query', 'my_chat_member'],
      max_connections: 20,
    });
    log("✓ webhook o'rnatildi");
    await api('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Yozilish', web_app: { url } } });
    log('✓ menyu tugmasi «Yozilish» → ' + url);
    await api('setMyCommands', {
      commands: [
        { command: 'start', description: 'Ilovani ochish' },
        { command: 'yozuvlarim', description: 'Mening yozuvlarim' },
        { command: 'aloqa', description: 'Manzil va telefon' },
        { command: 'id', description: 'Telegram ID raqamim' },
      ],
    });
    log('✓ buyruqlar');
    const d = await api('getMyDescription').catch(() => ({ description: 'x' }));
    if (!d.description) {
      await api('setMyDescription', {
        description:
          "Avtomobilingizga premium parvarish: polirovka, keramika, salonni kimyoviy tozalash va himoya plyonkasi.\n\nNarxlarni ko'ring va qulay vaqtga onlayn yoziling 👇",
      });
      await api('setMyShortDescription', { short_description: 'Detailing studiya: narxlar va onlayn yozilish' });
      log('✓ bot tavsifi');
    }
  } catch (e) {
    log('✗ botni sozlashda xato:', e.message);
  }
}

main().catch((e) => log('xato:', e.message));
