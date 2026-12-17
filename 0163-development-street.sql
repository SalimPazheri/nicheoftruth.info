-- NQT V1.6.3 DEVELOPMENT ONLY. Confirm Development branch in console.
-- Existing functions run with invoker privileges. Grant only columns required by the enabled workflows.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb' OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole) THEN RAISE EXCEPTION 'Unexpected database or runtime role'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='uam.members'::regclass AND conname='members_active_approval_dev_check') OR to_regclass('public.nqt_uam_stock_operations') IS NULL THEN RAISE EXCEPTION 'Expected Development V1.6.2 schema not found'; END IF;
 IF to_regprocedure('public.nqt_event_set_status(uuid,public.event_state,boolean,uuid)') IS NULL OR to_regprocedure('public.nqt_event_transfer(uuid,uuid,integer,uuid)') IS NULL OR to_regprocedure('public.nqt_event_return_request(uuid,uuid,integer,uuid)') IS NULL OR to_regprocedure('public.nqt_event_return_receive(uuid,uuid)') IS NULL THEN RAISE EXCEPTION 'Missing expected Street Dawa functions'; END IF;
END $$;
-- Legacy functions select whole rows. Full SELECT is required for their invoker role.
GRANT SELECT ON public.street_dawa_events,public.stockists,public.nqt_event_returns TO localhost_access;
GRANT INSERT (title,district,location,event_date,end_date,status,public_visible,opening_stock,on_hand,reserved,created_by), UPDATE (status,public_visible,on_hand,reserved) ON public.street_dawa_events TO localhost_access;
GRANT INSERT (event_id,kind,quantity,performed_by,note) ON public.inventory_movements TO localhost_access;
GRANT INSERT (event_id,stockist_id,quantity,requested_by), UPDATE (status,confirmed_by,confirmed_at) ON public.nqt_event_returns TO localhost_access;
GRANT INSERT (actor_staff_id,action,target_type,target_id,details) ON public.activity_audit TO localhost_access;
DO $$ DECLARE seq text; BEGIN
 seq:=pg_get_serial_sequence('public.activity_audit','id');
 IF seq IS NOT NULL THEN EXECUTE format('GRANT USAGE ON SEQUENCE %s TO localhost_access',seq); END IF;
END $$;
GRANT EXECUTE ON FUNCTION public.nqt_event_set_status(uuid,public.event_state,boolean,uuid), public.nqt_event_transfer(uuid,uuid,integer,uuid), public.nqt_event_return_request(uuid,uuid,integer,uuid), public.nqt_event_return_receive(uuid,uuid) TO localhost_access;
COMMIT;
