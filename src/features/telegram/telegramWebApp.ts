/**
 * --- TELEGRAM WEBAPP BRIDGE ---
 * The little of Telegram's Mini App API that /tg needs, without loading
 * telegram-web-app.js (our CSP allows only our own scripts).
 *
 *  • Launch: Telegram opens `…/tg#tgWebAppData=<signed query>&tgWebAppThemeParams=<json>&…`.
 *    The signed query (initData) is what the telegram-app function checks; we
 *    keep it in sessionStorage so a reload inside Telegram still works.
 *  • Talking back: TelegramWebviewProxy (iOS/Android), window.external.notify
 *    (Windows desktop) or postMessage to the parent (other desktop builds).
 *  • Events from Telegram arrive through window.Telegram.WebView.receiveEvent.
 * See https://core.telegram.org/api/web-events
 */

export interface TgTheme {
    bg_color?: string;
    secondary_bg_color?: string;
    text_color?: string;
    hint_color?: string;
    button_color?: string;
    button_text_color?: string;
}

export interface TgLaunch {
    initData: string;
    theme: TgTheme;
    /** language_code of the Telegram user, if the launch data carries one. */
    languageCode: string | null;
}

const STORAGE_KEY = 'tg-launch';

/** Read Telegram's launch parameters from a URL hash (`#tgWebAppData=…&…`). Pure. */
export function parseLaunchHash(hash: string): TgLaunch | null {
    const raw = hash.replace(/^#/, '');
    if (!raw.includes('tgWebAppData=')) return null;
    const params = new URLSearchParams(raw);
    const initData = params.get('tgWebAppData') ?? '';
    if (!initData || !new URLSearchParams(initData).get('hash')) return null;
    let theme: TgTheme = {};
    try {
        const t = JSON.parse(params.get('tgWebAppThemeParams') ?? '{}');
        if (t && typeof t === 'object') theme = t as TgTheme;
    } catch {
        /* no theme */
    }
    let languageCode: string | null = null;
    try {
        const user = JSON.parse(new URLSearchParams(initData).get('user') ?? 'null');
        if (user && typeof user.language_code === 'string') languageCode = user.language_code;
    } catch {
        /* no user */
    }
    return { initData, theme, languageCode };
}

/** The launch data of this page: from the URL, else what an earlier load kept. */
export function readLaunch(hash: string = window.location.hash): TgLaunch | null {
    const fromUrl = parseLaunchHash(hash);
    try {
        if (fromUrl) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(fromUrl));
        else {
            const kept = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null');
            if (kept && typeof kept.initData === 'string') return kept as TgLaunch;
        }
    } catch {
        /* storage off */
    }
    return fromUrl;
}

/** Dark when the background colour is dark (relative luminance under 0.5). Pure. */
export function isDarkColor(hex: string | undefined): boolean | null {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
    if (!m) return null;
    const n = parseInt(m[1], 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.5;
}

type Win = Window & {
    TelegramWebviewProxy?: { postEvent: (type: string, data: string) => void };
    Telegram?: { WebView?: { receiveEvent?: (type: string, data: unknown) => void } };
};

/** Send one event to the Telegram client (no-op outside Telegram). */
export function postEvent(type: string, data: Record<string, unknown> = {}): void {
    const w = window as Win;
    try {
        if (w.TelegramWebviewProxy) {
            w.TelegramWebviewProxy.postEvent(type, JSON.stringify(data));
            return;
        }
        const ext = (w as unknown as { external?: { notify?: (s: string) => void } }).external;
        if (ext && typeof ext.notify === 'function') {
            ext.notify(JSON.stringify({ eventType: type, eventData: data }));
            return;
        }
        if (w.parent && w.parent !== w) w.parent.postMessage(JSON.stringify({ eventType: type, eventData: data }), 'https://web.telegram.org');
    } catch {
        /* not inside Telegram */
    }
}

export const tg = {
    /** The page is drawn: hide Telegram's loader; take the full height. */
    ready() {
        postEvent('web_app_ready');
        postEvent('web_app_expand');
    },
    /** Match Telegram's header and background to the page. */
    colors(bg: string) {
        postEvent('web_app_set_header_color', { color: bg });
        postEvent('web_app_set_background_color', { color: bg });
    },
    haptic(kind: 'success' | 'error' | 'warning') {
        postEvent('web_app_trigger_haptic_feedback', { type: 'notification', notification_type: kind });
    },
    /** Open a link in the device browser (the full app, store pages…). */
    openLink(url: string) {
        postEvent('web_app_open_link', { url });
    },
};

/** Listen for Telegram's theme changes; returns an unsubscribe. */
export function onThemeChanged(handler: (theme: TgTheme) => void): () => void {
    const w = window as Win;
    w.Telegram ??= {};
    w.Telegram.WebView ??= {};
    const previous = w.Telegram.WebView.receiveEvent;
    w.Telegram.WebView.receiveEvent = (type: string, data: unknown) => {
        if (type === 'theme_changed') {
            const t = (data as { theme_params?: TgTheme } | null)?.theme_params;
            if (t) handler(t);
        }
        previous?.(type, data);
    };
    return () => {
        if (w.Telegram?.WebView) w.Telegram.WebView.receiveEvent = previous;
    };
}
