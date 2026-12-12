import { useCallback, useSyncExternalStore } from 'react';

/**
 * Live `window.matchMedia(query).matches`. Use it when two layouts would
 * otherwise both render and one be hidden with CSS (duplicate DOM confuses
 * screen readers and text-based tests). `false` where matchMedia is missing
 * (SSR, jsdom), i.e. the default/desktop layout.
 */
const supported = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function';

export function useMediaQuery(query: string): boolean {
    const subscribe = useCallback(
        (onChange: () => void) => {
            if (!supported()) return () => {};
            const mq = window.matchMedia(query);
            mq.addEventListener('change', onChange);
            return () => mq.removeEventListener('change', onChange);
        },
        [query],
    );
    return useSyncExternalStore(
        subscribe,
        () => supported() && window.matchMedia(query).matches,
        () => false,
    );
}
