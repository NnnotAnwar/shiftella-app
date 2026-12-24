import { Capacitor } from '@capacitor/core';
import { supabase } from '@shared/api/supabaseClient';
import { IS_DEMO_BUILD } from '@shared/demoBuild';
import { onUnexpectedError } from './errorSink';
import { ErrorQuota, toReport, type ErrorKind } from './errorReportLogic';

/**
 * --- ERROR REPORTS ---
 * Sends crashes and unexpected errors to `log_client_error` as anonymous
 * counts (Privacy Policy → "Error reports"): no user, organization or device
 * id; e-mails, ids and tokens are cut out here and again in the database.
 * Read by the operator outside the app (docs/ops-monitoring.md).
 * Off in dev (local .env points at prod), tests, automation and the demo.
 */

function enabled(): boolean {
    if (IS_DEMO_BUILD || import.meta.env.DEV || import.meta.env.MODE === 'test') return false;
    return !(typeof navigator !== 'undefined' && navigator.webdriver);
}

const quota = new ErrorQuota();

function send(error: unknown, kind: ErrorKind): void {
    // Reporting must never throw or cause another report.
    try {
        const report = toReport(error, kind);
        if (!report || !quota.allow(report)) return;
        const platform = Capacitor.getPlatform();
        void supabase
            .rpc('log_client_error', {
                p_kind: report.kind,
                p_name: report.name,
                p_message: report.message,
                p_stack: report.stack,
                p_route: window.location.pathname,
                p_platform: platform === 'android' || platform === 'ios' ? platform : 'web',
                p_version: __APP_VERSION__,
            })
            .then(undefined, () => {});
    } catch {
        /* best effort */
    }
}

/** Call once, before the app renders. */
export function installErrorReports(): void {
    if (!enabled()) return;
    onUnexpectedError(send);
    window.addEventListener('error', (e) => send(e.error ?? e.message, 'uncaught'));
    window.addEventListener('unhandledrejection', (e) => send(e.reason, 'rejection'));
}
