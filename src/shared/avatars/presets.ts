import {
    BicycleIcon,
    BirdIcon,
    ButterflyIcon,
    CactusIcon,
    CatIcon,
    CoffeeIcon,
    CookieIcon,
    DogIcon,
    FishIcon,
    FlowerIcon,
    HeartIcon,
    LeafIcon,
    LightningIcon,
    MoonStarsIcon,
    MountainsIcon,
    MusicNotesIcon,
    PlanetIcon,
    RocketIcon,
    SunIcon,
    type Icon,
} from '@phosphor-icons/react';

/**
 * Ready-made profile pictures: a soft two-tone gradient with a white icon.
 * Stored on the profile as `preset:<key>` (no file). Someone without any
 * picture gets one of these picked from their id, so every face on a board is
 * different and colourful instead of a row of initials.
 */
export interface AvatarPreset {
    key: string;
    Icon: Icon;
    from: string;
    to: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
    { key: 'coffee', Icon: CoffeeIcon, from: '#f59e0b', to: '#c2410c' },
    { key: 'cat', Icon: CatIcon, from: '#a78bfa', to: '#7c3aed' },
    { key: 'dog', Icon: DogIcon, from: '#38bdf8', to: '#2563eb' },
    { key: 'bird', Icon: BirdIcon, from: '#2dd4bf', to: '#0f766e' },
    { key: 'fish', Icon: FishIcon, from: '#22d3ee', to: '#0369a1' },
    { key: 'butterfly', Icon: ButterflyIcon, from: '#f472b6', to: '#be185d' },
    { key: 'flower', Icon: FlowerIcon, from: '#fb7185', to: '#e11d48' },
    { key: 'leaf', Icon: LeafIcon, from: '#a3e635', to: '#15803d' },
    { key: 'sun', Icon: SunIcon, from: '#fde047', to: '#f59e0b' },
    { key: 'moon', Icon: MoonStarsIcon, from: '#818cf8', to: '#3730a3' },
    { key: 'lightning', Icon: LightningIcon, from: '#facc15', to: '#ea580c' },
    { key: 'heart', Icon: HeartIcon, from: '#f87171', to: '#b91c1c' },
    { key: 'music', Icon: MusicNotesIcon, from: '#e879f9', to: '#9333ea' },
    { key: 'bicycle', Icon: BicycleIcon, from: '#34d399', to: '#047857' },
    { key: 'mountains', Icon: MountainsIcon, from: '#94a3b8', to: '#334155' },
    { key: 'cactus', Icon: CactusIcon, from: '#86efac', to: '#16a34a' },
    { key: 'rocket', Icon: RocketIcon, from: '#60a5fa', to: '#4338ca' },
    { key: 'cookie', Icon: CookieIcon, from: '#fdba74', to: '#b45309' },
    { key: 'planet', Icon: PlanetIcon, from: '#c084fc', to: '#4f46e5' },
];

const BY_KEY = new Map(AVATAR_PRESETS.map((p) => [p.key, p]));

export const PRESET_PREFIX = 'preset:';

/** `preset:cat` → the preset; a photo path / null / unknown key → null. */
export function presetFromPath(path: string | null | undefined): AvatarPreset | null {
    if (!path || !path.startsWith(PRESET_PREFIX)) return null;
    return BY_KEY.get(path.slice(PRESET_PREFIX.length)) ?? null;
}

/** A stored photo file (not a preset). */
export const isPhotoPath = (path: string | null | undefined): path is string => !!path && !path.startsWith(PRESET_PREFIX);

/** The same preset for the same person every time (FNV-1a over the id). */
export function defaultPreset(id: string | null | undefined): AvatarPreset {
    let h = 0x811c9dc5;
    for (const ch of id ?? '') {
        h ^= ch.charCodeAt(0);
        h = Math.imul(h, 0x01000193);
    }
    return AVATAR_PRESETS[(h >>> 0) % AVATAR_PRESETS.length];
}
