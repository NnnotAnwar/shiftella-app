-- =============================================================================
-- TELEGRAM /news: ONLY THE ANNOUNCEMENTS THE LINKED PERSON MAY SEE
-- -----------------------------------------------------------------------------
-- The bot's /news read the organization's latest announcements with the
-- service role, filtered by organization only. Announcements for one location
-- or one role (20261124180000_announcement_audience.sql) reached everybody who
-- typed /news.
--
-- telegram_news(chat, limit) acts as the linked user (_telegram_act_as, like
-- every other telegram_* RPC) and applies the announcements_select policy:
-- people who may post announcements and the author see all of the
-- organization's announcements, everyone else only those whose audience
-- (location roster / role) they are in. Newest first, at most 20.
-- Returns NULL when the chat isn't linked, else a JSON array of
-- {title, body, pinned, created_at}.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.telegram_news(p_chat_id bigint, p_limit integer DEFAULT 3)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid    uuid := public._telegram_act_as(p_chat_id);
  v_org    uuid;
  v_poster boolean;
BEGIN
  IF v_uid IS NULL THEN RETURN NULL; END IF;
  v_org := public.get_my_org_id();
  IF v_org IS NULL THEN RETURN '[]'::jsonb; END IF;
  -- = announcements_select: posters (and a Superadmin) see every announcement of the org.
  v_poster := public.is_superadmin() OR public.has_permission('announcements', 'write');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('title', x.title, 'body', x.body, 'pinned', x.pinned, 'created_at', x.created_at)
                     ORDER BY x.created_at DESC)
      FROM (
        SELECT a.title, a.body, a.pinned, a.created_at
          FROM public.announcements a
         WHERE a.organization_id = v_org
           AND (v_poster
                OR a.author_id = v_uid
                OR public.in_announcement_audience(v_uid, a.organization_id, a.location_id, a.org_role_id))
         ORDER BY a.created_at DESC
         LIMIT LEAST(GREATEST(COALESCE(p_limit, 3), 1), 20)
      ) x), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.telegram_news(bigint, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_news(bigint, integer) TO service_role;

NOTIFY pgrst, 'reload schema';
