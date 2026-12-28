import {
    AtIcon,
    CheckCircleIcon,
    ClockIcon,
    LockIcon,
    PaperPlaneTiltIcon,
    PhoneIcon,
    TelegramLogoIcon,
    HourglassMediumIcon,
    XCircleIcon,
} from '@phosphor-icons/react';
import { useProfileEditing } from '../hooks/useProfileEditing';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { Button } from '@shared/components/Button';
import { Input, Textarea } from '@shared/components/Input';
import { FormError } from '@shared/components/FormError';
import { Capacitor } from '@capacitor/core';
import { Keyboard } from '@capacitor/keyboard';

/**
 * Inline self-profile editor used on the Profile page. Shares all rules with
 * the Settings screen via useProfileEditing (username weekly limit, admin
 * direct name edit vs. staff name-change request).
 */

const cardClass =
    'glass rounded-2xl';

export function ProfileEditor() {
    const {
        user, isStaff,
        username, setUsername, busyUser, userErr, userSaved, usernameLocked, nextAllowedStr, usernameDirty, saveUsername,
        firstName, setFirstName, lastName, setLastName, busyName, nameErr, nameSaved, nameDirty, saveName,
        phone, setPhone, telegram, setTelegram, busyContacts, contactsErr, contactsSaved, contactsDirty, saveContacts,
        latestRequest, pending, showRequest,
        reqFirst, setReqFirst, reqLast, setReqLast, reqNote, setReqNote,
        busyReq, reqErr, submitRequest, cancelRequest, openRequest, closeRequest,
    } = useProfileEditing();
    const t = useTranslation();

    if (!user) return null;

    return (
        <div className="space-y-4">
            {/* CONTACTS — optional; the whole organization sees them */}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    if (Capacitor.isNativePlatform()) {
                        Keyboard.hide().catch(() => { /* keyboard already hidden */ });
                    }
                    void saveContacts(e);
                }}
                noValidate
                className="space-y-2"
            >
                <h3 className="px-1 text-label text-gray-400">{t('profile.editor.contacts')}</h3>
                <div className={`${cardClass} p-5 space-y-4`}>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="profile-phone" className="flex items-center gap-1.5 text-small-strong text-gray-600 dark:text-gray-300 mb-1.5">
                                <PhoneIcon weight="bold" className="w-3.5 h-3.5 text-emerald-500" />
                                {t('profile.field.phone')}
                            </label>
                            <Input
                                id="profile-phone"
                                type="tel"
                                inputMode="tel"
                                autoComplete="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="+420 601 234 567"
                                maxLength={32}
                                invalid={contactsErr?.field === 'phone'}
                            />
                        </div>
                        <div>
                            <label htmlFor="profile-telegram" className="flex items-center gap-1.5 text-small-strong text-gray-600 dark:text-gray-300 mb-1.5">
                                <TelegramLogoIcon weight="bold" className="w-3.5 h-3.5 text-emerald-500" />
                                {t('profile.field.telegram')}
                            </label>
                            <Input
                                id="profile-telegram"
                                value={telegram}
                                onChange={(e) => setTelegram(e.target.value)}
                                placeholder="@username"
                                autoCapitalize="none"
                                autoCorrect="off"
                                autoComplete="off"
                                spellCheck={false}
                                maxLength={64}
                                invalid={contactsErr?.field === 'telegram'}
                            />
                        </div>
                    </div>
                    <p className="text-caption text-gray-400">{t('profile.editor.contactsHint')}</p>

                    <FormError message={contactsErr?.message ?? null} />
                    {contactsSaved && !contactsErr && !contactsDirty && (
                        <p className="flex items-center gap-1.5 text-small-strong text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl px-3 py-2">
                            <CheckCircleIcon weight="fill" className="w-4 h-4" /> {t('profile.editor.contactsUpdated')}
                        </p>
                    )}

                    <Button type="submit" size="lg" fullWidth loading={busyContacts} disabled={!contactsDirty}>
                        {busyContacts ? t('common.saving') : t('profile.editor.saveContacts')}
                    </Button>
                </div>
            </form>

            {/* USERNAME */}
            <form
              onSubmit={(e) => {
                // Prevent the native form submission synchronously — must happen
                // before any await, or the page reloads (esp. on device).
                e.preventDefault();
                if (Capacitor.isNativePlatform()) {
                  Keyboard.hide().catch(() => { /* keyboard already hidden */ });
                }
                void saveUsername(e);
              }}
              className="space-y-2"
            >
                <h3 className="px-1 text-label text-gray-400">{t('profile.editor.username')}</h3>
                <div className={`${cardClass} p-5 space-y-4`}>
                    <div>
                        <label className="flex items-center gap-1.5 text-small-strong text-gray-600 dark:text-gray-300 mb-1.5">
                            <AtIcon weight="bold" className="w-3.5 h-3.5 text-emerald-500" />
                            {t('profile.editor.username')}
                        </label>
                        <Input
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            placeholder="username"
                            autoCapitalize="none"
                            autoCorrect="off"
                            spellCheck={false}
                            disabled={usernameLocked}
                        />
                        {usernameLocked ? (
                            <p className="flex items-center gap-1.5 text-caption text-amber-600 dark:text-amber-400 mt-1.5">
                                <ClockIcon weight="bold" className="w-3.5 h-3.5" />
                                {t('profile.editor.usernameLocked', { date: nextAllowedStr })}
                            </p>
                        ) : (
                            <p className="text-caption text-gray-400 mt-1.5">
                                {t('profile.editor.usernameHint')}
                            </p>
                        )}
                    </div>

                    <FormError message={userErr} />
                    {userSaved && !userErr && (
                        <p className="flex items-center gap-1.5 text-small-strong text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl px-3 py-2">
                            <CheckCircleIcon weight="fill" className="w-4 h-4" /> {t('profile.editor.usernameUpdated')}
                        </p>
                    )}

                    <Button
                        type="submit"
                        size="lg"
                        fullWidth
                        loading={busyUser}
                        disabled={usernameLocked || !usernameDirty}
                    >
                        {busyUser ? t('common.saving') : t('profile.editor.saveUsername')}
                    </Button>
                </div>
            </form>

            {/* NAME — admins edit directly; staff request a change */}
            <div className="space-y-2">
                <h3 className="px-1 text-label text-gray-400">{t('profile.editor.name')}</h3>

                {!isStaff ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (Capacitor.isNativePlatform()) {
                          Keyboard.hide().catch(() => { /* keyboard already hidden */ });
                        }
                        void saveName(e);
                      }}
                      className={`${cardClass} p-5 space-y-4`}
                    >
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.field.firstName')}</label>
                                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={t('profile.field.firstName')} />
                            </div>
                            <div>
                                <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.field.lastName')}</label>
                                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t('profile.field.lastName')} />
                            </div>
                        </div>
                        <FormError message={nameErr} />
                        {nameSaved && !nameErr && (
                            <p className="flex items-center gap-1.5 text-small-strong text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl px-3 py-2">
                                <CheckCircleIcon weight="fill" className="w-4 h-4" /> {t('profile.editor.nameUpdated')}
                            </p>
                        )}
                        <Button type="submit" size="lg" fullWidth loading={busyName} disabled={!nameDirty}>
                            {busyName ? t('common.saving') : t('profile.editor.saveName')}
                        </Button>
                    </form>
                ) : (
                    <div className={`${cardClass} p-5 space-y-4`}>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.field.firstName')}</label>
                                <div className="flex items-center gap-2 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 px-3 py-2.5 text-body text-gray-700 dark:text-gray-200">
                                    <LockIcon weight="bold" className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                    <span className="truncate">{user.first_name || '—'}</span>
                                </div>
                            </div>
                            <div>
                                <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.field.lastName')}</label>
                                <div className="flex items-center gap-2 rounded-xl bg-gray-50 dark:bg-gray-800/50 border border-gray-200 dark:border-gray-700 px-3 py-2.5 text-body text-gray-700 dark:text-gray-200">
                                    <LockIcon weight="bold" className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                                    <span className="truncate">{user.last_name || '—'}</span>
                                </div>
                            </div>
                        </div>

                        <p className="text-caption text-gray-400">
                            {t('profile.editor.nameLocked')}
                        </p>

                        {pending && (
                            <div className="rounded-xl bg-amber-50 dark:bg-amber-900/15 border border-amber-200/70 dark:border-amber-900/30 px-3 py-3 space-y-2">
                                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                                    <HourglassMediumIcon weight="fill" className="w-4 h-4" />
                                    <p className="text-small-strong">{t('profile.editor.pending')}</p>
                                </div>
                                <p className="text-caption text-amber-700/90 dark:text-amber-300/80">
                                    {t('profile.editor.requested', { name: `${pending.requested_first_name ?? ''} ${pending.requested_last_name ?? ''}`.trim() || '—' })}
                                </p>
                                <button
                                    onClick={cancelRequest}
                                    disabled={busyReq}
                                    className="text-caption font-semibold text-amber-700 dark:text-amber-300 underline underline-offset-2 disabled:opacity-50"
                                >
                                    {t('profile.editor.cancelRequest')}
                                </button>
                            </div>
                        )}

                        {!pending && latestRequest?.status === 'rejected' && (
                            <p className="flex items-start gap-1.5 text-caption text-red-600 dark:text-red-400">
                                <XCircleIcon weight="fill" className="w-4 h-4 shrink-0 mt-0.5" />
                                {t('profile.editor.declined')}{latestRequest.review_note ? `: ${latestRequest.review_note}` : '.'}
                            </p>
                        )}
                        {!pending && latestRequest?.status === 'approved' && (
                            <p className="flex items-center gap-1.5 text-caption text-emerald-600 dark:text-emerald-400">
                                <CheckCircleIcon weight="fill" className="w-4 h-4" /> {t('profile.editor.approved')}
                            </p>
                        )}

                        {!pending &&
                            (showRequest ? (
                                <form onSubmit={submitRequest} className="space-y-3 pt-1">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.editor.newFirstName')}</label>
                                            <Input value={reqFirst} onChange={(e) => setReqFirst(e.target.value)} placeholder={t('profile.field.firstName')} />
                                        </div>
                                        <div>
                                            <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.editor.newLastName')}</label>
                                            <Input value={reqLast} onChange={(e) => setReqLast(e.target.value)} placeholder={t('profile.field.lastName')} />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-small-strong text-gray-600 dark:text-gray-300 mb-1.5 block">{t('profile.editor.note')}</label>
                                        <Textarea
                                            value={reqNote}
                                            onChange={(e) => setReqNote(e.target.value)}
                                            rows={2}
                                            placeholder={t('profile.editor.notePlaceholder')}
                                        />
                                    </div>
                                    <FormError message={reqErr} />
                                    <div className="flex gap-2">
                                        <Button type="button" variant="secondary" fullWidth onClick={closeRequest} disabled={busyReq}>
                                            {t('common.cancel')}
                                        </Button>
                                        <Button type="submit" variant="primary" fullWidth loading={busyReq} icon={PaperPlaneTiltIcon}>
                                            {busyReq ? t('profile.editor.sending') : t('profile.editor.sendRequest')}
                                        </Button>
                                    </div>
                                </form>
                            ) : (
                                <Button variant="tonal" size="lg" fullWidth icon={PaperPlaneTiltIcon} onClick={openRequest}>
                                    {t('profile.editor.requestNameChange')}
                                </Button>
                            ))}
                    </div>
                )}
            </div>
        </div>
    );
}
