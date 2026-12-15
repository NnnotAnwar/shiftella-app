import { useQuery, useQueryClient } from '@tanstack/react-query';
import { updatesService } from './updatesService';

const KEY = ['app-updates'] as const;

/** All posts the caller may read (the feed). */
export function useUpdatePosts() {
    return useQuery({ queryKey: [...KEY, 'posts'], queryFn: updatesService.list, staleTime: 5 * 60_000 });
}

/** Published versions, newest first (the menu badge — a tiny query). */
export function usePublishedVersions() {
    return useQuery({ queryKey: [...KEY, 'versions'], queryFn: updatesService.publishedVersions, staleTime: 30 * 60_000 });
}

/** Refetch the feed and the badge after an edit. */
export function useInvalidateUpdates() {
    const qc = useQueryClient();
    return () => qc.invalidateQueries({ queryKey: KEY });
}

export const UPDATES_QUERY_KEY = KEY;
