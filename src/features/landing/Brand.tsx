import { BrandGlyph } from '@shared/components/BrandGlyph';
import { APP_NAME } from '@shared/brand';

/**
 * The Shiftella mark + name of the public pages (landing, updates).
 * `wide`: the bar also holds a back arrow, so the name waits for a slightly wider phone.
 */
export function Brand({ wide = false }: { wide?: boolean }) {
    return (
        <span className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-lg bg-linear-to-br from-emerald-400 to-emerald-600 shadow-md shadow-emerald-500/30">
                <BrandGlyph className="size-full text-white" />
            </span>
            {/* The mark alone on the narrowest phones, where the bar also holds "Sign in" and the menu. */}
            <span className={`hidden font-display text-base font-bold tracking-tight text-ink dark:text-white ${wide ? 'min-[400px]:inline' : 'min-[360px]:inline'}`}>{APP_NAME}</span>
        </span>
    );
}
