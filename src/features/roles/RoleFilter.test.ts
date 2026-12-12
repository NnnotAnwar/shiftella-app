import { describe, expect, it } from 'vitest';
import { NO_ROLE, matchesRole } from './RoleFilter';

describe('matchesRole', () => {
    it('lets everyone through without a filter', () => {
        expect(matchesRole({ org_role_id: 'r1' }, '')).toBe(true);
        expect(matchesRole(undefined, '')).toBe(true);
    });
    it('keeps only members with the chosen role', () => {
        expect(matchesRole({ org_role_id: 'r1' }, 'r1')).toBe(true);
        expect(matchesRole({ org_role_id: 'r2' }, 'r1')).toBe(false);
        expect(matchesRole(undefined, 'r1')).toBe(false);
    });
    it('"No role" keeps members without an organization role', () => {
        expect(matchesRole({ org_role_id: null }, NO_ROLE)).toBe(true);
        expect(matchesRole({ org_role_id: 'r1' }, NO_ROLE)).toBe(false);
    });
});
