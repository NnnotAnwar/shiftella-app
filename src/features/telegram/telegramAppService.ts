import { z } from 'zod';
import { kioskClient } from '@shared/api/supabaseClient';

/**
 * --- TELEGRAM MINI APP SERVICE ---
 * Talks to the telegram-app edge function with Telegram's signed launch data
 * (X-Telegram-Init-Data). No Supabase session: the session-less client sends
 * the call as anon, whatever the device may be signed in as.
 * See supabase/functions/telegram-app/index.ts.
 */

const ShiftSchema = z.object({
    id: z.string(),
    starts_at: z.string(),
    ends_at: z.string(),
    all_day: z.boolean(),
    location: z.string().nullable(),
    confirmed: z.boolean(),
});

const TimeSlotSchema = z.object({
    starts_at: z.string(),
    ends_at: z.string(),
    all_day: z.boolean(),
    location: z.string().nullable().optional(),
});

const TeamMemberSchema = TimeSlotSchema.extend({ name: z.string() });

const OpenShiftSchema = z.object({
    id: z.string(),
    starts_at: z.string(),
    ends_at: z.string(),
    role: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    location: z.string().nullable().optional(),
    busy: z.boolean().optional(),
});

const BriefSchema = z.object({
    day: z.string(),
    shifts: z.array(TeamMemberSchema),
    away: z.array(z.object({ name: z.string(), kind: z.string(), until: z.string() })),
    open: z.array(z.object({ starts_at: z.string(), ends_at: z.string(), location: z.string().nullable().optional(), role: z.string().nullable().optional() })),
    forgot: z.array(z.object({ name: z.string(), started_at: z.string() })),
    requests: z.number().nullable().optional(),
});

const RequestSchema = z.object({
    kind: z.enum(['timeoff', 'name', 'swap', 'member']),
    id: z.string(),
    who: z.string().nullable().optional(),
    type: z.string().nullable().optional(),
    starts_on: z.string().optional(),
    ends_on: z.string().optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    taker: z.string().nullable().optional(),
    starts_at: z.string().optional(),
    ends_at: z.string().optional(),
    all_day: z.boolean().optional(),
    location: z.string().nullable().optional(),
    subject: z.string().nullable().optional(),
    role: z.string().nullable().optional(),
});

export const HomeSchema = z.object({
    me: z.object({ first_name: z.string().nullable(), language: z.string(), can_review: z.boolean() }),
    shifts: z.array(ShiftSchema),
    today: z.object({ mine: z.array(TimeSlotSchema), team: z.array(TeamMemberSchema) }),
    hours: z.object({ month: z.string(), worked: z.number(), worked_shifts: z.number(), planned: z.number(), planned_shifts: z.number() }),
    open: z.array(OpenShiftSchema),
    brief: BriefSchema.nullable(),
    requests: z.array(RequestSchema),
});

export type TgHome = z.infer<typeof HomeSchema>;
export type TgShift = z.infer<typeof ShiftSchema>;
export type TgOpenShift = z.infer<typeof OpenShiftSchema>;
export type TgRequest = z.infer<typeof RequestSchema>;
export type TgBrief = z.infer<typeof BriefSchema>;

/** Why the Mini App can't show anything: not opened from Telegram, not linked, Free plan, too old, or a failure. */
export type TgAppErrorCode = 'no_launch' | 'not_linked' | 'plan' | 'expired' | 'unauthorized' | 'offline' | 'server';

export class TgAppError extends Error {
    constructor(
        public code: TgAppErrorCode,
        public language: string | null = null,
    ) {
        super(code);
        this.name = 'TgAppError';
    }
}

const ResultSchema = z.object({ result: z.string(), count: z.number().optional() });

async function call(initData: string, body: Record<string, unknown>): Promise<unknown> {
    let res: { data: unknown; error: unknown };
    try {
        res = await kioskClient().functions.invoke('telegram-app', { body, headers: { 'x-telegram-init-data': initData } });
    } catch {
        throw new TgAppError('offline');
    }
    if (res.error) {
        // Non-2xx: the body still says why (401 expired / unauthorized).
        const ctx = (res.error as { context?: Response }).context;
        let code: unknown = null;
        try {
            code = ctx && typeof ctx.json === 'function' ? (await ctx.json())?.error : null;
        } catch {
            /* no body */
        }
        if (code === 'expired' || code === 'unauthorized') throw new TgAppError(code);
        const msg = (res.error as { message?: string }).message ?? '';
        throw new TgAppError(/fetch|network|load failed/i.test(msg) ? 'offline' : 'server');
    }
    const data = res.data as { error?: string; language?: string } | null;
    if (data && typeof data === 'object' && typeof data.error === 'string') {
        const code = data.error === 'not_linked' || data.error === 'plan' ? data.error : 'server';
        throw new TgAppError(code, data.language ?? null);
    }
    return data;
}

export const telegramAppService = {
    async home(initData: string): Promise<TgHome> {
        return HomeSchema.parse(await call(initData, { op: 'home' }));
    },
    /** 'ok' | 'taken' | 'busy' | 'past' | 'not_found' | 'not_allowed' | 'error' */
    async claim(initData: string, id: string): Promise<string> {
        return ResultSchema.parse(await call(initData, { op: 'claim', id })).result;
    },
    /** Confirm my published shifts in [from, to). */
    async confirm(initData: string, from: string, to: string): Promise<{ result: string; count: number }> {
        const r = ResultSchema.parse(await call(initData, { op: 'confirm', from, to }));
        return { result: r.result, count: r.count ?? 0 };
    },
    /** 'ok' | 'already' | 'not_found' | 'not_allowed' | 'blocked' | 'overlap' | 'gone' | 'error' */
    async decide(initData: string, kind: TgRequest['kind'], id: string, approve: boolean): Promise<string> {
        return ResultSchema.parse(await call(initData, { op: 'decide', kind, id, approve })).result;
    },
};
