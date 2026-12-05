import React from 'react';
import { CreditCard, Lock, X } from 'lucide-react';
import { AppSettings, CurrencyCode, PaymentGatewayConfig, PricingPlan, PrivateAccount } from '../types';
import { PayPalHostedCheckout } from './PayPalHostedCheckout';

interface PersistentPaymentBarProps {
  account: PrivateAccount | null;
  settings: AppSettings;
  onOpenPayModal: () => void;
}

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
      aria-label="Free Plan membership status"
      className="bg-gradient-to-r from-[#2A1C19] via-[#B43E46] to-[#E86F52] text-white px-4 py-2.5 border-b border-white/15"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium">
          <Lock className="w-4 h-4 text-[#F4A259] shrink-0" />
          <span>
            {account.paymentStatus === 'pending'
              ? 'Payment confirmation pending verification — complete or verify your membership to unlock unlimited access.'
              : reachedLimit
              ? `Free Plan limit reached (${limit} free chat messages used). Upgrade to Gold, Premium, or Platinum to continue chatting.`
              : `You are on the Free Plan — ${Math.max(
                  0,
                  limit - account.freeMessagesUsed
                )} of ${limit} free messages remaining. Upgrade anytime for unlimited chat & calls.`}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenPayModal}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#F4A259] text-[#2A1C19] text-xs font-bold hover:bg-[#e59347] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CreditCard className="w-3.5 h-3.5" />
          Upgrade Plan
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
  plans: PricingPlan[];
  gateways: PaymentGatewayConfig[];
  initialPlanId?: string;
  initialCurrency?: CurrencyCode;
  onClose: () => void;
}

export const PaymentGateModal: React.FC<PaymentGateModalProps> = ({
  isOpen,
  reason,
  account,
  displayName,
  settings,
  plans,
  gateways,
  initialPlanId,
  initialCurrency,
  onClose,
}) => {
  if (!isOpen || !account || account.role === 'admin') return null;

  const limit = settings.freeMessageLimit ?? 3;
  const remainingFree = Math.max(0, limit - account.freeMessagesUsed);

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1210]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-xl w-full p-6 shadow-2xl my-8 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-4 right-4 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="space-y-1.5 mb-5 pr-8">
          <div className="text-xs font-semibold text-[#C84B31] uppercase tracking-wide">
            {reason === 'chat_limit'
              ? `${limit}-Message Free Plan Limit Reached`
              : reason === 'verified'
              ? 'Account Active — Free Plan & Upgrades'
              : `${settings.siteName || 'COTTAGE'} Membership Checkout`}
          </div>
          <h2 className="text-xl font-bold text-[#2A1C19]">
            {reason === 'chat_limit'
              ? 'Unlock Unlimited Messaging & Voice/Video Calls'
              : reason === 'upgrade'
              ? 'Complete Your Membership Checkout'
              : 'Choose Free Plan or Upgrade Anytime'}
          </h2>
          <p className="text-sm text-stone-600">
            {reason === 'chat_limit'
              ? `You have sent ${account.freeMessagesUsed} of ${limit} free messages on the Free Plan. Upgrade below to continue chatting.`
              : reason === 'upgrade'
              ? 'Complete checkout with PayPal or your preferred payment gateway below to activate your plan.'
              : `Welcome! You can stay on the Free Plan ($0/month with ${remainingFree} free messages left) or upgrade below for unlimited global chat, translation, and calls.`}
          </p>
          {reason === 'verified' && remainingFree > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-[#FBF8F5] text-xs font-bold text-[#2A1C19] hover:bg-stone-100 transition-colors cursor-pointer"
              >
                Continue on Free Plan ({remainingFree} free messages remaining)
              </button>
            </div>
          )}
        </div>

        <PayPalHostedCheckout
          account={account}
          displayName={displayName}
          settings={settings}
          plans={plans}
          gateways={gateways}
          selectedPlanId={initialPlanId}
          selectedCurrency={initialCurrency}
          onContinueFree={onClose}
        />
      </div>
    </div>
  );
};
