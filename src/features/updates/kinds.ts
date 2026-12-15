import type { TranslationKey } from '@shared/i18n/translations';
import type { UpdateKind } from './types';

/** The three item kinds, in display order, with their label and dot colour. */
export const KINDS: readonly { kind: UpdateKind; labelKey: TranslationKey; dot: string }[] = [
    { kind: 'new', labelKey: 'updates.new', dot: 'bg-emerald-500' },
    { kind: 'improved', labelKey: 'updates.improved', dot: 'bg-sky-500' },
    { kind: 'fixed', labelKey: 'updates.fixed', dot: 'bg-amber-500' },
];
