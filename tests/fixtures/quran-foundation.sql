-- Niche of Truth · Neon PostgreSQL foundation (v0.1)
-- Run on a new Neon development branch; production migration needs review.
-- This is schema only: configure a separate secure authentication implementation and API.
BEGIN;

CREATE TYPE staff_role AS ENUM ('SUPER_ADMIN','ADMIN','STOCKIST','EVENT_VOLUNTEER');
CREATE TYPE method_kind AS ENUM ('STOCKIST','STREET_DAWA');
CREATE TYPE request_state AS ENUM ('SUBMITTED','AWAITING_COLLECTION','ASSIGNED','CONTACTED','DELIVERED','COLLECTED','CANCELLED','NO_STOCK');
CREATE TYPE event_state AS ENUM ('PLANNED','ACTIVE','CLOSED','CANCELLED');
CREATE TYPE movement_kind AS ENUM ('ISSUE','TRANSFER_IN','TRANSFER_OUT','RESERVE','RELEASE','HANDOVER','ADJUST');

CREATE TABLE staff_users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 auth_subject text UNIQUE NOT NULL, -- subject from verified identity provider, never client-supplied
 display_name text NOT NULL,
 email text NOT NULL UNIQUE,
 role staff_role NOT NULL,
 active boolean NOT NULL DEFAULT false,
 district_scope text[], -- null: statewide when role policy permits
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE stockists (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL,
 district text NOT NULL,
 locality text NOT NULL,
 address text,
 latitude numeric(10,7),
 longitude numeric(10,7),
 contact_name text NOT NULL,
 contact_phone text NOT NULL,
 active boolean NOT NULL DEFAULT true,
 on_hand integer NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
 reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0 AND reserved <= on_hand),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE staff_sites (
 staff_id uuid NOT NULL REFERENCES staff_users(id),
 stockist_id uuid NOT NULL REFERENCES stockists(id),
 PRIMARY KEY (staff_id,stockist_id)
);
CREATE TABLE recipients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 full_name text NOT NULL,
 gender text,
 district text NOT NULL,
 area text NOT NULL,
 phone text NOT NULL,
 normalized_phone text,
 verified_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
-- Phone alone is NOT a unique recipient key: household members may share numbers.
CREATE TABLE street_dawa_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton = true),
 public_enabled boolean NOT NULL DEFAULT false,
 changed_by uuid REFERENCES staff_users(id),
 changed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO street_dawa_settings(singleton,public_enabled) VALUES (true,false);
CREATE TABLE street_dawa_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL,
 district text NOT NULL,
 location text NOT NULL,
 event_date date NOT NULL,
 status event_state NOT NULL DEFAULT 'PLANNED',
 public_visible boolean NOT NULL DEFAULT false,
 opening_stock integer NOT NULL DEFAULT 0 CHECK (opening_stock>=0),
 on_hand integer NOT NULL DEFAULT 0 CHECK (on_hand>=0),
 created_by uuid REFERENCES staff_users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_dawa_lookup ON street_dawa_events(district,event_date,status);
CREATE TABLE event_staff (
 staff_id uuid NOT NULL REFERENCES staff_users(id),
 event_id uuid NOT NULL REFERENCES street_dawa_events(id),
 PRIMARY KEY(staff_id,event_id)
);
CREATE TABLE quran_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 public_reference text NOT NULL UNIQUE DEFAULT ('NQT-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))),
 recipient_id uuid NOT NULL REFERENCES recipients(id),
 requester_name text NOT NULL,
 requester_phone text NOT NULL,
 for_friend boolean NOT NULL DEFAULT false,
 consent_recorded_at timestamptz NOT NULL,
 method method_kind NOT NULL,
 status request_state NOT NULL DEFAULT 'SUBMITTED',
 stockist_id uuid REFERENCES stockists(id),
 event_id uuid REFERENCES street_dawa_events(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 completed_at timestamptz,
 CHECK ((method='STREET_DAWA' AND event_id IS NOT NULL AND stockist_id IS NULL)
     OR (method='STOCKIST' AND event_id IS NULL))
);
CREATE INDEX idx_request_status ON quran_requests(status,created_at);
CREATE INDEX idx_request_recipient ON quran_requests(recipient_id);
CREATE TABLE handovers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 request_id uuid NOT NULL UNIQUE REFERENCES quran_requests(id),
 recipient_id uuid NOT NULL REFERENCES recipients(id),
 method method_kind NOT NULL,
 confirmed_by uuid NOT NULL REFERENCES staff_users(id),
 confirmed_at timestamptz NOT NULL DEFAULT now(),
 notes text
);
-- Single confirmed handover per canonical recipient across BOTH routes.
-- Identity-resolution / recipient-merge policy remains a production prerequisite.
CREATE UNIQUE INDEX idx_one_handover_per_recipient ON handovers(recipient_id);
CREATE TABLE inventory_movements (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 stockist_id uuid REFERENCES stockists(id),
 event_id uuid REFERENCES street_dawa_events(id),
 request_id uuid REFERENCES quran_requests(id),
 kind movement_kind NOT NULL,
 quantity integer NOT NULL CHECK (quantity <> 0),
 performed_by uuid REFERENCES staff_users(id),
 note text,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((stockist_id IS NOT NULL) <> (event_id IS NOT NULL))
);
CREATE INDEX idx_inventory_stockist ON inventory_movements(stockist_id,created_at);
CREATE INDEX idx_inventory_event ON inventory_movements(event_id,created_at);
CREATE TABLE activity_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_staff_id uuid REFERENCES staff_users(id),
 action text NOT NULL,
 target_type text NOT NULL,
 target_id uuid,
 details jsonb NOT NULL DEFAULT '{}'::jsonb,
 occurred_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
