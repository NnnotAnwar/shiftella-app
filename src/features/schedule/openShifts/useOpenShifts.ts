import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@shared/toast/toastStore';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { type User } from '@shared/types';
import { usePlanErrorHandler } from '@features/billing/useBilling';
import { userError } from '@shared/utils/userError';
import { OPEN_SHIFT_TAKEN, openShiftService } from './openShiftService';
import { type OpenShiftInput } from './types';

/**
 * --- useOpenShifts ---
 * The org's open (claimable) shifts + actions: managers post/remove, members
 * claim/release. First-come claiming is enforced server-side (the claim only
 * succeeds while the row is still unclaimed).
 */
export function useOpenShifts(user: User | null) {
  const t = useTranslation();
  const qc = useQueryClient();
  const planError = usePlanErrorHandler();
  const enabled = !!user;
  const orgId = user?.organization_id ?? 'anon';
  const key = ['open-shifts', orgId];

  const list = useQuery({
    queryKey: key,
    queryFn: () => openShiftService.getForOrg(user!.organization_id),
    enabled,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: key });

  const create = useMutation({
    mutationFn: (input: OpenShiftInput) => {
      if (!user) throw new Error('You must be signed in.');
      return openShiftService.create(user, input);
    },
    onSuccess: () => {
      invalidate();
      toast(t('open.posted'), 'success');
    },
    onError: (e) => planError(e) || toast(userError(e, t, 'open.error'), 'error'),
  });

  const claim = useMutation({
    mutationFn: (id: string) => {
      if (!user) throw new Error('You must be signed in.');
      return openShiftService.claim(user, id);
    },
    onSuccess: () => {
      invalidate();
      toast(t('open.claimed'), 'success');
    },
    // "Too late" only when someone really was first; a dropped connection or a
    // refusal says so. Either way reload, so a taken post stops offering "Claim".
    onError: (e) => {
      invalidate();
      if (planError(e)) return;
      toast(e instanceof Error && e.message === OPEN_SHIFT_TAKEN ? t('open.tooLate') : userError(e, t, 'open.error'), 'error');
    },
  });

  const release = useMutation({
    mutationFn: (id: string) => openShiftService.release(id),
    onSuccess: invalidate,
    onError: (e) => {
      invalidate();
      toast(userError(e, t, 'open.error'), 'error');
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => openShiftService.remove(id),
    onSuccess: invalidate,
    // The confirm dialog that runs this shows the error inline — a toast too
    // would say it twice.
    onError: invalidate,
  });

  return { list, create, claim, release, remove };
}
