import { NextResponse } from 'next/server';
import { chatAccess, chatPhoto } from '@/lib/chat';
import { photoMime } from '@/lib/photo';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** A photo from the chat. Unlike the photos of the call itself, these are only for the people on the call. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; message: string }> }) {
  const { id, message } = await params;
  const s = await getSession();
  const access = s && await chatAccess(s.user.id, id);
  const data = access ? await chatPhoto(id, message, access) : null;
  if (!data) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(data), { headers: { 'Content-Type': photoMime(data), 'Cache-Control': 'private, max-age=600' } });
}
