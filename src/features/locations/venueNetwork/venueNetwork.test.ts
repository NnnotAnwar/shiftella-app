import { describe, expect, it } from 'vitest';
import { isOnVenueNetwork, venueNetworkOf, venueNetworkStatus } from './ipMatch';
import { venueNetworkErrorKey } from './venueNetworkErrors';
import { memberLabel, pickableMembers } from './exemptionPicker';

describe('venueNetworkOf (mirror of venue_ip_network)', () => {
    it('keeps an IPv4 address exactly', () => {
        expect(venueNetworkOf('203.0.113.7')).toBe('203.0.113.7');
        expect(venueNetworkOf(' 203.0.113.7 ')).toBe('203.0.113.7');
        expect(venueNetworkOf('203.0.113.7/32')).toBe('203.0.113.7');
    });

    it('cuts IPv6 to the /64 prefix, in Postgres text form', () => {
        expect(venueNetworkOf('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe('2001:db8:1:2::/64');
        expect(venueNetworkOf('2001:0DB8:0001:0002::1')).toBe('2001:db8:1:2::/64');
        expect(venueNetworkOf('2001:db8::1')).toBe('2001:db8::/64');
        expect(venueNetworkOf('2001:db8:0:0:1::1')).toBe('2001:db8::/64');
        expect(venueNetworkOf('2a00:1028:83a0:51f2:1:2:3:4')).toBe('2a00:1028:83a0:51f2::/64');
    });

    it('treats an IPv4-mapped IPv6 address as its IPv4', () => {
        expect(venueNetworkOf('::ffff:203.0.113.7')).toBe('203.0.113.7');
        expect(venueNetworkOf('::ffff:cb00:7107')).toBe('203.0.113.7');
    });

    it('rejects what is not an IP address', () => {
        for (const bad of ['', null, undefined, 'unknown', '256.1.1.1', '1.2.3', '1:2:3', '1::2::3', 'g::1', '1:2:3:4:5:6:7:8:9']) {
            expect(venueNetworkOf(bad), String(bad)).toBeNull();
        }
    });
});

describe('isOnVenueNetwork', () => {
    const saved = ['203.0.113.24', '2001:db8:4c2:7::/64'];

    it('IPv4: exact match only', () => {
        expect(isOnVenueNetwork('203.0.113.24', saved)).toBe(true);
        expect(isOnVenueNetwork('203.0.113.25', saved)).toBe(false);
    });

    it('IPv6: any address in the same /64', () => {
        expect(isOnVenueNetwork('2001:db8:4c2:7:dead:beef:0:1', saved)).toBe(true);
        expect(isOnVenueNetwork('2001:db8:4c2:8::1', saved)).toBe(false);
    });

    it('a mapped IPv4 matches the saved IPv4; garbage never matches', () => {
        expect(isOnVenueNetwork('::ffff:203.0.113.24', saved)).toBe(true);
        expect(isOnVenueNetwork(null, saved)).toBe(false);
        expect(isOnVenueNetwork('203.0.113.24', [])).toBe(false);
    });
});

describe('venueNetworkStatus (mirror of venue_network_status)', () => {
    const base = { checkOn: true, networks: ['203.0.113.24'], ip: '9.9.9.9', exempt: false };

    it('is not checked when the switch is off or nothing is saved', () => {
        expect(venueNetworkStatus({ ...base, checkOn: false })).toBeNull();
        expect(venueNetworkStatus({ ...base, networks: [] })).toBeNull();
    });

    it('on the network → on; elsewhere → off (clock-in refused)', () => {
        expect(venueNetworkStatus({ ...base, ip: '203.0.113.24' })).toBe('on');
        expect(venueNetworkStatus(base)).toBe('off');
        expect(venueNetworkStatus({ ...base, ip: null })).toBe('off');
    });

    it('an exception is let in from elsewhere but stays marked (exempt ≠ on)', () => {
        expect(venueNetworkStatus({ ...base, exempt: true })).toBe('exempt');
        // On the network an exempt person is simply on site.
        expect(venueNetworkStatus({ ...base, exempt: true, ip: '203.0.113.24' })).toBe('on');
    });
});

describe('venueNetworkErrorKey', () => {
    it('maps the server codes', () => {
        expect(venueNetworkErrorKey({ message: 'VENUE_NETWORK_REQUIRED: Clock-in at this location is only possible on its network.' })).toBe('venueNet.err.required');
        expect(venueNetworkErrorKey(new Error('VENUE_NETWORK_NO_IP: …'))).toBe('venueNet.err.noIp');
        expect(venueNetworkErrorKey('VENUE_NETWORK_LIMIT: …')).toBe('venueNet.err.limit');
        expect(venueNetworkErrorKey({ message: 'VENUE_NETWORK_NONE: …' })).toBe('venueNet.checkNeedsNetwork');
    });

    it('ignores other errors', () => {
        expect(venueNetworkErrorKey(new Error('PLAN_FEATURE:timesheets'))).toBeNull();
        expect(venueNetworkErrorKey({ message: 'VENUE_NETWORK_SOMETHING_NEW' })).toBeNull();
        expect(venueNetworkErrorKey(null)).toBeNull();
        expect(venueNetworkErrorKey({})).toBeNull();
    });
});

describe('exception picker', () => {
    const people = [
        { id: 'a', username: 'jana', first_name: 'Jana', last_name: 'Nováková' },
        { id: 'b', username: 'tomas', first_name: 'Tomáš', last_name: 'Dvořák' },
        { id: 'c', username: 'kuba99', first_name: null, last_name: null },
    ];

    it('labels by name, else username', () => {
        expect(memberLabel(people[0])).toBe('Jana Nováková');
        expect(memberLabel(people[2])).toBe('kuba99');
    });

    it('finds people accent-insensitively, by name or username, minus the picked ones', () => {
        expect(pickableMembers(people, [], 'novak').map((m) => m.id)).toEqual(['a']);
        expect(pickableMembers(people, [], 'TOMAS').map((m) => m.id)).toEqual(['b']);
        expect(pickableMembers(people, [], 'kuba').map((m) => m.id)).toEqual(['c']);
        expect(pickableMembers(people, ['a'], 'a').map((m) => m.id)).toEqual(['b', 'c']);
        expect(pickableMembers(people, [], '   ')).toEqual([]);
        expect(pickableMembers(people, [], 'a', 1)).toHaveLength(1);
    });
});
