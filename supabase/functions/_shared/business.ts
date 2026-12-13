/**
 * --- BUSINESS REGISTRATION ---
 * The operator's trade registration (živnost). Empty while Shiftella is run by
 * a private individual (free beta).
 *
 * The ONE place for the seller's details. On registration fill in these three
 * fields and nothing else. The web app (Privacy Policy, Terms, DPA, the
 * account-deletion page, the landing footer, via src/shared/business.ts) and the
 * billing emails (edge functions) pick them up. Pure, no imports, so both Vite
 * and Deno can load it. Full checklist: docs/free-beta.md → "IČO day". Czech law (§ 435 občanského zákoníku) wants a business's
 * website to show its name, address, IČO and the register it is in.
 * Also put the same details into Stripe (Settings → Public details), so
 * receipts and invoices match.
 */
/** The app's UI languages (same union as Language in src/shared/i18n). */
export type BusinessLang = 'cs' | 'en' | 'sk' | 'uk';

export interface BusinessRegistration {
    /** Name exactly as in the trade register. */
    name: string;
    /** Místo podnikání as in the register (Czech form, used in every language). */
    address: string;
    /** The 8-digit IČO. */
    ico: string;
}

export const BUSINESS: BusinessRegistration = {
    name: '',
    address: '',
    ico: '',
};

/** True once all three fields are filled and the IČO has 8 digits. */
export function isRegistered(b: BusinessRegistration = BUSINESS): boolean {
    return /^\d{8}$/.test(b.ico.trim()) && b.name.trim() !== '' && b.address.trim() !== '';
}

const REGISTER_NOTE: Record<BusinessLang, string> = {
    cs: 'fyzická osoba zapsaná v živnostenském rejstříku',
    en: 'a sole trader registered in the Czech Trade Register',
    sk: 'fyzická osoba zapísaná v živnostenskom registri Českej republiky',
    uk: 'фізична особа-підприємець, зареєстрована в чеському реєстрі підприємців (živnostenský rejstřík)',
};

/** "Name, address, IČO 12345678, <register>", or null while not registered. */
export function businessLine(lang: BusinessLang, b: BusinessRegistration = BUSINESS): string | null {
    if (!isRegistered(b)) return null;
    return `${b.name.trim()}, ${b.address.trim()}, IČO ${b.ico.trim()}, ${REGISTER_NOTE[lang]}`;
}
