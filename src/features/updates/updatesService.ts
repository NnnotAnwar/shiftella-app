import { supabase } from '@shared/api/supabaseClient';
import { z } from 'zod';
import { AppUpdateSchema, compareVersionsDesc, type AppUpdate, type AppUpdateInput } from './types';

/**
 * --- WHAT'S NEW: SERVICE ---
 * The only place that talks to `app_updates`. RLS is the guard: everyone reads
 * published posts (signed in or not), the Superadmin also reads drafts and is
 * the only one who writes.
 */

const COLUMNS = 'id, version, released_on, codename, published, texts';

const sortPosts = (rows: AppUpdate[]) => [...rows].sort((a, b) => compareVersionsDesc(a.version, b.version));

export const updatesService = {
    /** Every post the caller may read, newest first (drafts too for the Superadmin). */
    async list(): Promise<AppUpdate[]> {
        const { data, error } = await supabase.from('app_updates').select(COLUMNS);
        if (error) throw error;
        return sortPosts(z.array(AppUpdateSchema).parse(data ?? []));
    },

    /** Versions of the published posts, newest first — all the menu badge needs. */
    async publishedVersions(): Promise<string[]> {
        const { data, error } = await supabase.from('app_updates').select('version').eq('published', true);
        if (error) throw error;
        return (data ?? []).map((r: { version: string }) => r.version).sort(compareVersionsDesc);
    },

    async save({ id, ...input }: AppUpdateInput): Promise<AppUpdate> {
        const query = id ? supabase.from('app_updates').update(input).eq('id', id) : supabase.from('app_updates').insert(input);
        const { data, error } = await query.select(COLUMNS).single();
        if (error) throw error;
        return AppUpdateSchema.parse(data);
    },

    async remove(id: string): Promise<void> {
        const { error } = await supabase.from('app_updates').delete().eq('id', id);
        if (error) throw error;
    },
};
