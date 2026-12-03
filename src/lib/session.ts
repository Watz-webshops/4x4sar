import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';

export type View = 'adventurer' | 'hero';
export interface Session {
  user: typeof schema.users.$inferSelect;
  roles: string[];
  view: View;
}

export const demoEnabled = () => process.env.DEMO_MODE !== 'false' && process.env.NODE_ENV !== 'production'
  || process.env.DEMO_MODE === 'true';

export async function getSession(): Promise<Session | null> {
  const jar = await cookies();
  const uid = jar.get('uid')?.value;
  if (!uid) return null;
  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.id, uid));
  if (!user) return null;
  const roles = user.roles.split(',');
  const wanted = jar.get('view')?.value as View | undefined;
  const view: View = wanted && roles.includes(wanted) ? wanted : (roles[0] as View);
  return { user, roles, view };
}
