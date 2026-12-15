import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { Profile, UserRole } from '@/types/database';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  isPreviewMode: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signInPreview: (role: UserRole) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const PREVIEW_STORAGE_KEY = 'ldts_preview_role';

function buildPreviewProfile(role: UserRole): Profile {
  const names: Record<UserRole, string> = {
    owner: 'Budi Santoso (Owner)',
    admin: 'Rina Wijaya (Dispatcher)',
    driver: 'Agus Pratama (Driver)',
  };
  return {
    id: `preview-${role}`,
    company_id: 'preview-company-001',
    full_name: names[role],
    email: `${role}@ekspedisi-nusantara.id`,
    phone: '0812-3456-7890',
    avatar_url: null,
    role,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    company: {
      id: 'preview-company-001',
      name: 'PT Ekspedisi Nusantara Jaya',
      code: 'ENJ-01',
      phone: '021-5550199',
      email: 'ops@ekspedisi-nusantara.id',
      address: 'Jakarta Selatan, Indonesia',
      timezone: 'Asia/Jakarta',
      gps_moving_interval_sec: 5,
      gps_stopped_interval_sec: 15,
      gps_retention_days: 90,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);

  const fetchProfile = async (userId: string): Promise<Profile | null> => {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('*, company:companies(*)')
      .eq('id', userId)
      .single();

    if (error || !data) {
      return null;
    }
    return data as Profile;
  };

  useEffect(() => {
    let mounted = true;

    async function init() {
      if (!isSupabaseConfigured || !supabase) {
        const savedRole = localStorage.getItem(PREVIEW_STORAGE_KEY) as UserRole | null;
        if (savedRole && ['owner', 'admin', 'driver'].includes(savedRole)) {
          setProfile(buildPreviewProfile(savedRole));
          setIsPreviewMode(true);
        }
        if (mounted) setLoading(false);
        return;
      }

      const {
        data: { session: currentSession },
      } = await supabase.auth.getSession();

      if (!mounted) return;
      setSession(currentSession);
      setUser(currentSession?.user ?? null);

      if (currentSession?.user) {
        const prof = await fetchProfile(currentSession.user.id);
        if (mounted) setProfile(prof);
      }

      if (mounted) setLoading(false);
    }

    init();

    if (!supabase) return () => { mounted = false; };

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      async (_event: AuthChangeEvent, newSession: Session | null) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        const prof = await fetchProfile(newSession.user.id);
        setProfile(prof);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (
    email: string,
    password: string
  ): Promise<{ error: string | null }> => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        error:
          'Supabase belum dikonfigurasi pada .env. Gunakan Mode Preview Development di bawah untuk meninjau UI.',
      };
    }

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return { error: error.message };
    }
    return { error: null };
  };

  const signInPreview = (role: UserRole) => {
    localStorage.setItem(PREVIEW_STORAGE_KEY, role);
    setProfile(buildPreviewProfile(role));
    setIsPreviewMode(true);
  };

  const signOut = async () => {
    if (isPreviewMode) {
      localStorage.removeItem(PREVIEW_STORAGE_KEY);
      setProfile(null);
      setIsPreviewMode(false);
      return;
    }
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        isPreviewMode,
        signIn,
        signInPreview,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
