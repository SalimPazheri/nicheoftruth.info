BEGIN;

CREATE ROLE uam_runtime NOLOGIN;
CREATE ROLE niche_public_runtime NOLOGIN;

GRANT USAGE ON SCHEMA uam, niche TO uam_runtime;
GRANT SELECT, UPDATE (created_at) ON uam.apps TO uam_runtime;
GRANT SELECT, INSERT, UPDATE ON uam.members, uam.invitations, uam.challenges, uam.rate_limits TO uam_runtime;
GRANT INSERT ON uam.consent_receipts TO uam_runtime;
GRANT SELECT, INSERT, DELETE ON uam.role_permissions TO uam_runtime;
GRANT SELECT, INSERT ON uam.audit_events TO uam_runtime;
GRANT USAGE ON SEQUENCE uam.audit_events_id_seq TO uam_runtime;
GRANT SELECT ON niche.feedback_entries TO uam_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON niche.guide_numbers TO uam_runtime;

GRANT USAGE ON SCHEMA niche TO niche_public_runtime;
GRANT EXECUTE ON FUNCTION niche.submit_feedback(uuid,text,text,text,text), niche.resolve_guide(text,text),
  niche.take_feedback_quota(text) TO niche_public_runtime;

INSERT INTO uam.apps (app_key) VALUES ('niche-of-truth');

COMMIT;
