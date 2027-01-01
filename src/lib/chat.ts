import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm';
import { getDb, schema } from './db';
import { decryptPII, encryptPII } from './crypto';
import { translatorFor } from '@/i18n/server';
import { recordInApp, sendPush } from './notify';
import { INACTIVE } from './status';
import { trackRole } from './tracking';

const { incidents, incidentHelpers, incidentMessages, users } = schema;

export const MAX_MESSAGE = 500;
/** Finished calls: messages are deleted after this many days. */
export const CHAT_RETENTION_DAYS = 30;
const SHOWN = 200;

export const cleanMessage = (v: unknown): string | null => (typeof v === 'string' ? v.trim().slice(0, MAX_MESSAGE) || null : null);

/**
 * The call when this user may chat on it: adventurer, assigned hero and accepted extra heroes, only while it runs.
 * `since` hides what was said with an earlier hero who withdrew.
 */
export async function chatAccess(userId: string, incidentId: string) {
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!inc || !inc.assignedHeroId || !inc.assignedAt) return null;
  const helpers = (await db.select({ id: incidentHelpers.heroId }).from(incidentHelpers)
    .where(and(eq(incidentHelpers.incidentId, incidentId), eq(incidentHelpers.status, 'ACCEPTED')))).map((h) => h.id);
  if (!trackRole(userId, inc, helpers)) return null;
  return { ownerId: inc.ownerId, since: inc.assignedAt, members: [inc.ownerId, inc.assignedHeroId, ...helpers] };
}
type Access = NonNullable<Awaited<ReturnType<typeof chatAccess>>>;

const shortName = (u?: { nickname: string | null; name: string }) => u?.nickname ?? u?.name.split(' ')[0] ?? '?';

export async function readMessages(userId: string, incidentId: string, a: Access) {
  const db = await getDb();
  const rows = await db.select({ m: incidentMessages, nickname: users.nickname, name: users.name }).from(incidentMessages)
    .innerJoin(users, eq(users.id, incidentMessages.senderId))
    .where(and(eq(incidentMessages.incidentId, incidentId), gte(incidentMessages.createdAt, a.since)))
    .orderBy(asc(incidentMessages.createdAt));
  return rows.slice(-SHOWN).map(({ m, ...u }) => ({
    id: m.id, mine: m.senderId === userId, name: shortName(u), text: decryptPII(m.body) ?? '', at: m.createdAt.toISOString(),
  }));
}

/** Stores the message once (the client's id makes a retry harmless) and tells the others, without the text in the notification. */
export async function sendMessage(userId: string, incidentId: string, a: Access, id: string, text: string) {
  const db = await getDb();
  const stored = await db.insert(incidentMessages)
    .values({ id, incidentId, senderId: userId, body: encryptPII(text)!, createdAt: new Date() })
    .onConflictDoNothing().returning({ id: incidentMessages.id });
  if (!stored.length) return;
  const people = await db.select({ id: users.id, nickname: users.nickname, name: users.name, language: users.language }).from(users)
    .where(inArray(users.id, a.members));
  const from = shortName(people.find((p) => p.id === userId));
  for (const p of people) {
    if (p.id === userId) continue;
    const t = await translatorFor(p.language);
    const title = t('chat.pushTitle', { name: from });
    const body = t('chat.pushBody');
    await recordInApp(p.id, incidentId, title, body);
    await sendPush(p.id, incidentId, { title, body, url: p.id === a.ownerId ? `/app/incident/${incidentId}` : '/app/hero', tag: `chat-${incidentId}` });
  }
}

export async function purgeOldMessages(now = new Date()) {
  const db = await getDb();
  const old = db.select({ id: incidents.id }).from(incidents).where(inArray(incidents.status, [...INACTIVE]));
  await db.delete(incidentMessages).where(and(
    lt(incidentMessages.createdAt, new Date(now.getTime() - CHAT_RETENTION_DAYS * 86_400_000)), inArray(incidentMessages.incidentId, old)));
}
