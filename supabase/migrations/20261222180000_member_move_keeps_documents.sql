-- =============================================================================
-- A member with documents can't be moved to another organization
-- -----------------------------------------------------------------------------
-- member_documents rows and their files (<org>/<user>/…) belong to the
-- organization they were uploaded in. After a Superadmin moved a member to
-- another organization, nobody but the Superadmin could reach them any more:
-- the member's own list was empty, both organizations' admins were refused,
-- and expiry reminders stopped. The move is refused while the member has
-- documents in the old organization; download / delete them first.
-- Leaving an organization (organization_id → NULL, e.g. when it is deleted)
-- is not a move and is never blocked.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.profiles_org_move_keeps_documents()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF OLD.organization_id IS NOT NULL
       AND NEW.organization_id IS NOT NULL
       AND NEW.organization_id IS DISTINCT FROM OLD.organization_id
       AND EXISTS (
           SELECT 1 FROM public.member_documents d
           WHERE d.user_id = NEW.id AND d.organization_id = OLD.organization_id
       ) THEN
        RAISE EXCEPTION 'MEMBER_HAS_DOCUMENTS: download or delete this person''s documents before moving them to another organization'
            USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.profiles_org_move_keeps_documents() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.profiles_org_move_keeps_documents() TO service_role;

DROP TRIGGER IF EXISTS profiles_org_move_keeps_documents ON public.profiles;
CREATE TRIGGER profiles_org_move_keeps_documents
    BEFORE UPDATE OF organization_id ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.profiles_org_move_keeps_documents();
