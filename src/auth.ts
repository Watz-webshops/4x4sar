import NextAuth from 'next-auth';
import { getLocale } from 'next-intl/server';
import { translatorFor } from './i18n/server';
import Google from 'next-auth/providers/google';
import Apple from 'next-auth/providers/apple';
import type { Provider } from 'next-auth/providers';
import { DrizzleAdapter } from './lib/auth-adapter';
import { audit } from './lib/audit';

const g = globalThis as unknown as { __magicLinks?: Map<string, string> };
/** Dev only: last magic link per e-mail, shown on /login/check when DEV_SHOW_MAGIC_LINK=true. */
export const magicLinks = (g.__magicLinks ??= new Map());

/** Never in production, even when the flag is set. */
export const devShowLinks = () => process.env.DEV_SHOW_MAGIC_LINK === 'true' && process.env.NODE_ENV !== 'production';

/** Mail text in the language of the request (cookie / Accept-Language); falls back to Dutch outside a request. */
async function mailText(key: 'subject' | 'body' | 'button') {
  let locale = 'nl';
  try { locale = await getLocale(); } catch { /* outside a request */ }
  return (await translatorFor(locale))(`mail.${key}`);
}

const providers: Provider[] = [
  {
    id: 'email',
    type: 'email',
    name: 'E-mail',
    from: process.env.EMAIL_FROM ?? 'Recovery Heroes <onboarding@resend.dev>',
    maxAge: 15 * 60,
    options: {},
    async sendVerificationRequest({ identifier, url }) {
      magicLinks.set(identifier.toLowerCase(), url);
      if (process.env.RESEND_API_KEY) {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            from: process.env.EMAIL_FROM ?? 'Recovery Heroes <onboarding@resend.dev>',
            to: identifier,
            subject: await mailText('subject'),
            html: `<p>${await mailText('body')}</p><p><a href="${url}">${await mailText('button')}</a></p>`,
          }),
        });
        if (!res.ok) throw new Error(`E-mail versturen mislukt: ${res.status}`);
      } else {
        console.log(`[mail] magic link voor ${identifier}: ${url}`);
      }
    },
  },
];
// OAuth providers are only active when their credentials are configured.
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google({ allowDangerousEmailAccountLinking: true }));
}
if (process.env.AUTH_APPLE_ID && process.env.AUTH_APPLE_SECRET) {
  providers.push(Apple({ allowDangerousEmailAccountLinking: true }));
}

export const oauthProviders = {
  google: !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
  apple: !!(process.env.AUTH_APPLE_ID && process.env.AUTH_APPLE_SECRET),
};

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(),
  providers,
  session: { strategy: 'jwt' },
  secret: process.env.AUTH_SECRET ?? (process.env.NODE_ENV !== 'production' ? 'dev-only-secret-change-me' : undefined),
  trustHost: true,
  pages: { signIn: '/', verifyRequest: '/login/check' },
  events: {
    async signIn({ user }) { await audit('LOGIN', { actorId: user.id }); },
  },
  callbacks: {
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
