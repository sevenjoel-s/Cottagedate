import React, { useState } from 'react';
import { sendEmailVerification, signInWithEmailAndPassword, signInWithPopup, signOut } from 'firebase/auth';
import { ArrowLeft, KeyRound, Loader2, Lock, ShieldAlert } from 'lucide-react';
import { auth, googleProvider } from '../../firebase';

interface AdminLoginGateProps {
  onSuccess: () => void;
  onExitPublic: () => void;
  deniedMessage?: string;
}

export const AdminLoginGate: React.FC<AdminLoginGateProps> = ({
  onSuccess,
  onExitPublic,
  deniedMessage,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(deniedMessage || '');

  const verifyAdminSession = async (): Promise<boolean> => {
    const user = auth.currentUser;
    if (!user) return false;
    const token = await user.getIdToken(true);
    const res = await fetch('/api/admin/session-check', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return false;
    }
    const data = (await res.json()) as { isAdmin?: boolean };
    return Boolean(data.isAdmin);
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.reload().catch(() => {});
      if (!cred.user.emailVerified) {
        await sendEmailVerification(cred.user).catch(() => {});
        await signOut(auth).catch(() => {});
        setErrorMsg(
          `Check your email (${cred.user.email || email.trim()}) and verify your address before signing in.`
        );
        return;
      }
      const ok = await verifyAdminSession();
      if (!ok) {
        setErrorMsg('Access denied: this account does not hold verified administrator privileges.');
        return;
      }
      onSuccess();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Invalid administrator credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await cred.user.reload().catch(() => {});
      if (!cred.user.emailVerified) {
        await signOut(auth).catch(() => {});
        setErrorMsg(
          `Check your email (${cred.user.email || ''}) and verify your address before signing in.`
        );
        return;
      }
      const ok = await verifyAdminSession();
      if (!ok) {
        setErrorMsg('Access denied: your Google account is not an authorized administrator.');
        return;
      }
      onSuccess();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1A1210] text-white flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl bg-[#261B18] border border-[#B43E46]/35 shadow-2xl p-7 sm:p-8 space-y-6">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B43E46]/25 text-[#F4A259] text-xs font-bold">
            <Lock className="w-3.5 h-3.5" /> Private Admin Gateway
          </div>
          <button
            type="button"
            onClick={onExitPublic}
            className="text-xs text-stone-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Return to Site
          </button>
        </div>

        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight">COTTAGE Administration</h1>
          <p className="text-xs text-stone-300">
            Authorized administrators only. Public registration is disabled on this endpoint. Sessions auto-lock after 15 minutes of inactivity.
          </p>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/20 border border-rose-400/40 px-4 py-3 text-xs text-rose-100 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-200 mb-1">
              Administrator Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              placeholder="admin@cottage.app"
              className="w-full px-4 py-3 rounded-xl bg-[#1A1210] border border-[#B43E46]/35 text-sm text-white placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-200 mb-1">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="w-full px-4 py-3 rounded-xl bg-[#1A1210] border border-[#B43E46]/35 text-sm text-white placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer touch-target"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            Verify & Enter Admin Control Center
          </button>
        </form>

        <div className="relative flex items-center justify-center">
          <div className="border-t border-white/15 w-full" />
          <span className="px-3 text-[11px] uppercase tracking-wider text-stone-400 bg-[#261B18]">
            or
          </span>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleLogin}
          className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/20 text-xs font-bold text-white cursor-pointer touch-target"
        >
          Sign in with Authorized Google Account
        </button>
      </div>
    </div>
  );
};
