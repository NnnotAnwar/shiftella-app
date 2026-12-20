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
    timesheets: lazy(() => import('./TimesheetsPlayground')),
    'payroll-export': lazy(() => import('./PayrollExportPlayground')),
    'rota-read-log': lazy(() => import('./RotaReadLogPlayground')),
    'first-steps': lazy(() => import('./FirstStepsPlayground')),
    'owner-setup': lazy(() => import('./OwnerSetupPlayground')),
    'invite-people': lazy(() => import('./InvitePeoplePlayground')),
    locations: lazy(() => import('./LocationsPlayground')),
    'other-requests': lazy(() => import('./OtherRequestsPlayground')),
    'profile-account': lazy(() => import('./ProfileAccountPlayground')),
    gdpr: lazy(() => import('./GdprPlayground')),
    'analytics-activity': lazy(() => import('./AnalyticsActivityPlayground')),
    'billing-beta': lazy(() => import('./BillingPlansPlayground')),
    'whats-new': lazy(() => import('./WhatsNewPlayground')),
    'read-announcements': lazy(() => import('./ReadAnnouncementsPlayground')),
    'post-announcement': lazy(() => import('./PostAnnouncementPlayground')),
    documents: lazy(() => import('./DocumentsPlayground')),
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
