import { useState, useEffect, useCallback, type SyntheticEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthContext } from '@features/auth/AuthContext';
import { can } from '@shared/auth/permissions';
import { userError } from '@shared/utils/userError';
import { authService } from '@features/auth/authService';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { haptics } from '@shared/utils/haptics';
import { formatDateInText } from '@shared/utils/date';
import { formatPhone, normalizePhone, normalizeTelegram } from '@shared/utils/contacts';
import type { NameChangeRequest } from '@shared/types';

/**
 * --- useProfileEditing ---
 * All self-service profile-editing state + handlers, extracted from SettingsPage
 * so the Settings screen and the inline editor on the Profile page share one
 * source of truth for the rules:
 *  - Username is self-service but limited to once every 7 days.
 *  - People without Members → change cannot edit their own name — they file a
 *    request an admin approves. Members → change holders edit names directly
 *    (the same rule as enforce_profile_self_edit in the database; custom roles
 *    included — a fixed level used to disagree with it both ways).
 *  - Phone and Telegram are optional and always self-service; the whole
 *    organization sees them. Clearing a field removes it.
 */

const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function useProfileEditing() {
    const { user, refreshUser } = useAuthContext();
    const t = useTranslation();
    const qc = useQueryClient();
    const isStaff = !can(user, 'members.manage');
    // The Profile page reads ['profile', id] — refresh it with the signed-in user.
    const refreshProfile = async () => {
        await refreshUser();
        if (user) await qc.invalidateQueries({ queryKey: ['profile', user.id] });
        void qc.invalidateQueries({ queryKey: ['colleagues'] });
    };

    // username (self-service, weekly limited)
    const [username, setUsername] = useState(user?.username ?? '');
    const [busyUser, setBusyUser] = useState(false);
    const [userErr, setUserErr] = useState<string | null>(null);
    const [userSaved, setUserSaved] = useState(false);

    // name (admins edit directly)
    const [firstName, setFirstName] = useState(user?.first_name ?? '');
    const [lastName, setLastName] = useState(user?.last_name ?? '');
    const [busyName, setBusyName] = useState(false);
    const [nameErr, setNameErr] = useState<string | null>(null);
    const [nameSaved, setNameSaved] = useState(false);

    // contacts (self-service, visible to the organization)
    const [phone, setPhone] = useState(user?.phone ? formatPhone(user.phone) : '');
    const [telegram, setTelegram] = useState(user?.telegram_username ?? '');
    const [busyContacts, setBusyContacts] = useState(false);
    const [contactsErr, setContactsErr] = useState<{ field: 'phone' | 'telegram' | null; message: string } | null>(null);
    const [contactsSaved, setContactsSaved] = useState(false);

    // name change request (staff)
    const [latestRequest, setLatestRequest] = useState<NameChangeRequest | null>(null);
    const [showRequest, setShowRequest] = useState(false);
    const [reqFirst, setReqFirst] = useState(user?.first_name ?? '');
    const [reqLast, setReqLast] = useState(user?.last_name ?? '');
    const [reqNote, setReqNote] = useState('');
    const [busyReq, setBusyReq] = useState(false);
    const [reqErr, setReqErr] = useState<string | null>(null);

    const loadRequest = useCallback(async () => {
        if (!user || !isStaff) return;
        try {
            setLatestRequest(await authService.getMyLatestNameRequest(user.id));
        } catch (err) {
            console.error('Failed to load name request:', err);
        }
    }, [user, isStaff]);

    // Initial load (inline async so we don't call a setState-callback directly in
    // the effect body). Handlers reuse loadRequest() to refresh after an action.
    useEffect(() => {
        if (!user || !isStaff) return;
        let active = true;
        (async () => {
            try {
                const req = await authService.getMyLatestNameRequest(user.id);
                if (active) setLatestRequest(req);
            } catch (err) {
                console.error('Failed to load name request:', err);
            }
        })();
        return () => {
            active = false;
        };
    }, [user, isStaff]);

    // Captured once at mount (clock reads must not happen during render).
    const [nowTs] = useState(() => Date.now());

    // --- username weekly limit ---
    const lastChanged = user?.username_changed_at ? new Date(user.username_changed_at).getTime() : null;
    const nextAllowedAt = lastChanged ? lastChanged + WEEK_MS : null;
    const usernameLocked = nextAllowedAt ? nowTs < nextAllowedAt : false;
    const nextAllowedStr = nextAllowedAt
        ? formatDateInText(new Date(nextAllowedAt).toISOString())
        : '';

    const normalizedUsername = username.trim().toLowerCase();
    const usernameDirty = normalizedUsername !== (user?.username ?? '');

    const saveUsername = async (e: SyntheticEvent) => {
        e.preventDefault();
        if (!user) return;
        setUserErr(null);
        setUserSaved(false);
        if (!USERNAME_RE.test(normalizedUsername)) {
            setUserErr(t('profile.editor.usernameInvalid'));
            return;
        }
        setBusyUser(true);
        const { error } = await authService.updateProfile(user.id, { username: normalizedUsername });
        if (error) {
            setUserErr(
                error.code === '23505'
                    ? t('profile.editor.usernameTaken')
                    : userError(error, t, 'profile.editor.usernameError'),
            );
            setBusyUser(false);
            return;
        }
        await refreshProfile();
        setUsername(normalizedUsername);
        setBusyUser(false);
        setUserSaved(true);
        haptics.success();
    };

    // --- name (admins) ---
    const nameDirty = firstName.trim() !== (user?.first_name ?? '') || lastName.trim() !== (user?.last_name ?? '');

    const saveName = async (e: SyntheticEvent) => {
        e.preventDefault();
        if (!user) return;
        setNameErr(null);
        setNameSaved(false);
        setBusyName(true);
        const { error } = await authService.updateProfile(user.id, {
            first_name: firstName.trim() || null,
            last_name: lastName.trim() || null,
        });
        if (error) {
            setNameErr(userError(error, t, 'profile.editor.nameError'));
            setBusyName(false);
            return;
        }
        await refreshProfile();
        setBusyName(false);
        setNameSaved(true);
        haptics.success();
    };

    // --- contacts ---
    const nextPhone = phone.trim() ? normalizePhone(phone) : null;
    const nextTelegram = telegram.trim() ? normalizeTelegram(telegram) : null;
    const contactsDirty =
        (phone.trim() ? nextPhone !== (user?.phone ?? null) : !!user?.phone) ||
        (telegram.trim() ? nextTelegram !== (user?.telegram_username ?? null) : !!user?.telegram_username);

    const saveContacts = async (e: SyntheticEvent) => {
        e.preventDefault();
        if (!user) return;
        setContactsErr(null);
        setContactsSaved(false);
        if (phone.trim() && !nextPhone) {
            setContactsErr({ field: 'phone', message: t('profile.editor.phoneInvalid') });
            return;
        }
        if (telegram.trim() && !nextTelegram) {
            setContactsErr({ field: 'telegram', message: t('profile.editor.telegramInvalid') });
            return;
        }
        setBusyContacts(true);
        const { error } = await authService.updateProfile(user.id, { phone: nextPhone, telegram_username: nextTelegram });
        if (error) {
            setContactsErr({ field: null, message: userError(error, t, 'profile.editor.contactsError') });
            setBusyContacts(false);
            return;
        }
        await refreshProfile();
        setPhone(nextPhone ? formatPhone(nextPhone) : '');
        setTelegram(nextTelegram ?? '');
        setBusyContacts(false);
        setContactsSaved(true);
        haptics.success();
    };

    // --- name change request (staff) ---
    const submitRequest = async (e: SyntheticEvent) => {
        e.preventDefault();
        setReqErr(null);
        if (!reqFirst.trim() && !reqLast.trim()) {
            setReqErr(t('profile.editor.requestEmpty'));
            return;
        }
        setBusyReq(true);
        try {
            await authService.requestNameChange(reqFirst.trim(), reqLast.trim(), reqNote.trim() || null);
            setShowRequest(false);
            setReqNote('');
            await loadRequest();
        } catch (err) {
            setReqErr(
                /already have a pending/i.test(err instanceof Error ? err.message : '')
                    ? t('profile.editor.requestPendingExists')
                    : /matches your current name/i.test(err instanceof Error ? err.message : '')
                      ? t('profile.editor.requestSameName')
                      : userError(err, t, 'profile.editor.requestError'),
            );
        } finally {
            setBusyReq(false);
        }
    };

    const cancelRequest = async () => {
        if (!latestRequest) return;
        setBusyReq(true);
        try {
            await authService.cancelNameChange(latestRequest.id);
            await loadRequest();
        } catch (err) {
            setReqErr(userError(err, t, 'profile.editor.cancelError'));
        } finally {
            setBusyReq(false);
        }
    };

    const openRequest = () => {
        setReqFirst(user?.first_name ?? '');
        setReqLast(user?.last_name ?? '');
        setReqErr(null);
        setShowRequest(true);
    };

    const closeRequest = () => {
        setShowRequest(false);
        setReqErr(null);
    };

    const pending = latestRequest?.status === 'pending' ? latestRequest : null;

    return {
        user,
        isStaff,
        // username
        username, setUsername, busyUser, userErr, userSaved,
        usernameLocked, nextAllowedStr, usernameDirty, saveUsername,
        // name (admins)
        firstName, setFirstName, lastName, setLastName,
        busyName, nameErr, nameSaved, nameDirty, saveName,
        // contacts
        phone, setPhone, telegram, setTelegram,
        busyContacts, contactsErr, contactsSaved, contactsDirty, saveContacts,
        // name request (staff)
        latestRequest, pending, showRequest, setShowRequest,
        reqFirst, setReqFirst, reqLast, setReqLast, reqNote, setReqNote,
        busyReq, reqErr, submitRequest, cancelRequest, openRequest, closeRequest,
    };
}
