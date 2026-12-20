import { useRef, useState } from 'react';
import { ArrowClockwiseIcon, ArrowsOutIcon, PlayIcon, SpinnerGapIcon } from '@phosphor-icons/react';
import { Capacitor } from '@capacitor/core';
import { buttonClass } from '@shared/components/buttonStyles';
import { demoUrlAt, openDemoInApp } from '@shared/demoBuild';
import type { DocsCopy } from './docsContent';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';

/** Once someone starts the demo, later articles open it straight away (for this page load). */
let startedOnce = false;

type State = 'idle' | 'loading' | 'ready' | 'blocked';

/**
 * --- LIVE DEMO (inside a docs article) ---
 * The real app on the sample café (the /demo build, fake backend, nothing
 * saved), embedded next to the steps and opened on the screen the article is
 * about, so readers click through the how-to right there. It loads only on
 * request (the demo is a whole app), restarts from scratch, and opens full
 * screen in a new tab.
 *
 * The server lets only /demo/* be framed, and only by Shiftella itself
 * (deploy/hetzner/shiftella.caddy). If a frame is refused anyway (an older
 * server config), the frame's page is unreadable, so we say so and offer the
 * new tab. The native app bundles no demo: it gets the button only.
 */
export function LiveDemo({ route, c, intro }: { route?: string; c: DocsCopy; intro: string }) {
    const url = demoUrlAt(route);
    const native = Capacitor.isNativePlatform();
    const [state, setState] = useState<State>(startedOnce && !native ? 'loading' : 'idle');
    const [run, setRun] = useState(0);
    const frame = useRef<HTMLIFrameElement>(null);

    const start = () => {
        startedOnce = true;
        setState('loading');
    };
    const restart = () => {
        setState('loading');
        setRun((n) => n + 1);
    };
    const onLoad = () => {
        try {
            const href = frame.current?.contentWindow?.location.href;
            setState(href && href !== 'about:blank' ? 'ready' : 'blocked');
        } catch {
            setState('blocked'); // a refused frame shows the browser's error page — another origin
        }
    };

    const fullScreen = (
        <a
            href={url}
            target="_blank"
            rel="noopener"
            onClick={(e) => openDemoInApp(e, url)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-caption font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300 ${FOCUS}`}
        >
            <ArrowsOutIcon weight="bold" aria-hidden="true" className="size-3.5" />
            {c.liveFullScreen}
        </a>
    );

    return (
        <section aria-label={c.liveTitle} className="glass flex flex-col overflow-hidden rounded-2xl ring-1 ring-emerald-500/20 xl:sticky xl:top-20">
            <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-ink/5 px-3 py-2 dark:border-white/6">
                <span className="flex min-w-0 flex-1 items-center gap-2 text-meta font-semibold text-ink dark:text-white">
                    <span aria-hidden="true" className="relative flex size-2">
                        {state === 'ready' && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />}
                        <span className={`relative inline-flex size-2 rounded-full ${state === 'ready' ? 'bg-emerald-500' : 'bg-ink/20 dark:bg-white/25'}`} />
                    </span>
                    {c.liveTitle}
                </span>
                {(state === 'ready' || state === 'loading') && (
                    <button
                        type="button"
                        onClick={restart}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-caption font-semibold text-ink-soft hover:bg-ink/5 dark:text-slate-400 dark:hover:bg-white/8 ${FOCUS}`}
                    >
                        <ArrowClockwiseIcon weight="bold" aria-hidden="true" className="size-3.5" />
                        {c.liveRestart}
                    </button>
                )}
                {fullScreen}
            </header>

            <div className="relative h-[min(70svh,44rem)] min-h-[30rem] xl:h-[min(calc(100svh-9rem),46rem)]">
                {state === 'idle' || native ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 bg-linear-to-b from-emerald-500/6 to-transparent px-6 text-center">
                        <p className="max-w-xs text-meta text-pretty text-ink-soft dark:text-slate-400">{intro}</p>
                        {native ? (
                            <a href={url} onClick={(e) => openDemoInApp(e, url)} className={`${buttonClass({ variant: 'primary', size: 'md' })} ${FOCUS}`}>
                                <PlayIcon weight="fill" aria-hidden="true" className="size-4" />
                                {c.tryButton}
                            </a>
                        ) : (
                            <button type="button" onClick={start} className={`${buttonClass({ variant: 'primary', size: 'md' })} ${FOCUS}`}>
                                <PlayIcon weight="fill" aria-hidden="true" className="size-4" />
                                {c.liveStart}
                            </button>
                        )}
                    </div>
                ) : state === 'blocked' ? (
                    <div role="status" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                        <p className="max-w-xs text-meta text-pretty text-ink-soft dark:text-slate-400">{c.liveBlocked}</p>
                        <a href={url} target="_blank" rel="noopener" className={`${buttonClass({ variant: 'primary', size: 'md' })} ${FOCUS}`}>
                            {c.tryButton}
                        </a>
                    </div>
                ) : (
                    <>
                        <iframe
                            key={run}
                            ref={frame}
                            src={url}
                            title={c.liveFrameTitle}
                            onLoad={onLoad}
                            className={`size-full border-0 bg-white transition-opacity dark:bg-slate-950 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}
                        />
                        {state === 'loading' && (
                            <div role="status" className="absolute inset-0 flex items-center justify-center">
                                <SpinnerGapIcon aria-hidden="true" className="size-6 animate-spin text-emerald-600 motion-reduce:animate-none dark:text-emerald-300" />
                                <span className="sr-only">{c.liveLoading}</span>
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}
