import React, { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { CheckCircle2, Loader2, Mail, RefreshCw, XCircle } from 'lucide-react';
import { auth } from '../firebase';

interface VerifyEmailPageProps {
  onGoHome: () => void;
}

export const VerifyEmailConfirmPage: React.FC<VerifyEmailPageProps> = ({ onGoHome }) => {
  const [status, setStatus] = useState<'loading' | 'verified' | 'error'>('loading');
  const [message, setMessage] = useState('Confirming your secure verification link...');
  const [verifiedEmail, setVerifiedEmail] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token in URL.');
      return;
    }
    fetch(`/api/email/verification/confirm?token=${encodeURIComponent(token)}`)
      .then(async (r) => {
        const d = (await r.json()) as { ok?: boolean; message?: string; email?: string };
        if (r.ok && d.ok) {
          setStatus('verified');
          setVerifiedEmail(d.email || '');
          setMessage(d.message || 'Your email address has been verified!');
          if (auth.currentUser) {
            await auth.currentUser.reload().catch(() => {});
          }
        } else {
          setStatus('error');
          setMessage(d.message || 'Verification link is expired or already used.');
        }
      })
      .catch(() => {
        setStatus('error');
        setMessage('Network error verifying email token.');
      });
  }, []);

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="rounded-3xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-8 text-center space-y-4 shadow-sm">
        {status === 'loading' && (
          <Loader2 className="w-10 h-10 text-[#B43E46] animate-spin mx-auto" />
        )}
        {status === 'verified' && (
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
        )}
        {status === 'error' && <XCircle className="w-12 h-12 text-rose-500 mx-auto" />}

        <h1 className="text-xl font-extrabold text-[#2A1C19] dark:text-white">
          {status === 'loading'
            ? 'Verifying Email...'
            : status === 'verified'
            ? 'Email Verified'
            : 'Verification Notice'}
        </h1>
        <p className="text-sm text-stone-600 dark:text-stone-300">{message}</p>
        {verifiedEmail && (
          <div className="text-xs font-mono text-stone-500">{verifiedEmail}</div>
        )}
        <button
          type="button"
          onClick={onGoHome}
          className="w-full py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] cursor-pointer"
        >
          Continue to COTTAGE
        </button>
      </div>
    </div>
  );
};

interface EmailVerifyBannerProps {
  userEmail: string;
  displayName?: string;
}

export const EmailVerifyBanner: React.FC<EmailVerifyBannerProps> = ({
  userEmail,
  displayName,
}) => {
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [cooldown]);

  const handleResend = async () => {
    if (!auth.currentUser || sending || cooldown > 0) return;
    setSending(true);
    setStatusMsg('');
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/email/verification/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ displayName }),
      });
      const json = (await res.json()) as {
        sent?: boolean;
        error?: string;
        retryAfterSeconds?: number;
        useFirebaseAuthFallback?: boolean;
      };
      if (res.ok && json.sent) {
        setStatusMsg(`Verification link sent to ${userEmail}. Check your inbox & spam folder.`);
        setCooldown(60);
      } else if (json.useFirebaseAuthFallback) {
        await sendEmailVerification(auth.currentUser);
        setStatusMsg(`Firebase verification email sent to ${userEmail}.`);
        setCooldown(60);
      } else {
        setStatusMsg(json.error || 'Could not send verification email yet.');
        if (json.retryAfterSeconds) setCooldown(json.retryAfterSeconds);
      }
    } catch {
      try {
        if (auth.currentUser) {
          await sendEmailVerification(auth.currentUser);
          setStatusMsg(`Verification link dispatched to ${userEmail}.`);
          setCooldown(60);
        }
      } catch {
        setStatusMsg('Could not send verification email right now.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs text-amber-950">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Mail className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Please verify <strong>{userEmail}</strong> to unlock messaging, calls, and ad bookings.
            {statusMsg && <span className="ml-2 font-semibold text-emerald-800">{statusMsg}</span>}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={sending || cooldown > 0}
            onClick={handleResend}
            className="px-3 py-1 rounded-lg bg-amber-900 text-white font-semibold hover:bg-amber-800 disabled:opacity-50 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${sending ? 'animate-spin' : ''}`} />
            {cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend Link'}
          </button>
          <button
            type="button"
            onClick={() => auth.currentUser?.reload().then(() => window.location.reload())}
            className="px-3 py-1 rounded-lg border border-amber-400 font-semibold hover:bg-amber-100 cursor-pointer"
          >
            I Confirmed
          </button>
        </div>
      </div>
    </div>
  );
};
