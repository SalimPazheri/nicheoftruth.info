-- NQT V1.6.2 / DEVELOPMENT ONLY. Verify branch in Neon before executing.
-- No existing stock balances, roles or user records are modified by this migration.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb' OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole) THEN RAISE EXCEPTION 'Unexpected database or runtime role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='uam.members'::regclass AND conname='members_active_approval_dev_check') THEN RAISE EXCEPTION 'Expected Development schema not found'; END IF;
 IF to_regclass('public.staff_users') IS NULL OR to_regclass('public.stockists') IS NULL OR to_regclass('public.handovers') IS NULL OR to_regclass('public.inventory_movements') IS NULL THEN RAISE EXCEPTION 'Missing operational schema'; END IF;
 IF EXISTS(SELECT recipient_id FROM public.handovers GROUP BY recipient_id HAVING count(*)>1) THEN RAISE EXCEPTION 'Existing duplicate recipient handovers; reconcile before continuing. No changes applied.'; END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS nqt_uam_one_handover_per_recipient ON public.handovers(recipient_id);
CREATE TABLE IF NOT EXISTS public.nqt_uam_delivery_assignments (
 request_id uuid PRIMARY KEY REFERENCES public.quran_requests(id),
 app_key text NOT NULL CHECK(app_key='niche-of-truth'),
 member_id uuid NOT NULL,
 FOREIGN KEY(app_key,member_id) REFERENCES uam.members(app_key,id)
);
CREATE TABLE IF NOT EXISTS public.nqt_uam_stock_operations (
 operation_id uuid PRIMARY KEY,
 app_key text NOT NULL CHECK(app_key='niche-of-truth'),
 actor_id uuid NOT NULL,
 payload_hash text NOT NULL CHECK(length(payload_hash)=64),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(app_key,actor_id) REFERENCES uam.members(app_key,id)
);
GRANT USAGE ON SCHEMA public TO localhost_access;
GRANT SELECT (id,auth_subject,email), INSERT (auth_subject,display_name,email,role,active) ON public.staff_users TO localhost_access;
GRANT SELECT (id,title,district,locality,active,is_prime,on_hand,reserved,stockist_type), INSERT (title,district,locality,address,contact_name,contact_phone,stockist_type,is_prime,active,on_hand,reserved), UPDATE (on_hand,reserved,is_prime) ON public.stockists TO localhost_access;
GRANT SELECT (stockist_id,event_id), UPDATE (stockist_id,status,completed_at) ON public.quran_requests TO localhost_access;
GRANT SELECT (request_id,recipient_id), INSERT (request_id,recipient_id,method,confirmed_by,notes) ON public.handovers TO localhost_access;
GRANT SELECT (id,stockist_id,request_id,kind,quantity,created_at,note), INSERT (stockist_id,request_id,kind,quantity,performed_by,note) ON public.inventory_movements TO localhost_access;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nqt_uam_delivery_assignments TO localhost_access;
GRANT SELECT, INSERT ON public.nqt_uam_stock_operations TO localhost_access;
COMMIT;
