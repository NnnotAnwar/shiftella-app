import { AnimatePresence } from 'framer-motion';
import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowClockwiseIcon, CoffeeIcon } from '@phosphor-icons/react';
import { type AppOutletContext } from './AppShell';

import { ActiveShift } from '@features/shifts/components/ActiveShift';
import { NextShiftCard } from '@features/schedule/components/NextShiftCard';
import { RotaAckBanner } from '@features/schedule/readLog/RotaAckBanner';
import { KioskPinNudge } from '@features/kiosk/KioskPinNudge';
import { CheckIn } from '@features/shifts/components/CheckIn';
import { ShiftCards } from '@features/shifts/components/ShiftCards';
import { boardRole } from '@features/shifts/boardRole';
import { MobileLocationField } from '@features/locations/components/MobileLocationField';
import { NoLocationsHint } from '@features/locations/components/NoLocationsHint';
import { UserProfileModal } from '@features/profile/components/UserProfileModal';
import { AnnouncementBanner } from '@features/announcements/AnnouncementBanner';
import { HandoverCard } from '@features/shiftNotes/HandoverCard';
import { ShiftNoteCard } from '@features/shiftNotes/ShiftNoteCard';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { EmptyState } from '@shared/components/EmptyState';
import { DashboardHeader } from './DashboardHeader';
import { GettingStarted } from './GettingStarted';
import { useSetup } from '@features/onboarding/useSetup';
import { DemoDataBanner } from '@features/demo/DemoDataBanner';
import { usePullToRefresh } from '@shared/hooks/usePullToRefresh';
import { shiftKeys } from '@features/shifts/shiftKeys';
import { type ShiftDisplayData, homeOrgId } from '@shared/types';
import { formatTime } from '@shared/utils/date';


/**
 * --- HOME PAGE ---
 * This is the main screen of the application. 
 * It shows the current status, colleague status, and shift check-in options.
 */

export function HomePage() {
  // Get data from the AppShell parent context.
  const { user, activeShift, allActiveShifts, locations, locationsReady, selectedLocationId, handleLocationSelect } = useOutletContext<AppOutletContext>();
  // New owners are walked through the setup here (demo locations don't count as theirs).
  const setup = useSetup(user, locationsReady ? locations.filter((l) => !l.archived_at && !l.demo_batch).length : null);

  // Which worker's profile modal is open (from tapping an active-shift card).
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const t = useTranslation();
  const qc = useQueryClient();

  // Pull down (at the top) to refresh the board + locations.
  const { pull, refreshing, threshold } = usePullToRefresh(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: shiftKeys.all }),
      qc.invalidateQueries({ queryKey: ['locations'] }),
      new Promise((r) => setTimeout(r, 500)), // keep the spinner visible briefly
    ]);
  });

  if (!user) return null;

  // Archived locations stay available for history-name resolution (Overview) but
  // must not appear as places you can pick or clock in at — except the one you're
  // currently clocked into, so you never lose sight of where you are.
  const activeLocations = locations.filter((l) => !l.archived_at || l.id === activeShift?.location_id);
  // A brand-new organization has nowhere to clock in yet: instead of a Start
  // button and an empty location picker (a dead end), say why and offer the fix.
  // Only once the list has been read: while it loads, "none yet" flashed at everyone.
  const noLocations = locationsReady && activeLocations.length === 0 && !activeShift;
  // Mid-setup the next step is the one thing to do: no Start bar or empty board competing with it.
  const settingUp = setup.working && !activeShift;
  // A Superadmin looking at someone else's organization never clocks in there
  // by accident; a shift they're already on still shows (and can be ended).
  const canClockIn = user.organization_id === homeOrgId(user) || !!activeShift;

  // The board only shows locations with something happening — colleagues on
  // shift there, or your own active shift — so it scales with activity, not with
  // the (ever-growing) total number of locations.
  const userFullName = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username;
  const board = activeLocations
    .map((location) => {
      const colleagues: ShiftDisplayData[] = allActiveShifts
        .filter((s) => s.location_id === location.id && s.user_id !== user.id)
        .map((s) => {
          const prevLoc = s.previous_location_id ? locations.find((l) => l.id === s.previous_location_id) : null;
          const badge = boardRole(s.role, s.profiles?.org_role, t);
          return {
            id: s.id,
            userId: s.user_id,
            start: formatTime(s.started_at),
            name: `${s.profiles?.first_name || 'Employee'} ${s.profiles?.last_name || ''}`.trim(),
            role: badge.role,
            roleLabel: badge.label,
            roleColor: badge.color,
            end: null,
            previousLocationName: prevLoc?.name,
            isChangeLocation: !!s.previous_location_id,
          };
        });

      let userCard: ShiftDisplayData | undefined;
      if (activeShift && location.id === activeShift.location_id) {
        const prevLoc = activeShift.previous_location_id ? locations.find((l) => l.id === activeShift.previous_location_id) : null;
        const badge = boardRole(user.role.name, user.org_role, t);
        userCard = {
          userId: user.id,
          name: userFullName,
          role: badge.role,
          roleLabel: badge.label,
          roleColor: badge.color,
          start: formatTime(activeShift.started_at),
          end: null,
          previousLocationName: prevLoc?.name,
          isChangeLocation: !!activeShift.previous_location_id,
        };
      }

      return { location, colleagues, userCard };
    })
    .filter((entry) => entry.colleagues.length > 0 || entry.userCard);

  return (
    <>
      {/* PULL-TO-REFRESH indicator (mobile) — fades/rotates with the pull. */}
      {(pull > 0 || refreshing) && (
        <div
          className="md:hidden fixed left-1/2 -translate-x-1/2 z-30 top-[calc(0.5rem+env(safe-area-inset-top,0px))] pointer-events-none"
          style={{ opacity: refreshing ? 1 : Math.min(pull / threshold, 1) }}
        >
          <div className="w-9 h-9 rounded-full bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 shadow-lg flex items-center justify-center">
            <ArrowClockwiseIcon
              weight="bold"
              className={`w-5 h-5 text-emerald-500 ${refreshing ? 'animate-spin' : ''}`}
              style={refreshing ? undefined : { transform: `rotate(${pull * 2.5}deg)` }}
            />
          </div>
        </div>
      )}

      {/* motion-list: a banner that is dismissed, or a shift card that changes, makes the rest glide. */}
      <div className="motion-list mx-auto w-full max-w-5xl">
      {/* 1. GREETING + DATE (+ live clock on desktop) */}
      <DashboardHeader firstName={user.first_name || user.username} />

      {/* Owner with demo data on: say so + one-tap remove. */}
      <DemoDataBanner user={user} />

      {/* New owners: four setup steps, done right here, until the org is up. */}
      <GettingStarted user={user} setup={setup} location={activeLocations.find((l) => !l.demo_batch)} />

      <AnnouncementBanner />

      {/* 2. SHIFT CARD — live (ActiveShift) or idle (CheckIn); they share one slot,
          so starting a shift reads as the same card waking up. */}
      {noLocations ? (
        // The setup card above already asks for the first location.
        !setup.active && <NoLocationsHint className="mb-3" />
      ) : (
        <>
          <ActiveShift onPickLocation={handleLocationSelect} />
          {canClockIn && !settingUp && <CheckIn onPickLocation={handleLocationSelect} />}
        </>
      )}

      {/* HANDOVER from the previous shift(s) here (unread, last 24 h) + your own shift note. */}
      <HandoverCard />
      <ShiftNoteCard />

      {/* Published rota waiting for "I have read it" (or changed since). */}
      <RotaAckBanner />

      {/* No kiosk PIN yet, but a tablet at work lists you: one tap → Settings. */}
      <KioskPinNudge />

      {/* NEXT ROSTERED SHIFT — quick glance + link to the schedule. */}
      <NextShiftCard />

      {/* 4. MOBILE LOCATION PICKER */}
      {!noLocations && canClockIn && !settingUp && (
      <div className="md:hidden mb-6">
        <MobileLocationField
          locations={activeLocations}
          selectedLocationId={selectedLocationId}
          isOnShift={!!activeShift}
          onLocationSelect={handleLocationSelect}
        />
      </div>
      )}

      {/* Mobile keeps a sticky start/end bar above the tab bar — clear it. */}
      {/* grid-cols-1 = minmax(0,1fr): without it a long name/role row widens the
          implicit track past the screen and the whole page slides sideways on phones. */}
      <div className={`grid grid-cols-1 gap-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:pb-0 ${board.length > 1 ? 'xl:grid-cols-2' : ''}`}>
        {noLocations || (settingUp && board.length === 0) ? null : board.length === 0 ? (
          <EmptyState icon={CoffeeIcon} title={t('home.noActivity')} hint={canClockIn ? t('home.noActivityHint') : undefined} />
        ) : (
          board.map(({ location, colleagues, userCard }) => (
            <section key={location.id}>
              <ShiftCards
                locationName={location.name}
                shifts={colleagues}
                userShift={userCard}
                onSelectUser={setProfileUserId}
              />
            </section>
          ))
        )}
      </div>
      </div>

      <AnimatePresence>
        {profileUserId && (
          <UserProfileModal userId={profileUserId} onClose={() => setProfileUserId(null)} />
        )}
      </AnimatePresence>
    </>
  );
}
