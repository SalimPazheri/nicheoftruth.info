BEGIN;

CREATE SCHEMA uam;
CREATE SCHEMA niche;

CREATE TABLE uam.apps (
  app_key text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE uam.members (
  app_key text NOT NULL REFERENCES uam.apps,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  auth_issuer text NOT NULL,
  auth_subject text NOT NULL,
  email text NOT NULL,
  mobile text NOT NULL CHECK (mobile ~ '^\+[1-9][0-9]{7,14}$'),
  profile jsonb NOT NULL CHECK (jsonb_typeof(profile) = 'object'),
  requested_role text NOT NULL CHECK (requested_role IN ('EXECUTIVE','VOLUNTEER','WELL_WISHER')),
  proposed_role text CHECK (proposed_role IN ('ADMIN','EXECUTIVE','VOLUNTEER','WELL_WISHER')),
  scope text NOT NULL,
  state text NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING','ACTIVE','SUSPENDED','DEACTIVATED','REJECTED')),
  assigned_role text CHECK (assigned_role IN ('SUPER_ADMIN','ADMIN','EXECUTIVE','VOLUNTEER','WELL_WISHER')),
  mobile_verified_at timestamptz,
  approved_at timestamptz,
  approved_by uuid,
  security_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app_key, id),
  UNIQUE (app_key, auth_issuer, auth_subject),
  UNIQUE (app_key, email),
  FOREIGN KEY (app_key, approved_by) REFERENCES uam.members (app_key, id),
  CHECK (assigned_role IS DISTINCT FROM 'SUPER_ADMIN' OR scope = '*'),
  CHECK (state <> 'ACTIVE' OR (assigned_role IS NOT NULL AND approved_at IS NOT NULL AND mobile_verified_at IS NOT NULL))
);
CREATE INDEX members_queue ON uam.members (app_key, scope, state, created_at DESC, id);

CREATE TABLE uam.consent_receipts (
  app_key text NOT NULL,
  member_id uuid NOT NULL,
  notice_version text NOT NULL,
  locale text NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app_key, member_id, notice_version),
  FOREIGN KEY (app_key, member_id) REFERENCES uam.members (app_key, id)
);

CREATE TABLE uam.role_permissions (
  app_key text NOT NULL REFERENCES uam.apps,
  role text NOT NULL CHECK (role IN ('ADMIN','EXECUTIVE','VOLUNTEER','WELL_WISHER')),
  permission text NOT NULL,
  PRIMARY KEY (app_key, role, permission)
);

CREATE TABLE uam.invitations (
  app_key text NOT NULL REFERENCES uam.apps,
  id uuid NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('ADMIN','EXECUTIVE','VOLUNTEER','WELL_WISHER')),
  scope text NOT NULL,
  created_by uuid NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
  redeemed_by uuid,
  redeemed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app_key, id),
  FOREIGN KEY (app_key, created_by) REFERENCES uam.members (app_key, id),
  FOREIGN KEY (app_key, redeemed_by) REFERENCES uam.members (app_key, id),
  CHECK ((redeemed_at IS NULL) = (redeemed_by IS NULL))
);

CREATE TABLE uam.challenges (
  app_key text NOT NULL,
  member_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('mobile','stepup')),
  session_id text NOT NULL,
  security_version integer NOT NULL,
  destination text NOT NULL,
  provider_ref text,
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '5 minutes',
  consumed_at timestamptz,
  PRIMARY KEY (app_key, id),
  FOREIGN KEY (app_key, member_id) REFERENCES uam.members (app_key, id)
);
CREATE INDEX challenges_member_recent ON uam.challenges (app_key, member_id, purpose, created_at DESC);

CREATE TABLE uam.rate_limits (
  bucket text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL CHECK (hits > 0),
  PRIMARY KEY (bucket, window_start)
);

CREATE TABLE uam.audit_events (
  app_key text NOT NULL REFERENCES uam.apps,
  id bigint GENERATED ALWAYS AS IDENTITY,
  actor_id uuid,
  target_id uuid,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  trace_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (app_key, id),
  FOREIGN KEY (app_key, actor_id) REFERENCES uam.members (app_key, id),
  FOREIGN KEY (app_key, target_id) REFERENCES uam.members (app_key, id)
);

CREATE TABLE niche.feedback_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id uuid UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  name text,
  phone text,
  district text,
  message text NOT NULL,
  source text NOT NULL DEFAULT 'nfc_or_web',
  status text NOT NULL DEFAULT 'new',
  follow_up_notes text,
  contacted_at timestamptz
);
CREATE INDEX feedback_district_date ON niche.feedback_entries (district, created_at DESC);
CREATE INDEX feedback_date ON niche.feedback_entries (created_at DESC);

CREATE TABLE niche.guide_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  phone text NOT NULL CHECK (phone ~ '^\+[1-9][0-9]{7,14}$'),
  languages text[] NOT NULL CHECK (cardinality(languages) > 0),
  intentions text[] NOT NULL CHECK (cardinality(intentions) > 0),
  is_active boolean NOT NULL DEFAULT true
);

CREATE FUNCTION niche.submit_feedback(submission uuid, sender text, contact text, region text, body text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF submission IS NULL OR length(btrim(sender)) NOT BETWEEN 1 AND 160
    OR length(btrim(contact)) NOT BETWEEN 1 AND 30 OR length(btrim(region)) NOT BETWEEN 1 AND 100
    OR length(btrim(body)) NOT BETWEEN 1 AND 5000 OR sender IS NULL OR contact IS NULL OR region IS NULL OR body IS NULL THEN
    RETURN false;
  END IF;
  INSERT INTO niche.feedback_entries (submission_id, name, phone, district, message)
    VALUES (submission, sender, contact, region, body) ON CONFLICT (submission_id) DO NOTHING;
  RETURN EXISTS (SELECT 1 FROM niche.feedback_entries WHERE submission_id = submission
    AND name = sender AND phone = contact AND district = region AND message = body);
END;
$$;

CREATE FUNCTION niche.resolve_guide(language text, intention text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog AS $$
  SELECT phone FROM niche.guide_numbers WHERE is_active
  ORDER BY CASE WHEN language = ANY(languages) AND intention = ANY(intentions) THEN 0
                WHEN intention = ANY(intentions) THEN 1 WHEN language = ANY(languages) THEN 2 ELSE 3 END,
           created_at, id LIMIT 1;
$$;

CREATE FUNCTION niche.take_feedback_quota(bucket_key text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  IF bucket_key IS NULL OR bucket_key !~ '^[A-Za-z0-9_-]{43}$' THEN RETURN false; END IF;
  INSERT INTO uam.rate_limits AS limits (bucket, window_start, hits)
    VALUES (bucket_key, date_bin(interval '10 minutes', now(), timestamptz '2000-01-01'), 1)
    ON CONFLICT (bucket, window_start) DO UPDATE SET hits = limits.hits + 1 WHERE limits.hits < 20;
  RETURN FOUND;
END;
$$;

REVOKE ALL ON SCHEMA uam, niche FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA niche FROM PUBLIC;

COMMIT;
