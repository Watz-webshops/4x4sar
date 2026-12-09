/**
 * Twilio REST adapter for SMS (phone verification) and WhatsApp (last-resort notification).
 * Active only when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and the sender are set.
 * Reports success only on an HTTP 2xx answer from Twilio; never pretends a message was sent.
 */
export type TwilioResult = { ok: true; sid: string } | { ok: false; reason: string };

export const smsConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_SMS_FROM);
export const whatsappConfigured = () => !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM);

/** E.164 only: "+" and 8 to 15 digits. Returns null for anything else (no guessing of country codes). */
export function normalizePhone(raw: string | null | undefined): string | null {
  const p = (raw ?? '').replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
}

async function send(from: string, to: string, body: string, prefix = ''): Promise<TwilioResult> {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ From: `${prefix}${from}`, To: `${prefix}${to}`, Body: body }),
    });
    const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
    if (!res.ok) return { ok: false, reason: `Twilio ${res.status}${json.message ? `: ${json.message}` : ''}`.slice(0, 200) };
    return { ok: true, sid: json.sid ?? '' };
  } catch (e) {
    return { ok: false, reason: (e as Error).message };
  }
}

export async function sendSms(to: string, body: string): Promise<TwilioResult> {
  if (!smsConfigured()) return { ok: false, reason: 'not configured' };
  const n = normalizePhone(to);
  if (!n) return { ok: false, reason: 'invalid number (use +countrycode)' };
  return send(process.env.TWILIO_SMS_FROM!, n, body);
}

export async function sendWhatsAppMessage(to: string, body: string): Promise<TwilioResult> {
  if (!whatsappConfigured()) return { ok: false, reason: 'not configured' };
  const n = normalizePhone(to);
  if (!n) return { ok: false, reason: 'invalid number (use +countrycode)' };
  return send(process.env.TWILIO_WHATSAPP_FROM!, n, body, 'whatsapp:');
}
