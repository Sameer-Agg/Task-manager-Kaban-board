'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Profile } from '@/types/database';

const SINGLE_ADMIN_PROFILE: Profile = {
  id: '00000000-0000-0000-0000-000000000000',
  full_name: 'Admin',
  email: 'admin@teamboard.local',
  role: 'admin',
  job_title: 'Administrator',
  is_active: true,
  created_at: new Date(0).toISOString(),
};

interface AuthContextValue {
  profile: Profile;
  profiles: Profile[];
  loading: boolean;
  configError: string | null;
  refreshProfiles: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<string | null>(null);

  const refreshProfiles = useCallback(async () => {
    try {
      const res = await fetch('/api/employees');
      const json = (await res.json()) as { employees?: Profile[]; error?: string };
      if (!res.ok) {
        if (json.error?.includes('Missing NEXT_PUBLIC_SUPABASE_URL')) {
          setConfigError(json.error);
        }
        return;
      }
      setConfigError(null);
      setProfiles((json.employees ?? []).filter((p) => p.is_active));
    } catch {
      // Ignore transient network errors during initial load
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void refreshProfiles();
    });
  }, [refreshProfiles]);

  return (
    <AuthContext.Provider
      value={{
        profile: SINGLE_ADMIN_PROFILE,
        profiles,
        loading,
        configError,
        refreshProfiles,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
