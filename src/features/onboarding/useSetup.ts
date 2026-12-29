import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { can, isSuperAdmin } from '@shared/auth/permissions';
import type { User } from '@shared/types';
import { setupService } from './setupService';
import { currentStep, type SetupStep } from './setupSteps';

// × hides the card until the tab/app is closed (sessionStorage); with "Don't show
// again" ticked it stays gone on this device (localStorage — also the old × key).
const hiddenKey = (uid: string) => `getting-started:hidden:${uid}`;
const inviteLaterKey = (uid: string) => `getting-started:invite-later:${uid}`;
const read = (key: string) => {
    try {
        return localStorage.getItem(key) === '1' || sessionStorage.getItem(key) === '1';
    } catch {
        return false;
    }
};
const write = (key: string, forever: boolean) => {
    try {
        (forever ? localStorage : sessionStorage).setItem(key, '1');
    } catch {
        /* storage unavailable — remembered for this visit only */
    }
};

/**
 * A new owner's progress through the four setup steps, counted from real data
 * (`locationCount` = null while the locations are still loading). Home uses
 * `active` to keep its own "add a location" hint away while the card asks for one.
 */
export function useSetup(user: User, locationCount: number | null) {
    const qc = useQueryClient();
    const [hidden, setHidden] = useState(() => read(hiddenKey(user.id)));
    const [inviteLater, setInviteLater] = useState(() => read(inviteLaterKey(user.id)));
    const [picked, setPicked] = useState<SetupStep | null>(null);
    // Set by publishing here: the card says what comes next instead of vanishing.
    const [finished, setFinished] = useState(false);
    // A step was done on this visit and more are open: Home keeps its clock-in out of the way meanwhile.
    const [working, setWorking] = useState(false);
    const active = can(user, 'locations.manage') && !isSuperAdmin(user) && !hidden;

    const counts = useQuery({
        queryKey: ['getting-started', user.organization_id],
        enabled: active,
        // Always re-count when Home mounts: the owner may come back right after
        // inviting someone or planning on another page. (Three head-only counts;
        // the cached numbers still show while they refresh.)
        staleTime: 0,
        queryFn: () => setupService.counts(user.organization_id),
    });

    const ready = active && locationCount !== null && !!counts.data;
    const done: Record<SetupStep, boolean> = {
        location: (locationCount ?? 0) > 0,
        invite: (counts.data?.people ?? 0) > 1,
        plan: (counts.data?.shifts ?? 0) > 0,
        publish: (counts.data?.published ?? 0) > 0,
    };
    const current = currentStep(done, inviteLater, picked);

    return {
        /** This person is still being guided (true while the numbers load; false if they can't be read). */
        active: active && !counts.isError,
        visible: ready && (finished || current !== null),
        working: ready && working && !finished && !done.publish,
        done,
        current,
        finished,
        pick: setPicked,
        /** A step was completed here: refresh everything it touches, then move on. */
        async advance() {
            setWorking(true);
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['locations'] }),
                qc.invalidateQueries({ queryKey: ['location-settings'] }),
                qc.invalidateQueries({ queryKey: ['location-roster'] }),
                qc.invalidateQueries({ queryKey: ['schedule-members'] }),
                qc.invalidateQueries({ queryKey: ['schedule'] }),
                qc.invalidateQueries({ queryKey: ['admin'] }),
                qc.invalidateQueries({ queryKey: ['getting-started'] }),
            ]);
            setPicked(null);
        },
        finish: () => setFinished(true),
        dismissFinished: () => setFinished(false),
        skipInvite() {
            setInviteLater(true);
            setPicked(null);
            write(inviteLaterKey(user.id), true);
        },
        hide(forever: boolean) {
            setHidden(true);
            write(hiddenKey(user.id), forever);
        },
    };
}

export type Setup = ReturnType<typeof useSetup>;
