import type { Language } from '@shared/i18n/translations';
import { LIMITS, requiredPlan, TEAM_INCLUDED_MEMBERS, type Feature, type Plan } from '@features/billing/plans';
import type { HelpArticleId } from '@features/help/types';

/**
 * --- WHICH PLANS A HOW-TO'S FEATURE IS ON (docs) ---
 * Read from the app's own plan catalog (billing/plans.ts): an article names the
 * Feature gate its UI checks (`ent.can(…)`), and the cheapest plan with it is
 * computed, never typed. No entry = core, on every plan. `parts` = the article
 * is core, but one piece of it is gated (said in a line of its own). `limits`
 * = the plans differ in how many people / locations they allow.
 * When a gate moves in plans.ts, these lines follow by themselves; when an
 * article starts using a new gate, add it here.
 */
export interface ArticlePlans {
    needs?: Feature;
    parts?: { needs: Feature; what: Record<Language, string> }[];
    limits?: 'members' | 'locations';
}

const part = (needs: Feature, cs: string, en: string, sk: string, uk: string) => ({ needs, what: { cs, en, sk, uk } });

export const ARTICLE_PLANS: Partial<Record<HelpArticleId, ArticlePlans>> = {
    'rota-templates': { needs: 'templates' },
    'rota-warnings': {
        parts: [
            part('restRules', 'Upozornění na odpočinek a zákoník práce (DPP/DPČ, přesčasy)', 'Rest and labour-law warnings (DPP/DPČ, overtime)', 'Upozornenia na odpočinok a Zákonník práce (DPP/DPČ, nadčasy)', 'Попередження про відпочинок і Трудовий кодекс (DPP/DPČ, понаднормові)'),
            part('coverage', 'Hlídání obsazenosti směn', 'Staffing (coverage) checks', 'Stráženie obsadenosti zmien', 'Контроль укомплектованості змін'),
        ],
    },
    'rota-read-log': { needs: 'exports' },
    kiosk: { needs: 'attendanceControl' },
    'venue-network': { needs: 'attendanceControl' },
    'swap-shift': { needs: 'swaps' },
    'open-shifts': { needs: 'openShifts' },
    timesheets: {
        parts: [
            part('timesheetEdits', 'Přidávání a úprava směn v docházce', 'Adding and editing shifts in timesheets', 'Pridávanie a úprava zmien v dochádzke', 'Додавання й редагування змін у табелі'),
            part('exports', 'Export do PDF, Excelu a CSV', 'Export to PDF, Excel and CSV', 'Export do PDF, Excelu a CSV', 'Експорт у PDF, Excel і CSV'),
        ],
    },
    'payroll-export': { needs: 'exports' },
    'analytics-activity': { needs: 'analytics' },
    'roles-permissions': { parts: [part('customRoles', 'Vlastní role', 'Custom roles', 'Vlastné roly', 'Власні ролі')] },
    telegram: { needs: 'telegram' },
    'invite-people': { limits: 'members' },
    locations: { limits: 'locations' },
};

/** The cheapest plan an article's feature is on ('free' = every plan). */
export const minPlan = (p: ArticlePlans | undefined): Plan => (p?.needs ? requiredPlan(p.needs) : 'free');

interface PlansCopy {
    label: string;
    all: string;
    from: string;
    part: string;
    beta: string;
    members: (free: number, included: number) => string;
    locations: (free: number, team: number) => string;
}

export const PLANS_COPY: Record<Language, PlansCopy> = {
    cs: {
        label: 'Tarify',
        all: 'Ve všech tarifech, i v bezplatném.',
        from: 'Od tarifu {plan}.',
        part: '{what}: od tarifu {plan}.',
        beta: 'Během bety je v aplikaci zdarma všechno.',
        members: (f, i) => `Free: až ${f} lidí. Team: ${i} lidí v ceně, každý další za příplatek. Business: bez omezení.`,
        locations: (f, t) => `Free: ${f} pobočka. Team: až ${t} pobočky. Business: bez omezení.`,
    },
    en: {
        label: 'Plans',
        all: 'On every plan, including Free.',
        from: 'From the {plan} plan.',
        part: '{what}: from the {plan} plan.',
        beta: 'During the beta, everything in the app is free.',
        members: (f, i) => `Free: up to ${f} people. Team: ${i} people included, each one more at a small extra charge. Business: no limit.`,
        locations: (f, t) => `Free: ${f} location. Team: up to ${t} locations. Business: no limit.`,
    },
    sk: {
        label: 'Tarify',
        all: 'Vo všetkých tarifoch, aj v bezplatnom.',
        from: 'Od tarifu {plan}.',
        part: '{what}: od tarifu {plan}.',
        beta: 'Počas bety je v aplikácii všetko zadarmo.',
        members: (f, i) => `Free: najviac ${f} ľudí. Team: ${i} ľudí v cene, každý ďalší za príplatok. Business: bez obmedzenia.`,
        locations: (f, t) => `Free: ${f} pobočka. Team: najviac ${t} pobočky. Business: bez obmedzenia.`,
    },
    uk: {
        label: 'Тарифи',
        all: 'У всіх тарифах, зокрема безкоштовному.',
        from: 'Від тарифу {plan}.',
        part: '{what}: від тарифу {plan}.',
        beta: 'Під час бета-версії все в застосунку безкоштовне.',
        members: (f, i) => `Free: до ${f} людей. Team: ${i} людей у ціні, кожен наступний за доплату. Business: без обмежень.`,
        locations: (f, t) => `Free: ${f} філія. Team: до ${t} філій. Business: без обмежень.`,
    },
};

export const limitLine = (c: PlansCopy, kind: 'members' | 'locations') =>
    kind === 'members' ? c.members(LIMITS.free.members ?? 0, TEAM_INCLUDED_MEMBERS) : c.locations(LIMITS.free.locations ?? 0, LIMITS.team.locations ?? 0);
