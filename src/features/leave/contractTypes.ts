import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { supabase } from '@shared/api/supabaseClient';
import { useAuthContext } from '@features/auth/AuthContext';
import { can, isSuperAdmin, outranks, rankOf, RANK } from '@shared/auth/permissions';
import { CONTRACT_TYPES, DEFAULT_CONTRACT_TYPE, type ContractType } from '@shared/labourLaw';
import type { Profile, User } from '@shared/types';
import { leaveKeys } from './useLeave';

/**
 * --- CONTRACT TYPE (HPP / DPP / DPČ) ---
 * Each member's employment contract, stored in member_leave.contract_type
 * (migration 20261215100000; no row = HPP). Read with the
 * `member_contract_types()` RPC — every member of the active organization
 * (server: get_my_org_id(), so a Superadmin gets the org they are viewing, like
 * `inActiveOrg` on the client) for rota planners and Team / Timesheets /
 * Requests viewers, only themself for anyone else. Written with
 * `set_member_contract` (Team CHANGE over people below you; a Head Admin also
 * for themself). The labour-law limits per type live in @shared/labourLaw.
 */

const RowSchema = z.object({ user_id: z.string(), contract_type: z.enum(CONTRACT_TYPES) });

export const contractService = {
    /** userId → contract type, for everyone the caller may see. */
    async getAll(): Promise<Map<string, ContractType>> {
        const { data, error } = await supabase.rpc('member_contract_types');
        if (error) throw error;
        return new Map(z.array(RowSchema).parse(data ?? []).map((r) => [r.user_id, r.contract_type]));
    },

    async set(userId: string, type: ContractType): Promise<void> {
        const { error } = await supabase.rpc('set_member_contract', { p_user: userId, p_type: type });
        if (error) throw error;
    },
};

/** A member's type from the map (members without a row, or not loaded yet, are HPP). */
export const contractOf = (map: ReadonlyMap<string, ContractType>, userId: string): ContractType => map.get(userId) ?? DEFAULT_CONTRACT_TYPE;

/** Mirrors set_member_contract's rule, so the UI only offers the control where saving works. */
export function canSetContractType(user: User | null | undefined, target: Pick<Profile, 'id' | 'role' | 'org_role'>): boolean {
    if (!user) return false;
    if (isSuperAdmin(user)) return true;
    if (!can(user, 'members.manage')) return false;
    return outranks(user, target) || (target.id === user.id && rankOf(user) >= RANK.OWNER);
}

const EMPTY: ReadonlyMap<string, ContractType> = new Map();

/** The query behind useContractTypes (for callers that need the loading state). */
export function useContractTypesQuery(enabled = true) {
    const { user } = useAuthContext();
    const orgId = user?.organization_id ?? '';
    return useQuery({ queryKey: leaveKeys.contracts(orgId), queryFn: () => contractService.getAll(), enabled: enabled && !!orgId, staleTime: 5 * 60_000 });
}

/** userId → contract type in the active organization (empty while loading; use contractOf for the HPP default). */
export function useContractTypes(enabled = true): ReadonlyMap<string, ContractType> {
    return useContractTypesQuery(enabled).data ?? EMPTY;
}

export function useSetContractType() {
    const qc = useQueryClient();
    const { user } = useAuthContext();
    const key = leaveKeys.contracts(user?.organization_id ?? '');
    return useMutation({
        mutationFn: ({ userId, type }: { userId: string; type: ContractType }) => contractService.set(userId, type),
        // Show the saved type at once (no flicker back before the refetch).
        onSuccess: (_d, { userId, type }) => qc.setQueryData<Map<string, ContractType>>(key, (old) => new Map(old ?? []).set(userId, type)),
        onSettled: () => qc.invalidateQueries({ queryKey: key }),
    });
}
