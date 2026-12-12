import { useCallback, useSyncExternalStore } from 'react';

/**
 * Live `window.matchMedia(query).matches`. Use it when two layouts would
 * otherwise both render and one be hidden with CSS (duplicate DOM confuses
 * screen readers and text-based tests). Defaults to `false` without a window.
 */
export function useMediaQuery(query: string): boolean {
    const subscribe = useCallback(
        (onChange: () => void) => {
            const mq = window.matchMedia(query);
            mq.addEventListener('change', onChange);
            return () => mq.removeEventListener('change', onChange);
        },
        [query],
    );
    return useSyncExternalStore(
        subscribe,
        () => window.matchMedia(query).matches,
        () => false,
    );
}
