import { NextResponse } from 'next/server';
import { chatAccess, cleanMessage, readMessages, sendMessage } from '@/lib/chat';
import { consume } from '@/lib/ratelimit';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function context(id: string) {
  const s = await getSession();
  if (!s) return null;
  const access = await chatAccess(s.user.id, id);
  return access && { userId: s.user.id, access };
}
// Same answer for "does not exist", "not yours" and "finished".
const forbidden = () => NextResponse.json({ error: 'forbidden' }, { status: 403 });

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if (!c) return forbidden();
  return NextResponse.json({ messages: await readMessages(c.userId, id, c.access) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if (!c) return forbidden();
  const b = await req.json().catch(() => null) as { id?: unknown; text?: unknown } | null;
  const text = cleanMessage(b?.text);
  if (!text) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (!(await consume('chat', c.userId)).ok) return NextResponse.json({ error: 'rate' }, { status: 429 });
  await sendMessage(c.userId, id, c.access, typeof b?.id === 'string' && UUID.test(b.id) ? b.id : crypto.randomUUID(), text);
  return NextResponse.json({ messages: await readMessages(c.userId, id, c.access) });
}
