import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { supabase } from '@shared/api/supabaseClient';

/**
 * --- ACCOUNT SERVICE (GDPR self-service) ---
 * Personal-data export and account self-deletion for the signed-in user.
 * The export is built on the server for the caller only; deletion goes
 * through the `delete-account` Edge Function, which erases the auth user and
 * cascades all their data.
 */

/**
 * Gather everything we hold about the signed-in user into one JSON payload.
 * Built on the server by `export_my_data()` (migration 20261220120000): every
 * personal-data category (see MY_DATA_SECTIONS), including rows RLS hides from
 * the member such as wages an admin set; no tokens or PIN hashes.
 */
export async function buildMyDataExport(): Promise<string> {
    const { data, error } = await supabase.rpc('export_my_data');
    if (error) throw new Error(error.message);
    return JSON.stringify(data, null, 2);
}

/** Export the caller's data as a JSON file (native share sheet or web download). */
export async function exportMyData(): Promise<void> {
    const json = await buildMyDataExport();
    const fileName = `shiftella-data-${new Date().toISOString().slice(0, 10)}.json`;

    if (Capacitor.isNativePlatform()) {
        const res = await Filesystem.writeFile({
            path: fileName,
            data: json,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
        });
        await Share.share({ title: fileName, url: res.uri, dialogTitle: fileName });
        return;
    }

    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

/** Permanently delete the caller's own account (Edge Function; cascades data). */
export async function deleteMyAccount(): Promise<void> {
    const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
    if (error) {
        // On a non-2xx, supabase-js puts the raw Response on `error.context`;
        // read the function's `{ error }` body so the guard messages (e.g. "last
        // admin", "Superadmins cannot…") reach the user instead of a generic one.
        let message = error.message;
        const resp = (error as { context?: Response }).context;
        if (resp && typeof resp.json === 'function') {
            try {
                const body = await resp.json();
                if (body?.error) message = body.error;
            } catch { /* keep the default message */ }
        }
        throw new Error(message);
    }
    if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
}
