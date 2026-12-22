import { useEffect, useMemo, useState } from 'react';
import { isPhotoPath } from '@shared/avatars/presets';
import { kioskService, type KioskMember } from './kioskService';

export interface KioskAvatars {
    /** Each member's stored choice (`preset:<key>` or a photo path). */
    paths: ReadonlyMap<string, string>;
    /** Downloaded photos as blob: URLs, by member id. */
    photos: ReadonlyMap<string, string>;
}

/**
 * Members' pictures on the kiosk. Ready-made ones are drawn locally; uploaded
 * photos come as signed links from kiosk-avatars (the tablet has no session)
 * and are downloaded once into blob: URLs (CSP img-src allows blob:), freed
 * again when replaced or on unmount.
 */
export function useKioskAvatars(token: string | null | undefined, members: KioskMember[] | undefined): KioskAvatars {
    const paths = useMemo(
        () => new Map((members ?? []).filter((m) => m.avatar).map((m) => [m.id, m.avatar as string])),
        [members],
    );
    // Stable key: only refetch when someone's photo actually changed.
    const key = [...paths]
        .filter(([, p]) => isPhotoPath(p))
        .map(([id, p]) => `${id}|${p}`)
        .sort()
        .join(',');
    const [loaded, setLoaded] = useState<{ key: string; photos: ReadonlyMap<string, string> }>({ key: '', photos: new Map() });

    useEffect(() => {
        if (!token || !key) return;
        let live = true;
        const pairs = key.split(',').map((p) => p.split('|') as [string, string]);
        void (async () => {
            const links = await kioskService.avatarLinks(token, pairs.map(([, path]) => path));
            const next = new Map<string, string>();
            await Promise.all(
                pairs.map(async ([id, path]) => {
                    const url = links[path];
                    if (!url) return;
                    try {
                        const res = await fetch(url);
                        if (res.ok) next.set(id, URL.createObjectURL(await res.blob()));
                    } catch {
                        /* offline: the ready-made picture stays */
                    }
                }),
            );
            if (live) setLoaded({ key, photos: next });
            else for (const u of next.values()) URL.revokeObjectURL(u); // superseded while downloading
        })();
        return () => {
            live = false;
        };
    }, [token, key]);

    // Free a set of blob: URLs once a newer set has replaced it, and on unmount.
    useEffect(() => {
        const photos = loaded.photos;
        return () => {
            for (const u of photos.values()) URL.revokeObjectURL(u);
        };
    }, [loaded]);

    return { paths, photos: loaded.key === key ? loaded.photos : EMPTY };
}

const EMPTY: ReadonlyMap<string, string> = new Map();
