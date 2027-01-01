import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, schema } from '@/lib/db';
import { photoMime } from '@/lib/photo';

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  // Photos are public (shown on /incident/{id}); names are random UUIDs.
  const { name } = await params;
  if (!/^[a-zA-Z0-9-]+\.jpg$/.test(name)) return new NextResponse('Ongeldig', { status: 400 });
  const headers = { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' };
  const db = await getDb();
  const [row] = await db.select().from(schema.photoBlobs).where(eq(schema.photoBlobs.file, name));
  if (row) return new NextResponse(new Uint8Array(row.data), { headers: { ...headers, 'Content-Type': photoMime(row.data) } });
  try {
    // Photos uploaded before photos moved into the database.
    return new NextResponse(await readFile(path.join('.data/uploads', name)), { headers });
  } catch {
    return new NextResponse('Niet gevonden', { status: 404 });
  }
}
