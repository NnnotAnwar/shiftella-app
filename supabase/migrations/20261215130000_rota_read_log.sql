-- =============================================================================
-- ROTA READ LOG — proof that the rota was published and read  (§ 84 ZP)
-- -----------------------------------------------------------------------------
-- The employer must inform employees of the rota in writing in advance (14 days;
-- 7 with konto pracovní doby; 3 for DPP / DPČ). This keeps the proof:
--   * scheduled_shifts.published_at — when a shift became visible to its member
--     (set by a trigger, so every path is covered: publish_schedule, the demo
--     seed, anything that inserts or updates a row as published). Older rows
--     stay NULL: their publish time is unknown.
--   * rota_changes — the last time a member's PUBLISHED rota for a month changed
--     (a shift published, moved, re-timed, handed to someone else or removed).
--     Kept by a trigger; only SECURITY DEFINER functions read it.
--   * rota_acknowledgements — one row per member per month: "I have read it".
--     published_version is the member's last change at the moment of reading;
--     a later change makes the acknowledgement STALE (never deleted).
--   * acknowledge_rota(month)       — the member confirms (own row only).
--   * rota_read_status(month[, me]) — per member: first published, last change,
--     acknowledged, stale. Rota readers / Superadmin get the whole org (the one
--     get_my_org_id() points at); anyone else only their own row.
--   * remind_rota_ack(month)        — a rota reader nudges everyone who hasn't
--     read it (or whose read is stale): one shift_audit_log row with
--     target_user_id per member, which send-push delivers like other events.
-- Months are Prague calendar months (the app is Czech; publish_schedule gets
-- the local month bounds from the client the same way). Warn, never block.
-- =============================================================================

-- ── 1. published_at ──────────────────────────────────────────────────────────
ALTER TABLE public.scheduled_shifts ADD COLUMN IF NOT EXISTS published_at timestamptz;

-- The first day of the Prague month a moment falls in.
CREATE OR REPLACE FUNCTION public._rota_month(p_at timestamptz)
 RETURNS date
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT date_trunc('month', p_at AT TIME ZONE 'Europe/Prague')::date
$function$;

REVOKE ALL ON FUNCTION public._rota_month(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._rota_month(timestamptz) TO service_role;

-- Stamp published_at when a row becomes published (and keep it afterwards, so
-- a client can't rewrite it). Unpublishing clears it.
CREATE OR REPLACE FUNCTION public._scheduled_shift_published_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.published THEN
    IF TG_OP = 'INSERT' OR NOT OLD.published THEN
      NEW.published_at := now();
    ELSE
      NEW.published_at := OLD.published_at;
    END IF;
  ELSE
    NEW.published_at := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public._scheduled_shift_published_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._scheduled_shift_published_at() TO service_role;

DROP TRIGGER IF EXISTS scheduled_shifts_published_at ON public.scheduled_shifts;
CREATE TRIGGER scheduled_shifts_published_at
  BEFORE INSERT OR UPDATE ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public._scheduled_shift_published_at();

-- ── 2. rota_changes ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.rota_changes (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  month_start     date NOT NULL,
  changed_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id, month_start)
);
CREATE INDEX IF NOT EXISTS rota_changes_user_idx ON public.rota_changes (user_id);

-- Only reachable through the SECURITY DEFINER functions below.
ALTER TABLE public.rota_changes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.rota_changes FROM PUBLIC, anon, authenticated;

-- Record "member's published rota for this month changed now". Skipped while
-- the member or the organization is being deleted (cascades), so the FK never
-- trips on a row that is on its way out.
CREATE OR REPLACE FUNCTION public._mark_rota_change(p_org uuid, p_user uuid, p_at timestamptz)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  INSERT INTO public.rota_changes (organization_id, user_id, month_start, changed_at)
  SELECT p_org, p_user, public._rota_month(p_at), now()
  WHERE EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user)
    AND EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org)
  ON CONFLICT (organization_id, user_id, month_start) DO UPDATE SET changed_at = EXCLUDED.changed_at
$function$;

REVOKE ALL ON FUNCTION public._mark_rota_change(uuid, uuid, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._mark_rota_change(uuid, uuid, timestamptz) TO service_role;

-- Drafts never count; reminder / late flags and notes don't change the rota.
CREATE OR REPLACE FUNCTION public._track_rota_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_moved boolean := false;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    v_moved := NEW.published IS DISTINCT FROM OLD.published
            OR NEW.user_id IS DISTINCT FROM OLD.user_id
            OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
            OR NEW.starts_at IS DISTINCT FROM OLD.starts_at
            OR NEW.ends_at IS DISTINCT FROM OLD.ends_at
            OR NEW.all_day IS DISTINCT FROM OLD.all_day
            OR NEW.location_id IS DISTINCT FROM OLD.location_id;
  END IF;

  IF (TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND v_moved)) AND OLD.published THEN
    PERFORM public._mark_rota_change(OLD.organization_id, OLD.user_id, OLD.starts_at);
  END IF;
  IF (TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND v_moved)) AND NEW.published THEN
    PERFORM public._mark_rota_change(NEW.organization_id, NEW.user_id, NEW.starts_at);
  END IF;
  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public._track_rota_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._track_rota_change() TO service_role;

DROP TRIGGER IF EXISTS scheduled_shifts_track_rota_change ON public.scheduled_shifts;
CREATE TRIGGER scheduled_shifts_track_rota_change
  AFTER INSERT OR UPDATE OR DELETE ON public.scheduled_shifts
  FOR EACH ROW EXECUTE FUNCTION public._track_rota_change();

-- ── 3. rota_acknowledgements ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.rota_acknowledgements (
  organization_id   uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  month_start       date NOT NULL CHECK (extract(day FROM month_start) = 1),
  acknowledged_at   timestamptz NOT NULL DEFAULT now(),
  -- The member's last rota change when they read it (NULL = unknown, pre-log rows).
  published_version timestamptz,
  PRIMARY KEY (organization_id, user_id, month_start)
);
CREATE INDEX IF NOT EXISTS rota_acknowledgements_user_idx ON public.rota_acknowledgements (user_id);

ALTER TABLE public.rota_acknowledgements ENABLE ROW LEVEL SECURITY;

-- Read: the member themselves, or rota readers (and the Superadmin) in the org
-- being worked on. No write policies: acknowledge_rota() is the only writer, so
-- the timestamps are the server's and can't be back-dated (it's evidence).
DROP POLICY IF EXISTS "rota_ack_select" ON public.rota_acknowledgements;
CREATE POLICY "rota_ack_select" ON public.rota_acknowledgements FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (organization_id = get_my_org_id() AND (is_superadmin() OR has_permission('rota', 'read')))
  );
REVOKE ALL ON public.rota_acknowledgements FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.rota_acknowledgements FROM authenticated;
GRANT SELECT ON public.rota_acknowledgements TO authenticated;

-- ── 4. Status per member and month ──────────────────────────────────────────
-- Members with PUBLISHED shifts starting in the Prague month: how many, the
-- first publish time, and the last change (latest publish or later edit /
-- removal). p_user NULL = everyone.
CREATE OR REPLACE FUNCTION public._rota_status(p_org uuid, p_month date, p_user uuid)
 RETURNS TABLE(user_id uuid, shift_count integer, first_published_at timestamptz, last_change_at timestamptz)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH b AS (
    SELECT ms,
           ms::timestamp AT TIME ZONE 'Europe/Prague' AS f,
           (ms + interval '1 month')::timestamp AT TIME ZONE 'Europe/Prague' AS t
    FROM (SELECT p_month - (extract(day FROM p_month)::int - 1) AS ms) m
  )
  SELECT s.user_id,
         count(*)::integer,
         min(s.published_at),
         GREATEST(max(s.published_at), max(c.changed_at))
  FROM b
  JOIN public.scheduled_shifts s
    ON s.organization_id = p_org AND s.published AND s.starts_at >= b.f AND s.starts_at < b.t
  LEFT JOIN public.rota_changes c
    ON c.organization_id = p_org AND c.user_id = s.user_id AND c.month_start = b.ms
  WHERE p_user IS NULL OR s.user_id = p_user
  GROUP BY s.user_id
$function$;

REVOKE ALL ON FUNCTION public._rota_status(uuid, date, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._rota_status(uuid, date, uuid) TO service_role;

-- Stale = read before the latest change (or read when the change time was unknown, then changed).
CREATE OR REPLACE FUNCTION public.rota_read_status(p_month date, p_only_me boolean DEFAULT false)
 RETURNS TABLE(user_id uuid, member_name text, shift_count integer, first_published_at timestamptz, last_change_at timestamptz, acknowledged_at timestamptz, stale boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH ctx AS (
    SELECT public.get_my_org_id() AS org,
           auth.uid() AS me,
           (NOT p_only_me AND (public.is_superadmin() OR public.has_permission('rota', 'read'))) AS all_rows,
           p_month - (extract(day FROM p_month)::int - 1) AS ms
  )
  SELECT st.user_id,
         public._display_name(st.user_id),
         st.shift_count,
         st.first_published_at,
         st.last_change_at,
         a.acknowledged_at,
         (a.acknowledged_at IS NOT NULL AND st.last_change_at IS NOT NULL
          AND (a.published_version IS NULL OR a.published_version < st.last_change_at))
  FROM ctx
  CROSS JOIN LATERAL public._rota_status(ctx.org, ctx.ms, CASE WHEN ctx.all_rows THEN NULL ELSE ctx.me END) st
  LEFT JOIN public.rota_acknowledgements a
    ON a.organization_id = ctx.org AND a.user_id = st.user_id AND a.month_start = ctx.ms
  WHERE ctx.me IS NOT NULL AND ctx.org IS NOT NULL
  ORDER BY 2
$function$;

REVOKE ALL ON FUNCTION public.rota_read_status(date, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rota_read_status(date, boolean) TO authenticated, service_role;

-- ── 5. The member confirms ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.acknowledge_rota(p_month date)
 RETURNS timestamptz
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_me      uuid := auth.uid();
  v_org     uuid := public.get_my_org_id();
  v_ms      date := p_month - (extract(day FROM p_month)::int - 1);
  v_found   boolean := false;
  v_version timestamptz;
  v_at      timestamptz := now();
BEGIN
  IF v_me IS NULL OR v_org IS NULL THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  SELECT true, st.last_change_at INTO v_found, v_version
  FROM public._rota_status(v_org, v_ms, v_me) st;
  IF NOT COALESCE(v_found, false) THEN
    RAISE EXCEPTION 'ROTA_NOTHING_TO_ACKNOWLEDGE';
  END IF;

  INSERT INTO public.rota_acknowledgements (organization_id, user_id, month_start, acknowledged_at, published_version)
  VALUES (v_org, v_me, v_ms, v_at, v_version)
  ON CONFLICT (organization_id, user_id, month_start)
  DO UPDATE SET acknowledged_at = EXCLUDED.acknowledged_at, published_version = EXCLUDED.published_version;

  -- History for the Activity Log (each read, also re-reads after a change). No
  -- target_user_id, so nobody is notified.
  INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
  VALUES (v_org, NULL, v_me, NULL, 'rota_acknowledged',
          jsonb_build_object('actor_name', public._display_name(v_me), 'target_name', public._display_name(v_me),
                             'month_start', v_ms, 'published_version', v_version));

  RETURN v_at;
END;
$function$;

REVOKE ALL ON FUNCTION public.acknowledge_rota(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.acknowledge_rota(date) TO authenticated, service_role;

-- ── 6. Remind who hasn't read it ────────────────────────────────────────────
-- One notification per member and month at most every 12 hours. Returns how
-- many were reminded.
CREATE OR REPLACE FUNCTION public.remind_rota_ack(p_month date)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_me  uuid := auth.uid();
  v_org uuid := public.get_my_org_id();
  v_ms  date := p_month - (extract(day FROM p_month)::int - 1);
  v_n   integer;
BEGIN
  IF v_me IS NULL OR v_org IS NULL OR NOT (public.is_superadmin() OR public.has_permission('rota', 'read')) THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  WITH todo AS (
    SELECT st.user_id
    FROM public._rota_status(v_org, v_ms, NULL) st
    LEFT JOIN public.rota_acknowledgements a
      ON a.organization_id = v_org AND a.user_id = st.user_id AND a.month_start = v_ms
    WHERE st.user_id <> v_me
      AND (a.acknowledged_at IS NULL
           OR (st.last_change_at IS NOT NULL AND (a.published_version IS NULL OR a.published_version < st.last_change_at)))
      AND NOT EXISTS (
        SELECT 1 FROM public.shift_audit_log l
        WHERE l.target_user_id = st.user_id
          AND l.organization_id = v_org
          AND l.action = 'rota_ack_reminder'
          AND l.details->>'month_start' = v_ms::text
          AND l.created_at > now() - interval '12 hours'
      )
  ), ins AS (
    INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
    SELECT v_org, NULL, v_me, todo.user_id, 'rota_ack_reminder',
           jsonb_build_object(
             'actor_name', COALESCE(public._display_name(v_me), 'System'),
             'target_name', public._display_name(todo.user_id),
             'month_start', v_ms
           )
    FROM todo
    RETURNING 1
  )
  SELECT count(*) INTO v_n FROM ins;
  RETURN COALESCE(v_n, 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.remind_rota_ack(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remind_rota_ack(date) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
