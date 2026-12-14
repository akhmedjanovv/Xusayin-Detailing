// Telegram Mini App foydalanuvchisini tekshirish (initData imzosi)
import crypto from 'node:crypto';
import type { Role } from '../shared/types';
import { botToken, hasBot } from './telegram';
import { HttpError, forbidden } from './http';
import { one, q } from './db';

export interface TgUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
  allows_write_to_pm?: boolean;
}

export interface Auth {
  user: TgUser;
  role: Role;
  startParam?: string;
}

const MAX_AGE_SEC = 48 * 3600;

export function validateInitData(raw: string, token: string, maxAgeSec = MAX_AGE_SEC): { user: TgUser; startParam?: string } {
  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash) throw new HttpError(401, 'Imzo topilmadi', 'unauthorized');
  const pairs: string[] = [];
  params.forEach((v, k) => {
    if (k !== 'hash') pairs.push(`${k}=${v}`);
  });
  pairs.sort();
  const secret = crypto.createHmac('sha256', 'WebAppData').update(token).digest();
  const calc = crypto.createHmac('sha256', secret).update(pairs.join('\n')).digest('hex');
  if (calc.length !== hash.length || !crypto.timingSafeEqual(Buffer.from(calc), Buffer.from(hash))) {
    throw new HttpError(401, "Imzo noto'g'ri", 'unauthorized');
  }
  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Date.now() / 1000 - authDate > maxAgeSec) {
    throw new HttpError(401, 'Sessiya eskirgan. Ilovani qayta oching.', 'expired');
  }
  const userRaw = params.get('user');
  if (!userRaw) throw new HttpError(401, 'Foydalanuvchi topilmadi', 'unauthorized');
  const user = JSON.parse(userRaw) as TgUser;
  return { user, startParam: params.get('start_param') || undefined };
}

export function ownerIds(): number[] {
  return (process.env.OWNER_IDS || process.env.ADMIN_IDS || '')
    .split(/[\s,;]+/)
    .map((x) => Number(x.trim()))
    .filter((x) => Number.isFinite(x) && x > 0);
}

export function isOwner(id: number) {
  return ownerIds().includes(id);
}

/** So'rovdan foydalanuvchini aniqlash (Authorization: tma <initData>) */
export async function authenticate(req: Request): Promise<Auth> {
  const header = req.headers.get('authorization') || '';
  const [scheme, ...rest] = header.split(' ');
  const value = rest.join(' ');
  let user: TgUser;
  let startParam: string | undefined;
  if (scheme === 'tma' && value) {
    if (!hasBot()) throw new HttpError(503, 'Bot hali ulanmagan (BOT_TOKEN sozlanmagan)', 'bot_not_configured');
    ({ user, startParam } = validateInitData(value, botToken()));
  } else if (scheme === 'dev' && process.env.DEV_AUTH === '1') {
    const id = Number(value) || 1;
    user = { id, first_name: id === 1 ? 'Egasi' : `Mijoz ${id}`, username: `user${id}` };
  } else {
    throw new HttpError(401, 'Ilovani Telegram orqali oching', 'unauthorized');
  }
  if (!user?.id) throw new HttpError(401, 'Foydalanuvchi topilmadi', 'unauthorized');
  const row = await one<{ role: Role }>(`SELECT role FROM users WHERE id = $1`, [user.id]);
  if (!row) await upsertUser(user);
  let role: Role = row?.role || 'client';
  if (isOwner(user.id)) role = 'owner';
  return { user, role, startParam };
}

export async function upsertUser(u: TgUser) {
  await q(
    `INSERT INTO users (id, first_name, last_name, username, photo_url, language_code, can_message)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO UPDATE SET
       first_name = EXCLUDED.first_name,
       last_name = EXCLUDED.last_name,
       username = EXCLUDED.username,
       photo_url = CASE WHEN EXCLUDED.photo_url <> '' THEN EXCLUDED.photo_url ELSE users.photo_url END,
       language_code = EXCLUDED.language_code,
       can_message = users.can_message OR EXCLUDED.can_message,
       last_seen_at = now()`,
    [
      u.id,
      (u.first_name || '').slice(0, 100),
      (u.last_name || '').slice(0, 100),
      (u.username || '').slice(0, 100),
      (u.photo_url || '').slice(0, 500),
      (u.language_code || '').slice(0, 10),
      !!u.allows_write_to_pm,
    ],
  );
}

const RANK: Record<Role, number> = { client: 0, master: 1, admin: 2, owner: 3 };

export function requireRole(auth: Auth, min: Role) {
  if (RANK[auth.role] < RANK[min]) throw forbidden();
}

export function isStaff(role: Role) {
  return RANK[role] >= RANK.master;
}

export function displayName(u: { first_name?: string; last_name?: string; firstName?: string; lastName?: string }) {
  return [u.first_name ?? u.firstName, u.last_name ?? u.lastName].filter(Boolean).join(' ').trim();
}
