-- NQT V1.6.4, DEVELOPMENT ONLY. Verify branch in Neon console.
-- No existing data, stock balances, role assignments or event status are changed.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb' OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole) THEN RAISE EXCEPTION 'Unexpected database or runtime role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='uam.members'::regclass AND conname='members_active_approval_dev_check') OR to_regclass('public.nqt_uam_stock_operations') IS NULL OR to_regclass('public.nqt_event_returns') IS NULL THEN RAISE EXCEPTION 'Expected Development schema not found'; END IF;
END $$;
GRANT SELECT ON public.street_dawa_events TO localhost_access;
GRANT INSERT ON public.street_dawa_events TO localhost_access;
GRANT UPDATE (title,location,event_date,end_date) ON public.street_dawa_events TO localhost_access;
GRANT SELECT (event_id) ON public.inventory_movements TO localhost_access;
COMMIT;
