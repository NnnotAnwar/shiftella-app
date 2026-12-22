import { supabase } from '@shared/api/supabaseClient';

/**
 * Register this device's push token for the signed-in user. The database moves
 * the token away from whoever had it before (register_device_token), so a phone
 * passed to another person gets that person's pushes — never the old owner's.
 * Throws on failure so the caller can log it.
 */
export async function saveDeviceToken(token: string, platform: string): Promise<void> {
    const { error } = await supabase.rpc('register_device_token', { p_token: token, p_platform: platform });
    if (error) throw error;
}

export async function removeDeviceToken(token: string): Promise<void> {
    await supabase.from('device_tokens').delete().eq('token', token);
}
