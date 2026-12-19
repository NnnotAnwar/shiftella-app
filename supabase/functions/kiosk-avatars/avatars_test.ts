import { deepStrictEqual, strictEqual } from 'node:assert';
import { MAX_PATHS, pickAvatarPaths, tokenHash } from './avatars.ts';

const ORG = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const USER = '33333333-3333-4333-8333-333333333333';

Deno.test('pickAvatarPaths: own organization only, well-formed, de-duplicated, capped', () => {
    const mine = `${ORG}/${USER}/abc123.webp`;
    deepStrictEqual(
        pickAvatarPaths(ORG, [mine, mine, `${OTHER}/${USER}/abc.webp`, `${ORG}/${USER}/../x.webp`, `${ORG}/${USER}/a.gif`, 42, null]),
        [mine],
    );
    deepStrictEqual(pickAvatarPaths(ORG, 'nope'), []);
    const many = Array.from({ length: MAX_PATHS + 50 }, (_, i) => `${ORG}/${USER}/f${i}.jpg`);
    strictEqual(pickAvatarPaths(ORG, many).length, MAX_PATHS);
});

Deno.test('tokenHash: sha256 hex like _kiosk_token_hash', async () => {
    strictEqual(await tokenHash('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
