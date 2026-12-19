/**
 * Ready-made profile pictures: hand-drawn faces ("Notionists" by Zoish, CC0,
 * see faces/README.md). Stored on the profile as `preset:<key>` (no upload).
 * Someone who hasn't picked anything gets one derived from their id, so a
 * board is a row of different faces instead of initials.
 */
export interface AvatarPreset {
    key: string;
    src: string;
}

const FILES = import.meta.glob<string>('./faces/f*.svg', { eager: true, query: '?url', import: 'default' });

export const AVATAR_PRESETS: readonly AvatarPreset[] = Object.keys(FILES)
    .sort()
    .map((path) => ({ key: path.slice(path.lastIndexOf('/') + 1, -4), src: FILES[path] }));

const BY_KEY = new Map(AVATAR_PRESETS.map((p) => [p.key, p]));

export const PRESET_PREFIX = 'preset:';

/** `preset:f03` → the preset; a photo path / null / unknown key → null. */
export function presetFromPath(path: string | null | undefined): AvatarPreset | null {
    if (!path || !path.startsWith(PRESET_PREFIX)) return null;
    return BY_KEY.get(path.slice(PRESET_PREFIX.length)) ?? null;
}

/** A stored photo file (not a preset). */
export const isPhotoPath = (path: string | null | undefined): path is string => !!path && !path.startsWith(PRESET_PREFIX);

/** The same face for the same person every time (FNV-1a over the id). */
export function defaultPreset(id: string | null | undefined): AvatarPreset {
    let h = 0x811c9dc5;
    for (const ch of id ?? '') {
        h ^= ch.charCodeAt(0);
        h = Math.imul(h, 0x01000193);
    }
    return AVATAR_PRESETS[(h >>> 0) % AVATAR_PRESETS.length];
}
