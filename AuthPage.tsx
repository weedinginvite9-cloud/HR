import React, { useState } from 'react';
import { Building2, Globe, Lock, Mail, User } from 'lucide-react';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';

export function AuthPage() {
  const { t, locale, setLocale, refreshProfile } = useAuth();
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyCode, setCompanyCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [joinByInvitation, setJoinByInvitation] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      if (isRegister) {
        if (password.length < 8) {
          throw new Error(locale === 'ar' ? 'يجب أن تكون كلمة المرور 8 أحرف على الأقل' : 'Password must be at least 8 characters');
        }

        const { data: authData, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signUpErr) throw signUpErr;
        if (!authData.user) throw new Error(locale === 'ar' ? 'تعذر إنشاء الحساب.' : 'Could not create account.');

        if (joinByInvitation) {
          if (authData.session) {
            const { data: claimed, error: claimError } = await supabase.rpc('claim_my_invitation');
            if (claimError) throw claimError;
            if (claimed !== true) {
              throw new Error(locale === 'ar'
                ? 'لم نعثر على دعوة معلّقة لهذا البريد. تأكد من استخدام نفس البريد الذي سجّله مسؤول الموارد البشرية.'
                : 'No pending invitation was found for this email. Use the exact email entered by HR.');
            }
          } else {
            setNotice(locale === 'ar'
              ? 'تم إنشاء طلب الحساب. افتح رسالة تأكيد البريد أولاً، ثم ارجع وسجّل الدخول بنفس البريد وكلمة المرور؛ سيتم ربطك بالشركة تلقائياً.'
              : 'Account request created. Confirm your email first, then return and sign in with the same email and password. Your company invitation will be linked automatically.');
          }
        } else {
          if (!authData.session) {
            setNotice(locale === 'ar'
              ? 'تم إرسال رسالة تأكيد إلى بريدك. أكّد البريد ثم سجّل الدخول، وبعدها أعد إنشاء حساب الشركة.'
              : 'A confirmation email was sent. Confirm your email and sign in, then restart company setup.');
            return;
          }

          const { data: compData, error: compErr } = await supabase
            .from('companies')
            .insert({ name: companyName.trim(), code: companyCode.trim().toUpperCase() })
            .select()
            .single();
          if (compErr) throw compErr;

          const { error: profErr } = await supabase.from('profiles').insert({
            id: authData.user.id,
            company_id: compData.id,
            role: 'hr',
            full_name: fullName.trim(),
            email: email.trim().toLowerCase(),
            locale,
          });
          if (profErr) throw profErr;
          await refreshProfile();
        }
      } else {
        const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (signInErr) throw signInErr;

        const { data: profileRow, error: profileError } = await supabase
          .from('profiles').select('id').eq('id', signInData.user.id).maybeSingle();
        if (profileError) throw profileError;
        if (!profileRow) {
          const { data: claimed, error: claimError } = await supabase.rpc('claim_my_invitation');
          if (claimError) throw claimError;
          if (claimed !== true) {
            throw new Error(locale === 'ar'
              ? 'تم تسجيل الدخول لكن لا يوجد ملف موظف أو دعوة صالحة لهذا البريد. تواصل مع مسؤول الموارد البشرية ليتأكد من بريدك.'
              : 'Signed in, but no employee profile or valid invitation is linked to this email. Ask HR to verify your email.');
          }
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication error';
      if (message.includes('Invalid login credentials')) {
        setError(locale === 'ar' ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : 'Email or password is incorrect.');
      } else if (message.includes('Email not confirmed')) {
        setError(locale === 'ar' ? 'أكد بريدك الإلكتروني من الرسالة التي وصلتك ثم حاول تسجيل الدخول.' : 'Confirm your email from the message we sent, then sign in again.');
      } else {
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200 p-6 sm:p-8">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2 text-indigo-700 font-bold text-xl">
            <Building2 className="w-6 h-6" />
            <span>{t.appTitle}</span>
          </div>
          <button
            type="button"
            onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <Globe className="w-4 h-4" />
            {locale === 'ar' ? 'EN' : 'عربي'}
          </button>
        </div>

        <h1 className="text-lg font-bold text-slate-800 mb-4">
          {isRegister ? t.auth.register : t.auth.login}
        </h1>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-sm" role="status">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {isRegister && (
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button type="button" onClick={() => { setJoinByInvitation(false); setNotice(null); setError(null); }}
                className={!joinByInvitation ? 'rounded-lg px-2 py-2 text-xs font-semibold bg-white text-indigo-700 shadow-sm' : 'rounded-lg px-2 py-2 text-xs font-semibold text-slate-600'}>
                {locale === 'ar' ? 'إنشاء شركة جديدة' : 'Create a company'}
              </button>
              <button type="button" onClick={() => { setJoinByInvitation(true); setNotice(null); setError(null); }}
                className={joinByInvitation ? 'rounded-lg px-2 py-2 text-xs font-semibold bg-white text-indigo-700 shadow-sm' : 'rounded-lg px-2 py-2 text-xs font-semibold text-slate-600'}>
                {locale === 'ar' ? 'الانضمام بدعوة' : 'Join by invitation'}
              </button>
            </div>
          )}

          {isRegister && !joinByInvitation && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  {t.auth.fullName}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute top-3 start-3" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full ps-9 pe-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t.auth.companyName}
                  </label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    {t.auth.companyCode}
                  </label>
                  <input
                    type="text"
                    required
                    value={companyCode}
                    onChange={(e) => setCompanyCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm uppercase"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t.auth.email}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute top-3 start-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full ps-9 pe-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {t.auth.password}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute top-3 start-3" />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full ps-9 pe-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {submitting ? t.common.loading : isRegister ? t.auth.register : t.auth.login}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setNotice(null);
            setJoinByInvitation(false);
            setIsRegister((prev) => !prev);
          }}
          className="mt-4 w-full text-center text-sm text-indigo-600 hover:underline"
        >
          {isRegister ? t.auth.switchLogin : t.auth.switchRegister}
        </button>
      </div>
    </div>
  );
}
