/** The four setup steps and which one is next. Pure. */
export type SetupStep = 'location' | 'invite' | 'plan' | 'publish';
export const SETUP_STEPS: readonly SetupStep[] = ['location', 'invite', 'plan', 'publish'];

/** The step to do now: what the owner tapped, else the first open one; "invite later" goes to the back of the queue. */
export function currentStep(done: Record<SetupStep, boolean>, inviteLater: boolean, picked: SetupStep | null): SetupStep | null {
    // Nothing can be planned without a place, so the first step can't be jumped over.
    if (!done.location) return 'location';
    if (picked && !done[picked]) return picked;
    const open = SETUP_STEPS.filter((s) => !done[s]);
    return open.find((s) => !(s === 'invite' && inviteLater)) ?? open[0] ?? null;
}
