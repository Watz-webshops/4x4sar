import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite';
import * as schema from './schema';
import { DDL } from './ddl';

type Db = PgliteDatabase<typeof schema>;
const g = globalThis as unknown as { __db?: Promise<Db> };

/**
 * DATABASE_URL set  -> real Postgres (Neon, local Postgres).
 * DATABASE_URL empty -> embedded Postgres (PGlite) in .data/pglite: zero config for local testing.
 * Both speak the same SQL; the schema is created idempotently on start.
 */
async function init(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import('pg');
    const { drizzle: drizzlePg } = await import('drizzle-orm/node-postgres');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    await pool.query(DDL);
    return drizzlePg(pool, { schema }) as unknown as Db;
  }
  const dir = process.env.PGLITE_DIR ?? '.data/pglite';
  mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  await client.exec(DDL);
  return drizzle(client, { schema });
}

export function getDb(): Promise<Db> {
  // A failed start (database briefly away) must not be remembered forever.
  return (g.__db ??= init().catch((e) => { g.__db = undefined; throw e; }));
}
export { schema };
