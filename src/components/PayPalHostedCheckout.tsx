import React, { useEffect, useRef, useState } from 'react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, ExternalLink, ShieldCheck, Loader2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { PrivateAccount } from '../types';

declare global {
  interface Window {
    paypal?: {
      HostedButtons?: (opts: { hostedButtonId: string }) => {
        render: (selector: string) => Promise<void> | void;
      };
    };
  }
}

interface PayPalHostedCheckoutProps {
  account: PrivateAccount | null;
  displayName: string;
  paypalLink?: string;
  hostedButtonId?: string;
  selectedPlan?: 'gold' | 'platinum' | 'vip';
  onSubmitted?: () => void;
}

const PLAN_PRICES: Record<'gold' | 'platinum' | 'vip', number> = {
  gold: 19.99,
  platinum: 39.99,
  vip: 79.99,
};

export const PayPalHostedCheckout: React.FC<PayPalHostedCheckoutProps> = ({
  account,
  displayName,
  paypalLink = 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU',
  hostedButtonId = 'E5UA4KSL9FVFU',
  selectedPlan = 'gold',
  onSubmitted,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState<'gold' | 'platinum' | 'vip'>(selectedPlan);
  const [txId, setTxId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    setPlan(selectedPlan);
  }, [selectedPlan]);

  useEffect(() => {
    const containerId = `paypal-container-${hostedButtonId}`;
    const renderButtons = () => {
      if (window.paypal?.HostedButtons && containerRef.current) {
        containerRef.current.innerHTML = '';
        try {
          const instance = window.paypal.HostedButtons({ hostedButtonId });
          void Promise.resolve(instance.render(`#${containerId}`)).catch(() => {
            // Hosted button fallback stays visible below
          });
          setSdkReady(true);
        } catch {
          // Ignore SDK render error when blocked
        }
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-cottage-paypal="hosted"]'
    );
    if (existingScript) {
      if (window.paypal?.HostedButtons) {
        renderButtons();
      } else {
        existingScript.addEventListener('load', renderButtons);
      }
      return;
    }

    const script = document.createElement('script');
    script.src =
      'https://www.paypal.com/sdk/js?client-id=BAA2uG10j-2BaS_3xjXz8_rLua7auC0gdmfkpyUdSTgoOIbD5wUKZksPULdUqEpxz_GulunAj37U8wmxdU&components=hosted-buttons&disable-funding=venmo&currency=USD';
    script.async = true;
    script.dataset.cottagePaypal = 'hosted';
    script.onload = renderButtons;
    document.body.appendChild(script);
  }, [hostedButtonId]);

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const cleanTx = txId.trim();
    if (cleanTx.length < 4) {
      setErrorMsg('Please enter your PayPal Transaction ID or receipt reference (at least 4 characters).');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const submissionRef = doc(collection(db, 'payment_submissions'));
      await setDoc(submissionRef, {
        id: submissionRef.id,
        uid: account.uid,
        userEmail: account.email,
        userName: displayName || account.email.split('@')[0],
        plan,
        amountUsd: PLAN_PRICES[plan],
        paypalTransactionId: cleanTx,
        notes: notes.trim().slice(0, 500),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (account.paymentStatus === 'unpaid') {
        await updateDoc(doc(db, 'accounts', account.uid), {
          paymentStatus: 'pending',
          updatedAt: serverTimestamp(),
        });
      }

      setSubmittedOk(true);
      setTxId('');
      setNotes('');
      onSubmitted?.();
    } catch (err) {
      setErrorMsg('Could not submit payment verification. Please try again.');
      handleFirestoreError(err, OperationType.WRITE, 'payment_submissions');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Plan selector */}
      <div className="grid grid-cols-3 gap-2">
        {(['gold', 'platinum', 'vip'] as const).map((tier) => (
          <button
            key={tier}
            type="button"
            onClick={() => setPlan(tier)}
            className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
              plan === tier
                ? 'border-indigo-700 bg-indigo-50 text-indigo-950'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            <div className="text-xs font-semibold uppercase tracking-wide">{tier}</div>
            <div className="text-base font-bold tabular-nums mt-0.5">${PLAN_PRICES[tier]}</div>
          </button>
        ))}
      </div>

      {/* Hosted PayPal Stacked Buttons */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-900">PayPal Hosted Checkout</span>
          <a
            href={paypalLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 whitespace-nowrap"
          >
            Direct PayPal Link
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Stacked Hosted Buttons container */}
        <div
          id={`paypal-container-${hostedButtonId}`}
          ref={containerRef}
          className="min-h-[44px]"
        />
        {!sdkReady && (
          <p className="text-xs text-slate-500">
            Loading PayPal checkout buttons, or use the official Buy Now button below.
          </p>
        )}

        {/* Single Yellow Buy Now PayPal Form */}
        <div className="pt-2 border-t border-slate-200 flex flex-col items-center">
          <style>{`.pp-${hostedButtonId}{text-align:center;border:none;border-radius:0.25rem;min-width:11.625rem;padding:0 2rem;height:2.625rem;font-weight:bold;background-color:#FFD140;color:#000000;font-family:"Helvetica Neue",Arial,sans-serif;font-size:1rem;line-height:1.25rem;cursor:pointer;}`}</style>
          <form
            action={paypalLink}
            method="post"
            target="_blank"
            style={{
              display: 'inline-grid',
              justifyItems: 'center',
              alignContent: 'start',
              gap: '0.5rem',
            }}
          >
            <input className={`pp-${hostedButtonId}`} type="submit" value="Buy Now" />
            <img
              src="https://www.paypalobjects.com/images/Debit_Credit.svg"
              alt="Debit or Credit Card"
              referrerPolicy="no-referrer"
            />
            <section style={{ fontSize: '0.75rem', color: '#475569' }}>
              Powered by{' '}
              <img
                src="https://www.paypalobjects.com/paypal-ui/logos/svg/paypal-wordmark-color.svg"
                alt="PayPal"
                referrerPolicy="no-referrer"
                style={{ height: '0.875rem', verticalAlign: 'middle', display: 'inline' }}
              />
            </section>
          </form>
        </div>
      </div>

      {/* Transaction confirmation form */}
      <form onSubmit={handleConfirmPayment} className="space-y-3 border-t border-slate-200 pt-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Confirm Your PayPal Payment</span>
        </div>
        <p className="text-xs text-slate-600">
          After completing payment on PayPal, enter your Transaction ID below so Admin can activate your membership and remove the payment bar.
        </p>

        {submittedOk || account?.paymentStatus === 'pending' ? (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Verification submitted!</strong> Your payment confirmation is in the Admin review queue. The payment bar remains visible until approved.
            </div>
          </div>
        ) : null}

        {errorMsg && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={txId}
            onChange={(e) => setTxId(e.target.value)}
            placeholder="PayPal Transaction ID (e.g., 8XY12345...)"
            required
            maxLength={120}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional note / PayPal email"
            maxLength={200}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />
        </div>

        <button
          type="submit"
          disabled={submitting || !account}
          className="w-full py-2.5 px-4 rounded-xl bg-indigo-900 text-white text-sm font-semibold hover:bg-indigo-800 disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          Submit Payment Confirmation
        </button>
      </form>
    </div>
  );
};
