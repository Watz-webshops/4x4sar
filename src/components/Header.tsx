import { getTranslations } from 'next-intl/server';
import type { Session } from '@/lib/session';
import { and, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/lib/db';
import AvatarButton from './AvatarButton';
import PushToggle from './PushToggle';
import { pushConfigured } from '@/lib/notify';

export default async function Header({ s }: { s: Session }) {
  const t = await getTranslations();
  const photos = await (await getDb()).select({ file: schema.vehiclePhotos.file }).from(schema.vehiclePhotos)
    .innerJoin(schema.vehicles, eq(schema.vehicles.id, schema.vehiclePhotos.vehicleId))
    .where(and(eq(schema.vehicles.userId, s.user.id), isNull(schema.vehicles.deletedAt)));
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b-4 border-trail-500 bg-slate-800 px-4 py-3 text-sm text-white">
      <nav className="flex items-center gap-3">
        <a href="/app" className="text-base font-extrabold">🛟 {t('common.appName')}</a>
        {s.user.isAdmin && <a href="/admin/reports" className="underline">{t('header.moderation')}</a>}
      </nav>
      <div className="flex items-center gap-2">
        {pushConfigured() && <PushToggle publicKey={process.env.VAPID_PUBLIC_KEY!} />}
        {s.roles.length > 1 ? (
          <a href={`/api/switch?to=${s.view === 'hero' ? 'adventurer' : 'hero'}`} className="flex min-h-11 items-center rounded-lg border border-slate-500 px-3">
            {t('header.switchTo', { role: t(`role.${s.view === 'hero' ? 'adventurer' : 'hero'}`) })}
          </a>
        ) : <span>{s.user.nickname ?? s.user.name}</span>}
        <AvatarButton file={s.user.avatarFile} name={s.user.nickname ?? s.user.name} vehiclePhotos={photos.map((x) => x.file)} />
      </div>
    </header>
  );
}
