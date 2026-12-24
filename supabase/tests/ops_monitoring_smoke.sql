-- Smoke test for 20261224010000 / 20261224020000. Run inside BEGIN … ROLLBACK:
-- raises on the first wrong result, prints "ops monitoring smoke: ok" otherwise.
DO $t$
DECLARE r record; n int; h jsonb; m text; s text;
BEGIN
  -- Uptime: down once, no repeat after the alert was sent, back up once.
  SELECT * INTO r FROM record_uptime('[{"target":"t1","ok":false,"status":500,"ms":10,"error":"HTTP 500"}]') WHERE target = 't1';
  ASSERT r.kind = 'down', 'down alert expected';
  PERFORM mark_uptime_alerted(r.id, 'down');
  SELECT count(*) INTO n FROM record_uptime('[{"target":"t1","ok":false,"status":500,"ms":10,"error":"HTTP 500"}]') WHERE target = 't1';
  ASSERT n = 0, 'no second down alert';
  SELECT * INTO r FROM record_uptime('[{"target":"t1","ok":true,"status":200,"ms":12}]') WHERE target = 't1';
  ASSERT r.kind = 'up', 'up alert expected';
  PERFORM mark_uptime_alerted(r.id, 'up');
  SELECT count(*) INTO n FROM record_uptime('[{"target":"t1","ok":true,"status":200,"ms":12}]') WHERE target = 't1';
  ASSERT n = 0, 'no second up alert';

  -- Errors: anon may call it; personal bits are removed; builds share a fingerprint.
  SET LOCAL ROLE anon;
  PERFORM log_client_error('action', 'Smoke', 'jan.novak@firma.cz 777123456 b3a1c2d4-1111-2222-3333-444455556666 in index-AbCd1234.js?token=abc',
    E'Smoke: jan.novak@firma.cz\n    at f (https://shiftella.app/assets/index-AbCd1234.js:1:234567)', '/profile/b3a1c2d4-1111-2222-3333-444455556666?x=1', 'web', '1.0.0');
  PERFORM log_client_error('action', 'Smoke', 'eva@firma.cz 777999888 c3a1c2d4-1111-2222-3333-444455556666 in index-ZzZz9999.js', '', '/x', 'web', '1.0.0');
  PERFORM log_client_error('nonsense', 'Smoke', 'x', '', '/x', 'web', '1.0.0');
  RESET ROLE;
  SELECT count(*), min(message), min(stack) INTO n, m, s FROM app_error_daily WHERE name = 'Smoke';
  ASSERT n = 1, 'one fingerprint expected, got ' || n || ': ' || (SELECT string_agg(message, ' / ') FROM app_error_daily WHERE name = 'Smoke');
  ASSERT m = '<email> <n> <id> in index-AbCd1234.js', 'message not scrubbed: ' || m;
  ASSERT s = 'at f (https://shiftella.app/assets/index-AbCd1234.js:1:234567)', 'stack: ' || s;
  ASSERT (SELECT count = 2 AND route = '/x' FROM app_error_daily WHERE name = 'Smoke'), 'count / route';

  -- Nobody but the service role reads any of it.
  ASSERT NOT has_table_privilege('anon', 'app_error_daily', 'SELECT') AND NOT has_table_privilege('authenticated', 'app_error_daily', 'SELECT');
  ASSERT NOT has_function_privilege('authenticated', 'ops_health(integer)', 'EXECUTE');
  ASSERT has_table_privilege('anon', 'app_updates', 'SELECT') AND NOT has_table_privilege('anon', 'profiles', 'SELECT');
  ASSERT has_table_privilege('authenticated', 'profiles', 'SELECT');

  h := ops_health(30);
  ASSERT (h->'security'->>'ok')::boolean, 'security: ' || (h->'security'->'checks')::text;
  ASSERT jsonb_array_length(h->'errors'->'groups') >= 1 AND jsonb_array_length(h->'jobs') >= 10;
  -- The check notices a mistake.
  EXECUTE 'CREATE TABLE public.zz_open (a int)';
  EXECUTE 'GRANT SELECT ON public.zz_open TO anon';
  ASSERT NOT (ops_security_check()->>'ok')::boolean, 'open table not noticed';
  PERFORM ops_cleanup();
END
$t$;
SELECT 'ops monitoring smoke: ok' AS result, left((ops_health(30) - 'jobs')::text, 1500) AS sample;
