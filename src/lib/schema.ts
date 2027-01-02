import { boolean, customType, doublePrecision, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer; driverData: Uint8Array | Buffer }>({
  dataType: () => 'bytea',
  fromDriver: (v) => Buffer.from(v),
  toDriver: (v) => v,
});

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  /** comma separated: adventurer,hero */
  roles: text('roles').notNull().default('adventurer'),
  emailVerified: timestamp('email_verified'),
  phoneVerified: boolean('phone_verified').notNull().default(false),
  phoneCode: text('phone_code'),
  disclaimerAcceptedAt: timestamp('disclaimer_accepted_at'),
  incidentDisclaimerAcceptedAt: timestamp('incident_disclaimer_accepted_at'),
  isAdmin: boolean('is_admin').notNull().default(false),
  deletedAt: timestamp('deleted_at'),
  blockedAt: timestamp('blocked_at'),
  nickname: text('nickname'),
  phone: text('phone'),
  /** One of the user's own vehicle photos. */
  avatarFile: text('avatar_file'),
  /** Opt-in: the other side of a running call may see the number. */
  sharePhone: boolean('share_phone').notNull().default(false),
  showInLeaderboard: boolean('show_in_leaderboard').notNull().default(true),
  language: text('language').notNull().default('nl'),
  rating: doublePrecision('rating').notNull().default(0),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const vehicles = pgTable('vehicles', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  brand: text('brand').notNull(),
  model: text('model').notNull(),
  year: integer('year'),
  weightKg: integer('weight_kg'),
  /** Allowed in low-emission zones, as stated by the owner; not checked. */
  lezAllowed: boolean('lez_allowed').notNull().default(false),
  plate: text('plate'),
  photoFile: text('photo_file'),
  deletedAt: timestamp('deleted_at'),
});

export const heroProfiles = pgTable('hero_profiles', {
  userId: text('user_id').primaryKey(),
  radiusKm: integer('radius_km'), // null = unlimited
  availability: text('availability').notNull().default('ONLINE'),
  experience: text('experience').notNull().default('REGELMATIG'),
  equipment: text('equipment').notNull().default(''), // comma separated
  maxRecoveryWeightKg: integer('max_recovery_weight_kg'),
  winchCapacityKg: integer('winch_capacity_kg'),
  lastKnownAt: timestamp('last_known_at'),
  homeLat: doublePrecision('home_lat').notNull(),
  homeLng: doublePrecision('home_lng').notNull(),
  lastKnownLat: doublePrecision('last_known_lat'),
  lastKnownLng: doublePrecision('last_known_lng'),
});

export const incidents = pgTable('incidents', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id').notNull(),
  vehicleId: text('vehicle_id'),
  status: text('status').notNull().default('OPEN'),
  vehicleLat: doublePrecision('vehicle_lat').notNull(),
  vehicleLng: doublePrecision('vehicle_lng').notNull(),
  meetingLat: doublePrecision('meeting_lat'),
  meetingLng: doublePrecision('meeting_lng'),
  description: text('description'),
  urgency: text('urgency'),
  assignedHeroId: text('assigned_hero_id'),
  assignedAt: timestamp('assigned_at'),
  etaMinutes: integer('eta_minutes'),
  visibilityRadiusM: integer('visibility_radius_m').notNull().default(500),
  escalationStep: integer('escalation_step').notNull().default(0),
  shareSuggestedAt: timestamp('share_suggested_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const incidentPhotos = pgTable('incident_photos', {
  id: text('id').primaryKey(),
  incidentId: text('incident_id').notNull(),
  file: text('file').notNull(),
});

export const incidentEvents = pgTable('incident_events', {
  id: text('id').primaryKey(),
  incidentId: text('incident_id').notNull(),
  eventType: text('event_type').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const heroResponses = pgTable('hero_responses', {
  id: text('id').primaryKey(),
  incidentId: text('incident_id').notNull(),
  heroId: text('hero_id').notNull(),
  status: text('status').notNull(), // NOTIFIED | ACCEPTED | DECLINED
  score: doublePrecision('score').notNull(),
  distanceKm: doublePrecision('distance_km').notNull(),
  eta: integer('eta'),
  round: integer('round').notNull().default(1),
  notifiedAt: timestamp('notified_at'),
});

export const reviews = pgTable('reviews', {
  id: text('id').primaryKey(),
  incidentId: text('incident_id').notNull(),
  reviewerId: text('reviewer_id').notNull(),
  targetId: text('target_id').notNull(),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  /** Set when both sides wrote, or 14 days after the recovery; until then only the writer sees it. */
  publishedAt: timestamp('published_at'),
  removedAt: timestamp('removed_at'), // by a moderator
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const accounts = pgTable('accounts', {
  provider: text('provider').notNull(),
  providerAccountId: text('provider_account_id').notNull(),
  userId: text('user_id').notNull(),
  type: text('type').notNull(),
});

export const verificationTokens = pgTable('verification_tokens', {
  identifier: text('identifier').notNull(),
  token: text('token').notNull(),
  expires: timestamp('expires').notNull(),
});

export const reports = pgTable('reports', {
  id: text('id').primaryKey(),
  reporterId: text('reporter_id').notNull(),
  targetType: text('target_type').notNull(), // USER | INCIDENT | PHOTO
  targetId: text('target_id').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('OPEN'), // OPEN | IN_REVIEW | RESOLVED | DISMISSED
  createdAt: timestamp('created_at').notNull().defaultNow(),
  resolvedAt: timestamp('resolved_at'),
});

export const pushSubscriptions = pgTable('push_subscriptions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  endpoint: text('endpoint').notNull().unique(),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  deviceName: text('device_name'),
  lastSeenAt: timestamp('last_seen_at').notNull().defaultNow(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  incidentId: text('incident_id'),
  channel: text('channel').notNull(), // PUSH | EMAIL | WHATSAPP | INAPP
  status: text('status').notNull(), // SENT | FAILED | SKIPPED
  title: text('title').notNull(),
  body: text('body'),
  detail: text('detail'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const photoBlobs = pgTable('photo_blobs', {
  file: text('file').primaryKey(),
  data: bytea('data').notNull(),
});

/** Latest shared position per participant of an incident. Only the last point is kept, never a history. */
export const incidentTracks = pgTable('incident_tracks', {
  incidentId: text('incident_id').notNull(),
  role: text('role').notNull(), // 'owner' | 'hero'
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  accuracyM: doublePrecision('accuracy_m'),
  speedKmh: doublePrecision('speed_kmh'),
  heading: doublePrecision('heading'),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
}, (t) => ({ pk: primaryKey({ columns: [t.incidentId, t.role] }) }));

export const rateEvents = pgTable('rate_events', {
  id: text('id').primaryKey(),
  key: text('key').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

export const auditLog = pgTable('audit_log', {
  id: text('id').primaryKey(),
  actorId: text('actor_id'),
  action: text('action').notNull(),
  targetType: text('target_type'),
  targetId: text('target_id'),
  detail: text('detail'),
  ip: text('ip'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Extra heroes on an ongoing intervention (asked for by the lead hero once on site). */
export const incidentHelpers = pgTable('incident_helpers', {
  incidentId: text('incident_id').notNull(),
  heroId: text('hero_id').notNull(),
  status: text('status').notNull(), // NOTIFIED | ACCEPTED | DECLINED | LEFT
  need: text('need').notNull(), // WINCH | EQUIPMENT | HANDS | OTHER
  distanceKm: doublePrecision('distance_km').notNull(),
  notifiedAt: timestamp('notified_at').notNull().defaultNow(),
  acceptedAt: timestamp('accepted_at'),
  etaMinutes: integer('eta_minutes'),
}, (t) => [primaryKey({ columns: [t.incidentId, t.heroId] })]);

/** Up to five photos per vehicle; vehicles.photo_file keeps the first one for older code. */
export const vehiclePhotos = pgTable('vehicle_photos', {
  vehicleId: text('vehicle_id').notNull(),
  file: text('file').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.vehicleId, t.file] })]);

/** Chat between the people on a running call. The text is stored encrypted and deleted after a while (see chat.ts). */
export const incidentMessages = pgTable('incident_messages', {
  id: text('id').primaryKey(),
  incidentId: text('incident_id').notNull(),
  senderId: text('sender_id').notNull(),
  body: text('body').notNull(), // empty for a photo without text
  photo: bytea('photo'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
});

/** Until when somebody has seen the chat of a call; drives the unread counter and the "seen by" line. */
export const incidentReads = pgTable('incident_reads', {
  incidentId: text('incident_id').notNull(),
  userId: text('user_id').notNull(),
  readAt: timestamp('read_at').notNull(),
}, (t) => [primaryKey({ columns: [t.incidentId, t.userId] })]);
