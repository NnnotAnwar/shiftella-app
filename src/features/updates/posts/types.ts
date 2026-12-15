/** Shapes of the per-language post files (./en.ts, ./cs.ts, ./sk.ts, ./uk.ts). */

export type UpdateKind = 'new' | 'improved' | 'fixed';

export interface UpdateItem {
    kind: UpdateKind;
    text: string;
}

export interface UpdateText {
    title: string;
    /** One line under the title. */
    summary: string;
    items: UpdateItem[];
}

/** Texts of one language, keyed by version (every version of UPDATE_LIST). */
export type UpdateTexts = Readonly<Record<string, UpdateText>>;

export const n = (text: string): UpdateItem => ({ kind: 'new', text });
export const i = (text: string): UpdateItem => ({ kind: 'improved', text });
export const f = (text: string): UpdateItem => ({ kind: 'fixed', text });
