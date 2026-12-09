import { randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import type { Adapter, AdapterUser } from 'next-auth/adapters';
import { getDb, schema } from './db';

const { users, accounts, verificationTokens } = schema;

function toAdapterUser(u: typeof users.$inferSelect): AdapterUser {
  return { id: u.id, email: u.email, emailVerified: u.emailVerified, name: u.name, image: null };
}

/** Minimal Auth.js adapter on top of our own users table (JWT sessions, no sessions table). */
export function DrizzleAdapter(): Adapter {
  return {
    async createUser(data) {
      const db = await getDb();
      const [u] = await db.insert(users).values({
        id: randomUUID(),
        name: data.name || data.email.split('@')[0],
        email: data.email.toLowerCase(),
        emailVerified: data.emailVerified ?? null,
      }).returning();
      return toAdapterUser(u);
    },
    async getUser(id) {
      const db = await getDb();
      const [u] = await db.select().from(users).where(eq(users.id, id));
      return u ? toAdapterUser(u) : null;
    },
    async getUserByEmail(email) {
      const db = await getDb();
      const [u] = await db.select().from(users).where(sql`lower(${users.email}) = ${email.toLowerCase()}`);
      return u ? toAdapterUser(u) : null;
    },
    async getUserByAccount({ provider, providerAccountId }) {
      const db = await getDb();
      const [a] = await db.select().from(accounts)
        .where(and(eq(accounts.provider, provider), eq(accounts.providerAccountId, providerAccountId)));
      if (!a) return null;
      const [u] = await db.select().from(users).where(eq(users.id, a.userId));
      return u ? toAdapterUser(u) : null;
    },
    async updateUser(data) {
      const db = await getDb();
      const set: Partial<typeof users.$inferInsert> = {};
      if (data.name) set.name = data.name;
      if (data.email) set.email = data.email.toLowerCase();
      if (data.emailVerified !== undefined) set.emailVerified = data.emailVerified;
      const [u] = Object.keys(set).length
        ? await db.update(users).set(set).where(eq(users.id, data.id!)).returning()
        : await db.select().from(users).where(eq(users.id, data.id!));
      return toAdapterUser(u);
    },
    async linkAccount(account) {
      const db = await getDb();
      await db.insert(accounts).values({
        provider: account.provider, providerAccountId: account.providerAccountId,
        userId: account.userId, type: account.type,
      }).onConflictDoNothing();
      return account;
    },
    async createVerificationToken(vt) {
      const db = await getDb();
      await db.insert(verificationTokens).values(vt);
      return vt;
    },
    async useVerificationToken({ identifier, token }) {
      const db = await getDb();
      const [vt] = await db.delete(verificationTokens)
        .where(and(eq(verificationTokens.identifier, identifier), eq(verificationTokens.token, token)))
        .returning();
      return vt ?? null;
    },
  };
}
