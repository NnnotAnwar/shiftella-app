import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DEMO_APP_UPDATES } from '../../../tools/screenshots/fake/appUpdates';

it('the demo shows the same newest releases as the changelog', () => {
    const released = [...readFileSync('CHANGELOG.md', 'utf8').matchAll(/^## (\d+\.\d+\.\d+)/gm)].map((m) => m[1]);
    expect(DEMO_APP_UPDATES.map((p) => p.version)).toEqual(released.slice(0, DEMO_APP_UPDATES.length));
});
