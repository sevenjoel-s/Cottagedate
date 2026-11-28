import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AppSettings, PrivateAccount } from '../types';
import { PayPalHostedCheckout } from './PayPalHostedCheckout';

interface MembershipPageProps {
  account: PrivateAccount | null;
  displayName: string;
  settings: AppSettings;
  onRequireSignIn: () => void;
}

const PLANS = [
  {
    id: 'gold' as const,
    name: 'Cottage Gold',
    audience: 'For active global daters',
    price: '$19.99',
    cadence: 'per month',
    features: [
      'Unlimited real-time messaging (removes 3-message limit)',
      'Unlimited AI chat translation across 12+ languages',
      'HD Voice & Video calls with matches',
      'Verified Member badge eligibility',
    ],
  },
  {
    id: 'platinum' as const,
    name: 'Cottage Platinum',
    audience: 'For frequent travelers & multilingual explorers',
    price: '$39.99',
    cadence: 'per month',
    features: [
      'Everything in Cottage Gold',
      'Priority placement in Discover feeds worldwide',
      'Auto-translate incoming messages & drafts',
      'See everyone who liked your profile',
    ],
  },
  {
    id: 'vip' as const,
    name: 'VIP Ambassador',
    audience: 'For global networking & concierge support',
    price: '$79.99',
    cadence: 'per quarter',
    features: [
      'Everything in Cottage Platinum',
      'Dedicated verification & safety concierge',
      '100 monthly digital gift coins included',
      'Featured Cultural Community spotlight',
    ],
  },
];

export const MembershipPage: React.FC<MembershipPageProps> = ({
  account,
  displayName,
  settings,
  onRequireSignIn,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'gold' | 'platinum' | 'vip'>('gold');

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-10">
      <div className="text-center max-w-2xl mx-auto space-y-2">
        <h1 className="text-3xl font-bold text-slate-950">COTTAGE Memberships</h1>
        <p className="text-sm text-slate-600">
          Unlock unlimited global messaging, live language translation, and HD voice & video calls via PayPal.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {PLANS.map((p) => {
          const active = selectedPlan === p.id;
          return (
            <div
              key={p.id}
              className={`rounded-2xl border p-6 flex flex-col justify-between space-y-6 bg-white ${
                active ? 'border-indigo-700 ring-2 ring-indigo-600/20' : 'border-slate-200'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-indigo-700">{p.audience}</div>
                  <h2 className="text-xl font-bold text-slate-950 mt-1">{p.name}</h2>
                  <div className="mt-3 flex items-baseline gap-1.5">
                    <span className="text-3xl font-extrabold text-slate-950 tabular-nums">
                      {p.price}
                    </span>
                    <span className="text-xs text-slate-500">{p.cadence}</span>
                  </div>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-700">
                  {p.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(p.id)}
                className={`w-full py-2.5 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-indigo-900 text-white'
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
            paypalLink={settings.paypalLink}
            hostedButtonId={settings.paypalHostedButtonId}
            selectedPlan={selectedPlan}
          />
        ) : (
          <div className="text-center space-y-3 py-4">
            <h3 className="text-lg font-bold text-slate-900">Sign in to activate your membership</h3>
            <p className="text-sm text-slate-600">
              Sign in with Google first so your PayPal payment links directly to your verified account.
            </p>
            <button
              type="button"
              onClick={onRequireSignIn}
              className="px-6 py-2.5 rounded-xl bg-indigo-900 text-white text-sm font-semibold hover:bg-indigo-800 cursor-pointer"
            >
              Sign In with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
