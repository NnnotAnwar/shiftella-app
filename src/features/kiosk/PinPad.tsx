import { useEffect, useState } from 'react';
import { BackspaceIcon, CheckIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { isValidPin, pressPinKey, type PinKey } from './kioskLogic';

const DIGITS: PinKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * --- KIOSK PIN PAD ---
 * Big touch keys (this is the one place large UI is right). The digits show as
 * dots; OK sends once 4–6 digits are in. A hardware keyboard works too
 * (digits, Backspace, Enter, Escape).
 */
export function PinPad({ busy, onSubmit, onCancel }: { busy?: boolean; onSubmit: (pin: string) => void; onCancel: () => void }) {
    const t = useTranslation();
    const [pin, setPin] = useState('');

    const press = (k: PinKey) => {
        if (!busy) setPin((p) => pressPinKey(p, k));
    };
    const submit = () => {
        if (!busy && isValidPin(pin)) onSubmit(pin);
    };

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (busy) return;
            if (/^[0-9]$/.test(e.key)) setPin((p) => pressPinKey(p, e.key as PinKey));
            else if (e.key === 'Backspace') setPin((p) => pressPinKey(p, 'back'));
            else if (e.key === 'Escape') onCancel();
            else if (e.key === 'Enter' && isValidPin(pin)) onSubmit(pin);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [busy, pin, onSubmit, onCancel]);

    const key = 'flex items-center justify-center rounded-2xl h-16 sm:h-20 short:h-10 sm:short:h-11 font-semibold tabular-nums select-none transition-transform active:scale-95 disabled:opacity-40';

    return (
        <div className="w-full max-w-xs mx-auto space-y-4 short:w-72 short:mx-0 short:space-y-2">
            <div className="flex justify-center gap-3 h-6 short:h-4" aria-label={t('kiosk.pinDigits', { n: pin.length })} role="status">
                {Array.from({ length: Math.max(4, pin.length) }, (_, i) => (
                    <span
                        key={i}
                        className={`size-4 rounded-full transition-colors ${i < pin.length ? 'motion-pop bg-emerald-600 dark:bg-emerald-400' : 'bg-ink/15 dark:bg-white/15'}`}
                    />
                ))}
            </div>
            <div className="grid grid-cols-3 gap-3 short:gap-2">
                {DIGITS.map((d) => (
                    <button key={d} type="button" className={`${key} glass text-3xl short:text-2xl text-ink dark:text-white`} onClick={() => press(d)} disabled={busy}>
                        {d}
                    </button>
                ))}
                <button type="button" className={`${key} text-base text-ink-soft dark:text-slate-400`} onClick={() => press('clear')} disabled={busy || !pin}>
                    {t('kiosk.clear')}
                </button>
                <button type="button" className={`${key} glass text-3xl short:text-2xl text-ink dark:text-white`} onClick={() => press('0')} disabled={busy}>
                    0
                </button>
                <button
                    type="button"
                    className={`${key} text-ink-soft dark:text-slate-400`}
                    onClick={() => press('back')}
                    disabled={busy || !pin}
                    aria-label={t('kiosk.backspace')}
                >
                    <BackspaceIcon weight="bold" className="size-8 short:size-6" />
                </button>
            </div>
            <button
                type="button"
                onClick={submit}
                disabled={busy || !isValidPin(pin)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl h-16 short:h-11 bg-emerald-600 text-white text-xl font-bold transition-transform active:scale-[0.98] disabled:opacity-40"
            >
                <CheckIcon weight="bold" className="size-6" />
                {t('kiosk.confirm')}
            </button>
            <p className="text-center text-caption text-ink-soft dark:text-slate-400 short:hidden">{t('kiosk.pinHint')}</p>
        </div>
    );
}
