/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authService } from './authService';
import { type User } from '@shared/types';
import { supabase } from '@shared/api/supabaseClient';
import { removeDeviceToken } from '@features/notifications/pushService';
import { setActiveOrgId } from '@shared/api/orgScope';

/**
 * --- AUTH CONTEXT ---
 * Single source of truth for "who is logged in". It only exposes STATE — it no
 * longer navigates. Routing decisions live in the declarative route guards
 * (ProtectedRoute / PublicRoute), which removes the old races where AuthContext,
 * LoginPage and the guards all tried to redirect.
 */

interface AuthContextType {
  user: User | null; // The logged-in user, or null.
  isLoading: boolean; // True during the first profile load.
  isAuthChecking: boolean; // True until the initial session check resolves.
  /**
   * The session is fine but the profile couldn't be loaded (network, RLS, a
   * missing row). The login page says so instead of spinning forever.
   */
  profileError: boolean;
  /** Forget profileError (a new sign-in attempt starts). */
  clearProfileError: () => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>; // Re-pull the profile (e.g. after editing it).
  /** Superadmin: work inside another organization (null = back to their own). */
  switchOrg: (orgId: string | null) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const qc = useQueryClient();
  // Who the cached data belongs to. Several query keys carry no user / org id
  // (['schedule', month], ['schedule-members'], …): another account signing in
  // on the same device must not see them, even for the 30 s staleTime.
  const loadedId = useRef<string | null>(null);
  // Queries read the active org synchronously, so set it before React renders.
  const setUser = useCallback((next: User | null) => {
    const id = next?.id ?? null;
    if (id !== loadedId.current) {
      if (loadedId.current !== null) qc.clear();
      loadedId.current = id;
    }
    setActiveOrgId(next?.organization_id ?? null);
    setUserState(next);
  }, [qc]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthChecking, setIsAuthChecking] = useState(true);
  const [profileError, setProfileError] = useState(false);
  const clearProfileError = useCallback(() => setProfileError(false), []);

  useEffect(() => {
    let active = true;

    // `signOutOnFail`: a fresh sign-in whose profile can't load would leave a
    // session the app can't use — sign out so the next attempt starts clean.
    // (Not on the initial restore: an offline start keeps its session.)
    const loadProfile = async (userId: string, signOutOnFail = false) => {
      // Only a profile that is really missing signs out. A network blip or a
      // parse error (also on a SIGNED_IN echoed from another tab) keeps the session.
      let missing = false;
      try {
        const profile = await authService.getUserProfile(userId);
        if (!profile) {
          missing = true;
          throw new Error('Profile not found.');
        }
        if (active) {
          setProfileError(false);
          setUser(profile);
        }
      } catch (err) {
        console.error('Failed to load profile:', err);
        if (!active) return;
        // .single() reports "no row" as PGRST116.
        if ((err as { code?: string } | null)?.code === 'PGRST116') missing = true;
        // The tab / app came back (supabase-js re-emits SIGNED_IN) while the network
        // isn't up yet: keep the user we have — bouncing to /login lost the page.
        if (!missing && loadedId.current === userId) return;
        setUser(null);
        setProfileError(true);
        if (signOutOnFail && missing) await authService.signOut().catch(() => undefined);
        // Offline start: try again once the network is back.
        if (!missing) retryOnline(userId);
      }
    };

    let onlineRetry: (() => void) | null = null;
    const retryOnline = (userId: string) => {
      if (onlineRetry) window.removeEventListener('online', onlineRetry);
      onlineRetry = () => {
        if (onlineRetry) window.removeEventListener('online', onlineRetry);
        onlineRetry = null;
        if (active) void loadProfile(userId);
      };
      window.addEventListener('online', onlineRetry);
    };

    // 1. Initial session restore — flip isAuthChecking only AFTER the profile is
    //    loaded, so guards never see "session but no user" and bounce wrongly.
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) await loadProfile(session.user.id);
        else if (active) setUser(null);
      } finally {
        if (active) {
          setIsLoading(false);
          setIsAuthChecking(false);
        }
      }
    })();

    // 2. React to later auth changes: login, logout, token refresh, and the
    //    session the /accept-invite page establishes via verifyOtp. INITIAL_SESSION
    //    is handled by the restore above, so we skip it here to avoid a double fetch.
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (event === 'SIGNED_OUT' || !session) {
        setUser(null);
        return;
      }
      void loadProfile(session.user.id, event === 'SIGNED_IN');
    });

    return () => {
      active = false;
      if (onlineRetry) window.removeEventListener('online', onlineRetry);
      sub.subscription.unsubscribe();
    };
  }, [setUser]);

  // Sign out; the SIGNED_OUT listener clears the user and the guard redirects.
  const logout = useCallback(async () => {
    // Unregister this device's push token first (so a shared device stops
    // receiving the signed-out user's notifications). Must run while the session
    // is still valid (RLS lets a user delete only their own tokens).
    const token = localStorage.getItem('push-token');
    if (token) {
      await removeDeviceToken(token).catch(() => {});
      localStorage.removeItem('push-token');
    }
    await authService.signOut();
  }, []);

  // Re-fetch the profile and update the cached user (used after Settings edits).
  const refreshUser = useCallback(async () => {
    const { data: { session } } = await authService.getSession();
    if (!session) return;
    const profile = await authService.getUserProfile(session.user.id);
    if (profile) setUser(profile);
  }, [setUser]);

  const switchOrg = useCallback(
    async (orgId: string | null) => {
      await authService.setViewOrg(orgId);
      await refreshUser();
    },
    [refreshUser],
  );

  const value = { user, isLoading, isAuthChecking, profileError, clearProfileError, logout, refreshUser, switchOrg };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * CUSTOM HOOK: useAuthContext
 * Lets any component read the authentication state.
 */
export function useAuthContext() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuthContext must be used within an AuthProvider');
  }
  return context;
}
