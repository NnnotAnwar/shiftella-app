import { z } from 'zod';
import { supabase } from '@shared/api/supabaseClient';
import { RotaReadRowSchema, monthDate, type RotaReadRow } from './rotaReadLog';

/** RPCs of the rota read log (migration 20261215130000_rota_read_log.sql). */
export const rotaReadService = {
    /** Rota readers get every member; anyone else (or `onlyMe`) just their own row. */
    async status(monthKey: string, onlyMe = false): Promise<RotaReadRow[]> {
        const { data, error } = await supabase.rpc('rota_read_status', { p_month: monthDate(monthKey), p_only_me: onlyMe });
        if (error) throw new Error(error.message);
        return z.array(RotaReadRowSchema).parse(data ?? []);
    },

    async acknowledge(monthKey: string): Promise<void> {
        const { error } = await supabase.rpc('acknowledge_rota', { p_month: monthDate(monthKey) });
        if (error) throw new Error(error.message);
    },

    /** Notify everyone who hasn't read it (or whose read is stale); returns how many. */
    async remind(monthKey: string): Promise<number> {
        const { data, error } = await supabase.rpc('remind_rota_ack', { p_month: monthDate(monthKey) });
        if (error) throw new Error(error.message);
        return Number(data ?? 0);
    },
};

export const rotaReadKeys = {
    all: ['rota-read'] as const,
    month: (monthKey: string, onlyMe: boolean) => ['rota-read', monthKey, onlyMe ? 'me' : 'org'] as const,
};
