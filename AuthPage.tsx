import React, { useEffect, useState } from 'react';
import { Building2, Globe, Lock, Mail, User } from 'lucide-react';
import { supabase } from './supabase';
import { useAuth } from './AuthContext';

interface AuthPageProps {
  initialPasswordRecovery?: boolean;
  onPasswordRecoveryComplete?: () => void;
}

export function AuthPage({
  initialPasswordRecovery = false,
  onPasswordRecoveryComplete,
}: AuthPageProps) {
  const { t, locale, setLocale } = useAuth();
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
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(initialPasswordRecovery);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);

  useEffect(() => {
    if (initialPasswordRecovery) {
      setIsPasswordRecovery(true);
      setIsRegister(false);
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setIsRegister(false);
        setError(null);
        setNotice(locale === 'ar' ? 'اكتب كلمة المرور الجديدة وأكدها.' : 'Enter and confirm your new password.');
      }
    });
    return () => subscription.unsubscribe();
  }, [locale, initialPasswordRecovery]);

  const sendPasswordReset = async () => {
    if (!email.trim()) {
      setError(locale === 'ar' ? 'اكتب بريدك الإلكتروني أولاً.' : 'Enter your email address first.');
      return;
    }
    setError(null);
    setNotice(null);
    setResetBusy(true);
    try {
      const redirectTo = window.location.origin + import.meta.env.BASE_URL;
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
        { redirectTo }
      );
      if (resetError) throw resetError;
      setNotice(locale === 'ar'
        ? 'لو البريد مسجل، هتوصلك رسالة لإعادة تعيين كلمة المرور. افتحها من نفس الجهاز أو المتصفح.'
        : 'If this email is registered, a password reset message will be sent. Open it in the same browser or device.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Password reset failed');
    } finally {
      setResetBusy(false);
    }
  };

  const resendConfirmation = async () => {
    if (!email.trim()) {
      setError(locale === 'ar' ? 'اكتب البريد الإلكتروني أولاً.' : 'Enter your email address first.');
      return;
    }
    setError(null);
    setNotice(null);
    setResendBusy(true);
    try {
      const emailRedirectTo = window.location.origin + import.meta.env.BASE_URL;
      const { error: resendError } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo },
      });
      if (resendError) throw resendError;
      setCanResendConfirmation(false);
      setNotice(locale === 'ar'
        ? 'تم إرسال رسالة تأكيد جديدة. افتح أحدث رسالة واضغط الرابط مرة واحدة.'
        : 'A new confirmation email was sent. Open the newest message and use its link once.');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not resend confirmation email');
    } finally {
      setResendBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (isPasswordRecovery) {
        if (password.length < 8) throw new Error(locale === 'ar' ? 'كلمة المرور الجديدة يجب أن تكون 8 أحرف على الأقل.' : 'The new password must be at least 8 characters.');
        if (password !== confirmPassword) throw new Error(locale === 'ar' ? 'تأكيد كلمة المرور غير مطابق.' : 'Password confirmation does not match.');
        const { error: updateError } = await supabase.auth.updateUser({ password });
        if (updateError) throw updateError;
        setIsPasswordRecovery(false);
        onPasswordRecoveryComplete?.();
        setConfirmPassword('');
        setPassword('');
        setNotice(locale === 'ar' ? 'تم تغيير كلمة المرور بنجاح. تقدر تستخدمها في تسجيل الدخول.' : 'Password updated successfully. You can now sign in with it.');
      } else if (isRegister) {
        if (password.length < 8) throw new Error(locale === 'ar' ? 'يجب أن تكون كلمة المرور 8 أحرف على الأقل' : 'Password must be at least 8 characters');
        const emailRedirectTo = window.location.origin + import.meta.env.BASE_URL;
        const options = {
          emailRedirectTo,
          ...(joinByInvitation ? {} : {
            data: {
              signup_mode: 'company',
              company_name: companyName.trim(),
              company_code: companyCode.trim().toUpperCase(),
              full_name: fullName.trim(),
              locale,
            },
          }),
        };
        const { data: authData, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(), password, options,
        });
        if (signUpErr) throw signUpErr;
        if (!authData.user) throw new Error(locale === 'ar' ? 'تعذر إنشاء الحساب.' : 'Could not create account.');
        if (authData.session && !joinByInvitation) {
          const { data: companyReady, error: companyError } = await supabase.rpc('claim_company_onboarding');
          if (companyError) throw companyError;
          if (companyReady !== true) throw new Error(locale === 'ar' ? 'تعذر تجهيز حساب الشركة.' : 'Could not complete company setup.');
        }
        if (!authData.session) {
          setNotice(joinByInvitation
            ? (locale === 'ar' ? 'تم إنشاء طلب الحساب. افتح رسالة تأكيد البريد أولاً، ثم ارجع وسجّل الدخول بنفس البريد وكلمة المرور؛ سيتم ربطك بالشركة تلقائياً.' : 'Account request created. Confirm your email, then sign in with the same email and password. Your invitation will be linked automatically.')
            : (locale === 'ar' ? 'تم إرسال رسالة تأكيد إلى بريدك. أكّد البريد ثم سجّل الدخول؛ سيتم إنشاء حساب الشركة تلقائياً.' : 'A confirmation email was sent. Confirm your email and sign in; your company account will be created automatically.'));
        } else {
          setNotice(joinByInvitation
            ? (locale === 'ar' ? 'تم إنشاء الحساب. جارٍ ربط دعوة الشركة...' : 'Account created. Linking your company invitation...')
            : (locale === 'ar' ? 'تم إنشاء الحساب. جارٍ تجهيز شركتك...' : 'Account created. Setting up your company...'));
        }
      } else {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(), password,
        });
        if (signInErr) throw signInErr;
        const { error: onboardingError } = await supabase.rpc('claim_company_onboarding');
        if (onboardingError) throw onboardingError;
        setNotice(locale === 'ar'
          ? 'تم تسجيل الدخول. جارٍ تجهيز صلاحيات حسابك...' 
          : 'Signed in. Preparing your account access...');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication error';
      if (message.includes('Invalid login credentials')) {
        setError(locale === 'ar' ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : 'Email or password is incorrect.');
      } else if (message.includes('Email not confirmed') || message.includes('email_not_confirmed')) {
        setCanResendConfirmation(true);
        setError(locale === 'ar' ? 'البريد لم يتم تأكيده بعد. افتح رسالة التأكيد أو أعد إرسال رسالة جديدة.' : 'Your email is not confirmed yet. Open the confirmation email or send a new one.');
      } else if (message.includes('COMPANY_CODE_ALREADY_EXISTS')) {
        setError(locale === 'ar' ? 'كود الشركة مستخدم بالفعل. اختر كوداً آخر.' : 'That company code is already in use. Choose another.');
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
          {isPasswordRecovery ? (locale === 'ar' ? 'تعيين كلمة مرور جديدة' : 'Set a new password') : isRegister ? t.auth.register : t.auth.login}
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
                onChange={(e) => { setEmail(e.target.value); setCanResendConfirmation(false); }}
                className="w-full ps-9 pe-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {isPasswordRecovery ? (locale === 'ar' ? 'كلمة المرور الجديدة' : 'New password') : t.auth.password}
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
              {isPasswordRecovery && (
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={locale === 'ar' ? 'تأكيد كلمة المرور الجديدة' : 'Confirm new password'}
                  className="mt-2 w-full px-3 py-2 rounded-lg border border-slate-300 focus:ring-2 focus:ring-indigo-500 focus:outline-none text-sm"
                />
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition disabled:opacity-50"
          >
            {submitting ? t.common.loading : isPasswordRecovery ? (locale === 'ar' ? 'حفظ كلمة المرور' : 'Save password') : isRegister ? t.auth.register : t.auth.login}
          </button>
        </form>

        {canResendConfirmation && !isRegister && !isPasswordRecovery && (
          <button
            type="button"
            onClick={resendConfirmation}
            disabled={resendBusy}
            className="mt-3 w-full text-center text-sm text-indigo-600 hover:underline disabled:opacity-50"
          >
            {resendBusy
              ? (locale === 'ar' ? 'جارٍ إعادة إرسال رسالة التأكيد...' : 'Resending confirmation email...')
              : (locale === 'ar' ? 'إعادة إرسال رسالة تأكيد البريد' : 'Resend confirmation email')}
          </button>
        )}

        {!isRegister && !isPasswordRecovery && (
          <button
            type="button"
            onClick={sendPasswordReset}
            disabled={resetBusy}
            className="mt-3 w-full text-center text-sm text-indigo-600 hover:underline disabled:opacity-50"
          >
            {resetBusy ? (locale === 'ar' ? 'جارٍ إرسال الرابط...' : 'Sending reset link...') : (locale === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?')}
          </button>
        )}
        {isPasswordRecovery && (
          <button type="button" onClick={() => { setIsPasswordRecovery(false); setConfirmPassword(''); setPassword(''); setError(null); setNotice(null); }}
            className="mt-3 w-full text-center text-sm text-indigo-600 hover:underline">
            {locale === 'ar' ? 'العودة لتسجيل الدخول' : 'Back to login'}
          </button>
        )}
        {!isPasswordRecovery && (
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
        )}
      </div>
    </div>
  );
}
