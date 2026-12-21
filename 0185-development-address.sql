-- NQT pilot only. Run on the Neon Development branch as the table owner.
BEGIN;
DO $$ BEGIN
 IF current_database() <> 'neondb'
 OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='localhost_access' AND rolcanlogin AND NOT rolsuper AND NOT rolcreaterole)
 OR to_regclass('public.nqt_uam_delivery_assignments') IS NULL
 OR to_regclass('uam.members') IS NULL
 OR NOT has_column_privilege('localhost_access','public.recipients','address','INSERT')
 THEN RAISE EXCEPTION 'Unexpected NQT database or role'; END IF;
END $$;
GRANT SELECT (address) ON public.recipients TO localhost_access;
COMMIT;
