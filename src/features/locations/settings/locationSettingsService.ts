import { supabase } from '@shared/api/supabaseClient';
import { z } from 'zod';
import { type User } from '@shared/types';
import { LocationSettingsSchema, type LocationSettings, type LocationSettingsInput } from './types';

/** Data access for per-location operational settings. */
export const locationSettingsService = {
  async getForOrg(organizationId: string): Promise<LocationSettings[]> {
    const { data, error } = await supabase
      .from('location_settings')
      .select('*')
      .eq('organization_id', organizationId);
    if (error) throw error;
    return z.array(LocationSettingsSchema).parse(data ?? []);
  },

  /**
   * Upsert the settings for one location (manager only, enforced by RLS).
   * Only the fields given are written: saving the opening hours keeps the
   * location's timezone and break (a new row gets the table's defaults).
   */
  async save(manager: User, input: LocationSettingsInput): Promise<LocationSettings> {
    const row: Record<string, unknown> = {
      location_id: input.location_id,
      organization_id: input.organization_id ?? manager.organization_id,
      updated_at: new Date().toISOString(),
    };
    if (input.open_time !== undefined) row.open_time = input.open_time;
    if (input.close_time !== undefined) row.close_time = input.close_time;
    if (input.timezone !== undefined) row.timezone = input.timezone;
    if (input.break_minutes !== undefined) row.break_minutes = input.break_minutes;
    const { data, error } = await supabase
      .from('location_settings')
      .upsert(row, { onConflict: 'location_id' })
      .select('*')
      .single();
    if (error) throw error;
    return LocationSettingsSchema.parse(data);
  },
};
