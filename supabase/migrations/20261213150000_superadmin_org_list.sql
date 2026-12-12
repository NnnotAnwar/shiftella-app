-- Superadmin org switcher: a light list of organizations (name, real/demo
-- head-count, the owner's email) for the switcher in the "working in" banner
-- and in search. Refused for everyone but a Superadmin — the client only
-- shows the switcher to a Superadmin, but the server is the gate.
CREATE OR REPLACE FUNCTION public.superadmin_org_list()
RETURNS TABLE (id uuid, name text, created_at timestamptz, people integer, demo integer, contact text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT public.is_superadmin() THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT o.id,
         o.name,
         o.created_at,
         count(p.id) FILTER (WHERE p.demo_batch IS NULL)::integer,
         count(p.id) FILTER (WHERE p.demo_batch IS NOT NULL)::integer,
         (SELECT p2.email
            FROM public.profiles p2
           WHERE p2.organization_id = o.id AND p2.demo_batch IS NULL
           ORDER BY public.org_role_rank(p2.org_role_id, p2.role) DESC, p2.created_at
           LIMIT 1)
    FROM public.organizations o
    LEFT JOIN public.profiles p ON p.organization_id = o.id
   GROUP BY o.id;
END;
$$;

REVOKE ALL ON FUNCTION public.superadmin_org_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.superadmin_org_list() TO authenticated, service_role;
