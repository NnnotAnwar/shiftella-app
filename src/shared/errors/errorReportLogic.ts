/** render = the crash screen, action = the user saw "Action failed", the rest = window events. */
export type ErrorKind = 'render' | 'uncaught' | 'rejection' | 'action';

export interface ErrorReport {
    kind: ErrorKind;
    name: string;
    message: string;
    stack: string;
}

/** Not bugs: a lost connection, a cancelled request, browser noise. */
const NOISE = [
    /failed to fetch(?! dynamically)|networkerror|network request failed|^(typeerror: )?load failed|fetch failed|err_network|err_internet_disconnected/i,
    /resizeobserver loop/i,
    /^script error\.?$/i,
    /the operation was aborted|signal is aborted|aborterror/i,
];
/** Code injected by a browser extension, not ours. */
const EXTENSION = /(chrome|moz|safari-web|safari)-extension:\/\//;

/** E-mails, tokens, ids and query strings out of free text (the database does the same). */
export function scrub(text: string): string {
    return text
        .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[A-Za-z]{2,}/g, '<email>')
        .replace(/eyJ[A-Za-z0-9_-]{10,}(\.[A-Za-z0-9_-]+)*/g, '<token>')
        .replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi, '<id>')
        .replace(/[?#][^\s"')]*=[^\s"')]*/g, '');
}

function read(error: unknown): { name: string; message: string; stack: string } {
    if (typeof error === 'string') return { name: 'Error', message: error, stack: '' };
    if (!error || typeof error !== 'object') return { name: '', message: '', stack: '' };
    const { name, message, stack, code } = error as Record<string, unknown>;
    const text = (v: unknown) => (typeof v === 'string' ? v : '');
    // A Supabase error is a plain object; its code says more than "Object".
    return { name: text(code) || text(name) || 'Error', message: text(message), stack: text(stack) };
}

/** What to send for a thrown value, or null when it isn't worth reporting. */
export function toReport(error: unknown, kind: ErrorKind): ErrorReport | null {
    const { name, message, stack } = read(error);
    if (!message && !stack) return null;
    if (name === 'AbortError' || NOISE.some((re) => re.test(message)) || EXTENSION.test(stack)) return null;
    return { kind, name: scrub(name).slice(0, 80), message: scrub(message).slice(0, 500), stack: scrub(stack).slice(0, 4000) };
}

/** Each error once per page load, ten at most: a render loop must not flood the server. */
export class ErrorQuota {
    private seen = new Set<string>();
    private readonly max: number;

    constructor(max = 10) {
        this.max = max;
    }

    allow(r: ErrorReport): boolean {
        // Not the kind: React also passes a render crash on to window.onerror.
        const key = `${r.name}|${r.message}`;
        if (this.seen.has(key) || this.seen.size >= this.max) return false;
        this.seen.add(key);
        return true;
    }
}
