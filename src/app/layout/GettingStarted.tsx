import { useEffect, useRef, useState } from 'react';
import { MapPinIcon, PaperPlaneTiltIcon, CalendarPlusIcon, MegaphoneSimpleIcon, FlaskIcon, XIcon, type Icon } from '@phosphor-icons/react';
import { buttonClass } from '@shared/components/buttonStyles';
import { Button } from '@shared/components/Button';
import { DEMO_URL, openDemoInApp } from '@shared/demoBuild';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { DrawnCheck, MeterFill } from '@shared/motion/pieces';
import type { TranslationKey } from '@shared/i18n/translations';
import type { Location, User } from '@shared/types';
import type { Setup } from '@features/onboarding/useSetup';
import { SETUP_STEPS, type SetupStep } from '@features/onboarding/setupSteps';
import { LocationStep } from '@features/onboarding/LocationStep';
import { InviteStep } from '@features/onboarding/InviteStep';
import { WeekStep } from '@features/onboarding/WeekStep';
import { PublishStep } from '@features/onboarding/PublishStep';

/**
 * --- GETTING STARTED (new organization owners) ---
 * After sign-up the owner lands on an empty Home. Four steps get a team going:
 * a location, people, a first planned week, and publishing it (only then do
 * employees see their shifts and get notified). Each one is done right in this
 * card: links to the admin pages lost people before the first step was done.
 * Progress is counted from real data (useSetup), so work done on other pages
 * ticks a step off too. To look around first, the owner opens the in-browser demo
 * (/demo/) in a new tab — their own organization is never touched.
 */

const STEP: Record<SetupStep, { icon: Icon; label: TranslationKey; lead: TranslationKey }> = {
    location: { icon: MapPinIcon, label: 'start.location', lead: 'start.locationHint' },
    invite: { icon: PaperPlaneTiltIcon, label: 'start.invite', lead: 'setup.inviteLead' },
    plan: { icon: CalendarPlusIcon, label: 'start.plan', lead: 'setup.planLead' },
    publish: { icon: MegaphoneSimpleIcon, label: 'start.publish', lead: 'start.publishHint' },
};

export function GettingStarted({ user, setup, location }: { user: User; setup: Setup; location?: Location }) {
    const t = useTranslation();
    const [forever, setForever] = useState(false);
    const { done, current, finished, visible } = setup;
    const showing = !visible ? null : finished ? 'finished' : current;

    // The button that finished a step is gone with it: the next step's heading takes the focus.
    const heading = useRef<HTMLHeadingElement>(null);
    const before = useRef(showing);
    useEffect(() => {
        if (before.current && showing && before.current !== showing) heading.current?.focus();
        before.current = showing;
    }, [showing]);

    if (!showing) return null;
    const doneCount = SETUP_STEPS.filter((s) => done[s]).length;

    return (
        <section className="glass mb-4 rounded-2xl p-4" aria-label={t('start.title')}>
            <header className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="text-card-title text-ink dark:text-white">{t('start.title')}</p>
                    {!finished && (
                        <p className="text-caption text-ink-soft dark:text-slate-400">{t('start.sub', { done: doneCount, total: SETUP_STEPS.length })}</p>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => (finished ? setup.dismissFinished() : setup.hide(forever))}
                    aria-label={t(finished ? 'setup.close' : 'start.hide')}
                    className="-mt-1 -mr-1.5 flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-ink/5 hover:text-ink dark:text-slate-400 dark:hover:bg-white/8"
                >
                    <XIcon weight="bold" className="size-4" />
                </button>
            </header>
            <div
                className="mt-2 h-1 overflow-hidden rounded-full bg-ink/6 dark:bg-white/8"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={SETUP_STEPS.length}
                aria-valuenow={doneCount}
                aria-label={t('start.title')}
            >
                <MeterFill percent={(doneCount / SETUP_STEPS.length) * 100} />
            </div>

            <div className="mt-3 gap-6 md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
                {/* The way there. Phones show the four icons only: the step itself carries its title. */}
                <ol className="mb-3 grid grid-cols-4 gap-1.5 md:mb-0 md:grid-cols-1 md:content-start">
                    {SETUP_STEPS.map((s) => {
                        const { icon: StepIcon, label } = STEP[s];
                        const now = !finished && s === current;
                        return (
                            <li key={s}>
                                <button
                                    type="button"
                                    // Done, or nothing to work with yet (everything needs a place first).
                                    disabled={finished || done[s] || (s !== 'location' && !done.location) || (s === 'publish' && !done.plan)}
                                    aria-current={now ? 'step' : undefined}
                                    aria-label={t(label)}
                                    onClick={() => setup.pick(s)}
                                    className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl px-2 text-left text-meta font-semibold ring-1 transition-colors md:justify-start ${
                                        now
                                            ? 'bg-white text-ink ring-emerald-500/50 dark:bg-white/10 dark:text-white dark:ring-emerald-400/50'
                                            : done[s]
                                              ? 'bg-emerald-500/10 text-emerald-700 ring-emerald-500/20 dark:text-emerald-300'
                                              : 'text-ink-soft ring-ink/6 enabled:hover:bg-white/70 dark:text-slate-400 dark:ring-white/8 dark:enabled:hover:bg-white/8'
                                    }`}
                                >
                                    {done[s] ? <DrawnCheck className="size-4" /> : <StepIcon weight="bold" aria-hidden className="size-4 shrink-0" />}
                                    <span className="max-md:hidden">{t(label)}</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>

                <div key={showing} className="motion-rise min-w-0">
                    {finished ? (
                        <>
                            <h2 ref={heading} tabIndex={-1} className="text-card-title text-ink outline-none dark:text-white">{t('setup.doneTitle')}</h2>
                            <p className="mt-0.5 mb-3 max-w-xl text-meta text-ink-soft dark:text-slate-400">{t(done.invite ? 'setup.doneBody' : 'setup.doneAlone')}</p>
                            {done.invite ? (
                                <Button variant="secondary" onClick={setup.dismissFinished}>{t('setup.close')}</Button>
                            ) : (
                                <Button
                                    icon={PaperPlaneTiltIcon}
                                    onClick={() => {
                                        setup.pick('invite');
                                        setup.dismissFinished();
                                    }}
                                >
                                    {t('setup.inviteNow')}
                                </Button>
                            )}
                        </>
                    ) : (
                        current && (
                            <>
                                <p className="text-caption text-ink-soft dark:text-slate-400">{t('setup.step', { n: SETUP_STEPS.indexOf(current) + 1, total: SETUP_STEPS.length })}</p>
                                <h2 ref={heading} tabIndex={-1} className="text-card-title text-ink outline-none dark:text-white">{t(STEP[current].label)}</h2>
                                <p className="mt-0.5 mb-3 max-w-xl text-meta text-pretty text-ink-soft dark:text-slate-400">{t(STEP[current].lead)}</p>
                                <div className="max-w-xl">
                                    {current === 'location' && <LocationStep user={user} onDone={setup.advance} />}
                                    {current === 'invite' && <InviteStep user={user} onDone={setup.advance} onSkip={setup.skipInvite} />}
                                    {current === 'plan' && location && <WeekStep user={user} location={location} onDone={setup.advance} />}
                                    {current === 'publish' && (
                                        <PublishStep
                                            user={user}
                                            onDone={async () => {
                                                setup.finish();
                                                await setup.advance();
                                            }}
                                        />
                                    )}
                                </div>
                            </>
                        )
                    )}
                </div>
            </div>

            {!finished && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-ink/6 pt-3 dark:border-white/8">
                    <a href={DEMO_URL} target="_blank" rel="noopener" onClick={openDemoInApp} title={t('demo.tryHint')} className={buttonClass({ variant: 'ghost', size: 'sm' })}>
                        <FlaskIcon weight="bold" aria-hidden="true" className="size-4" />
                        {t('demo.try')}
                    </a>
                    <label className="inline-flex cursor-pointer select-none items-center gap-1.5 py-1 text-caption text-ink-soft dark:text-slate-400">
                        <input type="checkbox" checked={forever} onChange={(e) => setForever(e.target.checked)} className="size-3.5 rounded accent-emerald-600" />
                        {t('start.dontShowAgain')}
                    </label>
                </div>
            )}
        </section>
    );
}
