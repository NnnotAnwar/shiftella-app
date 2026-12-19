-- =============================================================================
-- TELEGRAM — Slovak + Ukrainian in the bot
-- -----------------------------------------------------------------------------
-- Server copy (push + Telegram) now exists in en / cs / sk / uk, so the bot's
-- own language (telegram_links.language) may be any of the four:
--   • the column accepts sk + uk;
--   • a new link takes the Telegram client's language as is (sk stays sk, uk/ua
--     → uk) instead of folding sk into cs and uk into en;
--   • /language and the 🌐 picker may set sk + uk.
-- Existing links keep their value (cs / en); the app language still wins until
-- the person picks one in the bot.
-- =============================================================================

DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'public.telegram_links'::regclass
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%language%'
  LOOP
    EXECUTE format('ALTER TABLE public.telegram_links DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.telegram_links
  ADD CONSTRAINT telegram_links_language_check
  CHECK (language IN ('en', 'cs', 'sk', 'uk'));

-- Same as 20261124150000_telegram_bot, except the language mapping.
CREATE OR REPLACE FUNCTION public.telegram_link_consume(p_code text, p_chat_id bigint, p_username text, p_language text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid  uuid;
  v_lang text := CASE
    WHEN lower(coalesce(p_language, '')) ~ '^cs' THEN 'cs'
    WHEN lower(coalesce(p_language, '')) ~ '^sk' THEN 'sk'
    WHEN lower(coalesce(p_language, '')) ~ '^(uk|ua)' THEN 'uk'
    ELSE 'en' END;
BEGIN
  IF p_code IS NULL OR p_code !~ '^[a-f0-9]{40}$' OR p_chat_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid');
  END IF;
  DELETE FROM public.telegram_link_codes
   WHERE code_hash = encode(sha256(convert_to(p_code, 'UTF8')), 'hex') AND expires_at > now()
  RETURNING user_id INTO v_uid;
  IF v_uid IS NULL THEN RETURN jsonb_build_object('ok', false, 'reason', 'invalid'); END IF;

  -- Activity-log entries are made by the person linking.
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);

  -- A chat belongs to one account: a re-link from another account moves it.
  DELETE FROM public.telegram_links WHERE chat_id = p_chat_id AND user_id <> v_uid;
  INSERT INTO public.telegram_links (user_id, chat_id, username, language)
  VALUES (v_uid, p_chat_id, NULLIF(left(btrim(p_username), 64), ''), v_lang)
  ON CONFLICT (user_id) DO UPDATE
    SET chat_id = EXCLUDED.chat_id, username = EXCLUDED.username, language = EXCLUDED.language,
        linked_at = now(), muted = false;

  RETURN jsonb_build_object('ok', true, 'first_name', (SELECT first_name FROM public.profiles WHERE id = v_uid));
END;
$$;
REVOKE ALL ON FUNCTION public.telegram_link_consume(text, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_link_consume(text, bigint, text, text) TO service_role;

-- The bot's language for this chat ('cs' | 'en' | 'sk' | 'uk'). True when the chat is linked.
CREATE OR REPLACE FUNCTION public.telegram_set_language(p_chat_id bigint, p_language text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_language IS NULL OR p_language NOT IN ('cs', 'en', 'sk', 'uk') THEN
    RAISE EXCEPTION 'Unknown language.' USING ERRCODE = 'check_violation';
  END IF;
  UPDATE public.telegram_links SET language = p_language, language_chosen = true WHERE chat_id = p_chat_id;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.telegram_set_language(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_set_language(bigint, text) TO service_role;

NOTIFY pgrst, 'reload schema';
