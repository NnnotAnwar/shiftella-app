import { BrandGlyph } from '@shared/components/BrandGlyph';
import { APP_NAME } from '@shared/brand';

/** The Shiftella mark + name of the public pages (landing, updates). */
export function Brand() {
    return (
        <span className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-linear-to-br from-emerald-400 to-emerald-600 shadow-md shadow-emerald-500/30">
                <BrandGlyph className="size-full text-white" />
            </span>
            {/* Narrow phones: the mark alone, so the language switch and sign-in still fit. */}
            <span className="hidden font-display text-base font-bold tracking-tight text-ink min-[420px]:inline dark:text-white">{APP_NAME}</span>
        </span>
    );
}
