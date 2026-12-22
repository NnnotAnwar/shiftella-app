import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { AvatarPhoto } from '@shared/avatars/AvatarPhoto';
import { ArrowBendUpLeftIcon, UsersIcon, ClockCountdownIcon } from '@phosphor-icons/react';
import { type ShiftDisplayData } from '@shared/types';
import { getRoleBadgeColor } from '@/shared/utils/roleColors';
import { useTranslation } from '@shared/preferences/PreferencesContext';

/**
 * --- SHIFT CARDS COMPONENT ---
 * Displays a list of shifts for a specific location.
 * Shows your own shift at the top if you're there.
 *
 * Colour language:
 *  - Your own active shift is always tinted in the app accent (the themeable
 *    `emerald-*` utilities), so it re-tints with the chosen colour scheme.
 *  - A location change ("moved") is flagged in a neutral monochrome — a left
 *    stripe + a "Moved from …" chip in black (light) / white (dark) — rather than
 *    recolouring the whole card. Staying monochrome keeps it readable in every
 *    theme without adding yet another hue to the palette.
 */

interface ShiftCardsProps {
  locationName: string;
  shifts: ShiftDisplayData[]; // Other workers.
  userShift?: ShiftDisplayData; // Your own shift.
  onSelectUser?: (userId: string) => void; // Open a worker's profile modal.
}

// Neutral (black / white) left stripe marking a just-moved shift.
const MOVED_STRIPE = 'border-l-4 border-l-gray-900 dark:border-l-white';

const itemVariants: Variants = {
  hidden: { opacity: 0, x: -20, height: 0, marginTop: 0 },
  show: { opacity: 1, x: 0, height: 'auto', marginTop: 6 },
  exit: { opacity: 0, x: 20, height: 0, marginTop: 0 },
};

/** "↪ Moved from X" chip — the single, consistent location-change indicator. */
function MovedFrom({ from }: { from?: string }) {
  const t = useTranslation();
  return (
    <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-ink dark:text-white">
      <ArrowBendUpLeftIcon weight="bold" className="size-3 shrink-0" />
      <span className="truncate">{from ? t('shifts.movedFrom', { location: from }) : t('shifts.moved')}</span>
    </span>
  );
}

export function ShiftCards({ locationName, shifts, userShift, onSelectUser }: ShiftCardsProps) {
  const t = useTranslation();
  const count = shifts.length + (userShift ? 1 : 0);
  const hasContent = count > 0;

  return (
    <motion.div
      layout
      initial={false}
      animate={{
        opacity: hasContent ? 1 : 0,
        height: hasContent ? 'auto' : 0,
        display: hasContent ? 'block' : 'none',
      }}
      className="glass overflow-hidden rounded-2xl p-1.5"
    >
      {/* Dark slate header — the location, and how many people are on shift there. */}
      <h3 className="flex items-center justify-between gap-3 rounded-xl bg-slate-ink px-3 py-2 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] dark:bg-white/8">
        <span className="min-w-0 break-words text-pretty font-display text-sm font-bold tracking-[-0.01em]">{locationName}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-caption font-medium text-white/60">
          <UsersIcon weight="bold" className="size-3.5" />
          {t('home.onShiftCount', { n: count })}
        </span>
      </h3>

      <motion.div layout className="flex flex-col">
        <AnimatePresence mode="popLayout" initial={false}>
          {/* OWN SHIFT FIRST */}
          {userShift && (
            <motion.div key="user-active-shift" variants={itemVariants} initial="hidden" animate="show" exit="exit" layout>
              <UserShiftCard userShift={userShift} onSelectUser={onSelectUser} />
            </motion.div>
          )}

          {/* COLLEAGUES SECOND */}
          {shifts.map((shift) => (
            <motion.div key={shift.id || `${shift.name}-${shift.start}`} variants={itemVariants} initial="hidden" animate="show" exit="exit" layout>
              {shift.start === '--:--' ? (
                <UnassignedShiftCard shift={shift} />
              ) : (
                <AssignedShiftCard shift={shift} onSelectUser={onSelectUser} />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

/** The worker's role as quiet coloured text (organization role colour, else the level's). */
function RoleText({ shift }: { shift: ShiftDisplayData }) {
  const label = shift.roleLabel ?? shift.role;
  if (shift.roleColor) {
    return (
      <span className="truncate font-medium" style={{ color: shift.roleColor }}>
        {label}
      </span>
    );
  }
  // Only the text colour of the level's badge palette (no pill).
  const text = getRoleBadgeColor(shift.role)
    .split(/\s+/)
    .filter((c) => /^(dark:)?text-/.test(c))
    .join(' ');
  return <span className={`truncate font-medium ${text}`}>{label}</span>;
}

/** The person's photo (or initials); your own gets the accent ring. */
function BoardAvatar({ shift, own }: { shift: ShiftDisplayData; own: boolean }) {
  const initials = shift.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return (
    <span
      className={`flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full text-caption font-bold ${
        own
          ? 'bg-emerald-500 text-white ring-2 ring-emerald-500/30'
          : 'bg-slate-ink/8 text-ink-soft dark:bg-white/10 dark:text-slate-300'
      }`}
    >
      <AvatarPhoto userId={shift.userId}>{initials || '?'}</AvatarPhoto>
    </span>
  );
}

/** Start-time chip (rounded, like before); the accent fill marks your own shift. */
function TimeChip({ time, own }: { time?: string; own: boolean }) {
  return (
    <span
      className={`flex h-8 min-w-13 shrink-0 items-center justify-center rounded-[10px] px-2 ring-1 ring-inset backdrop-blur-sm ${
        own
          ? 'bg-emerald-500/80 text-white ring-white/25 shadow-md shadow-emerald-500/25 dark:bg-emerald-400/70'
          : 'bg-emerald-500/10 text-emerald-800 ring-emerald-500/20 dark:bg-emerald-400/12 dark:text-emerald-100 dark:ring-emerald-300/20'
      }`}
    >
      <span className="text-metric-sm whitespace-nowrap tabular-nums">{time ?? '--:--'}</span>
    </span>
  );
}

/**
 * One person on the board: photo · name over role (and "↪ from X" after a
 * move) · start time on the right. Your own row is accent-tinted.
 */
function PersonRow({
  shift,
  own,
  moved,
  onSelectUser,
}: {
  shift: ShiftDisplayData;
  own: boolean;
  moved: boolean;
  onSelectUser?: (userId: string) => void;
}) {
  const t = useTranslation();
  const clickable = !!(onSelectUser && shift.userId);
  // A real <button> when it opens the profile (keyboard + screen readers); a plain row otherwise.
  const Row = clickable ? 'button' : 'div';
  return (
    <Row
      {...(clickable ? { type: 'button' as const, onClick: () => onSelectUser!(shift.userId!) } : {})}
      className={`flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left ring-1 transition-all ${
        own
          ? 'bg-emerald-500/8 ring-emerald-500/25 dark:bg-emerald-400/10 dark:ring-emerald-400/25'
          : 'bg-white/55 ring-ink/5 dark:bg-white/4 dark:ring-white/6'
      } ${moved ? MOVED_STRIPE : ''} ${
        clickable
          ? 'cursor-pointer hover:bg-white/80 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 dark:hover:bg-white/8'
          : ''
      }`}
    >
      <BoardAvatar shift={shift} own={own} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="block break-words text-pretty text-sm font-semibold leading-snug text-ink dark:text-white">
          {shift.name}
          {own && <span className="ml-1.5 text-caption font-medium text-emerald-600 dark:text-emerald-300">· {t('shifts.you')}</span>}
        </span>
        {/* Role, then "↪ from X" — wraps to its own line on a narrow phone instead of cutting. */}
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 text-caption leading-snug">
          <RoleText shift={shift} />
          {moved && <MovedFrom from={shift.previousLocationName} />}
        </span>
      </span>
      <TimeChip time={shift.start} own={own} />
    </Row>
  );
}

function UserShiftCard({ userShift, onSelectUser }: { userShift: NonNullable<ShiftCardsProps['userShift']>; onSelectUser?: (userId: string) => void }) {
  return <PersonRow shift={userShift} own moved={!!userShift.isChangeLocation} onSelectUser={onSelectUser} />;
}

function AssignedShiftCard({ shift, onSelectUser }: { shift: ShiftDisplayData; onSelectUser?: (userId: string) => void }) {
  return <PersonRow shift={shift} own={false} moved={!!(shift.isChangeLocation || shift.previousLocationName)} onSelectUser={onSelectUser} />;
}

function UnassignedShiftCard({ shift }: { shift: ShiftDisplayData }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl bg-amber-50/80 p-1.5 ring-1 ring-amber-500/20 dark:bg-amber-500/8">
      <div className="flex h-9 min-w-12 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300">
        <ClockCountdownIcon weight="bold" className="size-4" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="break-words text-pretty text-sm font-semibold leading-tight text-ink dark:text-white">{shift.name}</p>
        <p className="flex min-w-0 text-caption">
          <RoleText shift={shift} />
        </p>
      </div>
    </div>
  );
}
