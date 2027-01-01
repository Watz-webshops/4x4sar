'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { and, eq, notInArray, sql } from 'drizzle-orm';
import { canCreateIncident } from '@/lib/active-limit';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { matchHeroes } from '@/lib/matching';
import { loadHeroCandidates } from '@/lib/candidates';
import { needsIncidentDisclaimer } from '@/lib/consent';
import { logEvent } from '@/lib/events';
import { processIncident } from '@/lib/escalate';
import { splitRounds } from '@/lib/escalation';
import { demoEnabled } from '@/lib/session';
import { consume, clientIp } from '@/lib/ratelimit';
import { audit } from '@/lib/audit';
import { acceptFor, acceptSupportFor, clearTracks, declineFor, declineSupportFor, leaveSupportFor, moveTo, requestSupportFor, withdrawFor } from '@/lib/incident-flow';

const { incidents, incidentPhotos, photoBlobs, heroResponses, heroProfiles, users, vehicles } = schema;

export async function createIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  if (needsIncidentDisclaimer(s.user)) {
    if (formData.get('disclaimer') !== 'on') throw new Error('Je moet de disclaimer accepteren');
    const dbc = await getDb();
    await dbc.update(users).set({ incidentDisclaimerAcceptedAt: new Date() }).where(eq(users.id, s.user.id));
  }
  const lat = Number(formData.get('lat'));
  const lng = Number(formData.get('lng'));
  const photos = formData.getAll('photo').filter((f): f is File => f instanceof File && f.size > 0).slice(0, 5);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new Error('Locatie ontbreekt');
  if (photos.length < 1) throw new Error('Minstens 1 foto is verplicht');
  const meetLat = formData.get('meetLat') ? Number(formData.get('meetLat')) : null;
  const meetLng = formData.get('meetLng') ? Number(formData.get('meetLng')) : null;
  const hasMeeting = meetLat !== null && meetLng !== null && Number.isFinite(meetLat) && Number.isFinite(meetLng);
  {
    const dbx = await getDb();
    const [{ n }] = await dbx.select({ n: sql<number>`count(*)::int` }).from(incidents)
      .where(and(eq(incidents.ownerId, s.user.id), notInArray(incidents.status, ['RESOLVED', 'CLOSED'])));
    if (!canCreateIncident(n)) redirect('/app/help?error=active');
  }
  // Rate limits: 10 incidents and 50 photos per day per user.
  const rlIncident = await consume('incident', s.user.id);
  const rlPhoto = rlIncident.ok ? await consume('photo', s.user.id, photos.length) : rlIncident;
  if (!rlIncident.ok || !rlPhoto.ok) {
    await audit('RATE_LIMITED', { actorId: s.user.id, detail: !rlIncident.ok ? 'incident' : 'photo', ip: await clientIp() });
    redirect(`/app/help?error=rate`);
  }

  const db = await getDb();
  const id = randomUUID();
  await db.insert(incidents).values({
    id,
    ownerId: s.user.id,
    vehicleId: (formData.get('vehicleId') as string) || null,
    vehicleLat: lat,
    vehicleLng: lng,
    meetingLat: hasMeeting ? meetLat : null,
    meetingLng: hasMeeting ? meetLng : null,
    description: ((formData.get('description') as string) || '').slice(0, 500) || null,
    urgency: (formData.get('urgency') as string) || null,
  });
  await logEvent(id, 'INCIDENT_CREATED');
  await audit('INCIDENT_CREATED', { actorId: s.user.id, targetType: 'INCIDENT', targetId: id, ip: await clientIp() });

  for (const f of photos.slice(0, 5)) {
    const file = `${randomUUID()}.jpg`;
    await db.insert(photoBlobs).values({ file, data: Buffer.from(await f.arrayBuffer()) });
    await db.insert(incidentPhotos).values({ id: randomUUID(), incidentId: id, file });
    await logEvent(id, 'PHOTO_ADDED');
  }

  // Matching
  await logEvent(id, 'MATCHING_STARTED');
  const heroes = await loadHeroCandidates([s.user.id]);
  let vehicleWeightKg: number | null = null;
  const vid = (formData.get('vehicleId') as string) || null;
  if (vid) {
    const [v] = await db.select().from(vehicles).where(eq(vehicles.id, vid));
    vehicleWeightKg = v?.weightKg ?? null;
  }
  const matches = matchHeroes(heroes, { lat, lng, vehicleWeightKg });
  // Queue every match; the escalation steps decide when each hero is actually notified.
  const [round1, round2] = splitRounds(matches);
  for (const [round, group] of [[1, round1], [2, round2]] as const) {
    for (const m of group) {
      await db.insert(heroResponses).values({
        id: randomUUID(), incidentId: id, heroId: m.heroId, status: 'QUEUED', round, score: m.score, distanceKm: m.distanceKm,
      });
    }
  }
  await db.update(incidents).set({ status: matches.length ? 'MATCHING' : 'OPEN' }).where(eq(incidents.id, id));
  const [created] = await db.select().from(incidents).where(eq(incidents.id, id));
  await processIncident(created); // step 1 (T+0): notify the first round right away
  redirect(`/app/incident/${id}`);
}

export async function acceptIncident(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const result = await acceptFor(s.user.id, String(formData.get('incidentId')), Number(formData.get('eta')) || null);
  // "Accept and share" carries the consent to the next page, which starts sharing; a plain accept never does.
  redirect(result === 'ACCEPTED' && formData.get('share') === '1' ? '/app/hero?share=1' : '/app/hero');
}

export async function declineIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  await declineFor(s.user.id, String(formData.get('incidentId')));
  redirect('/app/hero');
}

const NEXT: Record<string, { to: string; event: string }> = {
  ASSIGNED: { to: 'EN_ROUTE', event: 'HERO_EN_ROUTE' },
  EN_ROUTE: { to: 'ARRIVED', event: 'HERO_ARRIVED' },
  ARRIVED: { to: 'RECOVERING', event: 'RECOVERY_STARTED' },
  RECOVERING: { to: 'RESOLVED', event: 'RECOVERY_COMPLETED' },
};

export async function advanceIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(eq(incidents.id, incidentId));
  if (!inc || inc.assignedHeroId !== s.user.id) redirect('/app');
  const step = NEXT[inc.status];
  // From ARRIVED the only thing left is "done": one tap, RECOVERING is implied.
  if (inc.status === 'ARRIVED' && formData.get('step') === 'start') await moveTo(incidentId, ['ARRIVED'], 'RECOVERING');
  else if (inc.status === 'ARRIVED') await moveTo(incidentId, ['ARRIVED'], 'RESOLVED');
  else if (step) await moveTo(incidentId, [inc.status], step.to as 'EN_ROUTE' | 'ARRIVED' | 'RECOVERING' | 'RESOLVED');
  redirect('/app/hero');
}

export async function withdrawIncident(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  await withdrawFor(s.user.id, String(formData.get('incidentId')), String(formData.get('reason') ?? 'OTHER'));
  redirect('/app/hero');
}

export async function requestSupport(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const r = await requestSupportFor(s.user.id, String(formData.get('incidentId')), formData.get('need'));
  redirect(`/app/hero?support=${r.result}`);
}

export async function acceptSupport(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const r = await acceptSupportFor(s.user.id, incidentId, Number(formData.get('eta')) || null);
  // Same choice as for a normal call: only "accept and share" starts sharing the position.
  redirect(r === 'ACCEPTED' && formData.get('share') === '1' ? `/app/hero?helpShare=${encodeURIComponent(incidentId)}` : '/app/hero');
}

export async function declineSupport(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  await declineSupportFor(s.user.id, String(formData.get('incidentId')));
  redirect('/app/hero');
}

export async function leaveSupport(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  await leaveSupportFor(s.user.id, String(formData.get('incidentId')));
  redirect('/app/hero');
}

/** The adventurer can also close the loop ("I am helped") once the hero is on site. */
export async function confirmHelped(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(and(eq(incidents.id, incidentId), eq(incidents.ownerId, s.user.id)));
  if (inc) await moveTo(incidentId, ['ARRIVED', 'RECOVERING'], 'RESOLVED');
  redirect(`/app/incident/${incidentId}`);
}

export async function closeIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const db = await getDb();
  const done = await db.update(incidents).set({ status: 'CLOSED' })
    .where(and(eq(incidents.id, incidentId), eq(incidents.ownerId, s.user.id), eq(incidents.status, 'RESOLVED')))
    .returning({ id: incidents.id });
  if (done.length) { await logEvent(incidentId, 'INCIDENT_CLOSED'); await clearTracks(incidentId); }
  redirect(`/app/incident/${incidentId}`);
}

/** Demo/test helper: jump to the next escalation step instead of waiting 5 minutes. */
export async function demoFastForward(formData: FormData) {
  const s = await getSession();
  if (!s || !demoEnabled()) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  const db = await getDb();
  const [inc] = await db.select().from(incidents).where(and(eq(incidents.id, incidentId), eq(incidents.ownerId, s.user.id)));
  if (inc && ['OPEN', 'MATCHING'].includes(inc.status) && inc.escalationStep < 4) {
    const { ESCALATION_STEPS, escalationScale } = await import('@/lib/escalation');
    const next = ESCALATION_STEPS.find((x) => x.step === inc.escalationStep + 1)!;
    const target = new Date(Date.now() - next.atMinutes * escalationScale() * 60_000 - 1000);
    await db.update(incidents).set({ createdAt: target }).where(eq(incidents.id, incidentId));
    await processIncident({ ...inc, createdAt: target });
  }
  redirect(`/app/incident/${incidentId}`);
}
