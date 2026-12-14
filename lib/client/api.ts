'use client';
import useSWR, { type SWRConfiguration, mutate as globalMutate } from 'swr';
import { tg } from './tg';
import { compressImage } from './image';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

let devUser = '';

export function authHeader(): string {
  const init = tg()?.initData;
  if (init) return `tma ${init}`;
  if (typeof window !== 'undefined') {
    const p = new URLSearchParams(window.location.search).get('dev');
    if (p) sessionStorage.setItem('xd_dev', p);
    devUser = sessionStorage.getItem('xd_dev') || '';
  }
  return devUser ? `dev ${devUser}` : '';
}

type Opts = { method?: string; body?: unknown; raw?: Blob; query?: Record<string, string | number | undefined> };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  let url = `/api${path}`;
  if (opts.query) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(opts.query)) if (v !== undefined && v !== '') qs.set(k, String(v));
    const s = qs.toString();
    if (s) url += (url.includes('?') ? '&' : '?') + s;
  }
  const headers: Record<string, string> = { Authorization: authHeader() };
  let body: BodyInit | undefined;
  if (opts.raw) {
    body = opts.raw;
    headers['Content-Type'] = opts.raw.type || 'application/octet-stream';
  } else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(url, { method: opts.method || (body ? 'POST' : 'GET'), headers, body });
  } catch {
    throw new ApiError(0, "Internet aloqasi yo'q. Qayta urinib ko'ring.", 'network');
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const d = (data || {}) as { error?: string; code?: string };
    throw new ApiError(res.status, d.error || `Xatolik (${res.status})`, d.code);
  }
  return data as T;
}

export function useApi<T>(path: string | null, config?: SWRConfiguration<T>) {
  return useSWR<T>(path, (p: string) => api<T>(p), {
    revalidateOnFocus: true,
    shouldRetryOnError: false,
    keepPreviousData: true,
    ...config,
  });
}

/**
 * Mos keladigan so'rovlarni qayta yuklash. Eski ma'lumot yangisi kelguncha ekranda qoladi
 * (ma'lumotni tozalab yuborsak, ilova qaytadan yuklanib, ochiq sahifalar yopilib qolardi).
 */
export function refresh(prefix: string | string[]) {
  const list = Array.isArray(prefix) ? prefix : [prefix];
  return globalMutate((key) => typeof key === 'string' && list.some((p) => key.startsWith(p)));
}

export async function uploadImage<T = { id: string; url: string }>(path: string, file: File | Blob, query?: Opts['query'], maxSide = 1600): Promise<T> {
  const blob = await compressImage(file, maxSide);
  return api<T>(path, { method: 'POST', raw: blob, query });
}

export function errMsg(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Xatolik yuz berdi';
}
