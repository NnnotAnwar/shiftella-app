/**
 * Regenerates CHANGELOG.md from the published What's new posts (the
 * `app_updates` table, read with the public key like shiftella.app/updates).
 * Run at every release, after the post is published:
 *   npx jiti tools/update-changelog.ts
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from the
 * environment, else from .env / .env.local. Production and preprod hold the
 * same posts; check the URL it prints.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { renderChangelog } from '../src/features/updates/changelog';
import { AppUpdateSchema, compareVersionsDesc } from '../src/features/updates/types';

function env(name: string): string {
    if (process.env[name]) return process.env[name] as string;
    for (const file of ['.env', '.env.local']) {
        if (!existsSync(file)) continue;
        const line = readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith(`${name}=`));
        if (line) return line.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
    }
    throw new Error(`${name} is not set`);
}

// No top-level await: jiti runs this file as CommonJS.
async function main() {
    const base = env('VITE_SUPABASE_URL');
    const key = env('VITE_SUPABASE_PUBLISHABLE_KEY');
    const url = `${base}/rest/v1/app_updates?select=id,version,released_on,codename,published,texts&published=eq.true`;
    const res = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!res.ok) throw new Error(`app_updates: ${res.status} ${await res.text()}`);
    const posts = z
        .array(AppUpdateSchema)
        .parse(await res.json())
        .sort((a, b) => compareVersionsDesc(a.version, b.version));
    writeFileSync('CHANGELOG.md', renderChangelog(posts));
    console.log(`CHANGELOG.md: ${posts.length} releases from ${new URL(base).host}`);
}

main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
});
