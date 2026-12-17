-- NQT V1.6.5 Development only. Select Development in Neon before running.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb' OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole) THEN RAISE EXCEPTION 'Unexpected database or runtime role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='uam.members'::regclass AND conname='members_active_approval_dev_check') OR to_regclass('public.nqt_uam_stock_operations') IS NULL OR to_regclass('public.nqt_uam_delivery_assignments') IS NULL OR to_regclass('public.nqt_uam_one_handover_per_recipient') IS NULL THEN RAISE EXCEPTION 'Expected Development schema or unique handover index missing'; END IF;
 IF to_regprocedure('public.nqt_event_transfer(uuid,uuid,integer,uuid)') IS NULL THEN RAISE EXCEPTION 'Existing event transfer function missing'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS public.nqt_uam_event_volunteers (
 event_id uuid NOT NULL REFERENCES public.street_dawa_events(id),
 app_key text NOT NULL CHECK(app_key='niche-of-truth'),
 member_id uuid NOT NULL,
 PRIMARY KEY(event_id,app_key,member_id),
 FOREIGN KEY(app_key,member_id) REFERENCES uam.members(app_key,id)
);
CREATE TABLE IF NOT EXISTS public.nqt_uam_event_replenishment (
 id uuid PRIMARY KEY,
 app_key text NOT NULL CHECK(app_key='niche-of-truth'),
 event_id uuid NOT NULL REFERENCES public.street_dawa_events(id),
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 10000),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','FULFILLED','CANCELLED')),
 requested_by uuid NOT NULL,
 stockist_id uuid REFERENCES public.stockists(id),
 resolved_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz,
 FOREIGN KEY(app_key,requested_by) REFERENCES uam.members(app_key,id),
 FOREIGN KEY(app_key,resolved_by) REFERENCES uam.members(app_key,id),
 CHECK ((status='PENDING' AND stockist_id IS NULL AND resolved_by IS NULL AND resolved_at IS NULL) OR (status='FULFILLED' AND stockist_id IS NOT NULL AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL) OR (status='CANCELLED' AND stockist_id IS NULL AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL))
);
GRANT SELECT, INSERT, DELETE ON public.nqt_uam_event_volunteers TO localhost_access;
GRANT SELECT, INSERT (id,app_key,event_id,quantity,requested_by), UPDATE (status,stockist_id,resolved_by,resolved_at) ON public.nqt_uam_event_replenishment TO localhost_access;
GRANT SELECT ON public.street_dawa_events TO localhost_access;
GRANT INSERT ON public.street_dawa_events TO localhost_access;
GRANT UPDATE (on_hand,reserved) ON public.street_dawa_events TO localhost_access;
GRANT SELECT (event_id,stockist_id,recipient_id,method,status,id,public_reference,created_at), INSERT (event_id), UPDATE (event_id,method,stockist_id,status,completed_at) ON public.quran_requests TO localhost_access;
GRANT SELECT (event_id,request_id,kind,quantity), INSERT (event_id,request_id,kind,quantity,performed_by,note) ON public.inventory_movements TO localhost_access;
GRANT EXECUTE ON FUNCTION public.nqt_event_transfer(uuid,uuid,integer,uuid) TO localhost_access;
-- Existing grant set for recipients, handovers, staff identity, idempotency and UAM audit is retained.
COMMIT;
