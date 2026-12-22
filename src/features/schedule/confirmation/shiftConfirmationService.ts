import { supabase } from '@shared/api/supabaseClient';
import { fetchAllPages } from '@shared/api/paging';
import { z } from 'zod';
import { type User } from '@shared/types';
import { ShiftConfirmationSchema, type ShiftConfirmation } from './types';

/**
 * --- SHIFT CONFIRMATION SERVICE ---
 * The only place that talks to `shift_confirmations`. RLS guarantees a member
 * can only confirm their OWN published shifts and read their own rows (managers
 * read the whole org). Components go through useShiftConfirmations, not here.
 */
export const shiftConfirmationService = {
  /** The scheduled shifts the current member has confirmed. */
  // Both lists grow with every confirmed shift and pass PostgREST's 1000-row
  // cap within months — read them page by page (one shift + user is unique).
  async getMine(userId: string): Promise<ShiftConfirmation[]> {
    return fetchAllPages(
      (from, to) =>
        supabase
          .from('shift_confirmations')
          .select('*')
          .eq('user_id', userId)
          .order('scheduled_shift_id')
          .range(from, to),
      (data) => z.array(ShiftConfirmationSchema).parse(data),
    );
  },

  /** Every confirmation in an org (manager view: who has acknowledged). */
  async getForOrg(organizationId: string): Promise<ShiftConfirmation[]> {
    return fetchAllPages(
      (from, to) =>
        supabase
          .from('shift_confirmations')
          .select('*')
          .eq('organization_id', organizationId)
          .order('scheduled_shift_id')
          .order('user_id')
          .range(from, to),
      (data) => z.array(ShiftConfirmationSchema).parse(data),
    );
  },

  /**
   * Acknowledge one or more published shifts assigned to the current member
   * (one row each). ON CONFLICT DO NOTHING, so an already-confirmed id is
   * simply skipped. A confirmation is final for the member: RLS lets only a
   * manager delete one, so there is deliberately no "withdraw" here.
   */
  async confirm(user: User, scheduledShiftIds: string[]): Promise<void> {
    if (scheduledShiftIds.length === 0) return;
    const { error } = await supabase.from('shift_confirmations').upsert(
      scheduledShiftIds.map((id) => ({
        scheduled_shift_id: id,
        user_id: user.id,
        organization_id: user.organization_id,
      })),
      { onConflict: 'scheduled_shift_id', ignoreDuplicates: true },
    );
    if (error) throw error;
  },

  /**
   * After Undo of a removed shift (same id, same person and times): bring back
   * the employee's confirmation the removal deleted (20261222220000). Planners
   * only; anything else is skipped server-side. Returns how many came back.
   */
  async restoreAfterUndo(scheduledShiftIds: string[]): Promise<number> {
    if (scheduledShiftIds.length === 0) return 0;
    const { data, error } = await supabase.rpc('restore_shift_confirmations', { p_ids: scheduledShiftIds });
    if (error) throw error;
    return typeof data === 'number' ? data : 0;
  },
};
