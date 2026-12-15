import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { translations, type Language, type TranslationKey } from '@shared/i18n/translations';
import { usePreferences } from '@shared/preferences/PreferencesContext';
import { BUSINESS_MIN_SEATS, LIMITS, PRICES, TEAM_EXTRA_MEMBER, TEAM_INCLUDED_MEMBERS, TRIAL_DAYS, billedPrice, yearlySavingPct } from '@features/billing/plans';
import { PricingSection } from './PricingSection';

vi.mock('@shared/preferences/PreferencesContext', () => ({ usePreferences: vi.fn() }));
const beta = vi.hoisted(() => ({ on: false }));
vi.mock('@features/billing/useBilling', () => ({ useFreeBeta: () => ({ freeBeta: beta.on, isLoading: false }) }));

function setLanguage(language: Language) {
    vi.mocked(usePreferences).mockReturnValue({
        language,
        t: (key: TranslationKey) => translations[language][key] ?? translations.en[key],
    } as never);
}

/** Collapse the non-breaking / narrow spaces Intl puts in "4 308". */
const text = (el: HTMLElement) => (el.textContent ?? '').replace(/\s/g, ' ');

function renderPricing() {
    return render(
        <MemoryRouter>
            <PricingSection />
        </MemoryRouter>,
    );
}

beforeEach(() => {
    setLanguage('cs');
    beta.on = false;
});

describe('Landing pricing (from billing/plans.ts)', () => {
    it('shows the monthly prices and limits of every plan', () => {
        renderPricing();
        const free = screen.getByTestId('plan-free');
        const team = screen.getByTestId('plan-team');
        const business = screen.getByTestId('plan-business');

        expect(text(free)).toContain(`Až ${LIMITS.free.members} lidí · ${LIMITS.free.locations} pobočka`);
        expect(text(team)).toContain(`${PRICES.team.month.czk}Kč/ měsíc`);
        expect(LIMITS.team.members).toBeNull();
        expect(text(team)).toContain(`${TEAM_INCLUDED_MEMBERS} lidí v ceně, každý další +${TEAM_EXTRA_MEMBER.month.czk} Kč · ${LIMITS.team.locations} pobočky`);
        expect(text(business)).toContain(`${PRICES.business.month.czk}Kč/ osoba / měsíc`);
        expect(text(business)).toContain(`od ${BUSINESS_MIN_SEATS} osob`);
    });

    it('switches to yearly prices with the saving badge and the yearly total', async () => {
        renderPricing();
        const yearly = screen.getByRole('button', { name: new RegExp(`Ročně.*${yearlySavingPct('team')}`) });
        await userEvent.click(yearly);
        expect(yearly).toHaveAttribute('aria-pressed', 'true');

        const team = text(screen.getByTestId('plan-team'));
        expect(team).toContain(`${PRICES.team.year.czk}Kč`);
        expect(team).toContain(`Účtováno ročně: ${billedPrice('team', 'year', 1).unitCzk.toLocaleString('cs-CZ').replace(/\s/g, ' ')} Kč`);
        const business = text(screen.getByTestId('plan-business'));
        expect(business).toContain(`${PRICES.business.year.czk}Kč`);
        expect(business).toContain(`${billedPrice('business', 'year', 1).unitCzk} Kč za osobu`);
    });

    it('lists the features each plan adds, the trial length and the VAT note', () => {
        renderPricing();
        const team = screen.getByTestId('plan-team');
        expect(within(team).getByText(translations.cs['billing.feature.exports'])).toBeInTheDocument();
        expect(within(team).getByText(translations.cs['billing.feature.restRules'])).toBeInTheDocument();
        // Free: the hours overview and push notifications.
        const free = screen.getByTestId('plan-free');
        expect(within(free).getByText('Přehled odpracovaných hodin')).toBeInTheDocument();
        expect(within(free).getByText('Push notifikace v telefonu')).toBeInTheDocument();
        expect(within(team).queryByText(translations.cs['billing.feature.attendanceControl'])).not.toBeInTheDocument();
        expect(within(team).getByText(translations.cs['billing.feature.swaps'])).toBeInTheDocument();
        const business = screen.getByTestId('plan-business');
        expect(within(business).getByText(translations.cs['billing.feature.activityLog'])).toBeInTheDocument();
        expect(within(business).getByText(translations.cs['billing.feature.analytics'])).toBeInTheDocument();
        expect(within(business).queryByText(translations.cs['billing.feature.swaps'])).not.toBeInTheDocument();
        // Capabilities riding on another gate: kiosk / venue Wi-Fi / read log / labour-law warnings, all on Team.
        for (const k of ['venueNetwork', 'kiosk', 'rotaReadLog', 'labourLaw'] as const) {
            expect(within(team).getByText(translations.cs[`billing.highlight.${k}`])).toBeInTheDocument();
        }
        expect(within(business).queryByText(translations.cs['billing.highlight.labourLaw'])).not.toBeInTheDocument();
        // Business extras: reply within 1 working day and the setup call.
        expect(within(business).getByText(translations.cs['billing.feature.prioritySupport'])).toBeInTheDocument();
        expect(within(business).getByText(translations.cs['billing.feature.onboardingHelp'])).toBeInTheDocument();
        expect(screen.getAllByText(`${TRIAL_DAYS} dní zdarma, bez karty`)).toHaveLength(2);
        expect(screen.getByText('Ceny jsou konečné, DPH se nepřipočítává.')).toBeInTheDocument();
        for (const link of screen.getAllByRole('link')) expect(link).toHaveAttribute('href', '/signup');
    });

    it('taglines: Team for one business with up to 3 locations, Business for chains', () => {
        renderPricing();
        expect(text(screen.getByTestId('plan-team'))).toContain('Pro jeden podnik až se 3 pobočkami.');
        expect(text(screen.getByTestId('plan-business'))).toContain('Pro sítě provozoven — neomezeně poboček a lidí.');
        setLanguage('en');
        renderPricing();
        expect(screen.getByText('For chains — unlimited locations and people.')).toBeInTheDocument();
    });

    it('renders in English too', () => {
        setLanguage('en');
        renderPricing();
        expect(text(screen.getByTestId('plan-team'))).toContain(`${PRICES.team.month.czk}CZK/ month`);
        expect(text(screen.getByTestId('plan-free'))).toContain(`Up to ${LIMITS.free.members} people · 1 location`);
        expect(screen.getByText('Prices are final, no VAT is added.')).toBeInTheDocument();
    });

    it('free beta: a banner says everything is free, and no plan offers a trial', () => {
        beta.on = true;
        renderPricing();
        expect(screen.getByRole('note')).toHaveTextContent('Během bety je všechno zdarma');
        const team = text(screen.getByTestId('plan-team'));
        expect(team).toContain('Začít zdarma');
        expect(team).toContain('Zdarma během bety, bez karty');
        expect(team).not.toContain('Vyzkoušet zdarma');
    });

    it('no banner outside the beta', () => {
        renderPricing();
        expect(screen.queryByRole('note')).toBeNull();
    });
});

describe('Landing price calculator', () => {
    const card = (plan: string) => screen.getByTestId(`calc-${plan}`);

    it('starts at 8 people, 1 location: Team is the cheapest, Free does not fit', () => {
        renderPricing();
        expect(card('team')).toHaveAttribute('data-cheapest', 'true');
        expect(card('free')).toHaveAttribute('data-fits', 'false');
        expect(text(card('free'))).toContain('Free stačí do 5 lidí a 1 pobočky.');
        expect(text(card('team'))).toContain('449Kč/ měsíc');
        expect(text(card('team'))).toContain('56 Kč za osobu');
        expect(text(card('business'))).toContain('450Kč');
        expect(text(card('business'))).toContain('Účtuje se od 10 osob');
    });

    it('people above 15 on Team: base + extra people, no jump', async () => {
        renderPricing();
        const people = screen.getByLabelText('Počet lidí', { selector: 'input[type=number]' });
        await userEvent.clear(people);
        await userEvent.type(people, '20');
        expect(text(card('team'))).toContain('624Kč');
        expect(text(card('team'))).toContain('449 Kč + 5 × 35 Kč');
        expect(card('team')).toHaveAttribute('data-cheapest', 'true');
    });

    it('from 4 locations only Business fits, and the calculator says why', async () => {
        renderPricing();
        const more = screen.getByRole('button', { name: 'Přidat: Počet poboček' });
        for (let i = 0; i < 3; i++) await userEvent.click(more);
        expect(card('team')).toHaveAttribute('data-fits', 'false');
        expect(text(card('team'))).toContain('Od 4 poboček potřebujete Business, tarif pro sítě provozoven.');
        expect(card('business')).toHaveAttribute('data-cheapest', 'true');
    });

    it('a small team: Free is the best value; the minus button stops at 1', async () => {
        renderPricing();
        const less = screen.getByRole('button', { name: 'Ubrat: Počet lidí' });
        for (let i = 0; i < 10; i++) if (!(less as HTMLButtonElement).disabled) await userEvent.click(less);
        expect(less).toBeDisabled();
        expect(card('free')).toHaveAttribute('data-cheapest', 'true');
    });

    it('yearly (the section switch): per-month price and the yearly total', async () => {
        renderPricing();
        await userEvent.click(screen.getByRole('button', { name: new RegExp(`Ročně.*${yearlySavingPct('team')}`) }));
        expect(text(card('team'))).toContain('359Kč');
        expect(text(card('team'))).toContain('Ročně 4 308 Kč');
    });

    it('English copy', () => {
        setLanguage('en');
        renderPricing();
        expect(screen.getByText('Work out your price')).toBeInTheDocument();
        expect(text(card('team'))).toContain('56 CZK per person');
    });
});
