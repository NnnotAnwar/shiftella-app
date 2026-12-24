import { PaperPlaneTiltIcon } from '@phosphor-icons/react';
import { Button } from '@shared/components/Button';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Collapse } from '@shared/motion/pieces';

/**
 * "Karlín · Drafts: 5 — the team can't see them yet [Publish]" under one
 * location's rota. It sticks to the bottom of the screen while that rota is on
 * it, so publishing needs no scrolling and the shifts are stamped in view.
 * The sticky box is the Collapse itself: inside it, it would have nowhere to stick.
 * Its top margin keeps it 15rem below the top of the section (the lead before it
 * takes the margin back): the next location's bar must not slide in under a finger
 * that has just published this one, before any of that rota is to be seen.
 */
export function PublishBar({ name, count, loading, disabled, onPublish }: { name: string; count: number; loading: boolean; disabled: boolean; onPublish: () => void }) {
    const t = useTranslation();
    return (
        <>
            <div aria-hidden className="[&:has(+[data-publish-bar])]:-mb-60" />
            <Collapse open={count > 0} data-publish-bar className="sticky z-20 mt-60 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] md:bottom-0">
                <div className="p-2">
                    <div className="flex items-center gap-3 rounded-xl bg-white py-2 pl-3 pr-2 shadow-lg shadow-ink/10 ring-1 ring-emerald-500/30 dark:bg-(--grad-to) dark:shadow-black/40">
                        <p className="min-w-0 flex-1 text-caption text-pretty text-ink-soft [overflow-wrap:anywhere] dark:text-slate-400">
                            <span className="font-semibold text-ink dark:text-white">{name}</span> · {t('schedule.draftsWaiting', { count })}
                        </p>
                        <Button size="sm" icon={PaperPlaneTiltIcon} loading={loading} disabled={disabled} onClick={onPublish} aria-label={`${t('schedule.publishOne')}: ${name}`} className="shrink-0">
                            {t('schedule.publishOne')}
                        </Button>
                    </div>
                </div>
            </Collapse>
        </>
    );
}
