import { describe, expect, it } from 'vitest';
import { ErrorQuota, scrub, toReport } from './errorReportLogic';

describe('scrub', () => {
    it('removes e-mails, ids, tokens and query strings', () => {
        expect(scrub('jan@firma.cz b3a1c2d4-1111-2222-3333-444455556666 eyJhbGciOiJIUzI1NiJ9.abc.def /x?token=1')).toBe(
            '<email> <id> <token> /x',
        );
    });
    it('keeps ordinary text', () => {
        expect(scrub("Cannot read properties of undefined (reading 'id')")).toBe("Cannot read properties of undefined (reading 'id')");
    });
});

describe('toReport', () => {
    it('reads an Error', () => {
        const r = toReport(new TypeError('x is not a function'), 'render');
        expect(r).toMatchObject({ kind: 'render', name: 'TypeError', message: 'x is not a function' });
    });
    it('names a Supabase error by its code', () => {
        expect(toReport({ code: '42501', message: 'permission denied' }, 'action')?.name).toBe('42501');
    });
    it('skips lost connections, aborts, browser noise and extensions', () => {
        for (const m of ['Failed to fetch', 'Load failed', 'Script error.', 'ResizeObserver loop limit exceeded'])
            expect(toReport(new Error(m), 'uncaught')).toBeNull();
        expect(toReport(new DOMException('gone', 'AbortError'), 'rejection')).toBeNull();
        const ext = new Error('boom');
        ext.stack = 'Error: boom\n at chrome-extension://abc/x.js:1:2';
        expect(toReport(ext, 'uncaught')).toBeNull();
        expect(toReport(undefined, 'rejection')).toBeNull();
    });
    it('keeps a page file that will not load after a deploy', () => {
        expect(toReport(new TypeError('Failed to fetch dynamically imported module: /a.js'), 'rejection')).not.toBeNull();
    });
});

describe('ErrorQuota', () => {
    it('sends each error once, up to the limit', () => {
        const q = new ErrorQuota(2);
        const r = (message: string, kind: 'render' | 'uncaught' = 'render') => ({ kind, name: 'E', message, stack: '' });
        expect([q.allow(r('a')), q.allow(r('a', 'uncaught')), q.allow(r('b')), q.allow(r('c'))]).toEqual([true, false, true, false]);
    });
});
