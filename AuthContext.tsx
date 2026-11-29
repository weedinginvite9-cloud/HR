import React, { createContext, useContext, useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Company, Employee, Profile } from './database';
import { Locale, translations } from './translations';

interface AuthContextValue {
  session: Session | null;
  profile: Profile | null;
  company: Company | null;
  employee: Employee | null;
  locale: Locale;
  t: (typeof translations)[Locale];
  loading: boolean;
  setLocale: (locale: Locale) => void;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [locale, setLocaleState] = useState<Locale>('ar');
  const [loading, setLoading] = useState(true);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    document.documentElement.lang = next;
    document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  };

  const loadUserContext = async (userId: string) => {
    // Complete owner onboarding or claim an employee invitation after email confirmation.
    const { error: onboardingError } = await supabase.rpc('claim_company_onboarding');
    if (onboardingError) console.error('Company onboarding could not be completed:', onboardingError.message);
    const { error: invitationError } = await supabase.rpc('claim_my_invitation');
    if (invitationError) console.error('Employee invitation could not be claimed:', invitationError.message);

    const { data: prof } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (prof) {
      setProfile(prof as Profile);
      setLocale((prof.locale as Locale) || 'ar');

      const [{ data: comp }, { data: emp }] = await Promise.all([
        supabase.from('companies').select('*').eq('id', prof.company_id).maybeSingle(),
        supabase.from('employees').select('*').eq('profile_id', userId).maybeSingle(),
      ]);

      setCompany((comp as Company) || null);
      setEmployee((emp as Employee) || null);
    } else {
      setProfile(null);
      setCompany(null);
      setEmployee(null);
    }
  };

  const refreshProfile = async () => {
    if (session?.user?.id) {
      await loadUserContext(session.user.id);
    }
  };

  useEffect(() => {
    setLocale('ar');
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      if (currentSession?.user?.id) {
        loadUserContext(currentSession.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user?.id) {
        const nextUserId = nextSession.user.id;
        setLoading(true);
        // Defer Supabase requests until the auth event callback releases its internal lock.
        window.setTimeout(() => {
          void loadUserContext(nextUserId).finally(() => setLoading(false));
        }, 0);
      } else {
        setProfile(null);
        setCompany(null);
        setEmployee(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        company,
        employee,
        locale,
        t: translations[locale],
        loading,
        setLocale,
        refreshProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
