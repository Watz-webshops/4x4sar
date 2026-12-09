import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { normalizePhone, sendSms, sendWhatsAppMessage } from './twilio';

describe('normalizePhone', () => {
  it('accepts E.164 with separators', () => expect(normalizePhone('+32 470 11 22 33')).toBe('+32470112233'));
  it('rejects numbers without country code', () => {
    expect(normalizePhone('0470112233')).toBeNull();
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });
});

describe('twilio adapter', () => {
  const env = { ...process.env };
  beforeEach(() => {
    process.env.TWILIO_ACCOUNT_SID = 'ACtest';
    process.env.TWILIO_AUTH_TOKEN = 'tok';
    process.env.TWILIO_SMS_FROM = '+3290000000';
    process.env.TWILIO_WHATSAPP_FROM = '+14155238886';
  });
  afterEach(() => { process.env = { ...env }; vi.restoreAllMocks(); });

  it('does nothing when not configured', async () => {
    delete process.env.TWILIO_SMS_FROM;
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await sendSms('+32470112233', 'x')).toEqual({ ok: false, reason: 'not configured' });
    expect(f).not.toHaveBeenCalled();
  });
  it('reports success only on a 2xx answer', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ sid: 'SM1' }), { status: 201 }));
    expect(await sendSms('+32470112233', 'x')).toEqual({ ok: true, sid: 'SM1' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ message: 'bad' }), { status: 400 }));
    expect((await sendSms('+32470112233', 'x')).ok).toBe(false);
  });
  it('prefixes whatsapp numbers and refuses invalid numbers without calling Twilio', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 201 }));
    await sendWhatsAppMessage('+32470112233', 'hi');
    expect(String((f.mock.calls[0][1] as RequestInit).body)).toContain('whatsapp%3A%2B32470112233');
    f.mockClear();
    expect((await sendWhatsAppMessage('0470', 'hi')).ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });
});
