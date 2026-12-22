import { useAuthContext } from '@/features/auth/AuthContext';
import { can, isSuperAdmin } from '@shared/auth/permissions';
import { Skeleton } from '@shared/components/Skeleton';
import { useAnnouncements } from './useAnnouncements';
import { formatDateShort } from '@shared/utils/date';
import { useAnnouncementReads } from './reads/useAnnouncementReads';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import {
  PushPinIcon,
  PencilSimpleIcon,
  TrashIcon,
  MegaphoneSimpleIcon,
} from '@phosphor-icons/react';
import { Button } from '@shared/components/Button';
import { EmptyState } from '@shared/components/EmptyState';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { PageHeader } from '@shared/components/PageHeader';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { AppOutletContext } from '@/app/layout/AppShell';
import { useOrgRoles } from '@features/roles/useOrgRoles';
import { announcementService } from './announcementService';
import { AudienceLabel, AudiencePicker, ReachButton } from './AnnouncementAudience';
import { UpdatesFeed } from '@features/updates/UpdatesFeed';
import { markUpdatesSeen, useUnseenUpdates } from '@features/updates/updatesSeen';
import { usePublishedVersions } from '@features/updates/useUpdates';

type AnnouncementsTab = 'team' | 'updates';

/**
 * --- ANNOUNCEMENTS ---
 * Two tabs: the team's own announcements, and What's new in Shiftella (the
 * changelog, also public at /updates). The tab lives in the URL
 * (?tab=updates), so the menu, push links and shared links can open either.
 */
export function AnnouncementsPage() {
  const t = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab: AnnouncementsTab = params.get('tab') === 'updates' ? 'updates' : 'team';
  const unseen = useUnseenUpdates();

  const select = (next: AnnouncementsTab) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (next === 'updates') p.set('tab', 'updates');
        else p.delete('tab');
        return p;
      },
      { replace: true },
    );

  const item = (id: AnnouncementsTab, label: string, badge = 0) => (
    <button
      type="button"
      role="tab"
      aria-selected={tab === id}
      onClick={() => select(id)}
      className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-meta font-semibold ${tab === id ? 'segment-active text-ink dark:text-white' : 'text-ink-soft dark:text-slate-400'}`}
    >
      {label}
      {badge > 0 && (
        <span className="min-w-4 rounded-full bg-emerald-500 px-1 text-center text-caption leading-4 font-bold text-white tabular-nums">{badge}</span>
      )}
    </button>
  );

  return (
    <div className="space-y-4 px-1 pb-10">
      <PageHeader
        eyebrow={t('announcements.section')}
        title={t('announcements.heading')}
        actions={
          <div role="tablist" className="segmented">
            {item('team', t('announcements.tabTeam'))}
            {item('updates', t('nav.updates'), unseen)}
          </div>
        }
      />
      {tab === 'updates' ? <UpdatesTab /> : <TeamAnnouncements />}
    </div>
  );
}

/** The changelog tab; opening it clears the "new" badge. */
function UpdatesTab() {
  const t = useTranslation();
  const { user } = useAuthContext();
  const latest = usePublishedVersions().data?.[0];
  useEffect(() => {
    if (latest) markUpdatesSeen(latest);
  }, [latest]);
  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <p className="text-meta text-ink-soft dark:text-slate-400">{t('updates.description')}</p>
      {/* The Superadmin writes and edits the posts right here. */}
      <UpdatesFeed editable={!!user && isSuperAdmin(user)} />
    </div>
  );
}

function TeamAnnouncements() {
  const { user } = useAuthContext();
  const { list, create, update, remove } = useAnnouncements(user);
  const { readIds, markRead } = useAnnouncementReads(user);
  const t = useTranslation();

  const [title, setTitle] = useState('');
  // The empty state's "Write an announcement" jumps here.
  const titleRef = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingAuthor = editingId ? ((list.data ?? []).find((a) => a.id === editingId)?.author_id ?? null) : null;
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  // Audience: a location's roster and / or a role; both empty = whole organization.
  const [audience, setAudience] = useState<{ locationId: string | null; roleId: string | null }>({ locationId: null, roleId: null });
  // Posting, editing, pinning and deleting is an admin action (managers only read).
  const isManager = can(user, 'announcements.post');

  const { locations } = useOutletContext<AppOutletContext>();
  const roles = useOrgRoles(user?.organization_id).list.data ?? [];
  // Archived locations can't be picked for a new notice — but a notice already
  // aimed at one keeps it in the list while being edited, so the picker shows
  // (and saves) the real audience instead of silently showing "All locations".
  const pickableLocations = locations.filter((l) => !l.archived_at || l.id === audience.locationId);
  const locationName = (id?: string | null) => (id ? locations.find((l) => l.id === id)?.name : null);
  const roleName = (id?: string | null) => (id ? roles.find((r) => r.id === id)?.name : null);

  // Posters: read / audience per card. No realtime for reads — refresh every minute.
  const ids = (list.data ?? []).map((a) => a.id);
  const reach = useQuery({
    queryKey: ['announcement-reach', ids],
    queryFn: () => announcementService.reach(ids),
    enabled: isManager && ids.length > 0,
    refetchInterval: 60_000,
  });

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setAudience({ locationId: null, roleId: null });
  };

  const startEdit = (a: { id: string; title: string; body: string; location_id?: string | null; org_role_id?: string | null }) => {
    setEditingId(a.id);
    setTitle(a.title);
    setBody(a.body);
    setAudience({ locationId: a.location_id ?? null, roleId: a.org_role_id ?? null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = () => {
    const target = { location_id: audience.locationId, org_role_id: audience.roleId };
    if (editingId) {
      update.mutate(
        { id: editingId, patch: { title, body, ...target } },
        { onSuccess: resetForm },
      );
    } else {
      create.mutate({ title, body, ...target }, { onSuccess: resetForm });
    }
  };

  return (
    <div className="space-y-4">

      {isManager && (
        <div className="glass space-y-2 rounded-2xl p-4">
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('announcements.titlePlaceholder')}
            className="text-body w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t('announcements.bodyPlaceholder')}
            className="text-body min-h-20 w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:ring-2 focus:ring-emerald-500/40 focus:outline-none dark:border-gray-700 dark:bg-gray-800 dark:text-white"
          />
          <AudiencePicker
            locations={pickableLocations.map((l) => ({ id: l.id, name: l.name }))}
            roles={roles.map((r) => ({ id: r.id, name: r.name }))}
            locationId={audience.locationId}
            roleId={audience.roleId}
            authorId={editingAuthor !== user?.id ? editingAuthor : null}
            onChange={setAudience}
          />
          <div className="flex justify-end gap-2">
            {editingId && (
              <button
                onClick={resetForm}
                className="text-body-strong rounded-xl bg-gray-100 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
              >
                {t('common.cancel')}
              </button>
            )}
            <button
              onClick={submit}
              disabled={
                !title.trim() ||
                !body.trim() ||
                create.isPending ||
                update.isPending
              }
              className="text-body-strong rounded-xl bg-emerald-600 px-4 py-2 text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
            >
              {editingId
                ? update.isPending
                  ? t('common.saving')
                  : t('common.save')
                : create.isPending
                  ? t('announcements.posting')
                  : t('announcements.post')}
            </button>
          </div>
        </div>
      )}

      {/* 1) Пока грузится — скелетоны */}
      {list.isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      )}

      {/* Запрос упал — это НЕ то же самое, что пустой список */}
      {list.isError && (
        <p className="text-body py-10 text-center text-red-500">
          {t('announcements.error')}
        </p>
      )}

      {/* 2) Загрузилось, но пусто */}
      {!list.isLoading && !list.isError && (list.data?.length ?? 0) === 0 && (
        <EmptyState
          icon={MegaphoneSimpleIcon}
          title={t('announcements.empty')}
          hint={isManager ? t('announcements.emptyHintManager') : t('announcements.emptyHintStaff')}
          action={
            isManager && (
              <Button size="sm" variant="tonal" icon={PencilSimpleIcon} onClick={() => titleRef.current?.focus()}>
                {t('announcements.writeFirst')}
              </Button>
            )
          }
        />
      )}

      {/* 3) Список: по карточке на каждое объявление */}
      <div className="flex flex-col gap-3">
        <AnimatePresence>
          {list.data?.map((a) => {
            // Your own post isn't news to you (same rule as the banner and the badge).
            const own = a.author_id === user?.id;
            const isNew = !own && !readIds.has(a.id);
            return (
              <motion.article
                key={a.id}
                layout
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                onClick={() => {
                  if (!own) markRead.mutate(a.id);
                }}
                className="glass cursor-pointer rounded-2xl p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {a.pinned && (
                      <span className="text-micro mb-0.5 inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                        <PushPinIcon weight="fill" className="h-3.5 w-3.5" />
                        {t('announcements.pinned')}
                      </span>
                    )}
                    <h2 className="text-body-strong text-gray-900 dark:text-white">
                      {a.title}
                    </h2>
                    {(a.location_id || a.org_role_id) && (
                      <div className="mt-1">
                        <AudienceLabel locationName={locationName(a.location_id)} roleName={roleName(a.org_role_id)} />
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <AnimatePresence>
                      {isNew && (
                        <motion.span
                          initial={{ opacity: 0, scale: 0.6 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.6 }}
                          transition={{ duration: 0.2 }}
                          className="text-micro shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400"
                        >
                          {t('announcements.new')}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
                <p className="text-body mt-1 whitespace-pre-wrap text-gray-600 dark:text-gray-300">
                  {a.body}
                </p>
                <div className="mt-2 flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col gap-1">
                    <p className="text-micro text-gray-400">
                      {a.author?.username
                        ? t('announcements.postedBy', { name: a.author.username })
                        : t('announcements.fallbackAuthor')}{' '}
                      · {formatDateShort(a.created_at)}
                    </p>
                    {isManager && <ReachButton id={a.id} reach={reach.data?.[a.id]} />}
                  </div>
                  {isManager &&
                    (confirmDeleteId === a.id ? (
                      <div className="text-micro flex shrink-0 items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            remove.mutate(a.id);
                            setConfirmDeleteId(null);
                            // Deleting the notice that is open in the form: leave edit mode,
                            // or "Save" would try to update a row that no longer exists.
                            if (editingId === a.id) resetForm();
                          }}
                          className="-my-1.5 min-h-8 rounded-lg px-1.5 font-semibold text-red-500 hover:bg-red-500/10"
                        >
                          {t('common.delete')}?
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(null);
                          }}
                          className="-my-1.5 min-h-8 rounded-lg px-1.5 text-gray-400 hover:bg-ink/5 dark:hover:bg-white/5"
                        >
                          {t('common.cancel')}
                        </button>
                      </div>
                    ) : (
                      <div className="-my-1 -mr-1.5 flex shrink-0 items-center gap-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            startEdit(a);
                          }}
                          title={t('common.edit')}
                          aria-label={`${t('common.edit')}: ${a.title}`}
                          className="flex size-8 items-center justify-center rounded-lg transition-colors text-gray-400 hover:bg-ink/5 hover:text-emerald-500 dark:hover:bg-white/5"
                        >
                          <PencilSimpleIcon className="size-4.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(a.id);
                          }}
                          title={t('common.delete')}
                          aria-label={`${t('common.delete')}: ${a.title}`}
                          className="flex size-8 items-center justify-center rounded-lg transition-colors text-gray-400 hover:bg-ink/5 hover:text-red-500 dark:hover:bg-white/5"
                        >
                          <TrashIcon className="size-4.5" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            update.mutate({
                              id: a.id,
                              patch: { pinned: !a.pinned },
                            });
                          }}
                          title={
                            a.pinned
                              ? t('announcements.unpin')
                              : t('announcements.pin')
                          }
                          aria-label={`${a.pinned ? t('announcements.unpin') : t('announcements.pin')}: ${a.title}`}
                          aria-pressed={a.pinned}
                          className={`flex size-8 items-center justify-center rounded-lg transition-colors hover:bg-ink/5 dark:hover:bg-white/5 ${a.pinned ? 'text-amber-500' : 'text-gray-400 hover:text-amber-500'}`}
                        >
                          <PushPinIcon
                            weight={a.pinned ? 'fill' : 'regular'}
                            className="size-4.5"
                          />
                        </button>
                      </div>
                    ))}
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
