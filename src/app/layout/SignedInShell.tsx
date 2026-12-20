import { ShiftProvider } from '@features/shifts/ShiftContext';
import { AppShell } from './AppShell';

/**
 * The signed-in app: shift state + the shell (nav, header, notifications).
 * Loaded lazily from App.tsx, so the landing page, docs, sign-in, kiosk and the
 * Telegram Mini App don't download it. Every `useShiftContext()` caller renders
 * inside this shell's routes.
 */
export function SignedInShell() {
    return (
        <ShiftProvider>
            <AppShell />
        </ShiftProvider>
    );
}
