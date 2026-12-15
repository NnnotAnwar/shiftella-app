import type { TranslationKey } from '@shared/i18n/translations';

/**
 * Server error codes of the venue-network check (migration
 * 20261215110000_venue_network_clock_in.sql) → the sentence to show.
 * The code leads the Postgres message ("VENUE_NETWORK_REQUIRED: …").
 */
const CODES: Record<string, TranslationKey> = {
    VENUE_NETWORK_REQUIRED: 'venueNet.err.required',
    VENUE_NETWORK_NO_IP: 'venueNet.err.noIp',
    VENUE_NETWORK_LIMIT: 'venueNet.err.limit',
    VENUE_NETWORK_NONE: 'venueNet.checkNeedsNetwork',
};

/** The translation key for a venue-network error, or null for any other error. */
export function venueNetworkErrorKey(err: unknown): TranslationKey | null {
    const msg = typeof err === 'string' ? err : (err as { message?: unknown } | null)?.message;
    if (typeof msg !== 'string') return null;
    const m = /VENUE_NETWORK_[A-Z_]+/.exec(msg);
    return m ? (CODES[m[0]] ?? null) : null;
}
