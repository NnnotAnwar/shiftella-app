import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { MY_DATA_SECTIONS, MY_DATA_SECTION_LABELS } from './myDataSections';

const SQL = readFileSync(resolve(__dirname, '../../../supabase/migrations/20261220120000_export_my_data.sql'), 'utf8');
const sectionsBlock = SQL.slice(SQL.indexOf("'sections', jsonb_build_object("), SQL.indexOf("'profile', (SELECT"));
const body = SQL.slice(SQL.lastIndexOf('\n', SQL.indexOf("'profile', (SELECT")));

describe('export my data', () => {
    it('lists every section the server builds, in the same order, with a description', () => {
        const described = [...sectionsBlock.matchAll(/^\s+'([a-z_]+)', '/gm)].map((m) => m[1]);
        expect(described).toEqual([...MY_DATA_SECTIONS]);
        const built = [...body.matchAll(/^ {4}'([a-z_]+)', /gm)].map((m) => m[1]);
        expect(built).toEqual([...MY_DATA_SECTIONS]);
    });

    it('never puts secrets in the file', () => {
        // Tokens, PIN and code hashes are only ever tested for existence.
        expect(body).not.toMatch(/to_jsonb\((?:t|c|k)\) FROM (device_tokens|calendar_feeds|member_kiosk_pin|telegram_link_codes)/);
        expect(body).not.toMatch(/telegram_link_codes|pin_hash|token_hash|file_path/);
        expect(SQL).toMatch(/REVOKE ALL ON FUNCTION public\.export_my_data\(\) FROM PUBLIC, anon, authenticated;/);
        expect(SQL).toMatch(/SECURITY DEFINER\s+SET search_path = public/);
    });

    it('has a name for every section in every language', () => {
        for (const labels of Object.values(MY_DATA_SECTION_LABELS)) {
            for (const s of MY_DATA_SECTIONS) expect(labels[s]?.trim()).toBeTruthy();
        }
    });

    it('builds the file from the server function', async () => {
        const rpc = vi.fn().mockResolvedValue({ data: { user_id: 'u1', profile: { id: 'u1' } }, error: null });
        vi.doMock('@shared/api/supabaseClient', () => ({ supabase: { rpc } }));
        vi.doMock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
        const { buildMyDataExport } = await import('./accountService');
        const json = await buildMyDataExport();
        expect(rpc).toHaveBeenCalledWith('export_my_data');
        expect(JSON.parse(json)).toEqual({ user_id: 'u1', profile: { id: 'u1' } });
    });
});
