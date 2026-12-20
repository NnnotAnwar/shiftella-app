import '@testing-library/jest-dom/vitest';

// Slovak and Ukrainian strings load on demand in the app; tests read them synchronously.
import { loadLanguage } from '@shared/i18n/translations';
await Promise.all([loadLanguage('sk'), loadLanguage('uk')]);
