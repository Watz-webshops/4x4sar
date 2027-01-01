'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { and, eq, isNull, notInArray, sql } from 'drizzle-orm';
import { canCreateIncident } from '@/lib/active-limit';
import { getDb, schema } from '@/lib/db';
import { getSession } from '@/lib/session';
import { matchHeroes } from '@/lib/matching';
import { loadHeroCandidates } from '@/lib/candidates';
import { needsIncidentDisclaimer } from '@/lib/consent';
import { logEvent } from '@/lib/events';
import { processIncident, rematchOpenCalls, responseId } from '@/lib/escalate';
import { parseLatLng } from '@/lib/geo';
import { stripPhotoMetadata } from '@/lib/photo';
import { INACTIVE } from '@/lib/status';
import { MAX_PHOTO_BYTES } from '@/lib/vehicle-photos';
import { splitRounds } from '@/lib/escalation';
import { demoEnabled } from '@/lib/session';
import { consume, clientIp } from '@/lib/ratelimit';
import { audit } from '@/lib/audit';
import { acceptFor, acceptSupportFor, cancelFor, clearTracks, declineFor, declineSupportFor, isEngaged, leaveSupportFor, moveTo, requestSupportFor, withdrawFor } from '@/lib/incident-flow';

const { incidents, incidentPhotos, photoBlobs, heroResponses, heroProfiles, users, vehicles } = schema;

export type CreateError = 'disclaimer' | 'location' | 'photo' | 'active' | 'rate';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Returns an error code instead of throwing, so the form keeps the photos and the position. */
export async function createIncident(formData: FormData): Promise<{ error: CreateError }> {
  const s = await getSession();
  if (!s) redirect('/');
  // The form sends its own id: when the answer got lost on a bad connection, sending again finds the same call.
  const requested = String(formData.get('requestId') ?? '');
  const id = UUID.test(requested) ? requested : randomUUID();
  {
    const [earlier] = await (await getDb()).select({ ownerId: incidents.ownerId }).from(incidents).where(eq(incidents.id, id));
    if (earlier) redirect(earlier.ownerId === s.user.id ? `/app/incident/${id}` : '/app');
  }
  if (needsIncidentDisclaimer(s.user)) {
    if (formData.get('disclaimer') !== 'on') return { error: 'disclaimer' };
    const dbc = await getDb();
    await dbc.update(users).set({ incidentDisclaimerAcceptedAt: new Date() }).where(eq(users.id, s.user.id));
  }
  const at = parseLatLng(formData.get('lat'), formData.get('lng'));
  if (!at) return { error: 'location' };
  const { lat, lng } = at;
  const meeting = parseLatLng(formData.get('meetLat'), formData.get('meetLng'));
  const files = formData.getAll('photo').filter((f): f is File => f instanceof File && f.size > 0 && f.size <= MAX_PHOTO_BYTES).slice(0, 5);
  const photos = (await Promise.all(files.map(async (f) => stripPhotoMetadata(Buffer.from(await f.arrayBuffer()))))).filter((b): b is Buffer => !!b);
  if (photos.length < 1) return { error: 'photo' };
  {
    const dbx = await getDb();
    const [{ n }] = await dbx.select({ n: sql<number>`count(*)::int` }).from(incidents)
      .where(and(eq(incidents.ownerId, s.user.id), notInArray(incidents.status, [...INACTIVE])));
    if (!canCreateIncident(n)) return { error: 'active' };
  }
  // Rate limits: 10 incidents and 50 photos per day per user.
  const rlIncident = await consume('incident', s.user.id);
  const rlPhoto = rlIncident.ok ? await consume('photo', s.user.id, photos.length) : rlIncident;
  if (!rlIncident.ok || !rlPhoto.ok) {
    await audit('RATE_LIMITED', { actorId: s.user.id, detail: !rlIncident.ok ? 'incident' : 'photo', ip: await clientIp() });
    return { error: 'rate' };
  }

  const db = await getDb();
  // Only the adventurer's own vehicle can be attached.
  const [vehicle] = await db.select().from(vehicles)
    .where(and(eq(vehicles.id, String(formData.get('vehicleId') ?? '')), eq(vehicles.userId, s.user.id), isNull(vehicles.deletedAt)));
  const urgency = String(formData.get('urgency') ?? '');
  const inserted = await db.insert(incidents).values({
    id,
    ownerId: s.user.id,
    vehicleId: vehicle?.id ?? null,
    vehicleLat: lat,
    vehicleLng: lng,
    meetingLat: meeting?.lat ?? null,
    meetingLng: meeting?.lng ?? null,
    description: ((formData.get('description') as string) || '').slice(0, 500) || null,
    urgency: ['LAAG', 'NORMAAL', 'HOOG'].includes(urgency) ? urgency : null,
  }).onConflictDoNothing().returning({ id: incidents.id });
  if (!inserted.length) redirect(`/app/incident/${id}`); // the same form was sent twice at once
  await logEvent(id, 'INCIDENT_CREATED');
  await audit('INCIDENT_CREATED', { actorId: s.user.id, targetType: 'INCIDENT', targetId: id, ip: await clientIp() });

  for (const data of photos) {
    const file = `${randomUUID()}.jpg`;
    await db.insert(photoBlobs).values({ file, data });
    await db.insert(incidentPhotos).values({ id: randomUUID(), incidentId: id, file });
    await logEvent(id, 'PHOTO_ADDED');
  }

  // Matching
  await logEvent(id, 'MATCHING_STARTED');
  const heroes = await loadHeroCandidates([s.user.id]);
  const matches = matchHeroes(heroes, { lat, lng, vehicleWeightKg: vehicle?.weightKg ?? null });
  // Queue every match; the escalation steps decide when each hero is actually notified.
  const [round1, round2] = splitRounds(matches);
  for (const [round, group] of [[1, round1], [2, round2]] as const) {
    for (const m of group) {
      await db.insert(heroResponses).values({
        id: responseId(id, m.heroId), incidentId: id, heroId: m.heroId, status: 'QUEUED', round, score: m.score, distanceKm: m.distanceKm,
      }).onConflictDoNothing();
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
  if (result !== 'ACCEPTED') redirect(`/app/hero?result=${result}`);
  redirect(formData.get('share') === '1' ? '/app/hero?share=1' : '/app/hero');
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
  if (r !== 'ACCEPTED') redirect(`/app/hero?result=${r === 'BUSY' ? 'BUSY' : 'TAKEN'}`);
  redirect(formData.get('share') === '1' ? `/app/hero?helpShare=${encodeURIComponent(incidentId)}` : '/app/hero');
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
  if (inc) await moveTo(incidentId, ['ARRIVED', 'RECOVERING'], 'RESOLVED', true);
  redirect(`/app/incident/${incidentId}`);
}

export async function cancelIncident(formData: FormData) {
  const s = await getSession();
  if (!s) redirect('/');
  const incidentId = String(formData.get('incidentId'));
  await cancelFor(s.user.id, incidentId, formData.get('reason'));
  redirect(`/app/incident/${incidentId}`);
}

/** One tap on the dashboard instead of a trip to the profile form. */
export async function setAvailability(formData: FormData) {
  const s = await getSession();
  if (!s || !s.roles.includes('hero')) redirect('/');
  const online = formData.get('to') === 'ONLINE';
  const db = await getDb();
  await db.update(heroProfiles).set({ availability: online ? ((await isEngaged(s.user.id)) ? 'BUSY' : 'ONLINE') : 'OFFLINE' })
    .where(eq(heroProfiles.userId, s.user.id));
  if (online) await rematchOpenCalls(new Date(), true); // calls that are already waiting show up right away
  redirect('/app/hero');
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
