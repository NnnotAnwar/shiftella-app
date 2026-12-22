import { z } from 'zod';
import type { Language } from '@shared/i18n/translations';

/**
 * --- WHAT'S NEW: TYPES ---
 * One post per release, in the `app_updates` table. `texts` holds the post per
 * language; Czech is required to publish, and a missing language shows Czech.
 */

export const UPDATE_KINDS = ['new', 'improved', 'fixed'] as const;
export type UpdateKind = (typeof UPDATE_KINDS)[number];

export const UpdateItemSchema = z.object({ kind: z.enum(UPDATE_KINDS), text: z.string() });
export type UpdateItem = z.infer<typeof UpdateItemSchema>;

export const UpdateTextSchema = z.object({
    title: z.string().catch(''),
    /** One line under the title. */
    summary: z.string().catch(''),
    items: z.array(UpdateItemSchema).catch([]),
});
export type UpdateText = z.infer<typeof UpdateTextSchema>;

export const AppUpdateSchema = z.object({
    id: z.string(),
    /** "1.16.1". Also the anchor: #v1-16-1. */
    version: z.string(),
    /** Release day (Europe/Prague), YYYY-MM-DD. */
    released_on: z.string(),
    /** Town name of a minor release (1.x.0); patches have none. */
    codename: z.string().nullable(),
    published: z.boolean(),
    // Known languages only; a broken language is dropped, not the whole post.
    texts: z
        .object({
            cs: UpdateTextSchema.optional().catch(undefined),
            en: UpdateTextSchema.optional().catch(undefined),
            sk: UpdateTextSchema.optional().catch(undefined),
            uk: UpdateTextSchema.optional().catch(undefined),
        })
        .catch({}),
});
export type AppUpdate = z.infer<typeof AppUpdateSchema>;

export type AppUpdateInput = Omit<AppUpdate, 'id'> & { id?: string };

/** "1.16.1" → "v1-16-1". */
export const updateAnchor = (version: string) => `v${version.replace(/\./g, '-')}`;

export const VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

/** Newest first: 1.16.1 before 1.16.0 before 1.9.0. */
export function compareVersionsDesc(a: string, b: string): number {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let k = 0; k < Math.max(pa.length, pb.length); k++) {
        const d = (pb[k] ?? 0) - (pa[k] ?? 0);
        if (d !== 0) return d;
    }
    return 0;
}

const hasText = (t?: UpdateText): t is UpdateText => !!t && t.title.trim() !== '';

/**
 * The post in `language`, or in Czech when it isn't translated (`fallback`).
 * English is the last resort, for a draft that has no Czech yet.
 */
export function textFor(post: Pick<AppUpdate, 'texts'>, language: Language): { text: UpdateText; fallback: boolean } | null {
    const own = post.texts[language];
    if (hasText(own)) return { text: own, fallback: false };
    for (const lang of ['cs', 'en'] as const) {
        const t = post.texts[lang];
        if (hasText(t)) return { text: t, fallback: true };
    }
    return null;
}

/**
 * Versions newer than `seen`. When `seen` is no longer in the list (an unpublished
 * or deleted post), count by version number instead of flagging every post.
 */
export function unseenCount(versions: readonly string[], seen: string | null): number {
    if (!seen) return 0;
    const at = versions.indexOf(seen);
    if (at !== -1) return at;
    return versions.filter((v) => compareVersionsDesc(v, seen) < 0).length;
}
