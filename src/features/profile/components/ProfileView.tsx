import { useState, type ReactNode } from 'react';
import { canManageMember, roleLabel } from '@shared/auth/permissions';
import { RoleBadge } from '@shared/components/RoleBadge';
import {
  AtIcon,
  BuildingsIcon,
  EnvelopeSimpleIcon,
  IdentificationBadgeIcon,
  UserIcon,
} from '@phosphor-icons/react';
import type { Profile } from '@shared/types';
import { getFullInitials, getFullName } from '@shared/utils/getInitials';
import { useTranslation } from '@shared/preferences/PreferencesContext';
import { ShiftStatusBadge } from './ShiftStatusBadge';
import { visibleEmail } from '@shared/utils/demoEmail';
import { AvatarEditor, AvatarPicker, AvatarRemoveButton } from '@shared/avatars/AvatarEditor';
import { useAuthContext } from '@features/auth/AuthContext';

const cardClass =
  'glass rounded-2xl';

interface ProfileFieldProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function ProfileField({ icon, label, value }: ProfileFieldProps) {
  return (
    <div className="flex items-center gap-3 p-4 border-b border-gray-50 dark:border-white/5 last:border-b-0">
      <div className="w-9 h-9 rounded-xl bg-gray-50 dark:bg-gray-900/50 flex items-center justify-center text-gray-500 dark:text-gray-400 shrink-0">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-micro text-gray-400">{label}</p>
        <p className="text-body-strong text-gray-900 dark:text-white break-words [overflow-wrap:anywhere]">{value}</p>
      </div>
    </div>
  );
}

export function ProfileView({
  profile,
  organizationName,
  showOrganization = false,
  showHeader = true,
}: {
  profile: Profile;
  organizationName?: string | null;
  showOrganization?: boolean;
  /** Identity card (avatar + name + role). Hidden when a host already shows it (e.g. a modal title). */
  showHeader?: boolean;
}) {
  const t = useTranslation();
  const { user } = useAuthContext();
  const isSelf = !!user && user.id === profile.id;
  const [picking, setPicking] = useState(false);
  return (
    <div className="space-y-4">
      <ShiftStatusBadge userId={profile.id} />

      {showHeader && (
        <div className={`${cardClass} p-4`}>
          <div className="flex items-center gap-4">
            <AvatarEditor
              userId={profile.id}
              initials={getFullInitials(profile.first_name, profile.last_name)}
              isSelf={isSelf}
              open={picking}
              onToggle={() => setPicking((v) => !v)}
            />
            <div className="min-w-0">
              <h2 className="text-title text-gray-900 dark:text-white break-words">{getFullName(profile)}</h2>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <RoleBadge profile={profile} />
                <span className="text-caption text-gray-400 normal-case">@{profile.username}</span>
              </div>
              {(isSelf || (!!user && canManageMember(user, profile))) && (
                <AvatarRemoveButton userId={profile.id} isSelf={isSelf} />
              )}
            </div>
          </div>
          {isSelf && picking && (
            <div className="mt-4 border-t border-gray-100 pt-3 dark:border-white/10">
              <AvatarPicker userId={profile.id} />
            </div>
          )}
        </div>
      )}

      <div className={`${cardClass} overflow-hidden`}>
        <ProfileField
          icon={<UserIcon weight="bold" className="w-4 h-4" />}
          label={t('profile.field.firstName')}
          value={profile.first_name?.trim() || '—'}
        />
        <ProfileField
          icon={<UserIcon weight="bold" className="w-4 h-4" />}
          label={t('profile.field.lastName')}
          value={profile.last_name?.trim() || '—'}
        />
        <ProfileField
          icon={<EnvelopeSimpleIcon weight="bold" className="w-4 h-4" />}
          label={t('profile.field.email')}
          value={visibleEmail(profile.email) ?? '—'}
        />
        <ProfileField
          icon={<AtIcon weight="bold" className="w-4 h-4" />}
          label={t('profile.field.username')}
          value={`@${profile.username}`}
        />
        <ProfileField
          icon={<IdentificationBadgeIcon weight="bold" className="w-4 h-4" />}
          label={t('profile.field.role')}
          value={roleLabel(profile)}
        />
        {showOrganization && organizationName && (
          <ProfileField
            icon={<BuildingsIcon weight="bold" className="w-4 h-4" />}
            label={t('profile.field.organization')}
            value={organizationName}
          />
        )}
      </div>
    </div>
  );
}
