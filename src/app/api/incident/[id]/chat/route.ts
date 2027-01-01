import { NextResponse } from 'next/server';
import { chatAccess, cleanMessage, readChat, sendMessage } from '@/lib/chat';
import { stripPhotoMetadata } from '@/lib/photo';
import { consume } from '@/lib/ratelimit';
import { getSession } from '@/lib/session';
import { MAX_PHOTO_BYTES } from '@/lib/vehicle-photos';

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

/** ?seen=1 only when the chat is really in view, so "seen" means something. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if (!c) return forbidden();
  return NextResponse.json(await readChat(c.userId, id, c.access, new URL(req.url).searchParams.get('seen') === '1'));
}

/** Form data: id (made by the client), text and/or photo. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context(id);
  if (!c) return forbidden();
  const b = await req.formData().catch(() => null);
  const text = cleanMessage(b?.get('text'));
  const file = b?.get('photo');
  let photo: Buffer | null = null;
  if (file instanceof File && file.size > 0) {
    photo = file.size <= MAX_PHOTO_BYTES ? stripPhotoMetadata(Buffer.from(await file.arrayBuffer())) : null;
    if (!photo) return NextResponse.json({ error: 'photo' }, { status: 415 });
  }
  if (!text && !photo) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  if (!(await consume('chat', c.userId)).ok || (photo && !(await consume('photo', c.userId)).ok)) return NextResponse.json({ error: 'rate' }, { status: 429 });
  const mid = String(b?.get('id') ?? '');
  await sendMessage(c.userId, id, c.access, UUID.test(mid) ? mid : crypto.randomUUID(), text, photo);
  return NextResponse.json(await readChat(c.userId, id, c.access, true));
}
