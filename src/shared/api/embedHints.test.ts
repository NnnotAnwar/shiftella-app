import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * profiles ↔ organizations has more than one path for PostgREST: the direct
 * profiles.organization_id key, plus every table holding both a user_id and an
 * organization_id key (rota_changes, rota_acknowledgements, …) counts as a
 * many-to-many link. An embed without a hint then fails with PGRST201 (HTTP 300)
 * and the screen shows "not found". Always name the key: organizations!<fkey>(…).
 */
function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) return files(p);
        return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
    });
}

describe('PostgREST embeds', () => {
    it('embed organizations only with an explicit foreign key', () => {
        const offenders = files('src').filter((f) => /[:'\s,(]organizations\(/.test(readFileSync(f, 'utf8')));
        expect(offenders).toEqual([]);
    });
});
