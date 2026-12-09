import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const PREFIX = 'enc:v1:';

function key(): Buffer {
  const k = process.env.PII_KEY;
  if (k) {
    const buf = /^[0-9a-f]{64}$/i.test(k) ? Buffer.from(k, 'hex') : Buffer.from(k, 'base64');
    if (buf.length !== 32) throw new Error('PII_KEY moet 32 bytes zijn (64 hex-tekens)');
    return buf;
  }
  if (process.env.NODE_ENV === 'production') throw new Error('PII_KEY ontbreekt (verplicht in productie)');
  // Development only: derive a stable key so local data stays readable between restarts.
  return createHash('sha256').update(`dev-pii:${process.env.AUTH_SECRET ?? 'dev'}`).digest();
}

/** AES-256-GCM, random IV per value. Output: enc:v1:<iv>:<tag>:<ciphertext> (base64). */
export function encryptPII(plain: string | null | undefined): string | null {
  if (plain === null || plain === undefined || plain === '') return null;
  if (plain.startsWith(PREFIX)) return plain;
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `${PREFIX}${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${ct.toString('base64')}`;
}

/** Values without the prefix are legacy plain text and are returned unchanged. */
export function decryptPII(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  if (!value.startsWith(PREFIX)) return value;
  const [iv, tag, ct] = value.slice(PREFIX.length).split(':');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8');
}

export const isEncrypted = (v: string | null | undefined) => !!v && v.startsWith(PREFIX);
