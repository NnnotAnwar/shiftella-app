import { createClient } from '@supabase/supabase-js';
import { authStorage } from './authStorage';
import { keepaliveFetch } from './keepalive';

/**
 * --- SUPABASE CLIENT ---
 * This file sets up the connection to the Supabase backend.
 * We use 'import.meta.env' to read values from the .env file.
 */

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabasePublisherKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Fail fast if environment variables are missing.
if (!supabaseUrl) {
    throw new Error('MISSING: VITE_SUPABASE_URL environment variable.');
}
if (!supabasePublisherKey) {
    throw new Error('MISSING: VITE_SUPABASE_PUBLISHABLE_KEY environment variable.');
}

// Ensure the URL is valid.
try {
    new URL(supabaseUrl);
} catch {
    throw new Error(`INVALID: VITE_SUPABASE_URL "${supabaseUrl}" is not a valid URL.`);
}

export const supabase = createClient(supabaseUrl, supabasePublisherKey, {
    auth: {
        // Native: store the session in Preferences (outside the DOM, XSS-safe).
        // Web: falls back to localStorage inside the adapter.
        storage: authStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
    },
    // Lets requests flushed while the page closes finish (see ./keepalive).
    global: { fetch: keepaliveFetch }
});

/**
 * A second, session-less client for the shared kiosk tablet (/kiosk): its calls
 * always go out as `anon` — never with whoever might be signed in on the device —
 * and it never reads or writes the stored session. The kiosk's only credential
 * is its device token (see src/features/kiosk). Created on first use.
 */
let anonClient: typeof supabase | null = null;
export function kioskClient() {
    anonClient ??= createClient(supabaseUrl, supabasePublisherKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'sb-kiosk-anon' },
        global: { fetch: keepaliveFetch },
    });
    return anonClient;
}
