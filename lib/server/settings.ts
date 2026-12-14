import type { Settings } from '../shared/types';
import { DEFAULT_SETTINGS, mergeSettings } from '../shared/defaults';
import { one, q } from './db';

let cache: { at: number; value: Settings } | null = null;

export async function getSettings(fresh = false): Promise<Settings> {
  if (!fresh && cache && Date.now() - cache.at < 5_000) return cache.value;
  const row = await one<{ data: unknown }>(`SELECT data FROM settings WHERE id = 1`);
  const value = mergeSettings(row?.data ?? {}, DEFAULT_SETTINGS);
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(next: Settings): Promise<Settings> {
  const merged = mergeSettings(next, DEFAULT_SETTINGS);
  await q(
    `INSERT INTO settings (id, data, updated_at) VALUES (1, $1::jsonb, now())
     ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = now()`,
    [JSON.stringify(merged)],
  );
  cache = { at: Date.now(), value: merged };
  return merged;
}
