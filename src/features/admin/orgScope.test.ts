import { describe, expect, it } from 'vitest';
import { resolveOrgScope, scopeForOrg, scopeOrgs } from './orgScope';

const orgs = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

describe('scopeOrgs', () => {
    it('shows only my organization by default', () => {
        expect(scopeOrgs(orgs, 'mine', 'b')).toEqual([{ id: 'b' }]);
    });

    it('shows every organization for "all"', () => {
        expect(scopeOrgs(orgs, 'all', 'b')).toEqual(orgs);
    });

    it('shows one chosen organization', () => {
        expect(scopeOrgs(orgs, 'c', 'b')).toEqual([{ id: 'c' }]);
    });

    it('falls back to my organization when the chosen one is gone', () => {
        expect(scopeOrgs(orgs, 'deleted', 'a')).toEqual([{ id: 'a' }]);
    });

    it('is a no-op for a regular admin who only loads their own org', () => {
        expect(scopeOrgs([{ id: 'a' }], 'mine', 'a')).toEqual([{ id: 'a' }]);
    });
});

describe('resolveOrgScope', () => {
    it('keeps known ids and the two keywords', () => {
        expect(resolveOrgScope('b', ['a', 'b'])).toBe('b');
        expect(resolveOrgScope('all', [])).toBe('all');
        expect(resolveOrgScope('mine', [])).toBe('mine');
    });
});

describe('scopeForOrg', () => {
    it('maps my own org back to "mine"', () => {
        expect(scopeForOrg('a', 'a')).toBe('mine');
        expect(scopeForOrg('b', 'a')).toBe('b');
    });
});
