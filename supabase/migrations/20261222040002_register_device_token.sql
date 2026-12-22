-- =============================================================================
-- PUSH: A DEVICE TOKEN MOVES TO WHOEVER SIGNS IN ON THE PHONE
-- -----------------------------------------------------------------------------
-- The app upserted its FCM/APNs token on conflict (token). When user B signs
-- in on a phone user A used before (and A's row was never removed, e.g. the
-- app was reinstalled or A's sign-out failed), RLS ("Users manage own device
-- tokens") refuses to update A's row, the error was swallowed, and the phone
-- kept receiving A's pushes instead of B's.
--
-- register_device_token(token, platform): the token is removed from any other
-- user and stored for the signed-in user. One token = one phone = one person.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.register_device_token(p_token text, p_platform text)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_token IS NULL OR btrim(p_token) = '' OR length(p_token) > 4096 THEN
    RAISE EXCEPTION 'Invalid device token.' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_platform IS NULL OR p_platform NOT IN ('android', 'ios', 'web') THEN
    RAISE EXCEPTION 'Invalid platform.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  DELETE FROM public.device_tokens WHERE token = p_token AND user_id <> v_uid;
  INSERT INTO public.device_tokens (user_id, token, platform, updated_at)
  VALUES (v_uid, p_token, p_platform, now())
  ON CONFLICT (token) DO UPDATE
    SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, updated_at = now();
END;
$$;
REVOKE ALL ON FUNCTION public.register_device_token(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_device_token(text, text) TO authenticated;

NOTIFY pgrst, 'reload schema';
