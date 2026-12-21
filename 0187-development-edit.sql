-- Niche of Truth • Neon Development only. Run as the database owner.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb'
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole)
 OR to_regclass('public.nqt_uam_delivery_assignments') IS NULL
 OR to_regclass('uam.request_topics') IS NULL
 OR NOT has_column_privilege('localhost_access','public.recipients','address','INSERT')
 THEN RAISE EXCEPTION 'Unexpected NQT database or role'; END IF;
END $$;
GRANT SELECT (address), UPDATE (full_name,phone,normalized_phone,district,area,address)
 ON public.recipients TO localhost_access;
GRANT SELECT (for_friend,requester_name,requester_phone), UPDATE (for_friend,requester_name,requester_phone)
 ON public.quran_requests TO localhost_access;
GRANT DELETE,UPDATE (topic,custom_text) ON uam.request_topics TO localhost_access;
CREATE TABLE IF NOT EXISTS uam.quran_edit_history (
 trace_id uuid PRIMARY KEY,
 request_id uuid NOT NULL,
 actor_id uuid NOT NULL,
 edited_at timestamptz NOT NULL DEFAULT now(),
 previous_values jsonb NOT NULL,
 revised_values jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS quran_edit_history_request ON uam.quran_edit_history(request_id,edited_at);
REVOKE ALL ON uam.quran_edit_history FROM PUBLIC;
GRANT INSERT ON uam.quran_edit_history TO localhost_access;
COMMIT;
