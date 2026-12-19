/**
 * The demo page is not a landing page: keep it out of search results, and drop the
 * landing's Czech SEO head (title, description, social cards, structured data). That
 * Czech text made Chrome offer to translate the demo even when it runs in English;
 * the app sets <html lang> from the chosen language before it renders (main.tsx).
 */
export function stripLandingSeo(html: string): string {
    return html
        .replace(/<title>[^<]*<\/title>/, '<title>Shiftella</title>')
        .replace(/\s*<meta (?:name="description"|property="og:[^"]*"|name="twitter:[^"]*")[^>]*>/g, '')
        .replace(/\s*<link rel="canonical"[^>]*>/g, '')
        .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
}
