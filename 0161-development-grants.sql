-- NQT V1.6.1 DEVELOPMENT ONLY. Confirm branch in Neon console before running.
-- This migration grants limited access to the existing localhost_access runtime role.
-- No stock modifications, role permission resets, or data backfills.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb' OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole) THEN RAISE EXCEPTION 'Unexpected database or runtime role'; END IF;
 IF to_regclass('public.recipients') IS NULL OR to_regclass('public.quran_requests') IS NULL OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='uam.members'::regclass AND conname='members_active_approval_dev_check') THEN RAISE EXCEPTION 'Expected Development schema not found'; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO localhost_access;
GRANT SELECT (id,full_name,district,area,phone,normalized_phone) ON public.recipients TO localhost_access;
GRANT INSERT (full_name,gender,district,area,address,phone,normalized_phone) ON public.recipients TO localhost_access;
GRANT SELECT (id,public_reference,status,method,created_at,recipient_id) ON public.quran_requests TO localhost_access;
GRANT INSERT (recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status) ON public.quran_requests TO localhost_access;
COMMIT;
