import { describe, it, expect } from 'vitest';
import { buildFeedbackContext, cleanMessage, feedbackErrorKey, nextStatus, pragueDay, replyDeadline, shortUserAgent, sortInbox, FEEDBACK_MAX_LENGTH } from './feedbackLogic';
import { openFeedback, subscribeOpenFeedback } from './feedbackSignal';

describe('buildFeedbackContext', () => {
    it('keeps only the path: query strings and hashes can carry tokens', () => {
        const c = buildFeedbackContext({ pathname: '/reset-password?token=secret#x', language: 'cs', version: '1.13.0', userAgent: 'UA' });
        expect(c).toEqual({ route: '/reset-password', app_version: '1.13.0', language: 'cs', user_agent: 'UA' });
    });

    it('clips long values and turns blanks into null', () => {
        const c = buildFeedbackContext({ pathname: '', language: '  ', version: null, userAgent: 'x'.repeat(900) });
        expect(c.route).toBeNull();
        expect(c.language).toBeNull();
        expect(c.app_version).toBeNull();
        expect(c.user_agent).toHaveLength(400);
    });
});

describe('cleanMessage', () => {
    it('trims, rejects empty, caps at the database limit', () => {
        expect(cleanMessage('  hi  ')).toBe('hi');
        expect(cleanMessage('   \n ')).toBeNull();
        expect(cleanMessage('a'.repeat(FEEDBACK_MAX_LENGTH + 50))).toHaveLength(FEEDBACK_MAX_LENGTH);
    });
});

describe('nextStatus', () => {
    it('cycles new → seen → done → new', () => {
        expect(nextStatus('new')).toBe('seen');
        expect(nextStatus('seen')).toBe('done');
        expect(nextStatus('done')).toBe('new');
    });
});

describe('feedbackErrorKey', () => {
    it('maps the database rate limit, everything else is a generic failure', () => {
        expect(feedbackErrorKey({ message: 'feedback_rate_limited' })).toBe('feedback.rateLimited');
        expect(feedbackErrorKey(new Error('network'))).toBe('feedback.sendFailed');
        expect(feedbackErrorKey(null)).toBe('feedback.sendFailed');
    });
});

describe('shortUserAgent', () => {
    it('names browser and OS (Edge before Chrome, Chrome before Safari)', () => {
        expect(shortUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36')).toBe('Chrome 131 · macOS');
        expect(shortUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0')).toBe('Edge 130 · Windows');
        expect(shortUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBe('Safari 18 · iOS');
        expect(shortUserAgent('Mozilla/5.0 (Android 14; Mobile; rv:132.0) Gecko/132.0 Firefox/132.0')).toBe('Firefox 132 · Android');
        expect(shortUserAgent(null)).toBe('');
    });
});

describe('openFeedback signal', () => {
    it('returns false with no host; delivers options to subscribers', () => {
        expect(openFeedback()).toBe(false);
        const got: unknown[] = [];
        const off = subscribeOpenFeedback((o) => got.push(o));
        expect(openFeedback({ kind: 'bug' })).toBe(true);
        expect(got).toEqual([{ kind: 'bug' }]);
        off();
        expect(openFeedback()).toBe(false);
    });
});

describe('Business priority support: reply by the next working day', () => {
    it('uses the Prague date (late evening UTC is already the next day)', () => {
        expect(pragueDay('2026-12-15T22:30:00Z')).toBe('2026-12-15');
        expect(pragueDay('2026-12-15T23:30:00Z')).toBe('2026-12-16');
    });

    it('Monday to Tuesday; Friday to Monday; Saturday to Monday', () => {
        expect(replyDeadline('2026-12-14T09:00:00Z')).toBe('2026-12-15');
        expect(replyDeadline('2026-12-18T15:00:00Z')).toBe('2026-12-21');
        expect(replyDeadline('2026-12-19T10:00:00Z')).toBe('2026-12-21');
    });

    it('skips public holidays (Christmas: 24-26 Dec)', () => {
        const holidays = new Set(['2026-12-24', '2026-12-25', '2026-12-26']);
        expect(replyDeadline('2026-12-23T10:00:00Z', holidays)).toBe('2026-12-28');
        expect(replyDeadline('2026-12-23T10:00:00Z')).toBe('2026-12-24');
    });

    it('open Business items first, newest first within each group; done ones fall back', () => {
        const rows = [
            { id: 'a', priority: false, status: 'new' as const, created_at: '2026-12-15T10:00:00Z' },
            { id: 'b', priority: true, status: 'seen' as const, created_at: '2026-12-10T10:00:00Z' },
            { id: 'c', priority: true, status: 'done' as const, created_at: '2026-12-16T10:00:00Z' },
            { id: 'd', priority: true, status: 'new' as const, created_at: '2026-12-12T10:00:00Z' },
        ];
        expect(sortInbox(rows).map((r) => r.id)).toEqual(['d', 'b', 'c', 'a']);
    });
});
