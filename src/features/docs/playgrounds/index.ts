import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { HelpArticleId } from '@features/help/types';

/**
 * Try-it blocks under a how-to's steps, by article (see ./kit.tsx). Lazy: each
 * loads only on its own article. An article without one keeps just the
 * "open the demo" card.
 */
export const PLAYGROUNDS: Partial<Record<HelpArticleId, LazyExoticComponent<ComponentType>>> = {
    'rota-plan': lazy(() => import('./RotaPlanPlayground')),
    'rota-templates': lazy(() => import('./RotaTemplatesPlayground')),
    'rota-publish': lazy(() => import('./RotaPublishPlayground')),
    'rota-warnings': lazy(() => import('./RotaWarningsPlayground')),
    availability: lazy(() => import('./AvailabilityPlayground')),
    'venue-network': lazy(() => import('./VenueNetworkPlayground')),
    'roles-permissions': lazy(() => import('./RolesPermissionsPlayground')),
    notifications: lazy(() => import('./NotificationsPlayground')),
    telegram: lazy(() => import('./TelegramPlayground')),
    'calendar-feed': lazy(() => import('./CalendarFeedPlayground')),
    'request-time-off': lazy(() => import('./TimeOffRequestPlayground')),
    'absence-types': lazy(() => import('./AbsenceTypesPlayground')),
    'decide-time-off': lazy(() => import('./DecideTimeOffPlayground')),
    'leave-balances': lazy(() => import('./LeaveBalancesPlayground')),
    'clock-in': lazy(() => import('./ClockInPlayground')),
    kiosk: lazy(() => import('./KioskPlayground')),
    'my-hours': lazy(() => import('./MyHoursPlayground')),
    'swap-shift': lazy(() => import('./SwapShiftPlayground')),
    'open-shifts': lazy(() => import('./OpenShiftsPlayground')),
    'my-schedule': lazy(() => import('./MySchedulePlayground')),
};
