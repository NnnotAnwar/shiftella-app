import { z } from 'zod';
import { inActiveOrg } from '@shared/api/orgScope';
import { supabase } from '@shared/api/supabaseClient';
import { ProfileSchema, type Profile, type ProfileDetail } from '@shared/types';

const PROFILE_SELECT =
  'id, username, first_name, last_name, email, organization_id, username_changed_at, phone, telegram_username, role(name, is_admin, rank), org_role_id, org_role:org_roles!profiles_org_role_id_fkey(id, name, color, base_role, preset_key, sort), organization:organizations!profiles_organization_id_fkey(name)';

function mapProfileRow(data: Record<string, unknown>): ProfileDetail {
  const validated = ProfileSchema.parse({
    ...data,
    organization_id: data.organization_id,
  });
  const org = data.organization as { name?: string } | null | undefined;

  return {
    ...validated,
    first_name: validated.first_name ?? null,
    last_name: validated.last_name ?? null,
    username_changed_at: validated.username_changed_at ?? null,
    organizationName: org?.name ?? null,
  };
}

export const profileService = {
  async getProfile(userId: string): Promise<ProfileDetail | null> {
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_SELECT)
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return mapProfileRow(data as Record<string, unknown>);
  },

  /** Everyone in the organization, by name (RLS: your own org; the platform Superadmin isn't staff). */
  async getColleagues(): Promise<Profile[]> {
    const query = supabase
      .from('profiles')
      .select(PROFILE_SELECT)
      .order('first_name', { ascending: true })
      .order('username', { ascending: true });
    const { data, error } = await inActiveOrg(query);

    if (error) throw error;
    return z.array(ProfileSchema).parse(data ?? []).filter((p) => p.role.name !== 'Superadmin');
  },
};
