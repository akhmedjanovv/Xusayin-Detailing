// HTTP yordamchilari: xatolar va JSON javoblar

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = 'error') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const bad = (msg: string, code = 'bad_request') => new HttpError(400, msg, code);
export const forbidden = (msg = "Bu amal uchun ruxsat yo'q") => new HttpError(403, msg, 'forbidden');
export const notFound = (msg = 'Topilmadi') => new HttpError(404, msg, 'not_found');
export const conflict = (msg: string, code = 'conflict') => new HttpError(409, msg, code);

export function json(data: unknown, init: ResponseInit = {}): Response {
  return Response.json(data, {
    ...init,
    headers: { 'Cache-Control': 'no-store', ...(init.headers || {}) },
  });
}

export async function readJson<T = Record<string, unknown>>(req: Request): Promise<T> {
  try {
    const t = await req.text();
    return (t ? JSON.parse(t) : {}) as T;
  } catch {
    throw bad("So'rov noto'g'ri formatda");
  }
}

export function str(v: unknown, max = 500): string {
  if (v === null || v === undefined) return '';
  return String(v).trim().slice(0, max);
}

export function int(v: unknown, def = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : def;
}

export function bool(v: unknown): boolean {
  return v === true || v === 'true' || v === 1 || v === '1';
}

export function esc(s: string): string {
  return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
