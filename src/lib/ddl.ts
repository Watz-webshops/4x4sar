export const DDL = `
CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY, name text NOT NULL, email text NOT NULL, roles text NOT NULL,
  language text NOT NULL DEFAULT 'nl', rating double precision NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS vehicles (
  id text PRIMARY KEY, user_id text NOT NULL, brand text NOT NULL, model text NOT NULL,
  year integer, weight_kg integer);
CREATE TABLE IF NOT EXISTS hero_profiles (
  user_id text PRIMARY KEY, radius_km integer, availability text NOT NULL DEFAULT 'ONLINE',
  experience text NOT NULL DEFAULT 'REGELMATIG', equipment text NOT NULL DEFAULT '',
  home_lat double precision NOT NULL, home_lng double precision NOT NULL,
  last_known_lat double precision, last_known_lng double precision);
CREATE TABLE IF NOT EXISTS incidents (
  id text PRIMARY KEY, owner_id text NOT NULL, vehicle_id text, status text NOT NULL DEFAULT 'OPEN',
  vehicle_lat double precision NOT NULL, vehicle_lng double precision NOT NULL,
  description text, urgency text, assigned_hero_id text, assigned_at timestamp, eta_minutes integer,
  created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS incident_photos (
  id text PRIMARY KEY, incident_id text NOT NULL, file text NOT NULL);
CREATE TABLE IF NOT EXISTS incident_events (
  id text PRIMARY KEY, incident_id text NOT NULL, event_type text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS hero_responses (
  id text PRIMARY KEY, incident_id text NOT NULL, hero_id text NOT NULL, status text NOT NULL,
  score double precision NOT NULL, distance_km double precision NOT NULL, eta integer);
CREATE TABLE IF NOT EXISTS reviews (
  id text PRIMARY KEY, incident_id text NOT NULL, reviewer_id text NOT NULL, target_id text NOT NULL,
  rating integer NOT NULL, comment text, created_at timestamp NOT NULL DEFAULT now(),
  UNIQUE (incident_id, reviewer_id));
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS show_in_leaderboard boolean NOT NULL DEFAULT true;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS plate text;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS deleted_at timestamp;
ALTER TABLE hero_profiles ADD COLUMN IF NOT EXISTS max_recovery_weight_kg integer;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS visibility_radius_m integer NOT NULL DEFAULT 500;
CREATE TABLE IF NOT EXISTS accounts (
  provider text NOT NULL, provider_account_id text NOT NULL, user_id text NOT NULL,
  type text NOT NULL, PRIMARY KEY (provider, provider_account_id));
CREATE TABLE IF NOT EXISTS verification_tokens (
  identifier text NOT NULL, token text NOT NULL, expires timestamp NOT NULL, PRIMARY KEY (identifier, token));
CREATE TABLE IF NOT EXISTS reports (
  id text PRIMARY KEY, reporter_id text NOT NULL, target_type text NOT NULL, target_id text NOT NULL,
  reason text NOT NULL, status text NOT NULL DEFAULT 'OPEN',
  created_at timestamp NOT NULL DEFAULT now(), resolved_at timestamp);
ALTER TABLE users ALTER COLUMN roles SET DEFAULT 'adventurer';
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified timestamp;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_code text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS disclaimer_accepted_at timestamp;
ALTER TABLE users ADD COLUMN IF NOT EXISTS incident_disclaimer_accepted_at timestamp;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users (lower(email));
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id text PRIMARY KEY, user_id text NOT NULL, endpoint text NOT NULL UNIQUE, p256dh text NOT NULL, auth text NOT NULL,
  device_name text, last_seen_at timestamp NOT NULL DEFAULT now(), created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY, user_id text NOT NULL, incident_id text, channel text NOT NULL, status text NOT NULL,
  title text NOT NULL, body text, detail text, created_at timestamp NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS photo_blobs (file text PRIMARY KEY, data bytea NOT NULL);
ALTER TABLE hero_responses ADD COLUMN IF NOT EXISTS round integer NOT NULL DEFAULT 1;
ALTER TABLE hero_responses ADD COLUMN IF NOT EXISTS notified_at timestamp;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS escalation_step integer NOT NULL DEFAULT 0;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS share_suggested_at timestamp;
CREATE TABLE IF NOT EXISTS rate_events (
  id text PRIMARY KEY, key text NOT NULL, created_at timestamp NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS rate_events_key_idx ON rate_events (key, created_at);
CREATE TABLE IF NOT EXISTS audit_log (
  id text PRIMARY KEY, actor_id text, action text NOT NULL, target_type text, target_id text,
  detail text, ip text, created_at timestamp NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log (created_at);
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamp;
ALTER TABLE users ADD COLUMN IF NOT EXISTS blocked_at timestamp;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS photo_file text;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS lez_allowed boolean NOT NULL DEFAULT false;
ALTER TABLE hero_profiles ADD COLUMN IF NOT EXISTS winch_capacity_kg integer;
ALTER TABLE hero_profiles ADD COLUMN IF NOT EXISTS last_known_at timestamp;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS meeting_lat double precision;
ALTER TABLE incidents ADD COLUMN IF NOT EXISTS meeting_lng double precision;
CREATE TABLE IF NOT EXISTS incident_tracks (
  incident_id text NOT NULL, role text NOT NULL, lat double precision NOT NULL, lng double precision NOT NULL,
  accuracy_m double precision, speed_kmh double precision, heading double precision,
  updated_at timestamp NOT NULL DEFAULT now(), PRIMARY KEY (incident_id, role));
CREATE TABLE IF NOT EXISTS incident_helpers (
  incident_id text NOT NULL, hero_id text NOT NULL, status text NOT NULL, need text NOT NULL,
  distance_km double precision NOT NULL, notified_at timestamp NOT NULL DEFAULT now(), accepted_at timestamp,
  PRIMARY KEY (incident_id, hero_id));
ALTER TABLE incident_helpers ADD COLUMN IF NOT EXISTS eta_minutes integer;
CREATE TABLE IF NOT EXISTS vehicle_photos (
  vehicle_id text NOT NULL, file text NOT NULL, created_at timestamp NOT NULL DEFAULT now(), PRIMARY KEY (vehicle_id, file));
INSERT INTO vehicle_photos (vehicle_id, file) SELECT id, photo_file FROM vehicles WHERE photo_file IS NOT NULL ON CONFLICT DO NOTHING;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS published_at timestamp DEFAULT now();
ALTER TABLE reviews ALTER COLUMN published_at DROP DEFAULT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS removed_at timestamp;
ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_incident_id_reviewer_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS reviews_pair_idx ON reviews (incident_id, reviewer_id, target_id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_file text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS share_phone boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS incident_messages (
  id text PRIMARY KEY, incident_id text NOT NULL, sender_id text NOT NULL, body text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now());
ALTER TABLE incident_messages ADD COLUMN IF NOT EXISTS photo bytea;
CREATE TABLE IF NOT EXISTS incident_reads (
  incident_id text NOT NULL, user_id text NOT NULL, read_at timestamp NOT NULL, PRIMARY KEY (incident_id, user_id));
CREATE INDEX IF NOT EXISTS incident_messages_incident_idx ON incident_messages (incident_id, created_at);
CREATE INDEX IF NOT EXISTS incidents_status_idx ON incidents (status);
CREATE INDEX IF NOT EXISTS incidents_owner_idx ON incidents (owner_id);
CREATE INDEX IF NOT EXISTS incidents_hero_idx ON incidents (assigned_hero_id);
CREATE INDEX IF NOT EXISTS hero_responses_incident_idx ON hero_responses (incident_id);
CREATE INDEX IF NOT EXISTS hero_responses_hero_idx ON hero_responses (hero_id, status);
CREATE INDEX IF NOT EXISTS incident_events_incident_idx ON incident_events (incident_id, created_at);
CREATE INDEX IF NOT EXISTS incident_photos_incident_idx ON incident_photos (incident_id);
CREATE INDEX IF NOT EXISTS notifications_user_idx ON notifications (user_id, created_at);
`;
