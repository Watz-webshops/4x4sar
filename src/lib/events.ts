import { randomUUID } from 'node:crypto';
import { getDb, schema } from './db';

export async function logEvent(incidentId: string, eventType: string) {
  const db = await getDb();
  await db.insert(schema.incidentEvents).values({ id: randomUUID(), incidentId, eventType });
}
