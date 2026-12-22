-- =============================================================================
-- OPEN SHIFTS: a post that has already started can't be claimed
-- -----------------------------------------------------------------------------
-- A member claims an open shift with a direct UPDATE (claimed_by = me, RLS +
-- open_shifts_guard_member_edits). Nothing checked the time, so straight
-- through the API a member could claim a post that had already started or
-- ended. The web app hides ended posts and telegram_claim_open_shift returns
-- 'past' itself; this is the database side for direct claims.
--
-- Same function as 20261107100100_custom_roles_rls plus the time check; people with Rota → change
-- (managers fixing the record afterwards) are not limited.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.open_shifts_guard_member_edits()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.has_permission('rota', 'write') THEN
    RETURN NEW;
  END IF;
  IF (NEW.organization_id, NEW.location_id, NEW.role, NEW.starts_at, NEW.ends_at, NEW.note, NEW.created_by)
     IS DISTINCT FROM
     (OLD.organization_id, OLD.location_id, OLD.role, OLD.starts_at, OLD.ends_at, OLD.note, OLD.created_by) THEN
    RAISE EXCEPTION 'Only admins can change an open shift''s details' USING ERRCODE = '42501';
  END IF;
  IF OLD.claimed_by IS NULL AND NEW.claimed_by IS NOT NULL AND OLD.starts_at <= now() THEN
    RAISE EXCEPTION 'OPEN_SHIFT_PAST: this shift has already started.' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

-- Trigger function: EXECUTE is checked only at CREATE TRIGGER (docs/db-security.md).
REVOKE ALL ON FUNCTION public.open_shifts_guard_member_edits() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_shifts_guard_member_edits() TO service_role;
