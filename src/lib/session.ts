import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { eq } from 'drizzle-orm';
import { auth } from '@/auth';
import { getDb, schema } from './db';
import { decryptPII } from './crypto';

export type View = 'adventurer' | 'hero';
export interface Session {
  user: typeof schema.users.$inferSelect;
  roles: string[];
  view: View;
}

export const demoEnabled = () => process.env.DEMO_MODE === 'true' ||
  (process.env.DEMO_MODE !== 'false' && process.env.NODE_ENV !== 'production');

/** Real Auth.js session first; the demo cookie is only honoured when demo mode is on. */
export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  let uid: string | undefined;
  try {
    uid = (await auth())?.user?.id;
  } catch {
    uid = undefined;
  }
  if (!uid && demoEnabled()) uid = jar.get('uid')?.value;
  if (!uid) return null;
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, uid));
  if (!user || user.deletedAt || user.blockedAt) return null;
  user.phone = decryptPII(user.phone);
  const roles = user.roles.split(',').filter(Boolean);
  const wanted = jar.get('view')?.value as View | undefined;
  const view: View = wanted && roles.includes(wanted) ? wanted : ((roles[0] as View) ?? 'adventurer');
  return { user, roles, view };
}

/** For pages: pages render in parallel with their layout, so they must not assume the layout's redirect happened. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect('/');
  return s;
}
