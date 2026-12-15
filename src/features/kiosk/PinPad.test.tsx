import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('@shared/preferences/PreferencesContext', () => ({
    useTranslation: () => (k: string, v?: Record<string, string | number>) => (v ? `${k}:${Object.values(v).join(',')}` : k),
}));

import { PinPad } from './PinPad';

describe('PinPad', () => {
    it('sends the PIN once 4 digits are in, shows only dots', async () => {
        const onSubmit = vi.fn();
        render(<PinPad onSubmit={onSubmit} onCancel={() => {}} />);
        const ok = screen.getByRole('button', { name: /kiosk.confirm/ });
        expect(ok).toBeDisabled();
        for (const d of ['2', '5', '8']) await userEvent.click(screen.getByRole('button', { name: d }));
        expect(ok).toBeDisabled();
        expect(screen.getByRole('status')).toHaveAccessibleName('kiosk.pinDigits:3');
        await userEvent.click(screen.getByRole('button', { name: '0' }));
        expect(screen.queryByText('2580')).toBeNull();
        await userEvent.click(ok);
        expect(onSubmit).toHaveBeenCalledWith('2580');
    });

    it('backspace and clear edit the entry', async () => {
        const onSubmit = vi.fn();
        render(<PinPad onSubmit={onSubmit} onCancel={() => {}} />);
        for (const d of ['1', '3', '5', '7', '9']) await userEvent.click(screen.getByRole('button', { name: d }));
        await userEvent.click(screen.getByRole('button', { name: 'kiosk.backspace' }));
        expect(screen.getByRole('status')).toHaveAccessibleName('kiosk.pinDigits:4');
        await userEvent.click(screen.getByRole('button', { name: 'kiosk.clear' }));
        expect(screen.getByRole('status')).toHaveAccessibleName('kiosk.pinDigits:0');
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('works from a hardware keyboard; Escape cancels', async () => {
        const onSubmit = vi.fn();
        const onCancel = vi.fn();
        render(<PinPad onSubmit={onSubmit} onCancel={onCancel} />);
        await userEvent.keyboard('4096{Enter}');
        expect(onSubmit).toHaveBeenCalledWith('4096');
        await userEvent.keyboard('{Escape}');
        expect(onCancel).toHaveBeenCalled();
    });

    it('ignores keys while busy', async () => {
        const onSubmit = vi.fn();
        render(<PinPad busy onSubmit={onSubmit} onCancel={() => {}} />);
        await userEvent.keyboard('1234{Enter}');
        expect(onSubmit).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: '1' })).toBeDisabled();
    });
});
