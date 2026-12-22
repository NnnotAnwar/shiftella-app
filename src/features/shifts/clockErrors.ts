/**
 * Thrown by shiftService.startShift when the database already has an open
 * shift for the user (unique index shifts_one_open_per_user, migration
 * 20261222010001 — e.g. the phone and the web, or the kiosk, clocked in at the
 * same moment).
 */
export class AlreadyClockedInError extends Error {
    constructor() {
        super('Already clocked in.');
        this.name = 'AlreadyClockedInError';
    }
}

/** Postgres unique_violation (23505), as PostgREST reports it. */
export const isUniqueViolation = (err: unknown): boolean =>
    !!err && typeof err === 'object' && (err as { code?: unknown }).code === '23505';
