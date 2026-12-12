import { supabase } from '@shared/api/supabaseClient';
import type { UsagePlatform } from './usageLogic';

/**
 * --- APP OPEN COUNT (service) ---
 * `log_app_open` counts an app open (anon too; the database reads IP, user
 * agent and country from the request and keeps only a daily-salted hash).
 * Reading happens outside the app: supabase/functions/usage-export → anwar-os.
 */
export const usageService = {
    async logOpen(platform: UsagePlatform, version: string): Promise<void> {
        const { error } = await supabase.rpc('log_app_open', { p_platform: platform, p_version: version });
        if (error) throw error;
    },
};
