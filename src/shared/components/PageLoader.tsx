import { useEffect, useState } from 'react';
import { translate } from '@shared/i18n/translations';
import { getUiLanguage } from '@shared/utils/date';

/** Fast loads (a cached chunk, a quick auth check) finish before this — no flash. */
const SHOW_AFTER_MS = 300;

/**
 * --- PAGE LOADER ---
 * Full-viewport loading state shown while a lazy-loaded route chunk is being
 * fetched or auth is being checked. Appears only after a short delay, so quick
 * loads don't flash a spinner. The label reads the UI language the provider
 * keeps in the date utils (not the context), so it also works outside it.
 */
export function PageLoader() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), SHOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  const label = translate(getUiLanguage(), 'common.loading');

  return (
    <div className="min-h-viewport flex items-center justify-center bg-white dark:bg-gray-950 transition-colors duration-500" aria-busy="true">
      {show ? (
        <div className="flex flex-col items-center gap-3" role="status">
          <div className="size-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" aria-hidden />
          <p className="text-meta font-semibold text-emerald-600 dark:text-emerald-400">{label}</p>
        </div>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </div>
  );
}
