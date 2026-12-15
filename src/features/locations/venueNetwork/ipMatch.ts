/**
 * --- VENUE NETWORK: ADDRESS MATCHING ---
 * TypeScript mirror of `public.venue_ip_network()` (migration
 * 20261215110000_venue_network_clock_in.sql). The server is the only judge of
 * a real clock-in; this copy serves the fake demo backend and the tests, and
 * documents the rule in one readable place:
 *
 *   • IPv4 — the exact address ("203.0.113.7").
 *   • IPv6 — the /64 prefix ("2001:db8:1:2::/64"): a line gets a /64 (or a
 *     bigger block) and every device picks its own address inside it, so two
 *     phones on the same Wi-Fi differ in the last 64 bits.
 *   • An IPv4-mapped IPv6 address ("::ffff:203.0.113.7") counts as its IPv4.
 *
 * Output is in Postgres' `inet` text form, so a stored network compares as a
 * plain string.
 */

const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function parseV4(s: string): number[] | null {
    const m = V4.exec(s);
    if (!m) return null;
    const parts = m.slice(1).map(Number);
    return parts.every((n) => n <= 255) ? parts : null;
}

/** Eight 16-bit groups, or null when `s` isn't an IPv6 address. */
function parseV6(s: string): number[] | null {
    if (!s.includes(':')) return null;
    let text = s.toLowerCase();
    // A dotted IPv4 tail (::ffff:1.2.3.4) becomes two hex groups.
    const lastColon = text.lastIndexOf(':');
    const tail = text.slice(lastColon + 1);
    if (tail.includes('.')) {
        const v4 = parseV4(tail);
        if (!v4) return null;
        text = `${text.slice(0, lastColon + 1)}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
    }
    const halves = text.split('::');
    if (halves.length > 2) return null;
    const groups = (h: string) => (h === '' ? [] : h.split(':'));
    const head = groups(halves[0]);
    const rest = halves.length === 2 ? groups(halves[1]) : [];
    const missing = 8 - head.length - rest.length;
    if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
    const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill('0'), ...rest];
    if (all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
    return all.map((g) => parseInt(g, 16));
}

/** RFC 5952 text: lowercase, no leading zeros, the longest run (≥ 2) of zero groups as "::". */
function formatV6(g: number[]): string {
    let best = -1;
    let bestLen = 0;
    for (let i = 0; i < 8; ) {
        if (g[i] !== 0) {
            i++;
            continue;
        }
        let j = i;
        while (j < 8 && g[j] === 0) j++;
        if (j - i > bestLen && j - i >= 2) {
            best = i;
            bestLen = j - i;
        }
        i = j;
    }
    const hex = g.map((n) => n.toString(16));
    if (best < 0) return hex.join(':');
    return `${hex.slice(0, best).join(':')}::${hex.slice(best + bestLen).join(':')}`;
}

/**
 * The venue network an address belongs to ("203.0.113.7" or
 * "2001:db8:1:2::/64"), or null for anything that isn't an IP address.
 */
export function venueNetworkOf(ip: string | null | undefined): string | null {
    const s = (ip ?? '').trim().replace(/\/\d+$/, '');
    if (!s) return null;
    const v4 = parseV4(s);
    if (v4) return v4.join('.');
    const v6 = parseV6(s);
    if (!v6) return null;
    // ::ffff:a.b.c.d → a.b.c.d
    if (v6.slice(0, 5).every((n) => n === 0) && v6[5] === 0xffff) {
        return [v6[6] >> 8, v6[6] & 0xff, v6[7] >> 8, v6[7] & 0xff].join('.');
    }
    return `${formatV6([...v6.slice(0, 4), 0, 0, 0, 0])}/64`;
}

/** Is `ip` on one of the saved `networks` (as stored by the server)? */
export function isOnVenueNetwork(ip: string | null | undefined, networks: readonly string[]): boolean {
    const net = venueNetworkOf(ip);
    if (!net) return false;
    return networks.some((n) => (n.includes(':') ? venueNetworkOf(n) : n.replace(/\/32$/, '')) === net);
}

/**
 * How a clock event is judged at a location (mirror of venue_network_status):
 * null = not checked, 'on' = on the venue network, 'exempt' = elsewhere but on
 * the exceptions list (let in, flagged), 'off' = elsewhere (clock-in refused).
 */
export type VenueNetworkStatus = 'on' | 'exempt' | 'off' | null;

export function venueNetworkStatus(opts: {
    checkOn: boolean;
    networks: readonly string[];
    ip: string | null | undefined;
    exempt: boolean;
}): VenueNetworkStatus {
    if (!opts.checkOn || opts.networks.length === 0) return null;
    if (isOnVenueNetwork(opts.ip, opts.networks)) return 'on';
    return opts.exempt ? 'exempt' : 'off';
}
