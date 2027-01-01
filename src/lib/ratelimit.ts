import { randomUUID } from 'node:crypto';
import { headers } from 'next/headers';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { getDb, schema } from './db';

export const LIMITS = {
  register: { limit: 5, windowMs: 24 * 3600_000 }, // per IP, new e-mail addresses
  login: { limit: 20, windowMs: 3600_000 }, // per IP, existing accounts
  incident: { limit: 10, windowMs: 24 * 3600_000 }, // per user
  photo: { limit: 50, windowMs: 24 * 3600_000 }, // per user
  track: { limit: 30, windowMs: 60_000 }, // per user: one update every 10 s is typical
  chat: { limit: 30, windowMs: 60_000 }, // per user
  sms: { limit: 5, windowMs: 3600_000 }, // per user: SMS costs money
  heroLocation: { limit: 120, windowMs: 3600_000 }, // per user: one position update per 30 s is plenty
} as const;
export type LimitName = keyof typeof LIMITS;

/** Pure decision: `count` events happened in the window and `oldest` is the oldest of them. */
export function decide(count: number, limit: number, oldest: Date | null, now: Date, windowMs: number, add = 1) {
  if (count + add <= limit) return { ok: true as const, remaining: limit - count - add };
  const retryAfterSec = oldest ? Math.max(1, Math.ceil((oldest.getTime() + windowMs - now.getTime()) / 1000)) : Math.ceil(windowMs / 1000);
  return { ok: false as const, retryAfterSec };
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get('x-forwarded-for')?.split(',')[0].trim() || h.get('x-real-ip') || 'unknown';
}

/** Check and record `add` events for a key. Returns ok=false (and records nothing) when the limit would be exceeded. */
export async function consume(name: LimitName, subject: string, add = 1) {
  const { limit, windowMs } = LIMITS[name];
  const key = `${name}:${subject}`;
  const now = new Date();
  const since = new Date(now.getTime() - windowMs);
  const db = await getDb();
  const [row] = await db.select({ n: sql<number>`count(*)::int`, oldest: sql<Date | null>`min(${schema.rateEvents.createdAt})` })
    .from(schema.rateEvents).where(and(eq(schema.rateEvents.key, key), gte(schema.rateEvents.createdAt, since)));
  const oldest = row.oldest ? new Date(row.oldest) : null;
  const d = decide(row.n ?? 0, limit, oldest, now, windowMs, add);
  if (d.ok) {
    await db.insert(schema.rateEvents).values(Array.from({ length: add }, () => ({ id: randomUUID(), key })));
  }
  return d;
}

export async function purgeRateEvents(olderThanMs = 2 * 24 * 3600_000) {
  const db = await getDb();
  await db.delete(schema.rateEvents).where(lt(schema.rateEvents.createdAt, new Date(Date.now() - olderThanMs)));
}
