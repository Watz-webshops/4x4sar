import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  // Photos are public (shown on /incident/{id}); names are random UUIDs.
  const { name } = await params;
  if (!/^[a-zA-Z0-9-]+\.jpg$/.test(name)) return new NextResponse('Ongeldig', { status: 400 });
  try {
    const buf = await readFile(path.join('.data/uploads', name));
    return new NextResponse(buf, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=3600' } });
  } catch {
    return new NextResponse('Niet gevonden', { status: 404 });
  }
}
