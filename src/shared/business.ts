/**
 * --- BUSINESS REGISTRATION ---
 * The operator's trade registration (živnost). Empty while Shiftella is run by
 * a private individual (free beta).
 *
 * On registration fill in these three fields and nothing else. The Privacy
 * Policy, the Terms, the DPA, the account-deletion page and the landing footer
 * pick them up. Czech law (§ 435 občanského zákoníku) wants a business's
 * website to show its name, address, IČO and the register it is in.
 * Also put the same details into Stripe (Settings → Public details), so
 * receipts and invoices match.
 */
import type { Language } from '@shared/i18n/translations';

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

const REGISTER_NOTE: Record<Language, string> = {
    cs: 'fyzická osoba zapsaná v živnostenském rejstříku',
    en: 'a sole trader registered in the Czech Trade Register',
    sk: 'fyzická osoba zapísaná v živnostenskom registri Českej republiky',
    uk: 'фізична особа-підприємець, зареєстрована в чеському реєстрі підприємців (živnostenský rejstřík)',
};

/** "Name, address, IČO 12345678, <register>", or null while not registered. */
export function businessLine(lang: Language, b: BusinessRegistration = BUSINESS): string | null {
    if (!isRegistered(b)) return null;
    return `${b.name.trim()}, ${b.address.trim()}, IČO ${b.ico.trim()}, ${REGISTER_NOTE[lang]}`;
}
