import { Navigate, Outlet } from 'react-router-dom';
import { useAuthContext } from './AuthContext';
import { can } from '@shared/auth/permissions';
import { PageLoader } from '@shared/components/PageLoader';

export function RoleGuard() {
    const { user, isLoading, isAuthChecking } = useAuthContext();

    // 1. Wait until we actually know who the user is
    if (isLoading || isAuthChecking) {
        return <PageLoader />;
    }

    // 2. Gate on the role hierarchy (Manager+). is_admin is legacy and was
    //    inconsistent with the rank-based model used everywhere else.
    // Team-area pages (Team, Timesheets, Activity) — each page checks its own area too.
    if (!user || !can(user, 'team.view')) {
        return <Navigate to="/" replace />;
    }

    // 3. If they pass the check, render the child routes!
    return <Outlet />;
}