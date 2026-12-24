import type { ErrorKind } from './errorReportLogic';

/**
 * Where UI code hands over an error nobody expected. Kept apart from
 * errorReport.ts so small utilities don't pull in the Supabase client; does
 * nothing until installErrorReports() connects it.
 */
type Sink = (error: unknown, kind: ErrorKind) => void;

let sink: Sink | null = null;

export function onUnexpectedError(next: Sink | null): void {
    sink = next;
}

export function reportUnexpected(error: unknown, kind: ErrorKind): void {
    sink?.(error, kind);
}
