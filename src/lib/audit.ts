import { randomUUID } from 'node:crypto';
import { getDb, schema } from './db';
import { log } from './log';

export type AuditAction =
  | 'LOGIN_REQUESTED' | 'LOGIN' | 'REGISTERED' | 'INCIDENT_CREATED' | 'HERO_ACCEPTED' | 'REPORT_SUBMITTED'
  | 'REPORT_MODERATED' | 'ACCOUNT_DELETED' | 'DATA_EXPORTED' | 'RATE_LIMITED' | 'USER_BLOCKED' | 'USER_UNBLOCKED' | 'PHOTO_REMOVED' | 'REVIEW_REMOVED' | 'TRACKING_STARTED' | 'TRACKING_STOPPED' | 'HERO_WITHDREW' | 'SUPPORT_REQUESTED' | 'HELPER_JOINED' | 'INCIDENT_CANCELLED';

/** Audit trail; never throws, so a logging problem cannot break the user flow. */
export async function audit(action: AuditAction, e: { actorId?: string | null; targetType?: string; targetId?: string; detail?: string; ip?: string } = {}) {
  try {
    const db = await getDb();
    await db.insert(schema.auditLog).values({
      id: randomUUID(), action, actorId: e.actorId ?? null, targetType: e.targetType ?? null,
      targetId: e.targetId ?? null, detail: e.detail?.slice(0, 300) ?? null, ip: e.ip ?? null,
    });
    log.info('audit', action, { actor: e.actorId, target: e.targetId });
  } catch (err) {
    log.error('audit', err, { action });
  }
}
