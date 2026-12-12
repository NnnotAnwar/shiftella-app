import { z } from 'zod';
import { supabase } from '@shared/api/supabaseClient';
import { USAGE_PLATFORMS, type AppOpenRow, type UsagePlatform } from './usageLogic';

/**
 * --- APP USAGE SERVICE ---
 * `log_app_open` counts an app open (anon too; the database reads IP, user
 * agent and country from the request and keeps only a daily-salted hash).
 * `app_open_daily` is readable by the platform Superadmin only (RLS).
 */

const RowSchema = z.object({
    day: z.string(),
    platform: z.enum(USAGE_PLATFORMS),
    app_version: z.string().nullable(),
    os: z.string().nullable(),
    country: z.string().nullable(),
    signed_in: z.boolean(),
    opens: z.number(),
});

export const usageService = {
    async logOpen(platform: UsagePlatform, version: string): Promise<void> {
        const { error } = await supabase.rpc('log_app_open', { p_platform: platform, p_version: version });
        if (error) throw error;
    },

    /** Every device-day since `from` (YYYY-MM-DD). */
    async rows(from: string): Promise<AppOpenRow[]> {
        const { data, error } = await supabase
            .from('app_open_daily')
            .select('day, platform, app_version, os, country, signed_in, opens')
            .gte('day', from)
            .order('day', { ascending: false })
            .limit(20000);
        if (error) throw error;
        return z.array(RowSchema).parse(data ?? []);
    },
};
