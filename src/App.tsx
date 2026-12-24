import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Route, Routes, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { popBackHandler } from './shared/hooks/useBackHandler';

// Providers (Global State)
import { AuthProvider } from './features/auth/AuthContext';
import { ThemeProvider } from './app/providers/ThemeContext';
import { PreferencesProvider } from './shared/preferences/PreferencesContext';
import { LanguageFromUrl } from './shared/preferences/LanguageFromUrl';

// Single shared React Query client (caching, dedupe, retries for server state).
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

// App Shell (eager — it is the persistent frame around every page).
import { RoleGuard } from './features/auth/RoleGuards';
import { ProtectedRoute, PublicRoute } from './app/router/RouteGuards';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { PageLoader } from './shared/components/PageLoader';
import { GatedPage } from './features/billing/UpgradeGate';
import { DEMO_PATH } from '@shared/demoBuild';
import { AppOpenTracker } from './features/usage/AppOpenTracker';
import { MotionConfig } from 'framer-motion';
import { kioskToken } from './features/kiosk/kioskToken';
import { kioskRouteFromLink } from './features/kiosk/kioskLogic';
import { APP_URL } from '@shared/brand';

/** Full page load into the separate demo build (see src/shared/demoBuild.ts). */
function ToDemo() {
    // Already at the file yet still in the real app → the demo isn't deployed here (e.g. vite dev): go home, never loop.
    const missing = window.location.pathname === DEMO_PATH;
    useEffect(() => {
        if (!missing) window.location.replace(DEMO_PATH);
    }, [missing]);
    return missing ? <Navigate to="/" replace /> : null;
}

/**
 * --- MAIN APP COMPONENT ---
 * This file handles the top-level structure of the application.
 *
 * Logic:
 * 1. Wraps everything in the necessary Providers (Auth, Shift, Theme).
 * 2. Defines the main Routes for navigation.
 * 3. Lazy-loads each page so the initial bundle only ships what the
 *    current route needs (code-splitting).
 */

// Lazy page chunks. Named exports are mapped to a `default` for React.lazy.
// Public landing page for signed-out web visitors — its own chunk, never loaded for signed-in users.
// The signed-in shell (shift state, nav, header, notifications, command palette and
// their icons) is lazy too, so the landing page, docs and sign-in don't download it.
const SignedInShell = lazy(() => import('./app/layout/SignedInShell').then((m) => ({ default: m.SignedInShell })));
import { ListMotion } from '@shared/motion/ListMotion';
const LandingPage = lazy(() => import('./features/landing/LandingPage').then((m) => ({ default: m.LandingPage })));
const HomePage = lazy(() => import('./app/layout/HomePage').then((m) => ({ default: m.HomePage })));
const LoginPage = lazy(() => import('./features/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const SignupPage = lazy(() => import('./features/auth/SignupPage').then((m) => ({ default: m.SignupPage })));
const ForgotPasswordPage = lazy(() =>
  import('./features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('./features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
const AcceptInvitePage = lazy(() =>
  import('./features/auth/AcceptInvitePage').then((m) => ({ default: m.AcceptInvitePage })),
);
const OverviewPage = lazy(() => import('./features/shifts/OverviewPage'));
const SchedulePage = lazy(() => import('./features/schedule/SchedulePage'));
const AnnouncementsPage = lazy(() => import('./features/announcements/AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage })));
const AdminPage = lazy(() => import('./features/admin/AdminPage').then((m) => ({ default: m.AdminPage })));
const RequestsPage = lazy(() => import('./features/requests/RequestsPage').then((m) => ({ default: m.RequestsPage })));
const TimesheetsPage = lazy(() => import('./features/timesheets/TimesheetsPage').then((m) => ({ default: m.TimesheetsPage })));
const AnalyticsPage = lazy(() => import('./features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const ColleaguesPage = lazy(() => import('./features/colleagues/ColleaguesPage').then((m) => ({ default: m.ColleaguesPage })));
const ShiftNotesPage = lazy(() => import('./features/shiftNotes/ShiftNotesPage').then((m) => ({ default: m.ShiftNotesPage })));
const AuditLogPage = lazy(() => import('./features/timesheets/AuditLogPage').then((m) => ({ default: m.AuditLogPage })));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage'));
const LegalPage = lazy(() => import('./features/legal/LegalPage').then((m) => ({ default: m.LegalPage })));
const BillingPage = lazy(() => import('./features/billing/BillingPage').then((m) => ({ default: m.BillingPage })));
const HelpPage = lazy(() => import('./features/help/HelpPage').then((m) => ({ default: m.HelpPage })));
// Shared kiosk tablet: public, full screen, its own device token — never the signed-in session.
const KioskPage = lazy(() => import('./features/kiosk/KioskPage').then((m) => ({ default: m.KioskPage })));
// Telegram Mini App: public, opened inside Telegram from the bot's menu button (Telegram-signed launch data, no session).
const TelegramAppPage = lazy(() => import('./features/telegram/TelegramAppPage').then((m) => ({ default: m.TelegramAppPage })));
// What's new: public at /updates (visitors); signed in, it is a tab of Announcements.
const DocsPage = lazy(() => import('./features/docs/DocsPage').then((m) => ({ default: m.DocsPage })));
const UpdatesPage = lazy(() => import('./features/updates/UpdatesPage').then((m) => ({ default: m.UpdatesPage })));
const FeedbackInboxPage = lazy(() => import('./features/feedback/FeedbackInboxPage').then((m) => ({ default: m.FeedbackInboxPage })));

/**
 * useNavigate() returns a new function on every route change (BrowserRouter).
 * Native listeners below are set up ONCE and read it through this ref — as an
 * effect dependency they were torn down and re-run on every tap (the launch URL
 * was replayed, back listeners could pile up).
 */
function useNavigateRef() {
  const navigate = useNavigate();
  const ref = useRef(navigate);
  useEffect(() => {
    ref.current = navigate;
  }, [navigate]);
  return ref;
}

/** The cold-start launch URL is fixed for the whole process: route it once. */
let launchUrlHandled = false;

/**
 * A paired kiosk tablet running the native app opens straight into the kiosk
 * (the web build is opened at /kiosk directly, e.g. from a home-screen shortcut).
 */
function KioskBoot() {
  const navRef = useNavigateRef();
  const { pathname } = useLocation();
  const [start] = useState(pathname);
  useEffect(() => {
    if (!Capacitor.isNativePlatform() || start !== '/') return;
    let alive = true;
    kioskToken.get().then((token) => {
      // Still on "/" — an App Link may have opened the app somewhere else meanwhile.
      if (alive && token && window.location.pathname === '/') navRef.current('/kiosk', { replace: true });
    });
    return () => {
      alive = false;
    };
  }, [navRef, start]);
  return null;
}

/**
 * Android App Links: https://shiftella.app/kiosk?code=… (the pairing QR, scanned
 * with the tablet's own camera) opens the installed app instead of the browser —
 * see android/app/src/main/AndroidManifest.xml + public/.well-known/assetlinks.json.
 * Cold start: the launch URL; app already running: the appUrlOpen event. Only
 * kiosk links are routed; the code is filled in, not auto-paired (see KioskPage).
 */
function AppLinkHandler() {
  const navRef = useNavigateRef();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const host = new URL(APP_URL).hostname;
    const open = (url: string | undefined) => {
      const route = url ? kioskRouteFromLink(url, host) : null;
      if (route) navRef.current(route, { state: { fromAppLink: true } });
    };

    let alive = true;
    let listener: PluginListenerHandle | undefined;
    if (!launchUrlHandled) {
      CapacitorApp.getLaunchUrl()
        .then((launch) => {
          if (!alive || launchUrlHandled) return;
          launchUrlHandled = true;
          open(launch?.url);
        })
        .catch(() => {});
    }
    CapacitorApp.addListener('appUrlOpen', ({ url }) => open(url)).then((l) => {
      if (alive) listener = l;
      else void l.remove();
    });

    return () => {
      alive = false;
      void listener?.remove();
    };
  }, [navRef]);

  return null;
}

/** Handles Android hardware back button: go back in history or exit app. */
/**
 * A link inside the app to "?lang=xx" (the address of a page in that language)
 * switches to it, like a fresh load does (readLanguage). Without a param: no change.
 */
function BackButtonHandler() {
  const navRef = useNavigateRef();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let alive = true;
    let listener: PluginListenerHandle | undefined;
    CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      // Dismiss any open overlay (sheet / palette / modal) before navigating.
      if (popBackHandler()) return;
      // history.length never shrinks: back from the first page did nothing, so the
      // app couldn't be left with Back. The WebView knows whether there is a page behind.
      if (canGoBack) {
        navRef.current(-1);
      } else {
        CapacitorApp.exitApp();
      }
    }).then((l) => {
      if (alive) listener = l;
      else void l.remove();
    });

    return () => {
      alive = false;
      void listener?.remove();
    };
  }, [navRef]);

  return null;
}


/** Full-page load of a static file the SPA router caught (no history entry). */
function StaticPage({ href }: { href: string }) {
    useEffect(() => {
        window.location.replace(href);
    }, [href]);
    return null;
}

export default function App() {
  return (
    // reducedMotion="user": with the OS "reduce motion" setting on, framer-motion
    // drops movement (slides, scale, layout) and keeps only fades, app-wide.
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <AuthProvider>
              <PreferencesProvider>
                  <LanguageFromUrl />
                  <BackButtonHandler />
                  <KioskBoot />
                  <AppLinkHandler />
                  <AppOpenTracker />
                  <ListMotion />
                  <Suspense fallback={<PageLoader />}>
                    <Routes>
                      {/* PUBLIC: invite acceptance manages its own session (no guard). */}
                      <Route path="/accept-invite" element={<AcceptInvitePage />} />
                      {/* PUBLIC: the reset email's recovery session must not bounce it to "/". */}
                      <Route path="/reset-password" element={<ResetPasswordPage />} />
                      {/* PUBLIC: the shared kiosk tablet (device token, no sign-in; a session here is ignored). */}
                      <Route path="/kiosk" element={<KioskPage />} />
                      {/* PUBLIC: the Telegram Mini App (identity = Telegram launch data; no clock-in by design). */}
                      <Route path="/tg" element={<TelegramAppPage />} />

                      {/* PUBLIC: legal pages, linkable from anywhere (incl. app stores). */}
                      {/* /demo/ typed by hand reaches the real app (SPA fallback) — hand over to the demo build. */}
                      <Route path="/demo/*" element={<ToDemo />} />
                      <Route path="/privacy" element={<LegalPage doc="privacy" />} />
                      <Route path="/terms" element={<LegalPage doc="terms" />} />
                      <Route path="/dpa" element={<LegalPage doc="dpa" />} />
                      <Route path="/delete-account" element={<LegalPage doc="deleteAccount" />} />
                      {/* PUBLIC: the changelog for visitors (signed in → Announcements › What's new). */}
                      <Route path="/updates" element={<UpdatesPage />} />
                      {/* PUBLIC: tools, labour-law guides and app help in all four languages (signed in too). */}
                      <Route path="/docs" element={<DocsPage />} />
                      <Route path="/docs/:slug" element={<DocsPage />} />

                      {/* LOGGED-OUT ONLY: redirects to "/" if already authenticated. */}
                      <Route element={<PublicRoute />}>
                        <Route path="/login" element={<LoginPage />} />
                        {/* Owners create their organization (store release); staff join by invite. */}
                        <Route path="/signup" element={<SignupPage />} />
                        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                      </Route>

                      {/* PROTECTED: requires a session; redirects to "/login" otherwise.
                          Signed-out web visitors at "/" get the landing page instead (native: login). */}
                      <Route element={<ProtectedRoute landing={<LandingPage />} />}>
                        <Route path="/" element={<SignedInShell />}>
                          <Route index element={<HomePage />} />
                          <Route path="overview" element={<OverviewPage />} />
                          <Route path="announcements" element={<AnnouncementsPage />} />
                          <Route path="schedule" element={<SchedulePage />} />
                          <Route element={<RoleGuard />}>
                            <Route path="admin" element={<AdminPage />} />
                            {/* Timesheets: managers+ view (rank >= 20); admins edit. Viewing hours is on every plan;
                                exports and corrections are Team (gated inside the page). */}
                            <Route path="timesheets" element={<TimesheetsPage />} />
                            {/* Owner analytics: Business plan; rota + timesheets read (the page self-guards; the RPC checks both). */}
                            <Route path="analytics" element={<GatedPage feature="analytics" titleKey="nav.analytics"><AnalyticsPage /></GatedPage>} />
                            {/* Shift notes per location + day: timesheet readers (self-guards; RLS too). Not plan-gated. */}
                            <Route path="notes" element={<ShiftNotesPage />} />
                            {/* Activity Log is admin-only (rank >= 30); the page self-guards too. */}
                            <Route path="activity" element={<GatedPage feature="activityLog" titleKey="nav.activity"><AuditLogPage /></GatedPage>} />
                          </Route>
                          {/* Requests: everyone files and tracks theirs; admins decide, managers observe. */}
                          <Route path="requests" element={<RequestsPage />} />
                          {/* Colleagues' contacts: everyone (in the menu for those without the Team page). */}
                          <Route path="colleagues" element={<ColleaguesPage />} />
                          <Route path="settings" element={<SettingsPage />} />
                          {/* Billing: the org's Head Admin (page self-guards); plan gates wrap Team/Business pages above. */}
                          <Route path="billing" element={<BillingPage />} />
                          {/* Help centre: everyone; articles are role-aware (managers' ones flagged, not hidden). */}
                          <Route path="help" element={<HelpPage />} />
                          {/* What's new lives in Announcements (?tab=updates); keep the short link working. */}
                          <Route path="whats-new" element={<Navigate to="/announcements?tab=updates" replace />} />
                          {/* Feedback inbox: the platform Superadmin only (page self-guards; RLS too). */}
                          <Route path="feedback" element={<FeedbackInboxPage />} />
                          <Route path="profile" element={<ProfilePage />} />
                          <Route path="profile/:userId" element={<ProfilePage />} />
                        </Route>
                      </Route>

                      {/* FALLBACK: any unknown URL -> Home (then guards take over). */}
                      {/* Static tools hub (src/seo/): until the server serves folder
                          index files, the SPA fallback lands here — hop to the file. */}
                      <Route path="/nastroje" element={<StaticPage href="/nastroje/index.html" />} />
                      <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                  </Suspense>
              </PreferencesProvider>
            </AuthProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
