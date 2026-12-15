import { z } from 'zod';
import { supabase } from '@shared/api/supabaseClient';

/**
 * --- VENUE NETWORK SERVICE ---
 * A location's saved venue networks, the on/off switch and the exceptions.
 * Reads go through RLS (people who may change locations); every write is an
 * RPC — the network address is taken from the request on the server, never
 * sent by the client. See migration 20261215110000_venue_network_clock_in.sql.
 */

export const VenueNetworkSchema = z.object({
    id: z.string(),
    location_id: z.string(),
    organization_id: z.string(),
    network: z.string(), // "203.0.113.7" or "2001:db8:1:2::/64"
    label: z.string().nullable().optional(),
    created_at: z.string(),
});
export type VenueNetwork = z.infer<typeof VenueNetworkSchema>;

const ExemptionSchema = z.object({ user_id: z.string() });

const MemberSchema = z.object({
    id: z.string(),
    username: z.string(),
    first_name: z.string().nullable().optional(),
    last_name: z.string().nullable().optional(),
});
export type VenueMember = z.infer<typeof MemberSchema>;

/** Most networks a location can keep (a venue with two internet lines + a spare). */
export const MAX_VENUE_NETWORKS = 3;

export const venueNetworkService = {
    async list(locationId: string): Promise<VenueNetwork[]> {
        const { data, error } = await supabase
            .from('location_networks')
            .select('*')
            .eq('location_id', locationId)
            .order('created_at', { ascending: true });
        if (error) throw error;
        return z.array(VenueNetworkSchema).parse(data ?? []);
    },

    async exemptions(locationId: string): Promise<string[]> {
        const { data, error } = await supabase
            .from('location_network_exemptions')
            .select('user_id')
            .eq('location_id', locationId);
        if (error) throw error;
        return z.array(ExemptionSchema).parse(data ?? []).map((r) => r.user_id);
    },

    /** People of the location's organization, for the exceptions picker. */
    async members(organizationId: string): Promise<VenueMember[]> {
        const { data, error } = await supabase
            .from('profiles')
            .select('id, username, first_name, last_name')
            .eq('organization_id', organizationId)
            .order('first_name', { ascending: true });
        if (error) throw error;
        return z.array(MemberSchema).parse(data ?? []);
    },

    /** Save the network this device is connected to now (address read by the server). */
    async addCurrent(locationId: string, label: string | null): Promise<void> {
        const { error } = await supabase.rpc('location_network_add', { p_location_id: locationId, p_label: label });
        if (error) throw error;
    },

    async remove(id: string): Promise<void> {
        const { error } = await supabase.rpc('location_network_remove', { p_id: id });
        if (error) throw error;
    },

    async setCheck(locationId: string, enabled: boolean): Promise<void> {
        const { error } = await supabase.rpc('location_network_set_check', { p_location_id: locationId, p_enabled: enabled });
        if (error) throw error;
    },

    async setExemptions(locationId: string, userIds: string[]): Promise<void> {
        const { error } = await supabase.rpc('location_network_set_exemptions', { p_location_id: locationId, p_user_ids: userIds });
        if (error) throw error;
    },
};
