import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const auth = vi.hoisted(() => ({
    user: { id: 'me', organization_id: 'org', role: { name: 'Employee', is_admin: false, rank: 0 }, org_role: null } as Record<string, unknown>,
}));
const plan = vi.hoisted(() => ({ kiosk: true }));
const svc = vi.hoisted(() => ({ pinNeeded: vi.fn(), pinStatus: vi.fn(), setPin: vi.fn(), clearPin: vi.fn() }));

vi.mock('@features/auth/AuthContext', () => ({ useAuthContext: () => ({ user: auth.user }) }));
vi.mock('@features/billing/useBilling', () => ({
    useEntitlements: () => ({ isLoading: false, can: (f: string) => f !== 'attendanceControl' || plan.kiosk }),
}));
vi.mock('@shared/preferences/PreferencesContext', () => {
    const t = (k: string) => k;
    return { useTranslation: () => t, usePreferences: () => ({ t, language: 'en' }) };
});
vi.mock('@shared/toast/toastStore', () => ({ toast: vi.fn() }));
vi.mock('./kioskService', () => ({ kioskService: svc }));

import { KioskPinNudge } from './KioskPinNudge';
import { KioskPinCard } from './KioskPinCard';

function renderApp() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const member = { id: 'me', organization_id: 'org', role: auth.user.role, org_role: null } as never;
    return render(
        <QueryClientProvider client={qc}>
            <MemoryRouter initialEntries={['/']}>
                <Routes>
                    <Route path="/" element={<KioskPinNudge />} />
                    <Route
                        path="/settings"
                        element={
                            <>
                                <KioskPinNudge />
                                <KioskPinCard member={member} />
                            </>
                        }
                    />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    for (const f of Object.values(svc)) f.mockReset();
    auth.user = { id: 'me', organization_id: 'org', role: { name: 'Employee', is_admin: false, rank: 0 }, org_role: null };
    plan.kiosk = true;
    svc.pinStatus.mockResolvedValue(false);
    svc.setPin.mockResolvedValue(undefined);
    Element.prototype.scrollIntoView = vi.fn();
});

describe('KioskPinNudge', () => {
    it('shows when the server says a PIN is needed; one tap opens the PIN form; saving hides it', async () => {
        let needed = true;
        svc.pinNeeded.mockImplementation(async () => needed);
        renderApp();

        const line = await screen.findByRole('link', { name: /kioskPin\.nudge/ });
        fireEvent.click(line);

        // Settings: the PIN form is already open (no extra "Set PIN" tap).
        const field = await screen.findByLabelText('kioskPin.field');
        expect(screen.getByRole('link', { name: /kioskPin\.nudge/ })).toBeInTheDocument();
        fireEvent.change(field, { target: { value: '2580' } });
        needed = false;
        fireEvent.click(screen.getByRole('button', { name: 'common.save' }));

        await waitFor(() => expect(svc.setPin).toHaveBeenCalledWith('2580'));
        await waitFor(() => expect(screen.queryByRole('link', { name: /kioskPin\.nudge/ })).toBeNull());
    });

    it('renders nothing when no PIN is needed', async () => {
        svc.pinNeeded.mockResolvedValue(false);
        const { container } = renderApp();
        await waitFor(() => expect(svc.pinNeeded).toHaveBeenCalled());
        expect(container).toBeEmptyDOMElement();
    });

    it('never asks for a Superadmin, nor on a plan without the kiosk', async () => {
        svc.pinNeeded.mockResolvedValue(true);
        auth.user = { ...auth.user, role: { name: 'Superadmin', is_admin: true, rank: 100 } };
        const a = renderApp();
        expect(a.container).toBeEmptyDOMElement();
        a.unmount();

        auth.user = { ...auth.user, role: { name: 'Employee', is_admin: false, rank: 0 } };
        plan.kiosk = false;
        const b = renderApp();
        expect(b.container).toBeEmptyDOMElement();
        expect(svc.pinNeeded).not.toHaveBeenCalled();
    });
});
