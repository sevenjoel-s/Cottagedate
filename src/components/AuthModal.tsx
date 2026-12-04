import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { ArrowLeft, Loader2, MailCheck, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider, setAuthVerificationInProgress } from '../firebase';
import { AppSettings } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  pendingUser: User | null;
  needsOnboarding: boolean;
  unverifiedEmail?: string;
  settings: AppSettings;
  onClose: () => void;
  onCompleted: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  unverifiedEmail = '',
  settings,
  onClose,
  onCompleted,
}) => {
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [view, setView] = useState<'auth' | 'verify_email'>('auth');
  const [verifyReason, setVerifyReason] = useState<'signup' | 'login'>('signup');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Kept only in React memory during the active modal session for resending verification emails while blocked
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState('');
  const [pendingVerifyPassword, setPendingVerifyPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (unverifiedEmail) {
      setPendingVerifyEmail(unverifiedEmail);
      setVerifyReason('login');
      setView('verify_email');
    }
  }, [unverifiedEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!isOpen) return null;

  const activeVerifyEmail = pendingVerifyEmail || unverifiedEmail || email.trim();

  const handleClose = () => {
    setError('');
    setInfo('');
    setPassword('');
    setPendingVerifyPassword('');
    setView('auth');
    setAuthTab('signin');
    onClose();
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    if (!settings.registrationOpen) {
      setError('New registrations are currently paused by the administrator.');
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || password.length < 6) {
      setError('Please enter a valid email address and a password of at least 6 characters.');
      return;
    }

    setLoading(true);
    setAuthVerificationInProgress(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      if (fullName.trim()) {
        await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 80) }).catch(() => {});
      }
      await sendEmailVerification(cred.user);
      // Do NOT log in after sign up — keep user signed out until email is verified
      await signOut(auth);

      setPendingVerifyEmail(cleanEmail);
      setPendingVerifyPassword(password);
      setVerifyReason('signup');
      setView('verify_email');
      setCooldown(60);
      setPassword('');
    } catch (err) {
      await signOut(auth).catch(() => {});
      setError(err instanceof Error ? err.message : 'Sign-up failed. Please check your details.');
    } finally {
      setAuthVerificationInProgress(false);
      setLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setLoading(true);
    setAuthVerificationInProgress(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await cred.user.reload().catch(() => {});

      if (!cred.user.emailVerified) {
        // Block unverified login and show the same Check Your Email verification screen
        setPendingVerifyEmail(cred.user.email || cleanEmail);
        setPendingVerifyPassword(password);
        setVerifyReason('login');
        setView('verify_email');
        setPassword('');
        await signOut(auth);
        return;
      }

      setPassword('');
      setPendingVerifyPassword('');
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please verify your email and password.');
    } finally {
      setAuthVerificationInProgress(false);
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    setAuthVerificationInProgress(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await cred.user.reload().catch(() => {});
      if (!cred.user.emailVerified) {
        setPendingVerifyEmail(cred.user.email || '');
        setPendingVerifyPassword('');
        setVerifyReason('login');
        setView('verify_email');
        await signOut(auth);
        return;
      }
      onCompleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
    } finally {
      setAuthVerificationInProgress(false);
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setInfo('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Enter your email address first to receive a password reset link.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfo(`Password reset link sent to ${cleanEmail}. Check your inbox.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send password reset email.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (resending || cooldown > 0) return;
    setError('');
    setInfo('');

    if (!activeVerifyEmail || !pendingVerifyPassword) {
      setError('Click "Back to Sign In" and enter your password to send a new verification link.');
      return;
    }

    setResending(true);
    setAuthVerificationInProgress(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, activeVerifyEmail, pendingVerifyPassword);
      await cred.user.reload().catch(() => {});
      if (cred.user.emailVerified) {
        setPendingVerifyPassword('');
        setInfo('Your email is already verified! Signing you in...');
        onCompleted();
        return;
      }
      await sendEmailVerification(cred.user);
      await signOut(auth);
      setCooldown(60);
      setInfo(`A fresh verification link was sent to ${activeVerifyEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email right now.');
      await signOut(auth).catch(() => {});
    } finally {
      setAuthVerificationInProgress(false);
      setResending(false);
    }
  };

  const handleBackToSignIn = () => {
    setError('');
    setInfo('');
    if (activeVerifyEmail) setEmail(activeVerifyEmail);
    setAuthTab('signin');
    setView('auth');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1210]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-lg w-full p-6 shadow-2xl relative my-8">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close sign in"
          className="absolute top-4 right-4 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {view === 'verify_email' ? (
          <div className="text-center space-y-5 py-3">
            <div className="w-14 h-14 rounded-2xl bg-[#FBF8F5] border border-stone-200 text-[#B43E46] flex items-center justify-center mx-auto">
              <MailCheck className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-bold text-[#2A1C19]">
                Check Your Email
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                {verifyReason === 'signup'
                  ? 'We sent a verification link to your inbox. Please verify your email address before logging in.'
                  : 'Email verification is required before you can log in. Please check your email and click the verification link.'}
              </p>
            </div>

            {activeVerifyEmail && (
              <div className="rounded-xl bg-[#FBF8F5] border border-stone-200 px-4 py-2.5 text-sm font-semibold text-[#2A1C19] break-all">
                {activeVerifyEmail}
              </div>
            )}

            <p className="text-xs text-stone-500">
              Don&apos;t forget to check your spam or junk folder. Once verified, return here and sign in with your password.
            </p>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                {info}
              </div>
            )}

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={resending || cooldown > 0}
                className="w-full py-3 px-5 rounded-xl bg-[#B43E46] text-white font-semibold text-sm hover:bg-[#963138] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${resending ? 'animate-spin' : ''}`} />
                {cooldown > 0
                  ? `Resend Verification Email (${cooldown}s)`
                  : 'Resend Verification Email'}
              </button>

              <button
                type="button"
                onClick={handleBackToSignIn}
                className="w-full py-2.5 px-5 rounded-xl border border-stone-300 text-[#2A1C19] font-semibold text-sm hover:bg-stone-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Sign In
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5 py-2">
            <div className="text-center space-y-2">
              <img
                src={
                  settings.logoUrl ||
                  '/assets/aistudio/Cottage_Dating_logo-removebg-preview_d931e52e.png'
                }
                alt={settings.siteName || 'COTTAGE'}
                className="h-14 mx-auto object-contain"
              />
              <h2 className="text-2xl font-bold text-[#2A1C19]">
                Welcome to {settings.siteName || 'COTTAGE'}
              </h2>
              <p className="text-sm text-stone-600">
                Sign in or create an account to discover global matches, translate chats live, and join voice &amp; video calls.
              </p>
            </div>

            {!settings.registrationOpen && authTab === 'signup' && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                New registrations are currently paused by the administrator. Existing verified members can still sign in.
              </div>
            )}

            {/* Sign In / Sign Up Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-stone-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signin');
                  setError('');
                  setInfo('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  authTab === 'signin'
                    ? 'bg-white text-[#2A1C19] shadow-sm'
                    : 'text-stone-600 hover:text-[#2A1C19]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('signup');
                  setError('');
                  setInfo('');
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  authTab === 'signup'
                    ? 'bg-white text-[#2A1C19] shadow-sm'
                    : 'text-stone-600 hover:text-[#2A1C19]'
                }`}
              >
                Sign Up
              </button>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            {info && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
                {info}
              </div>
            )}

            {authTab === 'signin' ? (
              <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-[#2A1C19] focus:outline-none focus:ring-2 focus:ring-[#B43E46]/30 focus:border-[#B43E46]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-stone-700">Password</label>
                    <button
                      type="button"
                      onClick={handleForgotPassword}
                      className="text-xs font-semibold text-[#B43E46] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-[#2A1C19] focus:outline-none focus:ring-2 focus:ring-[#B43E46]/30 focus:border-[#B43E46]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-5 rounded-xl bg-[#B43E46] text-white font-semibold text-sm hover:bg-[#963138] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Sign In
                </button>
              </form>
            ) : (
              <form onSubmit={handleEmailSignUp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Display Name</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-[#2A1C19] focus:outline-none focus:ring-2 focus:ring-[#B43E46]/30 focus:border-[#B43E46]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-[#2A1C19] focus:outline-none focus:ring-2 focus:ring-[#B43E46]/30 focus:border-[#B43E46]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Password (minimum 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-[#2A1C19] focus:outline-none focus:ring-2 focus:ring-[#B43E46]/30 focus:border-[#B43E46]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-5 rounded-xl bg-[#B43E46] text-white font-semibold text-sm hover:bg-[#963138] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Create Account
                </button>
              </form>
            )}

            <div className="relative flex items-center justify-center">
              <div className="border-t border-stone-200 w-full" />
              <span className="px-3 text-[11px] uppercase tracking-wider text-stone-400 bg-white">
                or
              </span>
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full py-2.5 px-5 rounded-xl border border-stone-300 bg-[#FBF8F5] text-[#2A1C19] font-semibold text-sm hover:bg-stone-100 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-[#B43E46]" />
              )}
              Continue with Google
            </button>

            <p className="text-xs text-stone-500 text-center">
              {Math.max(18, Number(settings.minimumAge || 18))}+ international community · Verified identity &amp; privacy protection
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
