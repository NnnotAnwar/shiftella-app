-- Superadmin org scope: the platform owner works inside ONE organization at a
-- time, like everyone else, instead of seeing every tester's org mixed together.
--
-- RLS lets a Superadmin read every organization, so before this each page that
-- didn't filter explicitly (rota, timesheets, requests, audit log, …) showed
-- all orgs at once, and publish_schedule even published every org's drafts in
-- the date range. Now:
--   * superadmin_view holds the org a Superadmin is currently looking at;
--   * get_my_org_id() returns it for a Superadmin (their home org otherwise),
--     so every RPC and policy built on it follows the chosen org;
--   * set_superadmin_view() switches it (Superadmin only);
--   * publish_schedule / list_member_requests stay inside that one org.

CREATE TABLE IF NOT EXISTS public.superadmin_view (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS superadmin_view_organization_id_idx ON public.superadmin_view (organization_id);

-- Only reachable through the SECURITY DEFINER functions below.
ALTER TABLE public.superadmin_view ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.superadmin_view FROM PUBLIC, anon, authenticated;

-- The chosen org counts only while the profile is still a Superadmin, so a
-- demoted account can never keep a foreign scope.
CREATE OR REPLACE FUNCTION public.get_my_org_id()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  org_id uuid;
  user_role text;
  view_org uuid;
BEGIN
  SELECT organization_id, role INTO org_id, user_role
  FROM public.profiles
  WHERE id = auth.uid();

  IF user_role = 'Superadmin' THEN
    SELECT v.organization_id INTO view_org
    FROM public.superadmin_view v
    WHERE v.user_id = auth.uid();
    IF view_org IS NOT NULL THEN
      RETURN view_org;
    END IF;
  END IF;

  RETURN org_id;
END;
$function$;

-- Grants unchanged (RLS helper): authenticated + service_role.
REVOKE ALL ON FUNCTION public.get_my_org_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_org_id() TO authenticated, service_role;

-- Switch the org a Superadmin is looking at. NULL or their own org = back home.
CREATE OR REPLACE FUNCTION public.set_superadmin_view(p_org uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  home uuid;
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  SELECT organization_id INTO home FROM public.profiles WHERE id = auth.uid();

  IF p_org IS NULL OR p_org = home THEN
    DELETE FROM public.superadmin_view WHERE user_id = auth.uid();
    RETURN home;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.organizations WHERE id = p_org) THEN
    RAISE EXCEPTION 'unknown organization';
  END IF;

  INSERT INTO public.superadmin_view (user_id, organization_id)
  VALUES (auth.uid(), p_org)
  ON CONFLICT (user_id) DO UPDATE SET organization_id = EXCLUDED.organization_id, updated_at = now();
  RETURN p_org;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_superadmin_view(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_superadmin_view(uuid) TO authenticated, service_role;

-- Publishing touches only the org being worked on — never other orgs' drafts.
CREATE OR REPLACE FUNCTION public.publish_schedule(p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
BEGIN
  IF NOT public.has_permission('rota', 'write') THEN
    RAISE EXCEPTION 'not allowed';
  END IF;

  WITH upd AS (
    UPDATE public.scheduled_shifts
    SET published = true
    WHERE published = false
      AND starts_at >= p_from AND starts_at < p_to
      AND organization_id = get_my_org_id()
    RETURNING organization_id, user_id
  ), notif AS (
    INSERT INTO public.shift_audit_log (organization_id, shift_id, actor_id, target_user_id, action, details)
    SELECT organization_id, NULL, auth.uid(),
           CASE WHEN user_id IS DISTINCT FROM auth.uid() THEN user_id END,
           'schedule_published',
           jsonb_build_object(
             'actor_name', COALESCE(public._display_name(auth.uid()), 'System'),
             'target_name', public._display_name(user_id),
             'count', count(*),
             'month_start', p_from
           )
    FROM upd
    GROUP BY organization_id, user_id
    RETURNING 1
  )
  SELECT count(*) INTO v_total FROM upd;
  RETURN COALESCE(v_total, 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.publish_schedule(timestamp with time zone, timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_schedule(timestamp with time zone, timestamp with time zone) TO authenticated, service_role;

-- Requests: a Superadmin sees the org being worked on (plus their own).
CREATE OR REPLACE FUNCTION public.list_member_requests()
 RETURNS TABLE(id uuid, organization_id uuid, user_id uuid, person_name text, kind text, subject text, body text, org_role_id uuid, role_name text, role_color text, current_role_name text, anonymous boolean, status text, review_note text, reviewer_name text, reviewed_at timestamp with time zone, created_at timestamp with time zone, mine boolean, can_review boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT r.id, r.organization_id,
         CASE WHEN r.anonymous AND r.user_id <> auth.uid() AND NOT public.is_superadmin() THEN NULL ELSE r.user_id END,
         CASE WHEN r.anonymous AND r.user_id <> auth.uid() AND NOT public.is_superadmin() THEN NULL ELSE public._display_name(r.user_id) END,
         r.kind, r.subject, r.body, r.org_role_id, ro.name, ro.color,
         CASE WHEN r.kind = 'role' THEN (SELECT o.name FROM public.profiles p JOIN public.org_roles o ON o.id = p.org_role_id WHERE p.id = r.user_id) END,
         r.anonymous, r.status, r.review_note, public._display_name(r.reviewed_by), r.reviewed_at, r.created_at,
         r.user_id = auth.uid(),
         r.status = 'pending' AND public._may_review_member_request(r)
  FROM public.member_requests r
  LEFT JOIN public.org_roles ro ON ro.id = r.org_role_id
  WHERE (r.status = 'pending' OR r.created_at >= now() - interval '90 days' OR r.reviewed_at >= now() - interval '90 days')
    AND (r.user_id = auth.uid()
         OR (public.is_superadmin() AND r.organization_id = public.get_my_org_id())
         OR (r.organization_id = public.get_my_org_id()
             AND public.has_permission('requests', CASE WHEN r.kind = 'complaint' THEN 'write' ELSE 'read' END)))
  ORDER BY r.created_at
$function$;

REVOKE ALL ON FUNCTION public.list_member_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_member_requests() TO authenticated, service_role;
