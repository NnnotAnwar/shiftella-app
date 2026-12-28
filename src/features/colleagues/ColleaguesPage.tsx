import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import { AddressBookIcon, PhoneIcon, TelegramLogoIcon } from '@phosphor-icons/react';
import { useAuthContext } from '@features/auth/AuthContext';
import { fold } from '@features/help/helpLogic';
import { UserProfileModal } from '@features/profile/components/UserProfileModal';
import { profileService } from '@features/profile/profileService';
import { AvatarPhoto } from '@shared/avatars/AvatarPhoto';
import { buttonClass } from '@shared/components/buttonStyles';
import { EmptyState } from '@shared/components/EmptyState';
import { PageHeader } from '@shared/components/PageHeader';
import { RoleBadge } from '@shared/components/RoleBadge';
import { SearchInput } from '@shared/components/SearchInput';
import { Skeleton } from '@shared/components/Skeleton';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import type { Profile } from '@shared/types';
import { formatPhone, phoneUrl, telegramUrl } from '@shared/utils/contacts';
import { getFullInitials, getFullName } from '@shared/utils/getInitials';

const SEARCH_FROM = 8;

const contactButton =
    'flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300';

/**
 * --- COLLEAGUES (/colleagues) ---
 * Who works here and how to reach them, for everyone in the organization. In
 * the menu only for people without the Team page (which has the same contacts
 * in each member's card). Call and Telegram are one tap; the row opens the profile.
 */
export function ColleaguesPage() {
    const { user } = useAuthContext();
    const t = useTranslation();
    const [query, setQuery] = useState('');
    const [openId, setOpenId] = useState<string | null>(null);
    const orgId = user?.organization_id ?? '';

    const q = useQuery({
        queryKey: ['colleagues', orgId],
        queryFn: () => profileService.getColleagues(),
        enabled: !!orgId,
    });
    const people = useMemo(() => (q.data ?? []).filter((p) => p.id !== user?.id), [q.data, user?.id]);
    const needle = fold(query.trim());
    const shown = needle ? people.filter((p) => fold(`${getFullName(p)} ${p.username}`).includes(needle)) : people;

    if (!user) return null;

    return (
        <div className="space-y-3 px-1 pb-10">
            <PageHeader
                eyebrow={t('nav.sectionWork')}
                title={t('nav.colleagues')}
                actions={
                    !user.phone && !user.telegram_username ? (
                        <Link to="/profile?edit" className={buttonClass({ variant: 'tonal', size: 'sm' })}>
                            {t('colleagues.addMine')}
                        </Link>
                    ) : undefined
                }
            />

            {people.length >= SEARCH_FROM && (
                <SearchInput value={query} onChange={setQuery} placeholder={t('colleagues.search')} className="w-full sm:w-64" />
            )}

            {q.isLoading ? (
                <div className="space-y-2">
                    <Skeleton className="h-14 rounded-xl" />
                    <Skeleton className="h-14 rounded-xl" />
                    <Skeleton className="h-14 rounded-xl" />
                </div>
            ) : q.isError ? (
                <EmptyState icon={AddressBookIcon} title={t('colleagues.loadError')} />
            ) : shown.length === 0 ? (
                <EmptyState icon={AddressBookIcon} title={t(needle ? 'colleagues.notFound' : 'colleagues.empty')} />
            ) : (
                <ul className="glass divide-y divide-ink/6 overflow-hidden rounded-2xl dark:divide-white/6">
                    {shown.map((p) => (
                        <ColleagueRow key={p.id} person={p} onOpen={() => setOpenId(p.id)} />
                    ))}
                </ul>
            )}

            <AnimatePresence>{openId && <UserProfileModal userId={openId} onClose={() => setOpenId(null)} />}</AnimatePresence>
        </div>
    );
}

function ColleagueRow({ person, onOpen }: { person: Profile; onOpen: () => void }) {
    const t = useTranslation();
    const name = getFullName(person);
    const contacts = [person.phone && formatPhone(person.phone), person.telegram_username && `@${person.telegram_username}`].filter(Boolean);
    return (
        <li className="flex items-center gap-2 pr-3">
            <button
                type="button"
                onClick={onOpen}
                className="flex min-w-0 flex-1 items-center gap-2.5 py-2.5 pl-3 text-left transition-colors hover:bg-ink/3 dark:hover:bg-white/4"
            >
                <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-emerald-100 text-micro text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400">
                    <AvatarPhoto userId={person.id}>{getFullInitials(person.first_name, person.last_name)}</AvatarPhoto>
                </span>
                <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="min-w-0 break-words text-body-strong text-ink dark:text-white">{name}</span>
                        <RoleBadge profile={person} />
                    </span>
                    {contacts.length > 0 && (
                        <span className="mt-0.5 flex flex-wrap gap-x-2 text-caption text-ink-soft dark:text-slate-400">
                            {contacts.map((c) => (
                                <span key={c as string} className="tabular-nums [overflow-wrap:anywhere]">
                                    {c}
                                </span>
                            ))}
                        </span>
                    )}
                </span>
            </button>
            {person.telegram_username && (
                <a
                    href={telegramUrl(person.telegram_username)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t('colleagues.telegram', { name })}
                    className={contactButton}
                >
                    <TelegramLogoIcon weight="bold" className="size-4.5" />
                </a>
            )}
            {person.phone && (
                <a href={phoneUrl(person.phone)} aria-label={t('colleagues.call', { name })} className={contactButton}>
                    <PhoneIcon weight="bold" className="size-4.5" />
                </a>
            )}
        </li>
    );
}
