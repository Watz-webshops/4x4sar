import { doublePrecision, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  /** comma separated: adventurer,hero */
  roles: text('roles').notNull(),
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
});

export const heroProfiles = pgTable('hero_profiles', {
  userId: text('user_id').primaryKey(),
  radiusKm: integer('radius_km'), // null = unlimited
  availability: text('availability').notNull().default('ONLINE'),
  experience: text('experience').notNull().default('REGELMATIG'),
  equipment: text('equipment').notNull().default(''), // comma separated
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
  description: text('description'),
  urgency: text('urgency'),
  assignedHeroId: text('assigned_hero_id'),
  assignedAt: timestamp('assigned_at'),
  etaMinutes: integer('eta_minutes'),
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
});
