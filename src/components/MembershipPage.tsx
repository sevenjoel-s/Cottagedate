import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';
import {
  AppSettings,
  CurrencyCode,
  PaymentGatewayConfig,
  PricingPlan,
  PrivateAccount,
} from '../types';
import { formatMoney, STARTER_PRICING_PLANS } from '../utils/adminDefaults';
import { PayPalHostedCheckout } from './PayPalHostedCheckout';

interface MembershipPageProps {
  account: PrivateAccount | null;
  displayName: string;
  settings: AppSettings;
  plans: PricingPlan[];
  gateways: PaymentGatewayConfig[];
  onRequireSignIn: () => void;
  onContinueFree?: () => void;
}

export const MembershipPage: React.FC<MembershipPageProps> = ({
  account,
  displayName,
  settings,
  plans,
  gateways,
  onRequireSignIn,
  onContinueFree,
}) => {
  const activePlans = useMemo(() => {
    const dbActive = plans.filter((p) => p.isActive);
    if (dbActive.length === 0) {
      return STARTER_PRICING_PLANS as PricingPlan[];
    }
    const hasFree = dbActive.some((p) => p.tierKey === 'free' || (p.price === 0 && (p.etbPrice || 0) === 0));
    if (!hasFree) {
      const starterFree = STARTER_PRICING_PLANS.find((p) => p.tierKey === 'free');
      if (starterFree) {
        return [starterFree as PricingPlan, ...dbActive];
      }
    }
    return dbActive;
  }, [plans]);

  const [selectedPlanId, setSelectedPlanId] = useState<string>(() => {
    const featured = activePlans.find((p) => p.isFeatured) || activePlans[0];
    return featured?.id || '';
  });
  const [currency, setCurrency] = useState<CurrencyCode>(settings.defaultCurrency || 'USD');
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);

  useEffect(() => {
    if (activePlans.length > 0 && !activePlans.some((p) => p.id === selectedPlanId)) {
      const featured = activePlans.find((p) => p.isFeatured) || activePlans[0];
      setSelectedPlanId(featured.id);
    }
  }, [activePlans, selectedPlanId]);

  const selectedPlan = useMemo(
    () => activePlans.find((p) => p.id === selectedPlanId) || activePlans[0],
    [activePlans, selectedPlanId]
  );

  const isFreeSelected =
    selectedPlan?.tierKey === 'free' ||
    ((selectedPlan?.price ?? 0) === 0 && (selectedPlan?.etbPrice ?? 0) === 0);

  const firstPaidPlan = useMemo(
    () => activePlans.find((p) => p.tierKey !== 'free' && p.price > 0) || activePlans[0],
    [activePlans]
  );

  const etbRate = settings.etbPerUsdRate || 125;
  const freeLimit = settings.freeMessageLimit ?? 3;
  const remainingFreeMessages = account
    ? Math.max(0, freeLimit - (account.freeMessagesUsed || 0))
    : freeLimit;

  const handlePlanClick = (plan: PricingPlan) => {
    const isFree = plan.tierKey === 'free' || (plan.price === 0 && (plan.etbPrice || 0) === 0);
    setSelectedPlanId(plan.id);
    if (isFree) {
      setCheckoutModalOpen(false);
      if (account && onContinueFree) {
        onContinueFree();
      } else if (!account) {
        onRequireSignIn();
      }
    } else {
      setCheckoutModalOpen(true);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <h1 className="text-3xl font-bold text-[#2A1C19]">
          {settings.siteName || 'COTTAGE'} Memberships
        </h1>
        <p className="text-sm text-stone-600">
          Start on our Free Plan or click any membership plan to open instant PayPal checkout for unlimited global messaging, live language translation, and HD voice &amp; video calls.
        </p>
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-200/75">
          {(settings.supportedCurrencies && settings.supportedCurrencies.length > 0
            ? settings.supportedCurrencies
            : (['USD', 'ETB'] as CurrencyCode[])
          ).map((curr) => (
            <button
              key={curr}
              type="button"
              onClick={() => setCurrency(curr)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                currency === curr ? 'bg-white text-[#2A1C19] shadow-sm' : 'text-stone-600'
              }`}
            >
              {curr}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {activePlans.map((p) => {
          const active = selectedPlanId === p.id;
          const isFree = p.tierKey === 'free' || (p.price === 0 && (p.etbPrice || 0) === 0);
          const isCurrentPlan = Boolean(
            account &&
              ((isFree && account.paymentStatus !== 'paid' && account.membershipTier === 'free') ||
                (!isFree && account.paymentStatus === 'paid' && account.membershipTier === p.tierKey))
          );
          const displayPrice =
            currency === 'ETB'
              ? p.etbPrice || Math.round(p.price * etbRate)
              : p.price;
          const promoValid =
            !isFree &&
            (p.promoDiscountPercent || 0) > 0 &&
            (!p.promoExpiresAt || Date.parse(p.promoExpiresAt) > Date.now());
          const effectivePrice = promoValid
            ? Number((displayPrice * (1 - (p.promoDiscountPercent || 0) / 100)).toFixed(2))
            : displayPrice;

          return (
            <div
              key={p.id}
              onClick={() => handlePlanClick(p)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handlePlanClick(p);
                }
              }}
              className={`rounded-2xl border p-6 flex flex-col justify-between space-y-6 bg-white transition-shadow hover:shadow-md cursor-pointer ${
                active
                  ? 'border-[#B43E46] ring-2 ring-[#B43E46]/20'
                  : p.isFeatured
                  ? 'border-[#E86F52]/60'
                  : 'border-stone-200'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#B43E46]">
                      {p.audience || p.tierKey.toUpperCase()}
                    </span>
                    {p.promoLabel && (
                      <span className="text-[11px] font-bold text-[#C84B31] inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        {p.promoLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <h2 className="text-xl font-bold text-[#2A1C19]">{p.name}</h2>
                    {isCurrentPlan && (
                      <span className="text-[11px] font-bold text-emerald-700">
                        Current Plan
                      </span>
                    )}
                  </div>
                  {p.description && (
                    <p className="text-xs text-stone-500 mt-1">{p.description}</p>
                  )}
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[#2A1C19] tabular-nums">
                      {isFree ? 'Free' : formatMoney(effectivePrice, currency)}
                    </span>
                    {promoValid && (
                      <span className="text-sm line-through text-stone-400 tabular-nums">
                        {formatMoney(displayPrice, currency)}
                      </span>
                    )}
                    <span className="text-xs text-stone-500">
                      {isFree ? '$0 forever' : `per ${p.billingCycle}`}
                    </span>
                  </div>
                  {p.freeTrialEnabled && p.trialDays > 0 && (
                    <div className="text-xs font-semibold text-[#B43E46] mt-1">
                      Includes {p.trialDays}-day free trial
                    </div>
                  )}
                </div>

                <ul className="space-y-2.5 text-sm text-stone-700">
                  {p.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {(p.cancellationPolicy || p.refundPolicy) && (
                  <p className="text-[11px] text-stone-500 border-t border-stone-100 pt-2">
                    {p.cancellationPolicy}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePlanClick(p);
                }}
                className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active || !isFree
                    ? 'bg-[#B43E46] text-white hover:bg-[#963138]'
                    : 'border border-stone-300 text-stone-800 hover:bg-stone-50'
                }`}
              >
                {isFree
                  ? account
                    ? 'Continue on Free Plan'
                    : 'Start Free Plan'
                  : `Choose ${p.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Free Plan Info Card */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 max-w-2xl mx-auto">
        <div className="text-center space-y-4 py-2">
          <div className="text-xs font-bold uppercase tracking-wide text-[#B43E46]">
            {isFreeSelected
              ? `Free Forever Membership — $0 / ${currency === 'ETB' ? '0 ETB' : '$0'}`
              : `${selectedPlan?.name} Plan Selected`}
          </div>
          <h3 className="text-xl font-bold text-[#2A1C19]">
            {account ? 'You Can Start Connecting on the Free Plan' : 'Create Your Free COTTAGE Account'}
          </h3>
          <p className="text-sm text-stone-600 max-w-lg mx-auto">
            {account
              ? `Your account includes profile discovery, Likes, Community Stories, and ${remainingFreeMessages} of ${freeLimit} free intro chat messages remaining. Click any paid plan above to check out with PayPal.`
              : `Sign in with a verified email or Google to browse profiles worldwide, join Community Stories, and send up to ${freeLimit} intro messages free, or click any plan above to pay with PayPal.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {account ? (
              <button
                type="button"
                onClick={() => onContinueFree?.()}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] cursor-pointer"
              >
                Continue on Free Plan
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] cursor-pointer"
              >
                Start Free with Email / Google
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            {firstPaidPlan && firstPaidPlan.tierKey !== 'free' && (
              <button
                type="button"
                onClick={() => handlePlanClick(firstPaidPlan)}
                className="px-5 py-2.5 rounded-xl border border-stone-300 text-stone-800 text-sm font-semibold hover:bg-stone-50 cursor-pointer"
              >
                Upgrade to {firstPaidPlan.name}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pop-up Modal with PayPal Checkout Button */}
      {checkoutModalOpen && selectedPlan && !isFreeSelected && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1210]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setCheckoutModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl border border-stone-200 max-w-xl w-full p-6 shadow-2xl my-8 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setCheckoutModalOpen(false)}
              aria-label="Close checkout popup"
              className="absolute top-4 right-4 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="space-y-1 mb-5 pr-8">
              <div className="text-xs font-semibold text-[#C84B31] uppercase tracking-wide">
                {settings.siteName || 'COTTAGE'} Membership Checkout
              </div>
              <h2 className="text-xl font-bold text-[#2A1C19]">
                {selectedPlan.name} Plan ({selectedPlan.billingCycle})
              </h2>
              <p className="text-sm text-stone-600">
                Complete your upgrade below using the PayPal button or your preferred payment gateway.
              </p>
              {!account && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCheckoutModalOpen(false);
                      onRequireSignIn();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    Sign in first to link this membership directly to your account →
                  </button>
                </div>
              )}
            </div>

            <PayPalHostedCheckout
              account={account}
              displayName={displayName}
              settings={settings}
              plans={activePlans}
              gateways={gateways}
              selectedPlanId={selectedPlan.id}
              selectedCurrency={currency}
              onContinueFree={() => {
                setCheckoutModalOpen(false);
                onContinueFree?.();
              }}
              onSubmitted={() => setCheckoutModalOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
