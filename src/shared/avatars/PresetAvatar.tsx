import type { AvatarPreset } from './presets';

/** The face filling its round parent (the SVG carries its own background). */
export function PresetAvatar({ preset }: { preset: AvatarPreset }) {
    return <img src={preset.src} alt="" aria-hidden draggable={false} className="size-full object-cover" />;
}
