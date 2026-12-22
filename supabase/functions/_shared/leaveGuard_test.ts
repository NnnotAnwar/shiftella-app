// Deno tests for who may leave an organization (delete-account).
//   cp -R supabase/functions /tmp/fn && cd /tmp/fn && deno test _shared/leaveGuard_test.ts
import { strictEqual } from 'node:assert';
import { leaveBlock, rankOfPerson } from './leaveGuard.ts';

const m = (rank: number, superadmin = false) => ({ rank, superadmin });

Deno.test('rankOfPerson: role position, else the level, Superadmin on top', () => {
    const sorts = new Map([['r-head', 40], ['r-shift-lead', 15]]);
    const levels = new Map([['Employee', 0], ['Admin', 30], ['Head Admin', 40]]);
    strictEqual(rankOfPerson({ role: 'Head Admin', org_role_id: 'r-head' }, sorts, levels), 40);
    strictEqual(rankOfPerson({ role: 'Supervisor', org_role_id: 'r-shift-lead' }, sorts, levels), 15);
    strictEqual(rankOfPerson({ role: 'Admin', org_role_id: null }, sorts, levels), 30);
    strictEqual(rankOfPerson({ role: 'Admin', org_role_id: 'gone' }, sorts, levels), 30);
    strictEqual(rankOfPerson({ role: 'Superadmin', org_role_id: null }, sorts, levels), 100);
    strictEqual(rankOfPerson({ role: 'Unknown', org_role_id: null }, sorts, levels), 0);
});

Deno.test('leaveBlock: the only Head Admin cannot leave people behind', () => {
    // An Admin (30) is not an owner — before the fix this counted as a replacement.
    strictEqual(leaveBlock(40, [m(30), m(0)]), 'LAST_OWNER');
    strictEqual(leaveBlock(40, [m(0)]), 'LAST_OWNER');
    // A visiting Superadmin doesn't own the organization either.
    strictEqual(leaveBlock(40, [m(100, true), m(0)]), 'LAST_OWNER');
    strictEqual(leaveBlock(40, [m(40), m(0)]), null);
});

Deno.test('leaveBlock: the last admin needs another admin', () => {
    strictEqual(leaveBlock(30, [m(0), m(20)]), 'LAST_ADMIN');
    strictEqual(leaveBlock(35, [m(30)]), null);
    strictEqual(leaveBlock(30, [m(40)]), null);
});

Deno.test('leaveBlock: everyone else, and the last person out, may leave', () => {
    strictEqual(leaveBlock(0, [m(40)]), null);
    strictEqual(leaveBlock(20, []), null);
    strictEqual(leaveBlock(40, []), null);
    strictEqual(leaveBlock(40, [m(100, true)]), null);
});
