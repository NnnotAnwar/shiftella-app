import type { AvatarPreset } from './presets';

/** The preset drawn to fill its round parent. */
export function PresetAvatar({ preset }: { preset: AvatarPreset }) {
    const { Icon, from, to } = preset;
    return (
        <span
            aria-hidden
            className="flex size-full items-center justify-center text-white"
            style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
        >
            <Icon weight="fill" className="size-[58%] drop-shadow-[0_1px_1px_rgb(0_0_0/0.18)]" />
        </span>
    );
}
