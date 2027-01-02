import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { getDb, schema } from './db';
import { decryptPII, encryptPII } from './crypto';
import { translatorFor } from '@/i18n/server';
import { recordInApp, sendPush } from './notify';
import { INACTIVE } from './status';
import { trackRole } from './tracking';

const { incidents, incidentHelpers, incidentMessages, incidentReads, users } = schema;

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

/** Messages of the current intervention, who else has seen them, and how many are new to me. `seen` marks them as read. */
export async function readChat(userId: string, incidentId: string, a: Access, seen = false) {
  const db = await getDb();
  const rows = (await db.select({
    id: incidentMessages.id, senderId: incidentMessages.senderId, body: incidentMessages.body, createdAt: incidentMessages.createdAt,
    photo: sql<boolean>`${incidentMessages.photo} is not null`, nickname: users.nickname, name: users.name, avatar: users.avatarFile,
  }).from(incidentMessages).innerJoin(users, eq(users.id, incidentMessages.senderId))
    .where(and(eq(incidentMessages.incidentId, incidentId), gte(incidentMessages.createdAt, a.since)))
    .orderBy(desc(incidentMessages.createdAt)).limit(SHOWN)).reverse();
  const reads = await db.select({ userId: incidentReads.userId, at: incidentReads.readAt, nickname: users.nickname, name: users.name })
    .from(incidentReads).innerJoin(users, eq(users.id, incidentReads.userId))
    .where(and(eq(incidentReads.incidentId, incidentId), inArray(incidentReads.userId, a.members)));
  const myRead = reads.find((r) => r.userId === userId)?.at.getTime() ?? 0;
  const unread = rows.filter((m) => m.senderId !== userId && m.createdAt.getTime() > myRead).length;
  const last = rows[rows.length - 1];
  if (seen && unread) {
    // The time of the newest message shown, not "now": one that arrives meanwhile stays unread.
    await db.insert(incidentReads).values({ incidentId, userId, readAt: last.createdAt })
      .onConflictDoUpdate({ target: [incidentReads.incidentId, incidentReads.userId], set: { readAt: last.createdAt } });
  }
  return {
    messages: rows.map((m) => ({ id: m.id, mine: m.senderId === userId, name: shortName(m), avatar: m.avatar, text: decryptPII(m.body) ?? '', photo: m.photo, at: m.createdAt.toISOString() })),
    seenBy: last ? reads.filter((r) => r.userId !== userId && r.at >= last.createdAt).map((r) => shortName(r)) : [],
    unread: seen ? 0 : unread,
  };
}

/** For the badge on the home screen. */
export async function unreadCount(userId: string, incidentId: string) {
  const a = await chatAccess(userId, incidentId);
  return a ? (await readChat(userId, incidentId, a)).unread : 0;
}

export async function chatPhoto(incidentId: string, messageId: string, a: Access): Promise<Buffer | null> {
  const db = await getDb();
  const [m] = await db.select({ photo: incidentMessages.photo }).from(incidentMessages)
    .where(and(eq(incidentMessages.id, messageId), eq(incidentMessages.incidentId, incidentId), gte(incidentMessages.createdAt, a.since)));
  return m?.photo ?? null;
}

/** Stores the message once (the client's id makes a retry harmless) and tells the others, without the text in the notification. */
export async function sendMessage(userId: string, incidentId: string, a: Access, id: string, text: string | null, photo: Buffer | null = null) {
  const db = await getDb();
  const stored = await db.insert(incidentMessages)
    .values({ id, incidentId, senderId: userId, body: encryptPII(text) ?? '', photo, createdAt: new Date() })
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
    await sendPush(p.id, incidentId, { title, body, url: p.id === a.ownerId ? `/app/incident/${incidentId}#chat` : '/app/hero#chat', tag: `chat-${incidentId}` });
  }
}

export async function purgeOldMessages(now = new Date()) {
  const db = await getDb();
  const old = db.select({ id: incidents.id }).from(incidents).where(inArray(incidents.status, [...INACTIVE]));
  await db.delete(incidentMessages).where(and(
    lt(incidentMessages.createdAt, new Date(now.getTime() - CHAT_RETENTION_DAYS * 86_400_000)), inArray(incidentMessages.incidentId, old)));
}
