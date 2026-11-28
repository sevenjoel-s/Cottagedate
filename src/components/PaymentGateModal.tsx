import React from 'react';
import { CreditCard, Lock, X } from 'lucide-react';
import { AppSettings, PrivateAccount } from '../types';
import { PayPalHostedCheckout } from './PayPalHostedCheckout';

interface PersistentPaymentBarProps {
  account: PrivateAccount | null;
  settings: AppSettings;
  onOpenPayModal: () => void;
}

/**
 * Non-dismissible persistent payment bar shown whenever a verified non-admin user
 * has not completed payment (`paymentStatus !== 'paid'`).
 * Never removes itself until payment is verified (`paymentStatus === 'paid'`).
 */
export const PersistentPaymentBar: React.FC<PersistentPaymentBarProps> = ({
  account,
  settings,
  onOpenPayModal,
}) => {
  if (!account || account.role === 'admin' || account.paymentStatus === 'paid') {
    return null;
  }

  const limit = settings.freeMessageLimit ?? 3;
  const reachedLimit = account.freeMessagesUsed >= limit;

  return (
    <div
      role="region"
      aria-label="Membership payment required"
      className="bg-gradient-to-r from-indigo-950 via-purple-900 to-rose-700 text-white px-4 py-2.5 border-b border-white/15"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
          <Lock className="w-4 h-4 text-amber-300 shrink-0" />
          <span>
            {account.paymentStatus === 'pending'
              ? 'Payment confirmation pending admin approval — complete or verify your PayPal membership to remove this bar.'
              : reachedLimit
              ? `You have reached your ${limit} free chat messages. Complete PayPal payment to continue chatting and remove this notice.`
              : `Account verified — complete membership payment via PayPal to unlock unlimited messaging (${Math.max(0, limit - account.freeMessagesUsed)} free messages left).`}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenPayModal}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CreditCard className="w-3.5 h-3.5" />
          Pay with PayPal
        </button>
      </div>
    </div>
  );
};

interface PaymentGateModalProps {
  isOpen: boolean;
  reason: 'verified' | 'chat_limit' | 'upgrade';
  account: PrivateAccount | null;
  displayName: string;
  settings: AppSettings;
  onClose: () => void;
}

export const PaymentGateModal: React.FC<PaymentGateModalProps> = ({
  isOpen,
  reason,
  account,
  displayName,
  settings,
  onClose,
}) => {
  if (!isOpen || !account || account.role === 'admin') return null;

  const limit = settings.freeMessageLimit ?? 3;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full p-6 shadow-2xl my-8 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal (payment bar remains active until paid)"
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1.5 mb-5 pr-8">
          <div className="text-xs font-semibold text-rose-600 uppercase tracking-wide">
            {reason === 'chat_limit'
              ? `${limit}-Message Free Trial Reached`
              : reason === 'verified'
              ? 'Registration Verified — Activate Membership'
              : 'COTTAGE Membership Checkout'}
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            {reason === 'chat_limit'
              ? 'Unlock Unlimited Messaging & Voice/Video Calls'
              : 'Complete PayPal Payment to Unlock Full Access'}
          </h2>
          <p className="text-sm text-slate-600">
            {reason === 'chat_limit'
              ? `You have sent ${account.freeMessagesUsed} of ${limit} free messages. Complete your PayPal checkout below to continue chatting. Until paid, the payment message bar stays active.`
              : 'Welcome to COTTAGE! Complete your membership payment via PayPal below to unlock unlimited global chat, translation, and calls.'}
          </p>
        </div>

        <PayPalHostedCheckout
          account={account}
          displayName={displayName}
          paypalLink={settings.paypalLink}
          hostedButtonId={settings.paypalHostedButtonId}
        />
      </div>
    </div>
  );
};
