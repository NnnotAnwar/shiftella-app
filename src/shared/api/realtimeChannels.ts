import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';

/**
 * --- REALTIME CHANNEL NAMES ---
 * `client.channel(name)` hands back the EXISTING channel when one with that
 * name is still in the client's list — including one that is still leaving
 * after `removeChannel` (leaving is async: it waits for the server's reply).
 * A hook that re-subscribes quickly (remount, StrictMode, a retry after an
 * error) then gets the dying channel: adding `postgres_changes` to it throws or
 * is lost, and when the old leave completes the client drops every channel
 * with that topic — the new subscription goes silent.
 *
 * Two ways out, by channel kind:
 *  • postgres_changes: the name is only a label (events follow the bindings),
 *    so give every subscription its own name — `uniqueChannelName`. A `useId`
 *    suffix is not enough: it stays the same across StrictMode re-runs and a
 *    remount at the same place in the tree.
 *  • broadcast: the name IS the topic the server sends to, so it can't change —
 *    `joinTopic` waits for the previous channel of that topic to finish leaving
 *    before it joins again.
 */

let seq = 0;

/** `base` plus a suffix no other subscription in this page has. */
export function uniqueChannelName(base: string): string {
    seq += 1;
    return `${base}:${seq}`;
}

/** Topics whose previous channel is still leaving → resolves once it has left. */
const leaving = new Map<string, Promise<unknown>>();

type ChannelClient = Pick<SupabaseClient, 'channel' | 'removeChannel'>;

/**
 * Join a broadcast topic with a fixed name once any earlier channel of the same
 * topic has left. `setup` adds the listeners and subscribes. Returns the
 * cleanup (call it from the effect's cleanup).
 */
export function joinTopic(client: ChannelClient, topic: string, setup: (channel: RealtimeChannel) => RealtimeChannel): () => void {
    let channel: RealtimeChannel | null = null;
    let stopped = false;
    void (leaving.get(topic) ?? Promise.resolve()).then(() => {
        if (!stopped) channel = setup(client.channel(topic));
    });
    return () => {
        stopped = true;
        if (!channel) return;
        const left: Promise<unknown> = Promise.resolve(client.removeChannel(channel))
            .catch(() => undefined)
            .finally(() => {
                if (leaving.get(topic) === left) leaving.delete(topic);
            });
        leaving.set(topic, left);
    };
}
