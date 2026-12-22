import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { en, cs } from '@shared/i18n/translations';
import { AUDIT_GROUPS, AUDIT_GROUP_KEYS, dedupeFanout, groupLabel } from './auditCatalog';

const page = readFileSync(resolve(__dirname, 'AuditLogPage.tsx'), 'utf8');

describe('activity log catalog', () => {
    const all = AUDIT_GROUP_KEYS.flatMap((g) => [...AUDIT_GROUPS[g]]);

    it('lists each action once', () => {
        expect(new Set(all).size).toBe(all.length);
    });

    it('every action has a label + icon on the page', () => {
        for (const a of all) expect(page, a).toMatch(new RegExp(`^\\s+${a}: \\{ labelKey: '([^']+)'`, 'm'));
    });

    it('every label and group name is translated in both languages', () => {
        const keys = [...page.matchAll(/labelKey: '([^']+)'/g)].map((m) => m[1]);
        for (const k of [...keys, ...AUDIT_GROUP_KEYS.map(groupLabel)]) {
            expect(en, k).toHaveProperty([k]);
            expect(cs, k).toHaveProperty([k]);
        }
    });

    it('shows a fanned-out event once', () => {
        const row = (action: string, id: string) => ({ id, action, created_at: '2026-11-06T10:00:00Z', actor_id: 'u1' });
        const out = dedupeFanout([row('timeoff_requested', 'a'), row('timeoff_requested', 'b'), row('schedule_published', 'c'), row('schedule_published', 'd')]);
        expect(out.map((r) => r.id)).toEqual(['a', 'c', 'd']);
    });

    it('keeps one reminder per document even when a cron run sends several at once', () => {
        const row = (id: string, subject: string, doc: string) => ({
            id, action: 'document_expiring', created_at: '2026-11-25T06:04:00Z', actor_id: null, subject_id: subject, details: { document_id: doc },
        });
        const out = dedupeFanout([row('a', 'm1', 'd1'), row('b', 'm1', 'd1'), row('c', 'm1', 'd2'), row('d', 'm2', 'd3')]);
        expect(out.map((r) => r.id)).toEqual(['a', 'c', 'd']);
    });

    it('a late alert shows once per late person; old rows without a subject stay apart', () => {
        const row = (id: string, subject: string | null, target: string) => ({
            id, action: 'late_15', created_at: '2026-12-22T06:15:00Z', actor_id: null, subject_id: subject, target_user_id: target,
        });
        // Anna (+ her manager's copy) and Petr in the same cron run; two old rows from before subjects.
        const out = dedupeFanout([row('a', 'anna', 'anna'), row('b', 'anna', 'boss'), row('c', 'petr', 'petr'), row('d', null, 'x'), row('e', null, 'y')]);
        expect(out.map((r) => r.id)).toEqual(['a', 'c', 'd', 'e']);
    });
});
