-- =============================================================================
-- LEAST PRIVILEGE FOR SIGNED-OUT CALLERS (GitHub issue #368)
-- -----------------------------------------------------------------------------
-- 1. document_reminder_stage(integer) was still executable by anon: a harmless
--    pure helper (days → reminder stage) of the document-expiry job, but not on
--    the list of functions that are public on purpose (docs/db-security.md).
-- 2. Older tables still carried Supabase's default grants for anon (SELECT,
--    INSERT, UPDATE, DELETE, TRUNCATE …). RLS already gives anon no rows there;
--    the grants themselves are now gone too, so RLS is no longer the only lock.
--    The one table a visitor reads is app_updates (the public changelog).
-- 3. authenticated never needs TRUNCATE / TRIGGER / REFERENCES (RLS does not
--    cover TRUNCATE; the API can't call it, this is defence in depth).
-- 4. New tables and functions created by migrations no longer get anon / PUBLIC
--    access by default: a migration has to grant it on purpose.
-- =============================================================================

REVOKE ALL ON FUNCTION public.document_reminder_stage(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.document_reminder_stage(integer) TO service_role;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON public.app_updates TO anon;

REVOKE TRUNCATE, TRIGGER, REFERENCES ON ALL TABLES IN SCHEMA public FROM authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE TRUNCATE, TRIGGER, REFERENCES ON TABLES FROM authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon;
-- PUBLIC's EXECUTE is Postgres' built-in default, so it can only be dropped role-wide.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
