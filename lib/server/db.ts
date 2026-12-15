// Ma'lumotlar bazasi qatlami.
// Ishlab chiqarishda: Neon Postgres (DATABASE_URL). Lokal sinovda: PGlite (fayl ichidagi Postgres).
import fs from 'node:fs';
import path from 'node:path';
import { SCHEMA, SCHEMA_VERSION } from './schema.js';
import { seedFinance, seedIfEmpty } from './seed';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;

export interface Querier {
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
}

interface Driver extends Querier {
  tx<T>(fn: (q: Querier) => Promise<T>): Promise<T>;
  kind: 'neon' | 'pglite';
}

function norm(row: Row): Row {
  for (const k in row) {
    const v = row[k];
    if (v instanceof Date) row[k] = v.toISOString();
    else if (typeof v === 'bigint') row[k] = Number(v);
  }
  return row;
}

export function databaseUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || undefined;
}

async function createNeon(url: string): Promise<Driver> {
  const { neon, Pool, neonConfig, types } = await import('@neondatabase/serverless');
  types.setTypeParser(20, (v: string) => Number(v)); // int8 -> number
  if (typeof WebSocket !== 'undefined') {
    neonConfig.webSocketConstructor = WebSocket as unknown as typeof neonConfig.webSocketConstructor;
  }
  const sql = neon(url);
  return {
    kind: 'neon',
    async query<T>(text: string, params: unknown[] = []) {
      const rows = (await sql.query(text, params)) as Row[];
      return rows.map(norm) as T[];
    },
    async tx<T>(fn: (q: Querier) => Promise<T>) {
      const pool = new Pool({ connectionString: url, max: 1 });
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const q: Querier = {
          async query<R>(t: string, p: unknown[] = []) {
            const r = await client.query(t, p as unknown[]);
            return (r.rows as Row[]).map(norm) as R[];
          },
        };
        const res = await fn(q);
        await client.query('COMMIT');
        return res;
      } catch (e) {
        try {
          await client.query('ROLLBACK');
        } catch {}
        throw e;
      } finally {
        client.release();
        await pool.end().catch(() => {});
      }
    },
  };
}

async function createPglite(): Promise<Driver> {
  const modName = '@electric-sql/pglite';
  const { PGlite } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ modName);
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), '.data', 'pglite');
  fs.mkdirSync(dir, { recursive: true });
  const db = new PGlite(dir, { parsers: { 20: (v: string) => Number(v) } });
  await db.waitReady;
  return {
    kind: 'pglite',
    async query<T>(text: string, params: unknown[] = []) {
      const r = await db.query(text, params);
      return (r.rows as Row[]).map(norm) as T[];
    },
    async tx<T>(fn: (q: Querier) => Promise<T>) {
      return db.transaction(async (t: { query: (a: string, b?: unknown[]) => Promise<{ rows: Row[] }> }) =>
        fn({
          async query<R>(tt: string, pp: unknown[] = []) {
            const r = await t.query(tt, pp);
            return r.rows.map(norm) as R[];
          },
        }),
      );
    },
  };
}

const g = globalThis as unknown as { __xdDriver?: Promise<Driver>; __xdReady?: Promise<void> };

function driver(): Promise<Driver> {
  if (!g.__xdDriver) {
    const url = databaseUrl();
    if (!url && process.env.VERCEL) {
      return Promise.reject(new DbNotConfigured());
    }
    g.__xdDriver = (url ? createNeon(url) : createPglite()).catch((e) => {
      g.__xdDriver = undefined;
      throw e;
    });
  }
  return g.__xdDriver;
}

export class DbNotConfigured extends Error {
  constructor() {
    super("Ma'lumotlar bazasi ulanmagan (DATABASE_URL yo'q)");
  }
}

async function migrate(d: Driver) {
  try {
    const r = await d.query<{ value: number }>(`SELECT value FROM meta WHERE key = 'schema_version'`);
    if (r[0] && Number(r[0].value) >= SCHEMA_VERSION) return;
  } catch {
    // jadval hali yo'q
  }
  await d.tx(async (q) => {
    await q.query('SELECT pg_advisory_xact_lock(424242)');
    for (const stmt of SCHEMA) await q.query(stmt);
    await q.query(
      `INSERT INTO meta (key, value) VALUES ('schema_version', $1::jsonb)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
      [JSON.stringify(SCHEMA_VERSION)],
    );
    await seedIfEmpty(q);
    await seedFinance(q);
  });
}

async function ready(): Promise<Driver> {
  const d = await driver();
  if (!g.__xdReady) {
    g.__xdReady = migrate(d).catch((e) => {
      g.__xdReady = undefined;
      throw e;
    });
  }
  await g.__xdReady;
  return d;
}

export async function q<T = Row>(text: string, params: unknown[] = []): Promise<T[]> {
  const d = await ready();
  return d.query<T>(text, params);
}

export async function one<T = Row>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await q<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (q: Querier) => Promise<T>): Promise<T> {
  const d = await ready();
  return d.tx(fn);
}

export async function dbKind(): Promise<string> {
  const d = await driver();
  return d.kind;
}

export async function getMeta<T = unknown>(key: string): Promise<T | null> {
  const r = await one<{ value: T }>(`SELECT value FROM meta WHERE key = $1`, [key]);
  return r ? r.value : null;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await q(
    `INSERT INTO meta (key, value) VALUES ($1, $2::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, JSON.stringify(value)],
  );
}
