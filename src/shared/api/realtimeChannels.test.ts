import { describe, it, expect, vi } from 'vitest';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { joinTopic, uniqueChannelName } from './realtimeChannels';

describe('uniqueChannelName', () => {
    it('never repeats, even for the same base', () => {
        const a = uniqueChannelName('timesheets-realtime');
        const b = uniqueChannelName('timesheets-realtime');
        expect(a).not.toBe(b);
        expect(a.startsWith('timesheets-realtime:')).toBe(true);
    });
});

describe('joinTopic', () => {
    const flush = () => new Promise((r) => setTimeout(r, 0));

    it('re-joins a fixed topic only after the old channel has left', async () => {
        let finishLeave: (v: string) => void = () => {};
        const made: string[] = [];
        const client = {
            channel: vi.fn((name: string) => {
                made.push(name);
                return { name } as unknown as RealtimeChannel;
            }),
            removeChannel: vi.fn(() => new Promise<'ok'>((r) => (finishLeave = r as (v: string) => void))),
        };
        const setup = vi.fn((ch: RealtimeChannel) => ch);

        const leave1 = joinTopic(client as never, 'kiosk:a', setup);
        await flush();
        expect(made).toEqual(['kiosk:a']);

        leave1(); // leaving is in flight…
        const leave2 = joinTopic(client as never, 'kiosk:a', setup);
        await flush();
        expect(made).toHaveLength(1); // …so the new join waits

        finishLeave('ok');
        await flush();
        expect(made).toEqual(['kiosk:a', 'kiosk:a']);
        expect(setup).toHaveBeenCalledTimes(2);
        leave2();
    });

    it('does not join when cleaned up before the join happened', async () => {
        const client = { channel: vi.fn(), removeChannel: vi.fn() };
        const leave = joinTopic(client as never, 'kiosk:b', (ch) => ch);
        leave();
        await flush();
        expect(client.channel).not.toHaveBeenCalled();
        expect(client.removeChannel).not.toHaveBeenCalled();
    });
});
