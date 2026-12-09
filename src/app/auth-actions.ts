'use server';
import { randomInt } from 'node:crypto';
import { sendSms, smsConfigured } from '@/lib/twilio';
import { cookies } from 'next/headers';
import { isLocale } from '@/i18n/config';
import { redirect } from 'next/navigation';
import { eq, sql } from 'drizzle-orm';
import { signIn } from '@/auth';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { revalidatePath } from 'next/cache';
import { encryptPII } from '@/lib/crypto';
import { audit } from '@/lib/audit';
import { clientIp, consume } from '@/lib/ratelimit';

export async function requestMagicLink(formData: FormData) {
  const email = String(formData.get('email') || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) redirect('/?error=email');
  // Existing accounts count as login (20/hour/IP), new addresses as registration (5/day/IP).
  const ip = await clientIp();
  const db = await getDb();
  const [known] = await db.select({ id: schema.users.id }).from(schema.users).where(sql`lower(${schema.users.email}) = ${email}`);
  const kind = known ? 'login' : 'register';
  const rl = await consume(kind, ip);
  if (!rl.ok) {
    await audit('RATE_LIMITED', { detail: kind, ip });
    redirect(`/?error=rate&retry=${Math.ceil(rl.retryAfterSec / 60)}`);
  }
  await audit('LOGIN_REQUESTED', { actorId: known?.id, detail: kind, ip });
  await signIn('email', { email, redirect: false, redirectTo: '/app' });
  redirect(`/login/check?email=${encodeURIComponent(email)}`);
}

export async function oauthLogin(formData: FormData) {
  await signIn(String(formData.get('provider')), { redirectTo: '/app' });
}

export async function completeRegistration(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  if (formData.get('disclaimer') !== 'on') redirect('/welcome?error=disclaimer');
  const roles = (['adventurer', 'hero'] as const).filter((r) => formData.get(`role_${r}`) === 'on');
  if (roles.length === 0) roles.push('adventurer');
  const db = await getDb();
  const { users, heroProfiles } = schema;
  await db.update(users).set({
    name: String(formData.get('name') || s.user.name).slice(0, 80),
    phone: encryptPII(String(formData.get('phone') || '').slice(0, 30)),
    language: ['nl', 'fr', 'en', 'de'].includes(String(formData.get('language'))) ? String(formData.get('language')) : 'nl',
    roles: roles.join(','),
    disclaimerAcceptedAt: new Date(),
  }).where(eq(users.id, s.user.id));
  if (roles.includes('hero')) {
    await db.insert(heroProfiles).values({ userId: s.user.id, homeLat: 50.8503, homeLng: 4.3517 }).onConflictDoNothing();
  }
  const lang = String(formData.get('language'));
  if (isLocale(lang)) (await cookies()).set('lang', lang, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  await audit('REGISTERED', { actorId: s.user.id, detail: roles.join(',') });
  revalidatePath('/app', 'layout');
  redirect(roles.includes('hero') ? '/app/profile?saved=1' : '/app');
}

/** Phone verification stub: the code is logged (and shown on the profile page when DEV_SHOW_MAGIC_LINK=true). */
export async function sendPhoneCode() {
  const s = await getSession();
  if (!s || !s.user.phone) redirect('/app/profile');
  if (!(await consume('sms', s.user.id)).ok) redirect('/app/profile?code=rate');
  const code = String(randomInt(100000, 1000000));
  const db = await getDb();
  await db.update(schema.users).set({ phoneCode: code }).where(eq(schema.users.id, s.user.id));
  if (smsConfigured()) {
    const r = await sendSms(s.user.phone, `Recovery Heroes: ${code}`);
    if (!r.ok) redirect('/app/profile?code=failed');
  } else {
    console.log(`[sms] code voor ${s.user.phone}: ${code}`);
  }
  redirect('/app/profile?code=sent');
}

export async function verifyPhoneCode(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const db = await getDb();
  if (s.user.phoneCode && String(formData.get('code')).trim() === s.user.phoneCode) {
    await db.update(schema.users).set({ phoneVerified: true, phoneCode: null }).where(eq(schema.users.id, s.user.id));
    redirect('/app/profile?saved=1');
  }
  redirect('/app/profile?code=wrong');
}
