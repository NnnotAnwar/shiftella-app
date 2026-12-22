import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { supabase } from '@shared/api/supabaseClient';
import type { TranslationKey } from '@shared/i18n/translations';
import { deleteErrorMessage } from '@features/admin/deleteErrors';
import { downloadBlob } from '@shared/utils/files';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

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
    // Named by the LOCAL day (toISOString() is UTC: just after midnight in Prague it said yesterday).
    const now = new Date();
    const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const fileName = `shiftella-data-${day}.json`;

    if (Capacitor.isNativePlatform()) {
        const res = await Filesystem.writeFile({
            path: fileName,
            data: json,
            directory: Directory.Cache,
            encoding: Encoding.UTF8,
        });
        // Closing the share sheet rejects with "Share canceled": not an error (the file is saved).
        await Share.share({ title: fileName, url: res.uri, dialogTitle: fileName }).catch((e: unknown) => {
            if (!/cancel/i.test(String((e as { message?: unknown })?.message ?? e))) throw e;
        });
        return;
    }

    downloadBlob(new Blob([json], { type: 'application/json' }), fileName);
}

/**
 * Permanently delete the caller's own account (Edge Function; cascades data).
 * Errors come back in the UI language: the function answers with a `code`
 * (e.g. LAST_OWNER, LAST_ADMIN) that `deleteErrorMessage` translates; anything
 * unknown becomes the translated generic message, never the server's English.
 */
export async function deleteMyAccount(t: Translate): Promise<void> {
    const { data, error } = await supabase.functions.invoke('delete-account', { body: {} });
    if (error) {
        // On a non-2xx, supabase-js puts the raw Response on `error.context`;
        // read the function's `{ error, code }` body.
        let code: unknown;
        const resp = (error as { context?: Response }).context;
        if (resp && typeof resp.json === 'function') {
            try {
                code = (await resp.json())?.code;
            } catch { /* no body: the generic message */ }
        }
        throw new Error(deleteErrorMessage({ code }, t));
    }
    const body = data as { error?: string; code?: string } | null;
    if (body?.error) throw new Error(deleteErrorMessage(body, t));
}
