// Telegram Bot API bilan ishlash
import crypto from 'node:crypto';

export function botToken(): string {
  return (process.env.BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

export function hasBot(): boolean {
  return /^\d+:[A-Za-z0-9_-]{20,}$/.test(botToken());
}

export function botId(): number {
  return Number(botToken().split(':')[0]) || 0;
}

function dryRun(): boolean {
  return process.env.TELEGRAM_DRY_RUN === '1';
}

export class TgError extends Error {
  code: number;
  retryAfter?: number;
  constructor(code: number, description: string, retryAfter?: number) {
    super(description);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

type TgResp<T> = { ok: boolean; result: T; error_code?: number; description?: string; parameters?: { retry_after?: number } };

let dryCounter = 1000;

export async function tg<T = unknown>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  const token = botToken();
  if (!token) throw new TgError(0, 'BOT_TOKEN sozlanmagan');
  if (dryRun()) {
    console.log(`[tg:dry] ${method}`, JSON.stringify(params).slice(0, 400));
    return dryResult(method) as T;
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as TgResp<T>;
  if (!data.ok) throw new TgError(data.error_code || res.status, data.description || 'Telegram xatosi', data.parameters?.retry_after);
  return data.result;
}

/** Fayl (rasm) bilan yuborish: fields ichida Blob bo'lishi mumkin */
export async function tgMultipart<T = unknown>(method: string, fields: Record<string, string | Blob>): Promise<T> {
  const token = botToken();
  if (!token) throw new TgError(0, 'BOT_TOKEN sozlanmagan');
  if (dryRun()) {
    console.log(`[tg:dry] ${method} (multipart)`, Object.keys(fields).join(','));
    return dryResult(method) as T;
  }
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === 'string') form.append(k, v);
    else form.append(k, v, `${k}.jpg`);
  }
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }))) as TgResp<T>;
  if (!data.ok) throw new TgError(data.error_code || res.status, data.description || 'Telegram xatosi', data.parameters?.retry_after);
  return data.result;
}

function dryResult(method: string): unknown {
  const id = ++dryCounter;
  const photo = [{ file_id: `dry_${id}`, file_unique_id: `u${id}`, width: 800, height: 600 }];
  switch (method) {
    case 'getMe':
      return { id: botId(), is_bot: true, first_name: 'Test', username: 'test_detailing_bot' };
    case 'sendPhoto':
      return { message_id: id, photo };
    case 'sendMediaGroup':
      return [{ message_id: id, photo }];
    case 'sendMessage':
    case 'editMessageText':
    case 'editMessageCaption':
      return { message_id: id };
    case 'getFile':
      return { file_id: 'x', file_path: 'photos/x.jpg' };
    default:
      return true;
  }
}

export async function downloadFile(fileId: string): Promise<Response> {
  const f = await tg<{ file_path?: string }>('getFile', { file_id: fileId });
  if (!f.file_path) throw new TgError(404, 'Fayl topilmadi');
  return fetch(`https://api.telegram.org/file/bot${botToken()}/${f.file_path}`, { signal: AbortSignal.timeout(20_000) });
}

/** Webhook uchun maxfiy kalit (tokendan hosil qilinadi) */
export function webhookSecret(): string {
  return crypto.createHash('sha256').update(`webhook:${botToken()}`).digest('hex').slice(0, 48);
}

/** Server ichidagi imzolar uchun kalit */
export function appSecret(): Buffer {
  const base = botToken() || process.env.CRON_SECRET || 'local-dev-secret';
  return crypto.createHash('sha256').update(`app:${base}`).digest();
}

export function sign(value: string): string {
  return crypto.createHmac('sha256', appSecret()).update(value).digest('base64url').slice(0, 22);
}

export function verifySig(value: string, sig: string | null): boolean {
  if (!sig) return false;
  const expected = sign(value);
  return expected.length === sig.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

export interface InlineButton {
  text: string;
  callback_data?: string;
  url?: string;
  web_app?: { url: string };
}

export function appUrl(): string {
  const explicit = process.env.APP_URL?.replace(/\/$/, '');
  if (explicit) return explicit;
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (prod) return `https://${prod}`;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return 'http://localhost:3000';
}

export function webAppButton(text: string, query = ''): InlineButton {
  return { text, web_app: { url: `${appUrl()}/${query ? `?${query}` : ''}` } };
}
