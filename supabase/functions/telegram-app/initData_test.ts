import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { MAX_AGE_SECONDS, dataCheckString, signInitData, validateInitData } from './initData.ts';

const TOKEN = '123456789:AAtesttokentesttokentesttokentest00';
const NOW = 1_800_000_000;

async function launch(fields: Record<string, string>, token = TOKEN): Promise<string> {
    const hash = await signInitData(fields, token);
    return new URLSearchParams({ ...fields, hash }).toString();
}

const base = () => ({
    auth_date: String(NOW - 60),
    query_id: 'AAH',
    user: JSON.stringify({ id: 4242, first_name: 'Eva', language_code: 'cs' }),
    signature: 'sig',
});

Deno.test('valid launch data gives the Telegram user', async () => {
    const r = await validateInitData(await launch(base()), TOKEN, NOW);
    assertEquals(r.ok, true);
    if (r.ok) {
        assertEquals(r.user.id, 4242);
        assertEquals(r.user.language_code, 'cs');
    }
});

Deno.test('data-check-string sorts fields, keeps signature, drops hash', () => {
    const s = dataCheckString(new URLSearchParams({ user: 'u', hash: 'h', auth_date: '1', signature: 's' }));
    assertEquals(s, 'auth_date=1\nsignature=s\nuser=u');
});

Deno.test('another bot token does not validate', async () => {
    const r = await validateInitData(await launch(base(), '999:other'), TOKEN, NOW);
    assertEquals(r, { ok: false, reason: 'bad_hash' });
});

Deno.test('a changed user id breaks the hash', async () => {
    const raw = (await launch(base())).replace('4242', '4243');
    const r = await validateInitData(raw, TOKEN, NOW);
    assertEquals(r, { ok: false, reason: 'bad_hash' });
});

Deno.test('old launch data is refused', async () => {
    const r = await validateInitData(await launch({ ...base(), auth_date: String(NOW - MAX_AGE_SECONDS - 1) }), TOKEN, NOW);
    assertEquals(r, { ok: false, reason: 'expired' });
});

Deno.test('launch data from the future is refused', async () => {
    const r = await validateInitData(await launch({ ...base(), auth_date: String(NOW + 3600) }), TOKEN, NOW);
    assertEquals(r, { ok: false, reason: 'expired' });
});

Deno.test('missing, malformed or user-less data is refused', async () => {
    assertEquals((await validateInitData('', TOKEN, NOW)).ok, false);
    assertEquals((await validateInitData(null, TOKEN, NOW)).ok, false);
    assertEquals((await validateInitData('a=b&hash=zz', TOKEN, NOW)).ok, false);
    assertEquals((await validateInitData(await launch(base()), '', NOW)).ok, false);
    const noUser: Record<string, string> = base();
    delete noUser.user;
    assertEquals(await validateInitData(await launch(noUser), TOKEN, NOW), { ok: false, reason: 'no_user' });
});
