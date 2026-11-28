import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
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
}

export const MembershipPage: React.FC<MembershipPageProps> = ({
  account,
  displayName,
  settings,
  plans,
  gateways,
  onRequireSignIn,
}) => {
  const activePlans = useMemo(() => {
    const dbActive = plans.filter((p) => p.isActive);
    return dbActive.length > 0 ? dbActive : (STARTER_PRICING_PLANS as PricingPlan[]);
  }, [plans]);

  const [selectedPlanId, setSelectedPlanId] = useState<string>(activePlans[0]?.id || '');
  const [currency, setCurrency] = useState<CurrencyCode>(settings.defaultCurrency || 'USD');

  useEffect(() => {
    if (activePlans.length > 0 && !activePlans.some((p) => p.id === selectedPlanId)) {
      const featured = activePlans.find((p) => p.isFeatured) || activePlans[0];
      setSelectedPlanId(featured.id);
    }
  }, [activePlans, selectedPlanId]);

  const etbRate = settings.etbPerUsdRate || 125;

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-3">
        <h1 className="text-3xl font-bold text-[#222033]">
          {settings.siteName || 'COTTAGE'} Memberships
        </h1>
        <p className="text-sm text-slate-600">
          Unlock unlimited global messaging, live language translation, and HD voice & video calls. All plan rates and promotions update live from Administration.
        </p>
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70">
          {(settings.supportedCurrencies && settings.supportedCurrencies.length > 0
            ? settings.supportedCurrencies
            : (['USD', 'ETB'] as CurrencyCode[])
          ).map((curr) => (
            <button
              key={curr}
              type="button"
              onClick={() => setCurrency(curr)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                currency === curr ? 'bg-white text-[#222033] shadow-sm' : 'text-slate-600'
              }`}
            >
              {curr}
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {activePlans.map((p) => {
          const active = selectedPlanId === p.id;
          const displayPrice =
            currency === 'ETB'
              ? p.etbPrice || Math.round(p.price * etbRate)
              : p.price;
          const promoValid =
            (p.promoDiscountPercent || 0) > 0 &&
            (!p.promoExpiresAt || Date.parse(p.promoExpiresAt) > Date.now());
          const effectivePrice = promoValid
            ? Number((displayPrice * (1 - (p.promoDiscountPercent || 0) / 100)).toFixed(2))
            : displayPrice;

          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between space-y-6 bg-white ${
                active
                  ? 'border-[#5B3CC4] ring-2 ring-[#5B3CC4]/20'
                  : p.isFeatured
                  ? 'border-[#F36B8F]/50'
                  : 'border-slate-200'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#5B3CC4]">
                      {p.audience || p.tierKey.toUpperCase()}
                    </span>
                    {p.promoLabel && (
                      <span className="text-[11px] font-bold text-[#F36B8F] inline-flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        {p.promoLabel}
                      </span>
                    )}
                  </div>
                  <h2 className="text-xl font-bold text-[#222033] mt-1">{p.name}</h2>
                  {p.description && (
                    <p className="text-xs text-slate-500 mt-1">{p.description}</p>
                  )}
                  <div className="mt-3 flex items-baseline gap-2">
                    <span className="text-3xl font-extrabold text-[#222033] tabular-nums">
                      {formatMoney(effectivePrice, currency)}
                    </span>
                    {promoValid && (
                      <span className="text-sm line-through text-slate-400 tabular-nums">
                        {formatMoney(displayPrice, currency)}
                      </span>
                    )}
                    <span className="text-xs text-slate-500">per {p.billingCycle}</span>
                  </div>
                  {p.freeTrialEnabled && p.trialDays > 0 && (
                    <div className="text-xs font-semibold text-[#5B3CC4] mt-1">
                      Includes {p.trialDays}-day free trial
                    </div>
                  )}
                </div>

                <ul className="space-y-2.5 text-sm text-slate-700">
                  {p.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                {(p.cancellationPolicy || p.refundPolicy) && (
                  <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">
                    {p.cancellationPolicy}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedPlanId(p.id)}
                className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#5B3CC4] text-white'
                    : 'border border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                {active ? 'Selected for Checkout' : `Select ${p.name}`}
              </button>
            </div>
          );
        })}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl mx-auto">
        {account ? (
          <PayPalHostedCheckout
            account={account}
            displayName={displayName}
            settings={settings}
            plans={activePlans}
            gateways={gateways}
            selectedPlanId={selectedPlanId}
            selectedCurrency={currency}
          />
        ) : (
          <div className="text-center space-y-3 py-4">
            <h3 className="text-lg font-bold text-[#222033]">
              Sign in to activate your membership
            </h3>
            <p className="text-sm text-slate-600">
              Sign in with Google first so your payment and subscription attach securely to your verified account.
            </p>
            <button
              type="button"
              onClick={onRequireSignIn}
              className="px-6 py-2.5 rounded-xl bg-[#5B3CC4] text-white text-sm font-semibold hover:bg-[#4b2fb0] cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
