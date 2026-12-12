import { describe, expect, it } from 'vitest';
import { NO_ROLE, isStaleRoleFilter, matchesRole } from './roleFilterLogic';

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

describe('isStaleRoleFilter', () => {
    it('keeps "everyone", "No role" and an existing role', () => {
        expect(isStaleRoleFilter('', ['a', 'b'])).toBe(false);
        expect(isStaleRoleFilter(NO_ROLE, ['a', 'b'])).toBe(false);
        expect(isStaleRoleFilter('a', ['a', 'b'])).toBe(false);
    });
    it('drops a deleted role or one from another organization', () => {
        expect(isStaleRoleFilter('gone', ['a', 'b'])).toBe(true);
        expect(isStaleRoleFilter('a', ['a'])).toBe(true); // filter hidden with a single role
    });
});
