import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@shared/api/supabaseClient';
import { z } from 'zod';
import { type User } from '@shared/types';

/**
 * --- useAnnouncementReads ---
 * Read-receipts for announcements. For a member: which announcements they've
 * read (`readIds`) + `markRead(id)`. A thin self-contained slice (its own tiny
 * service inline) that complements useAnnouncements.
 */
const ReadSchema = z.object({ announcement_id: z.string(), read_at: z.string() });

export function useAnnouncementReads(user: User | null) {
  const qc = useQueryClient();
  const enabled = !!user;
  const key = ['announcement-reads', user?.id ?? 'anon'];

  const reads = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('announcement_reads')
        .select('announcement_id, read_at')
        .eq('user_id', user!.id);
      if (error) throw error;
      return z.array(ReadSchema).parse(data ?? []);
    },
    enabled,
  });

  const readIds = useMemo(() => new Set((reads.data ?? []).map((r) => r.announcement_id)), [reads.data]);

  const markRead = useMutation({
    mutationFn: async (announcementId: string) => {
      if (!user) throw new Error('Not signed in.');
      // Already read: nothing to write (every click on a card lands here).
      if (readIds.has(announcementId)) return false;
      // ON CONFLICT DO NOTHING: announcement_reads has no UPDATE policy, so a plain
      // upsert of a row another tab / device already wrote would fail.
      const { error } = await supabase
        .from('announcement_reads')
        .upsert(
          { announcement_id: announcementId, user_id: user.id, organization_id: user.organization_id },
          { onConflict: 'announcement_id,user_id', ignoreDuplicates: true },
        );
      if (error) throw error;
      return true;
    },
    onSuccess: (wrote) => {
      if (wrote) void qc.invalidateQueries({ queryKey: key });
    },
  });

  return { reads, readIds, markRead };
}
