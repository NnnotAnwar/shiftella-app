-- =============================================================================
-- PROFILE CONTACTS: phone number and Telegram username
-- -----------------------------------------------------------------------------
-- Both are optional and typed in by the member in their own profile. Everyone in
-- the organization sees them: profiles_select already lets members read their
-- organization's profiles, and profiles_update lets them edit their own row, so
-- no policy changes. Never shown on the kiosk (kiosk_info picks its columns).
--
-- Not the same thing as telegram_links.username: that one belongs to the bot
-- link, is private to its owner and is not copied here.
--
-- Stored normalized by the app (src/shared/utils/contacts.ts): the phone in
-- E.164 (+420601234567), Telegram without the @.
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text
    CONSTRAINT profiles_phone_format CHECK (phone ~ '^\+[1-9][0-9]{6,14}$'),
  ADD COLUMN IF NOT EXISTS telegram_username text
    CONSTRAINT profiles_telegram_username_format CHECK (telegram_username ~ '^[A-Za-z][A-Za-z0-9_]{3,31}$');

COMMENT ON COLUMN public.profiles.phone IS
  'Optional contact phone in E.164 (+420601234567), entered by the member; visible to their organization.';
COMMENT ON COLUMN public.profiles.telegram_username IS
  'Optional Telegram username without @, entered by the member; visible to their organization. Unrelated to the bot link (telegram_links).';

-- GDPR export: the two columns are in the file already (to_jsonb of the row);
-- only the section's description changes. Same function as in
-- 20261222070001_export_my_data_audit_subject.sql otherwise.
CREATE OR REPLACE FUNCTION public.export_my_data()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'exported_at', now(),
    'user_id', uid,
    'sections', jsonb_build_object(
      'profile', 'Your profile: name, username, e-mail, phone, Telegram username, role, avatar, organization.',
      'organization', 'The organization you belong to (name only).',
      'worked_shifts', 'Your clock-ins and clock-outs (time records).',
      'scheduled_shifts', 'Shifts planned for you in the rota.',
      'shift_confirmations', 'Planned shifts you confirmed.',
      'rota_acknowledgements', 'Months of the rota you marked as read.',
      'rota_changes', 'Months whose rota changed for you after you read it.',
      'availability', 'Days and times you said you can or would like to work.',
      'time_off', 'Your leave and absence requests and their decisions.',
      'leave_settings', 'Your weekly hours and yearly vacation entitlement.',
      'leave_adjustments', 'Manual changes to your leave balances.',
      'swaps', 'Shift swaps you offered, received or took.',
      'open_shifts_claimed', 'Open shifts you took.',
      'requests', 'Your other requests (role, other, complaint).',
      'name_change_requests', 'Your name change requests.',
      'wages', 'Hourly rates recorded for you.',
      'payroll', 'Your personal number for payroll.',
      'documents', 'Your employee documents (metadata; files download from Profile → Documents).',
      'locations', 'Locations whose rota you are on.',
      'venue_network_exemptions', 'Locations where you may clock in off the venue network.',
      'kiosk', 'Whether you have a kiosk PIN, and wrong-PIN lockouts (never the PIN).',
      'announcements_posted', 'Announcements you posted.',
      'announcements_read', 'Announcements you opened.',
      'shift_notes', 'Shift notes you wrote.',
      'shift_notes_read', 'Shift notes you opened.',
      'notification_settings', 'Your notification switches and language.',
      'push_devices', 'Devices registered for push notifications (no tokens).',
      'calendar_feed', 'Whether you have a calendar feed link (no token).',
      'telegram', 'Your linked Telegram account and its switches.',
      'daily_digests', 'Days a morning summary was sent to you.',
      'activity_about_you', 'Activity log entries about you.',
      'feedback', 'Feedback you sent us.'
    ),
    'profile', (SELECT to_jsonb(p) - 'demo_batch' FROM profiles p WHERE p.id = uid),
    'organization', (
      SELECT jsonb_build_object('id', o.id, 'name', o.name)
      FROM profiles p JOIN organizations o ON o.id = p.organization_id
      WHERE p.id = uid
    ),
    'worked_shifts', COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.started_at DESC) FROM shifts s WHERE s.user_id = uid), '[]'::jsonb),
    'scheduled_shifts', COALESCE((SELECT jsonb_agg(to_jsonb(s) - 'demo_batch' ORDER BY s.starts_at DESC) FROM scheduled_shifts s WHERE s.user_id = uid), '[]'::jsonb),
    'shift_confirmations', COALESCE((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.confirmed_at DESC) FROM shift_confirmations c WHERE c.user_id = uid), '[]'::jsonb),
    'rota_acknowledgements', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.month_start DESC) FROM rota_acknowledgements r WHERE r.user_id = uid), '[]'::jsonb),
    'rota_changes', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.month_start DESC) FROM rota_changes r WHERE r.user_id = uid), '[]'::jsonb),
    'availability', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC) FROM availability a WHERE a.user_id = uid), '[]'::jsonb),
    'time_off', COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.starts_on DESC) FROM time_off t WHERE t.user_id = uid), '[]'::jsonb),
    'leave_settings', COALESCE((SELECT jsonb_agg(to_jsonb(l)) FROM member_leave l WHERE l.user_id = uid), '[]'::jsonb),
    'leave_adjustments', COALESCE((SELECT jsonb_agg(to_jsonb(l) ORDER BY l.created_at DESC) FROM leave_adjustments l WHERE l.user_id = uid), '[]'::jsonb),
    'swaps', COALESCE((
      SELECT jsonb_agg(to_jsonb(w) ORDER BY w.created_at DESC) FROM shift_swaps w
      WHERE w.from_user = uid OR w.to_user = uid OR w.taker_id = uid
    ), '[]'::jsonb),
    'open_shifts_claimed', COALESCE((SELECT jsonb_agg(to_jsonb(o) ORDER BY o.starts_at DESC) FROM open_shifts o WHERE o.claimed_by = uid), '[]'::jsonb),
    'requests', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC) FROM member_requests r WHERE r.user_id = uid), '[]'::jsonb),
    'name_change_requests', COALESCE((SELECT jsonb_agg(to_jsonb(n) ORDER BY n.created_at DESC) FROM name_change_requests n WHERE n.user_id = uid), '[]'::jsonb),
    'wages', COALESCE((SELECT jsonb_agg(to_jsonb(w) ORDER BY w.effective_from DESC) FROM member_wages w WHERE w.user_id = uid), '[]'::jsonb),
    'payroll', COALESCE((SELECT jsonb_agg(to_jsonb(m)) FROM member_payroll m WHERE m.user_id = uid), '[]'::jsonb),
    'documents', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'doc_type', d.doc_type, 'name', d.name, 'mime_type', d.mime_type,
        'size_bytes', d.size_bytes, 'valid_until', d.valid_until, 'uploaded_by', d.uploaded_by, 'created_at', d.created_at
      ) ORDER BY d.created_at DESC)
      FROM member_documents d WHERE d.user_id = uid
    ), '[]'::jsonb),
    'locations', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('location_id', r.location_id, 'location', l.name, 'added_at', r.created_at) ORDER BY l.name)
      FROM location_roster r LEFT JOIN locations l ON l.id = r.location_id WHERE r.user_id = uid
    ), '[]'::jsonb),
    'venue_network_exemptions', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('location_id', e.location_id, 'location', l.name, 'created_at', e.created_at))
      FROM location_network_exemptions e LEFT JOIN locations l ON l.id = e.location_id WHERE e.user_id = uid
    ), '[]'::jsonb),
    'kiosk', jsonb_build_object(
      'has_pin', EXISTS (SELECT 1 FROM member_kiosk_pin k WHERE k.user_id = uid),
      'pin_changed_at', (SELECT k.updated_at FROM member_kiosk_pin k WHERE k.user_id = uid),
      'wrong_pin_lockouts', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('fails', a.fails, 'window_start', a.window_start, 'locked_until', a.locked_until))
        FROM kiosk_pin_attempts a WHERE a.user_id = uid
      ), '[]'::jsonb)
    ),
    'announcements_posted', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC) FROM announcements a WHERE a.author_id = uid), '[]'::jsonb),
    'announcements_read', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.read_at DESC) FROM announcement_reads r WHERE r.user_id = uid), '[]'::jsonb),
    'shift_notes', COALESCE((SELECT jsonb_agg(to_jsonb(n) - 'demo_batch' ORDER BY n.created_at DESC) FROM shift_notes n WHERE n.author_id = uid), '[]'::jsonb),
    'shift_notes_read', COALESCE((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.read_at DESC) FROM shift_note_reads r WHERE r.user_id = uid), '[]'::jsonb),
    'notification_settings', (SELECT to_jsonb(n) FROM notification_preferences n WHERE n.user_id = uid),
    'push_devices', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('platform', t.platform, 'registered_at', t.created_at, 'updated_at', t.updated_at))
      FROM device_tokens t WHERE t.user_id = uid
    ), '[]'::jsonb),
    'calendar_feed', jsonb_build_object(
      'has_link', EXISTS (SELECT 1 FROM calendar_feeds c WHERE c.user_id = uid),
      'created_at', (SELECT c.created_at FROM calendar_feeds c WHERE c.user_id = uid)
    ),
    'telegram', (SELECT to_jsonb(t) FROM telegram_links t WHERE t.user_id = uid),
    'daily_digests', COALESCE((SELECT jsonb_agg(d.day ORDER BY d.day DESC) FROM daily_digest_sent d WHERE d.user_id = uid), '[]'::jsonb),
    'activity_about_you', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC) FROM shift_audit_log a WHERE a.target_user_id = uid OR a.subject_id = uid), '[]'::jsonb),
    'feedback', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'kind', f.kind, 'message', f.message, 'may_contact', f.may_contact, 'route', f.route, 'app_version', f.app_version,
        'language', f.language, 'user_agent', f.user_agent, 'status', f.status, 'created_at', f.created_at
      ) ORDER BY f.created_at DESC)
      FROM app_feedback f WHERE f.user_id = uid
    ), '[]'::jsonb)
  );
END;
$$;

COMMENT ON FUNCTION public.export_my_data() IS
  'GDPR export for the signed-in user: every personal-data category, one key each; no tokens, PIN hashes or other people''s rows.';

REVOKE ALL ON FUNCTION public.export_my_data() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_my_data() TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
