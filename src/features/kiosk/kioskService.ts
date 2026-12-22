import { z } from 'zod';
import { supabase, kioskClient } from '@shared/api/supabaseClient';

/**
 * --- KIOSK SERVICE ---
 * Two sides:
 *  • the tablet (`kiosk_pair`, `kiosk_info`, `kiosk_board`, `kiosk_clock`) —
 *    anonymous calls through kioskClient(); the one-time pairing code, then the
 *    device token, are its only credentials (a signed-in session is ignored);
 *  • the signed-in app — adding (code) / listing / removing tablets (Locations
 *    "change"), and the member's own PIN (set / clear / status).
 * See supabase/migrations/20261215120000_kiosk_clock_in.sql.
 */

const KioskMemberSchema = z.object({
    id: z.string(),
    name: z.string(),
    has_pin: z.boolean(),
    // Profile photo path (since 20261219160000; absent from an older server).
    avatar: z.string().nullable().optional(),
});
export type KioskMember = z.infer<typeof KioskMemberSchema>;

const KioskInfoSchema = z.union([
    z.object({
        ok: z.literal(true),
        device: z.object({ id: z.string(), label: z.string(), show_board: z.boolean() }),
        location: z.object({ id: z.string(), name: z.string() }),
        organization: z.string().nullable().optional(),
        members: z.array(KioskMemberSchema),
    }),
    z.object({ ok: z.literal(false), error: z.string() }),
]);
export type KioskInfo = z.infer<typeof KioskInfoSchema>;

const KioskBoardShiftSchema = z.object({
    user_id: z.string(),
    name: z.string(),
    starts_at: z.string(),
    ends_at: z.string(),
    arrived_at: z.string().nullable(),
    status: z.enum(['arrived', 'late', 'upcoming']),
});
export type KioskBoardShift = z.infer<typeof KioskBoardShiftSchema>;

/** One location on the Today tab (board_scope 'organization' lists them all, own first). */
const KioskBoardSectionSchema = z.object({
    id: z.string(),
    name: z.string(),
    own: z.boolean(),
    present: z.array(z.object({ id: z.string(), name: z.string(), since: z.string() })),
    today: z.array(KioskBoardShiftSchema),
});
export type KioskBoardSection = z.infer<typeof KioskBoardSectionSchema>;
export type KioskBoardScope = 'location' | 'organization';

const KioskBoardSchema = z.union([
    z.object({
        ok: z.literal(true),
        show_board: z.literal(true),
        present: z.array(z.object({ id: z.string(), since: z.string() })),
        today: z.array(KioskBoardShiftSchema),
        // Since 20261215170000; absent from an older server.
        scope: z.enum(['location', 'organization']).optional(),
        locations: z.array(KioskBoardSectionSchema).optional(),
    }),
    z.object({ ok: z.literal(true), show_board: z.literal(false) }),
    z.object({ ok: z.literal(false), error: z.string() }),
]);
export type KioskBoard = z.infer<typeof KioskBoardSchema>;

const KioskClockSchema = z.union([
    z.object({
        ok: z.literal(true),
        action: z.enum(['in', 'out']),
        name: z.string(),
        at: z.string(),
        started_at: z.string(),
        worked_minutes: z.number().nullable().optional(),
    }),
    z.object({
        ok: z.literal(false),
        error: z.string(),
        locked_until: z.string().nullable().optional(),
        started_at: z.string().nullable().optional(),
        ended_at: z.string().nullable().optional(),
        name: z.string().nullable().optional(),
    }),
]);
export type KioskClockResult = z.infer<typeof KioskClockSchema>;
/** Server answers plus `offline` when the request never got through. */
export type KioskError = 'invalid' | 'unpaired' | 'plan' | 'rate_limited' | 'device_locked' | 'locked' | 'wrong_pin' | 'not_member' | 'too_soon' | 'just_out' | 'offline' | 'network_required' | 'already_in';

const KioskPairSchema = z.union([
    z.object({ ok: z.literal(true), token: z.string(), label: z.string(), location: z.string().nullable().optional() }),
    z.object({ ok: z.literal(false), error: z.string() }),
]);
export type KioskPairResult = z.infer<typeof KioskPairSchema>;

const PairingCodeSchema = z.object({ id: z.string(), code: z.string(), expires_at: z.string() });
export type KioskPairingCode = z.infer<typeof PairingCodeSchema>;

export interface KioskDevice {
    id: string;
    location_id: string;
    location_name: string;
    label: string;
    created_at: string;
    created_by_name: string | null;
    /** null = waiting for the tablet to enter its code. */
    paired_at: string | null;
    last_seen_at: string | null;
    code_expires_at: string | null;
    show_board: boolean;
    /** From the venue network on the last call? null = the location doesn't check. */
    last_seen_on_site: boolean | null;
    /** Last call from outside the venue network (null = never). */
    last_off_site_at: string | null;
    /** Today tab: the tablet's own location, or every location of the organization. */
    board_scope: KioskBoardScope;
}

/** Thrown for a request that never reached the server (no network, DNS, CSP…). */
export class KioskOfflineError extends Error {
    constructor() {
        super('offline');
        this.name = 'KioskOfflineError';
    }
}

/**
 * kiosk_clock hit the one-open-shift-per-person index (23505): the member
 * clocked in on their phone at the same moment. Answered as `already_in`.
 */
export class KioskAlreadyInError extends Error {
    constructor() {
        super('already_in');
        this.name = 'KioskAlreadyInError';
    }
}

async function kioskRpc<T>(fn: string, args: Record<string, unknown>, schema: z.ZodType<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new KioskOfflineError();
    let res: { data: unknown; error: { message?: string; code?: string } | null };
    try {
        res = await kioskClient().rpc(fn, args);
    } catch {
        throw new KioskOfflineError();
    }
    if (res.error) {
        // supabase-js reports a failed fetch as an error object, not a throw.
        if (/fetch|network|load failed/i.test(res.error.message ?? '')) throw new KioskOfflineError();
        if (res.error.code === '23505') throw new KioskAlreadyInError();
        throw new Error(res.error.message ?? 'Kiosk request failed.');
    }
    return schema.parse(res.data);
}

/** kiosk_clock, with a clock-in race (see KioskAlreadyInError) as a normal refusal. */
async function kioskClock(token: string, userId: string, pin: string): Promise<KioskClockResult> {
    try {
        return await kioskRpc('kiosk_clock', { p_token: token, p_user: userId, p_pin: pin }, KioskClockSchema);
    } catch (e) {
        if (e instanceof KioskAlreadyInError) return { ok: false, error: 'already_in' };
        throw e;
    }
}

export const kioskService = {
    // --- the tablet ----------------------------------------------------------------
    /** Trade the one-time code for the device token (returned once). */
    pair: (code: string) => kioskRpc('kiosk_pair', { p_code: code }, KioskPairSchema),
    info: (token: string) => kioskRpc('kiosk_info', { p_token: token }, KioskInfoSchema),
    clock: kioskClock,
    /** Who is at work here + today's published rota (unless the device hides it). */
    board: (token: string) => kioskRpc('kiosk_board', { p_token: token }, KioskBoardSchema),
    /** Short-lived links to members' photos (the tablet can't read the private bucket). */
    async avatarLinks(token: string, paths: string[]): Promise<Record<string, string>> {
        if (paths.length === 0) return {};
        const { data, error } = await kioskClient().functions.invoke('kiosk-avatars', { body: { token, paths } });
        if (error || !data || typeof data !== 'object') return {};
        const urls = (data as { urls?: unknown }).urls;
        return urls && typeof urls === 'object' ? (urls as Record<string, string>) : {};
    },

    // --- managers: devices -------------------------------------------------------------
    /** A pending kiosk for a location + its one-time pairing code (valid 10 min). */
    async create(locationId: string, label: string | null): Promise<KioskPairingCode> {
        const { data, error } = await supabase.rpc('kiosk_create', { p_location: locationId, p_label: label });
        if (error) throw error;
        return PairingCodeSchema.parse(data);
    },
    /** A fresh code for a kiosk that hasn't paired yet. */
    async newCode(deviceId: string): Promise<KioskPairingCode> {
        const { data, error } = await supabase.rpc('kiosk_new_code', { p_device: deviceId });
        if (error) throw error;
        return PairingCodeSchema.parse(data);
    },
    async list(locationId: string | null): Promise<KioskDevice[]> {
        const { data, error } = await supabase.rpc('kiosk_devices_list', { p_location: locationId });
        if (error) throw error;
        return (data ?? []) as KioskDevice[];
    },
    async setShowBoard(deviceId: string, on: boolean): Promise<void> {
        const { error } = await supabase.rpc('kiosk_set_show_board', { p_device: deviceId, p_on: on });
        if (error) throw error;
    },
    async setBoardScope(deviceId: string, scope: KioskBoardScope): Promise<void> {
        const { error } = await supabase.rpc('kiosk_set_board_scope', { p_device: deviceId, p_scope: scope });
        if (error) throw error;
    },
    async revoke(deviceId: string): Promise<void> {
        const { error } = await supabase.rpc('kiosk_revoke', { p_device: deviceId });
        if (error) throw error;
    },

    // --- members: PIN ------------------------------------------------------------------
    async pinStatus(userId: string): Promise<boolean> {
        const { data, error } = await supabase.rpc('kiosk_pin_status', { p_user: userId });
        if (error) throw error;
        return data === true;
    },
    /**
     * Should the signed-in member set a PIN now? (no PIN, a paired tablet where
     * they'd appear, a plan with the kiosk; never a Superadmin — 20261215190000).
     */
    async pinNeeded(): Promise<boolean> {
        const { data, error } = await supabase.rpc('kiosk_pin_needed');
        if (error) throw error;
        return data === true;
    },
    async setPin(pin: string): Promise<void> {
        const { error } = await supabase.rpc('set_kiosk_pin', { p_pin: pin });
        if (error) throw error;
    },
    async clearPin(userId: string): Promise<void> {
        const { error } = await supabase.rpc('clear_kiosk_pin', { p_user: userId });
        if (error) throw error;
    },
};
