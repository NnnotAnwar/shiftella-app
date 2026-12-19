import { useRef, useState } from 'react';
import { CameraIcon, CheckIcon, CircleNotchIcon, PencilSimpleIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { toast } from '@shared/toast/toastStore';
import { AvatarPhoto } from './AvatarPhoto';
import { useAvatarPath } from './avatarStore';
import { AvatarError, removeAvatar, setMyPreset, uploadMyAvatar } from './avatarService';
import { AVATAR_PRESETS, defaultPreset, isPhotoPath, PRESET_PREFIX } from './presets';
import { PresetAvatar } from './PresetAvatar';

const CIRCLE =
    'relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white text-lg font-bold dark:border-white/10';

/**
 * The profile card's picture. Your own is a button: it opens / closes the
 * picker (AvatarPicker, rendered under the card by the host). Others' is
 * just the picture.
 */
export function AvatarEditor({
    userId,
    initials,
    isSelf,
    open = false,
    onToggle,
}: {
    userId: string;
    initials: string;
    isSelf: boolean;
    open?: boolean;
    onToggle?: () => void;
}) {
    const t = useTranslation();
    if (!isSelf) {
        return (
            <span className={CIRCLE}>
                <AvatarPhoto userId={userId}>{initials}</AvatarPhoto>
            </span>
        );
    }
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-label={t('avatar.change')}
            className="relative shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500"
        >
            <span className={CIRCLE}>
                <AvatarPhoto userId={userId}>{initials}</AvatarPhoto>
            </span>
            <span className="absolute -bottom-0.5 -right-0.5 flex size-6 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm ring-2 ring-white dark:ring-gray-900">
                {open ? <CheckIcon weight="bold" className="size-3.5" /> : <PencilSimpleIcon weight="bold" className="size-3.5" />}
            </span>
        </button>
    );
}

/**
 * Pick your picture: upload a photo, or one tap on a ready-made one (applies
 * at once). The first tile is the photo upload; the current choice is ringed.
 */
export function AvatarPicker({ userId }: { userId: string }) {
    const t = useTranslation();
    const input = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const path = useAvatarPath(userId);
    const current = path ?? `${PRESET_PREFIX}${defaultPreset(userId).key}`;

    const onUpload = async (file: File | undefined) => {
        if (!file) return;
        setBusy('upload');
        try {
            await uploadMyAvatar(userId, file);
            toast(t('avatar.saved'), 'success');
        } catch (e) {
            const code = e instanceof AvatarError ? e.code : 'upload';
            toast(t(code === 'too_big' ? 'avatar.tooBig' : code === 'upload' ? 'avatar.failed' : 'avatar.notImage'));
        } finally {
            setBusy(null);
            if (input.current) input.current.value = '';
        }
    };

    const onPreset = async (key: string) => {
        if (current === `${PRESET_PREFIX}${key}`) return;
        setBusy(key);
        try {
            await setMyPreset(userId, key);
        } catch {
            toast(t('avatar.failed'));
        } finally {
            setBusy(null);
        }
    };

    const tile =
        'relative flex size-11 items-center justify-center overflow-hidden rounded-full transition-transform active:scale-95 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500';
    const ring = (on: boolean) => (on ? 'ring-[3px] ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-gray-900' : '');

    return (
        <div>
            <p className="mb-2.5 text-caption text-gray-500 dark:text-gray-400">{t('avatar.pickTitle')}</p>
            <ul className="flex flex-wrap gap-2.5">
                <li>
                    <button
                        type="button"
                        onClick={() => input.current?.click()}
                        disabled={!!busy}
                        aria-label={t('avatar.upload')}
                        title={t('avatar.upload')}
                        className={`${tile} border-2 border-dashed border-gray-300 text-gray-500 dark:border-white/20 dark:text-gray-300 ${ring(isPhotoPath(path))}`}
                    >
                        {isPhotoPath(path) ? (
                            <AvatarPhoto userId={userId} />
                        ) : (
                            <UploadSimpleIcon weight="bold" className="size-5" />
                        )}
                        {busy === 'upload' && <Spinner />}
                        {isPhotoPath(path) && !busy && (
                            <span className="absolute inset-x-0 bottom-0 flex justify-center bg-black/40 py-0.5 text-white">
                                <CameraIcon weight="bold" className="size-3" />
                            </span>
                        )}
                    </button>
                </li>
                {AVATAR_PRESETS.map((p, i) => (
                    <li key={p.key}>
                        <button
                            type="button"
                            onClick={() => void onPreset(p.key)}
                            disabled={!!busy}
                            aria-pressed={current === `${PRESET_PREFIX}${p.key}`}
                            aria-label={t('avatar.face', { n: i + 1 })}
                            className={`${tile} ${ring(current === `${PRESET_PREFIX}${p.key}`)}`}
                        >
                            <PresetAvatar preset={p} />
                            {busy === p.key && <Spinner />}
                        </button>
                    </li>
                ))}
            </ul>
            <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => void onUpload(e.target.files?.[0])} />
        </div>
    );
}

function Spinner() {
    return (
        <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
            <CircleNotchIcon weight="bold" className="size-5 animate-spin" />
        </span>
    );
}

/** "Remove photo": yours (with Undo), or — moderation — an uploaded photo of someone you manage. */
export function AvatarRemoveButton({ userId, isSelf }: { userId: string; isSelf: boolean }) {
    const t = useTranslation();
    const [busy, setBusy] = useState(false);
    const path = useAvatarPath(userId);
    const onRemove = async () => {
        setBusy(true);
        try {
            const r = await removeAvatar(userId);
            if (!r) return;
            if (isSelf) {
                toast(t('avatar.removed'), 'success', {
                    action: { label: t('common.undo'), onClick: () => void r.undo() },
                    onExpire: () => void r.commit(),
                });
            } else {
                await r.commit();
                toast(t('avatar.removed'), 'success');
            }
        } catch {
            toast(t('avatar.failed'));
        } finally {
            setBusy(false);
        }
    };

    // Only uploaded photos: a ready-made picture is just swapped in the picker.
    if (!isPhotoPath(path)) return null;
    return (
        <button
            type="button"
            onClick={() => void onRemove()}
            disabled={busy}
            className="mt-1 text-caption normal-case tracking-normal text-gray-400 transition-colors hover:text-red-600 disabled:opacity-50 dark:hover:text-red-400"
        >
            {t('avatar.remove')}
        </button>
    );
}
