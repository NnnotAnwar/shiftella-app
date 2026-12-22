import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@shared/api/supabaseClient';
import { uniqueChannelName } from '@shared/api/realtimeChannels';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import type { TranslationKey } from '@shared/i18n/translations';
import { planFeatureMessage } from '@features/billing/planErrors';
import { type User } from '@shared/types';
import { announcementService } from './announcementService';
import { announcementKeys } from './announcementKeys';
import { type AnnouncementInput } from './types';

/**
 * --- useAnnouncements ---
 * All the server state the Announcements feature needs, as one hook:
 *   • `list`   — the org's announcements (React Query: cache / dedupe / refetch)
 *   • `create` / `update` / `remove` — manager mutations that refresh the list
 * Plus a realtime subscription so a notice posted on one device appears on the
 * others without a manual refresh (same idea as useShiftRealtime, simplified).
 *
 * UI components call THIS hook — never the service or supabase directly.
 */
export function useAnnouncements(user: User | null) {
  const qc = useQueryClient();
  const t = useTranslation();
  const enabled = !!user;
  const orgId = user?.organization_id ?? 'anon';
  const listKey = announcementKeys.list(orgId);

  const list = useQuery({
    queryKey: listKey,
    queryFn: () => announcementService.getAnnouncements(user!.organization_id),
    enabled,
  });

  const refresh = () => qc.invalidateQueries({ queryKey: listKey });
  // A plan limit explains itself; anything else gets a plain, translated sentence.
  const failed = (e: unknown, fallback: TranslationKey) => {
    const plan = planFeatureMessage(e, t);
    toast(plan ?? t(fallback), plan ? 'info' : 'error');
  };

  const create = useMutation({
    mutationFn: (input: AnnouncementInput) => {
      if (!user) throw new Error('Not signed in.');
      return announcementService.createAnnouncement(user, input);
    },
    onSuccess: () => {
      refresh();
      toast(t('announcements.posted'), 'success');
    },
    onError: (e: unknown) => failed(e, 'announcements.postFailed'),
  });

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<AnnouncementInput> }) =>
      announcementService.updateAnnouncement(id, patch),
    onSuccess: () => {
      refresh();
      // A new location / role changes who the notice is for: the "read 3 / 8"
      // counts and the readers list must follow at once, not after a minute.
      void qc.invalidateQueries({ queryKey: ['announcement-reach'] });
      void qc.invalidateQueries({ queryKey: ['announcement-readers'] });
      toast(t('announcements.updated'), 'success');
    },
    onError: (e: unknown) => failed(e, 'announcements.updateFailed'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => announcementService.deleteAnnouncement(id),
    onSuccess: () => {
      refresh();
      toast(t('announcements.removed'), 'success');
    },
    onError: (e: unknown) => failed(e, 'announcements.removeFailed'),
  });

  // Live updates: any insert/update/delete in this org refreshes the list.
  // Own channel name per subscription (see realtimeChannels.ts): two mounted users
  // of this hook, or a quick re-mount, must not share a (leaving) channel.
  useEffect(() => {
    if (!user?.organization_id) return;
    const channel = supabase
      .channel(uniqueChannelName(`announcements:${user.organization_id}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'announcements',
          filter: `organization_id=eq.${user.organization_id}`,
        },
        () => qc.invalidateQueries({ queryKey: listKey }),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
    // listKey is derived from orgId; re-subscribe only when the org changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.organization_id]);

  return { list, create, update, remove };
}
