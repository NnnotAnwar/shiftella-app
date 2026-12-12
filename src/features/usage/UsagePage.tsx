import { useMemo, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AndroidLogoIcon, AppleLogoIcon, BrowserIcon, CursorClickIcon, DevicesIcon, ShieldCheckIcon, SignInIcon, type Icon } from '@phosphor-icons/react';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { INTL_LOCALE, type TranslationKey } from '@shared/i18n/translations';
import { PageHeader } from '@shared/components/PageHeader';
import { Select } from '@shared/components/Select';
import { Skeleton } from '@shared/components/Skeleton';
import { Button } from '@shared/components/Button';
import { ChartCard, MiniTable } from '@features/analytics/components/ChartCard';
import { BarList } from '@features/analytics/components/BarList';
import { useIsFeedbackAdmin } from '@features/feedback/useFeedback';
import { usageService } from './usageService';
import { USAGE_SPANS, isoDay, periodStart, platformParts, summarize, type UsageCount, type UsagePlatform, type UsageSpan, type UsageSummary } from './usageLogic';

/**
 * --- APP USAGE (platform Superadmin) ---
 * How many devices open the app, per day and platform, from the anonymous
 * app-open count. A device counts once per day; nothing identifies it.
 */

const PLATFORM_ICON: Record<UsagePlatform, Icon> = { android: AndroidLogoIcon, ios: AppleLogoIcon, web: BrowserIcon };
const PLATFORM_KEY: Record<UsagePlatform, TranslationKey> = { android: 'usage.android', ios: 'usage.ios', web: 'usage.web' };

export function UsagePage() {
    const { t, language } = usePreferences();
    const allowed = useIsFeedbackAdmin();
    const [span, setSpan] = useState<UsageSpan>(14);
    const today = isoDay(new Date());
    const from = periodStart(today, span);
    const q = useQuery({
        queryKey: ['usage', from],
        queryFn: () => usageService.rows(from),
        enabled: allowed,
        placeholderData: keepPreviousData,
        staleTime: 60_000,
    });
    const summary = useMemo(() => (q.data ? summarize(q.data, today, span) : null), [q.data, today, span]);

    if (!allowed) return <Navigate to="/" replace />;

    return (
        <div className="space-y-3 px-1 pb-10">
            <PageHeader
                eyebrow={t('usage.eyebrow')}
                title={t('usage.title')}
                description={t('usage.description')}
                actions={
                    <Select size="sm" fullWidth={false} value={String(span)} onChange={(e) => setSpan(Number(e.target.value) as UsageSpan)} aria-label={t('usage.spanLabel')}>
                        {USAGE_SPANS.map((s) => (
                            <option key={s} value={String(s)}>
                                {t('usage.span', { n: s })}
                            </option>
                        ))}
                    </Select>
                }
            />

            {q.isError ? (
                <div className="glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
                    <p className="text-small text-ink dark:text-slate-200">{t('usage.error')}</p>
                    <Button size="sm" variant="secondary" onClick={() => q.refetch()}>
                        {t('common.retry')}
                    </Button>
                </div>
            ) : !summary ? (
                <LoadingState />
            ) : (
                <div className={`space-y-3 transition-opacity ${q.isFetching && q.isPlaceholderData ? 'opacity-60' : ''}`}>
                    <UsageBody s={summary} lang={INTL_LOCALE[language]} />
                </div>
            )}

            <p className="flex items-start gap-1.5 px-1 text-caption text-ink-soft dark:text-slate-400">
                <ShieldCheckIcon weight="bold" className="mt-px size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                {t('usage.privacy')}
            </p>
        </div>
    );
}

function LoadingState() {
    return (
        <div className="space-y-3" aria-busy>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-20 rounded-2xl" />
                ))}
            </div>
            <Skeleton className="h-56 rounded-2xl" />
        </div>
    );
}

function StatTile({ icon: I, label, value, sub }: { icon: Icon; label: string; value: ReactNode; sub?: ReactNode }) {
    return (
        <div className="glass rounded-2xl p-3">
            <p className="flex items-center gap-1.5 text-label text-ink-soft dark:text-slate-400">
                <I weight="bold" className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                {label}
            </p>
            <p className="mt-1.5 text-metric tabular-nums text-ink dark:text-white">{value}</p>
            {sub && <p className="mt-0.5 break-words text-caption text-ink-soft dark:text-slate-400">{sub}</p>}
        </div>
    );
}

function UsageBody({ s, lang }: { s: UsageSummary; lang: string }) {
    const { t } = usePreferences();
    const num = (v: number, digits = 0) => new Intl.NumberFormat(lang, { maximumFractionDigits: digits }).format(v);
    const pct = (v: number) => new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: 0 }).format(v);
    const dayLabel = (d: string) => {
        const [y, m, dd] = d.split('-').map(Number);
        return new Date(y, m - 1, dd).toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'numeric' });
    };
    const country = useMemo(() => {
        try {
            const dn = new Intl.DisplayNames([lang], { type: 'region' });
            return (code: string) => (code ? (dn.of(code) ?? code) : t('usage.unknown'));
        } catch {
            return (code: string) => code || t('usage.unknown');
        }
    }, [lang, t]);

    const split = (by: Record<UsagePlatform, number>) => {
        const parts = platformParts(by);
        if (parts.length === 0) return null;
        return (
            <span className="inline-flex flex-wrap gap-x-2 gap-y-0.5">
                {parts.map(({ platform, devices }) => {
                    const I = PLATFORM_ICON[platform];
                    return (
                        <span key={platform} className="inline-flex items-center gap-1">
                            <I weight="bold" className="size-3 shrink-0" aria-hidden />
                            {t(PLATFORM_KEY[platform])} {num(devices)}
                        </span>
                    );
                })}
            </span>
        );
    };

    // Icons, not words, in the table head: five columns fit a phone even with a large system font.
    const platformHead = (p: UsagePlatform) => {
        const I = PLATFORM_ICON[p];
        return <I key={p} weight="bold" className="ml-auto size-3.5" role="img" aria-label={t(PLATFORM_KEY[p])} />;
    };

    const opensPerDevice = s.deviceDays > 0 ? s.opens / s.deviceDays : 0;
    const countRows = (rows: UsageCount[], label: (k: string) => ReactNode) =>
        rows.slice(0, 8).map((r) => ({ key: r.key || '—', label: label(r.key), value: r.devices, display: num(r.devices) }));

    return (
        <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile icon={DevicesIcon} label={t('usage.today')} value={num(s.today.devices)} sub={split(s.today.byPlatform)} />
                <StatTile icon={DevicesIcon} label={t('usage.avgPerDay')} value={num(s.avgPerDay, 1)} sub={t('usage.avgSub')} />
                <StatTile icon={CursorClickIcon} label={t('usage.opens')} value={num(s.opens)} sub={t('usage.opensSub', { n: num(opensPerDevice, 1) })} />
                <StatTile icon={SignInIcon} label={t('usage.signedIn')} value={pct(s.signedInShare)} sub={t('usage.signedInSub')} />
            </div>

            {s.deviceDays === 0 ? (
                <div className="glass rounded-2xl p-4 text-small text-ink-soft dark:text-slate-400">{t('usage.empty')}</div>
            ) : (
                <>
                    <ChartCard title={t('usage.perDayTitle')} hint={t('usage.perDayHint')}>
                        {(view) =>
                            view === 'chart' ? (
                                <BarList
                                    ariaLabel={t('usage.perDayTitle')}
                                    rows={s.days.map((d) => ({
                                        key: d.day,
                                        label: dayLabel(d.day),
                                        sub: split(d.byPlatform),
                                        value: d.devices,
                                        display: num(d.devices),
                                    }))}
                                />
                            ) : (
                                <MiniTable
                                    head={[t('usage.day'), platformHead('android'), platformHead('ios'), platformHead('web'), <CursorClickIcon key="o" weight="bold" className="ml-auto size-3.5" role="img" aria-label={t('usage.opens')} />]}
                                    rows={s.days.map((d) => [dayLabel(d.day), num(d.byPlatform.android), num(d.byPlatform.ios), num(d.byPlatform.web), num(d.opens)])}
                                />
                            )
                        }
                    </ChartCard>

                    <div className="grid gap-3 lg:grid-cols-3">
                        <ChartCard title={t('usage.countries')} hint={t('usage.byDevicesHint')}>
                            {(view) =>
                                view === 'chart' ? (
                                    <BarList ariaLabel={t('usage.countries')} rows={countRows(s.countries, country)} />
                                ) : (
                                    <MiniTable head={[t('usage.countries'), t('usage.devices')]} rows={s.countries.map((r) => [country(r.key), num(r.devices)])} />
                                )
                            }
                        </ChartCard>
                        <ChartCard title={t('usage.systems')} hint={t('usage.byDevicesHint')}>
                            {(view) =>
                                view === 'chart' ? (
                                    <BarList ariaLabel={t('usage.systems')} rows={countRows(s.systems, (k) => k || t('usage.unknown'))} />
                                ) : (
                                    <MiniTable head={[t('usage.systems'), t('usage.devices')]} rows={s.systems.map((r) => [r.key || t('usage.unknown'), num(r.devices)])} />
                                )
                            }
                        </ChartCard>
                        <ChartCard title={t('usage.versions')} hint={t('usage.versionsHint')} noTable={s.versions.length === 0}>
                            {(view) =>
                                s.versions.length === 0 ? (
                                    <p className="text-small text-ink-soft dark:text-slate-400">{t('usage.noAppOpens')}</p>
                                ) : view === 'chart' ? (
                                    <BarList ariaLabel={t('usage.versions')} rows={countRows(s.versions, (k) => `v${k}`)} />
                                ) : (
                                    <MiniTable head={[t('usage.versions'), t('usage.devices')]} rows={s.versions.map((r) => [`v${r.key}`, num(r.devices)])} />
                                )
                            }
                        </ChartCard>
                    </div>
                </>
            )}
        </>
    );
}
