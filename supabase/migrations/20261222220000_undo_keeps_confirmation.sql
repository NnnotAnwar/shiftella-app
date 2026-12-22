-- =============================================================================
-- Undo of a removed rota shift brings back the employee's confirmation
-- -----------------------------------------------------------------------------
-- Tapping a rota cell removes the shift at once; Undo in the toast puts it back.
-- The employee's confirmation (shift_confirmations, ON DELETE CASCADE) was lost,
-- and a planner can't re-insert it — only the employee may confirm.
--
-- • Before a scheduled shift is deleted, its confirmation is copied to
--   shift_confirmation_trash (with the shift's times), kept for 1 hour.
-- • The app restores the shift with its ORIGINAL id, then calls
--   restore_shift_confirmations(ids). It brings a confirmation back only when
--   the caller may write the rota of that organization and the shift is back
--   unchanged: same person, same times, published. No new "confirmed" entry in
--   the Activity log — it is the same confirmation.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.shift_confirmation_trash (
  scheduled_shift_id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  confirmed_at timestamptz NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  deleted_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS shift_confirmation_trash_deleted_idx ON public.shift_confirmation_trash (deleted_at);
ALTER TABLE public.shift_confirmation_trash ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.shift_confirmation_trash FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public._keep_removed_confirmation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
BEGIN
  DELETE FROM public.shift_confirmation_trash WHERE deleted_at < now() - interval '1 hour';
  INSERT INTO public.shift_confirmation_trash (scheduled_shift_id, user_id, organization_id, confirmed_at, starts_at, ends_at)
  SELECT c.scheduled_shift_id, c.user_id, c.organization_id, c.confirmed_at, OLD.starts_at, OLD.ends_at
    FROM public.shift_confirmations c
   WHERE c.scheduled_shift_id = OLD.id
  ON CONFLICT (scheduled_shift_id) DO UPDATE
    SET user_id = EXCLUDED.user_id, organization_id = EXCLUDED.organization_id,
        confirmed_at = EXCLUDED.confirmed_at, starts_at = EXCLUDED.starts_at,
        ends_at = EXCLUDED.ends_at, deleted_at = now();
  RETURN OLD;
END;
$function$;
REVOKE ALL ON FUNCTION public._keep_removed_confirmation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._keep_removed_confirmation() TO service_role;

DROP TRIGGER IF EXISTS keep_removed_confirmation ON public.scheduled_shifts;
CREATE TRIGGER keep_removed_confirmation
  BEFORE DELETE ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public._keep_removed_confirmation();

-- The restored confirmation is not a new one: no second "confirmed" log entry.
CREATE OR REPLACE FUNCTION public.audit_confirmation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_shift public.scheduled_shifts;
BEGIN
  IF current_setting('app.restoring_confirmations', true) = 'on' THEN RETURN NULL; END IF;
  SELECT * INTO v_shift FROM public.scheduled_shifts WHERE id = NEW.scheduled_shift_id;
  PERFORM public._audit(NEW.organization_id, 'shift_confirmed', NEW.user_id, jsonb_build_object(
    'starts_at', v_shift.starts_at, 'ends_at', v_shift.ends_at, 'all_day', v_shift.all_day,
    'location_name', public._loc_name(v_shift.location_id)));
  RETURN NULL;
END;
$function$;
REVOKE ALL ON FUNCTION public.audit_confirmation() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.audit_confirmation() TO service_role;

CREATE OR REPLACE FUNCTION public.restore_shift_confirmations(p_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path = public
AS $function$
DECLARE v_n integer;
BEGIN
  IF auth.uid() IS NULL OR p_ids IS NULL OR cardinality(p_ids) = 0 THEN RETURN 0; END IF;
  PERFORM set_config('app.restoring_confirmations', 'on', true);
  WITH back AS (
    DELETE FROM public.shift_confirmation_trash t
     USING public.scheduled_shifts s
     WHERE t.scheduled_shift_id = ANY (p_ids)
       AND t.deleted_at >= now() - interval '1 hour'
       AND s.id = t.scheduled_shift_id
       AND s.user_id = t.user_id
       AND s.organization_id = t.organization_id
       AND s.starts_at = t.starts_at
       AND s.ends_at = t.ends_at
       AND s.published
       AND (public.is_superadmin()
            OR (public.has_permission('rota', 'write') AND t.organization_id = public.get_my_org_id()))
    RETURNING t.*
  )
  INSERT INTO public.shift_confirmations (scheduled_shift_id, user_id, organization_id, confirmed_at)
  SELECT scheduled_shift_id, user_id, organization_id, confirmed_at FROM back
  ON CONFLICT (scheduled_shift_id) DO NOTHING;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  PERFORM set_config('app.restoring_confirmations', '', true);
  RETURN v_n;
END;
$function$;
REVOKE ALL ON FUNCTION public.restore_shift_confirmations(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_shift_confirmations(uuid[]) TO authenticated, service_role;
