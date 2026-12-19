import { useEffect, useState, type ReactNode } from 'react';
import { avatarUrl, readyAvatarUrl, useAvatarPath } from './avatarStore';
import { defaultPreset, isPhotoPath, presetFromPath } from './presets';
import { PresetAvatar } from './PresetAvatar';

/**
 * A person's picture filling its (round, overflow-hidden) parent: their photo,
 * the preset they picked, or — with no choice made — a preset derived from
 * their id. `children` (initials) only shows when there is no person id.
 */
export function AvatarPhoto({ userId, children }: { userId: string | null | undefined; children?: ReactNode }) {
    const path = useAvatarPath(userId);
    const photo = isPhotoPath(path) ? path : null;
    // The downloaded URL for `loaded.path`; until it matches, whatever is cached.
    const [loaded, setLoaded] = useState<{ path: string; url: string | null } | null>(null);
    const url = photo ? (loaded?.path === photo ? loaded.url : readyAvatarUrl(photo)) : null;

    useEffect(() => {
        if (!photo) return;
        let live = true;
        void avatarUrl(photo).then((u) => {
            if (live) setLoaded({ path: photo, url: u });
        });
        return () => {
            live = false;
        };
    }, [photo]);

    if (url) return <img src={url} alt="" draggable={false} className="size-full object-cover" />;
    if (!userId) return <>{children}</>;
    return <PresetAvatar preset={presetFromPath(path) ?? defaultPreset(userId)} />;
}
