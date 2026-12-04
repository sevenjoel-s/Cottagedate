import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, serverTimestamp, setDoc, updateDoc } from '../utils/localDataStore';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Tag,
  Wallet,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AppSettings,
  CurrencyCode,
  PaymentGatewayConfig,
  PaymentGatewayProvider,
  PricingPlan,
  PrivateAccount,
} from '../types';
import {
  DEFAULT_PAYMENT_GATEWAYS,
  formatMoney,
  STARTER_PRICING_PLANS,
} from '../utils/adminDefaults';

declare global {
  interface Window {
    paypal?: {
      HostedButtons?: (opts: { hostedButtonId: string }) => {
        render: (selector: string) => Promise<void> | void;
      };
    };
  }
}

interface AuthoritativeQuote {
  planId: string;
  planName: string;
  tierKey: string;
  billingCycle: string;
  currency: CurrencyCode;
  baseAmount: number;
  promoDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  couponCode: string;
  taxAmount: number;
  serviceFeeAmount: number;
  processingFeeAmount: number;
  totalAmount: number;
  freeTrialEnabled: boolean;
  trialDays: number;
  signature: string;
}

interface PayPalHostedCheckoutProps {
  account: PrivateAccount | null;
  displayName: string;
  settings: AppSettings;
  plans: PricingPlan[];
  gateways: PaymentGatewayConfig[];
  selectedPlanId?: string;
  selectedCurrency?: CurrencyCode;
  onSubmitted?: () => void;
  onContinueFree?: () => void;
}

export const PayPalHostedCheckout: React.FC<PayPalHostedCheckoutProps> = ({
  account,
  displayName,
  settings,
  plans,
  gateways,
  selectedPlanId,
  selectedCurrency,
  onSubmitted,
  onContinueFree,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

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

  const activeGateways = useMemo(() => {
    const dbEnabled = gateways.filter((g) => g.enabled);
    return dbEnabled.length > 0
      ? dbEnabled
      : (DEFAULT_PAYMENT_GATEWAYS.filter((g) => g.enabled) as PaymentGatewayConfig[]);
  }, [gateways]);

  const firstPaidPlan = useMemo(
    () => activePlans.find((p) => p.tierKey !== 'free' && p.price > 0) || activePlans[0],
    [activePlans]
  );

  const [planId, setPlanId] = useState<string>(selectedPlanId || firstPaidPlan?.id || '');
  const [currency, setCurrency] = useState<CurrencyCode>(
    selectedCurrency || settings.defaultCurrency || 'USD'
  );
  const [gateway, setGateway] = useState<PaymentGatewayProvider>(
    activeGateways[0]?.provider || 'paypal'
  );
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [quote, setQuote] = useState<AuthoritativeQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');
  const [loadingQuote, setLoadingQuote] = useState(false);

  const [initiating, setInitiating] = useState(false);
  const [initResult, setInitResult] = useState<{
    mode: string;
    txRef: string;
    checkoutUrl?: string;
    approveUrl?: string;
    accountNumber?: string;
    instructions?: string;
  } | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  const [txId, setTxId] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sdkReady, setSdkReady] = useState(false);

  useEffect(() => {
    if (selectedPlanId) {
      setPlanId(selectedPlanId);
      setInitResult(null);
      setIdempotencyKey(`idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`);
    } else if (!planId && firstPaidPlan) {
      setPlanId(firstPaidPlan.id);
    }
  }, [selectedPlanId, firstPaidPlan, planId]);

  useEffect(() => {
    if (selectedCurrency) {
      setCurrency(selectedCurrency);
    }
  }, [selectedCurrency]);

  const currentPlan = useMemo(
    () => activePlans.find((p) => p.id === planId) || firstPaidPlan || activePlans[0],
    [activePlans, planId, firstPaidPlan]
  );

  const isFreePlan =
    currentPlan?.tierKey === 'free' ||
    ((currentPlan?.price ?? 0) === 0 && (currentPlan?.etbPrice ?? 0) === 0);

  const currentGateway = useMemo(
    () => activeGateways.find((g) => g.provider === gateway) || activeGateways[0],
    [activeGateways, gateway]
  );

  const hostedButtonId =
    currentGateway?.hostedButtonId || settings.paypalHostedButtonId || 'E5UA4KSL9FVFU';
  const paypalLink =
    currentGateway?.hostedLink ||
    settings.paypalLink ||
    'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU';

  // Fetch authoritative quote from server whenever plan, currency, or appliedCoupon changes
  const fetchQuote = async (targetPlanId: string, targetCurr: CurrencyCode, coupon: string) => {
    if (!targetPlanId || !auth.currentUser) return;
    setLoadingQuote(true);
    setQuoteError('');
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/payments/calculate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: targetPlanId,
          currency: targetCurr,
          couponCode: coupon,
        }),
      });
      const data = (await res.json()) as AuthoritativeQuote & { error?: string };
      if (res.ok && data.totalAmount !== undefined) {
        setQuote(data);
        setQuoteError('');
      } else {
        setQuote(null);
        setQuoteError(data.error || '');
      }
    } catch {
      setQuote(null);
    } finally {
      setLoadingQuote(false);
    }
  };

  useEffect(() => {
    if (currentPlan && account && !isFreePlan) {
      void fetchQuote(currentPlan.id, currency, appliedCoupon);
    } else if (isFreePlan) {
      setQuote(null);
      setQuoteError('');
    }
  }, [currentPlan?.id, currency, appliedCoupon, account?.uid, isFreePlan]);

  // Fallback client preview calculation only when unauthenticated or DB plan is still syncing
  const displayBreakdown = useMemo(() => {
    if (quote && !isFreePlan) return quote;
    if (!currentPlan) return null;
    const rate = settings.etbPerUsdRate || 125;
    const base =
      currency === 'ETB'
        ? currentPlan.etbPrice || Math.round(currentPlan.price * rate)
        : currentPlan.price;
    const promoPct = Number(currentPlan.promoDiscountPercent || 0);
    const promoDisc = promoPct > 0 ? Number(((base * promoPct) / 100).toFixed(2)) : 0;
    const sub = Math.max(0, base - promoDisc);
    const tax = Number(((sub * (currentPlan.taxPercent || 0)) / 100).toFixed(2));
    const svc = Number(((sub * (currentPlan.serviceFeePercent || 0)) / 100).toFixed(2));
    const procFixed =
      currency === 'ETB' && currentPlan.currency === 'USD'
        ? (currentPlan.processingFeeFixed || 0) * rate
        : currentPlan.processingFeeFixed || 0;
    const proc =
      sub > 0
        ? Number(((sub * (currentPlan.processingFeePercent || 0)) / 100 + procFixed).toFixed(2))
        : 0;
    return {
      planId: currentPlan.id,
      planName: currentPlan.name,
      tierKey: currentPlan.tierKey,
      billingCycle: currentPlan.billingCycle,
      currency,
      baseAmount: base,
      promoDiscountAmount: promoDisc,
      couponDiscountAmount: 0,
      discountAmount: promoDisc,
      couponCode: '',
      taxAmount: tax,
      serviceFeeAmount: svc,
      processingFeeAmount: proc,
      totalAmount: Number((sub + tax + svc + proc).toFixed(2)),
      freeTrialEnabled: currentPlan.freeTrialEnabled,
      trialDays: currentPlan.trialDays,
      signature: '',
    };
  }, [quote, currentPlan, currency, settings.etbPerUsdRate, isFreePlan]);

  // Load PayPal Hosted Buttons SDK when PayPal is selected for a paid plan
  useEffect(() => {
    if (gateway !== 'paypal' || isFreePlan) return;
    const containerId = `paypal-container-${hostedButtonId}`;
    const renderButtons = () => {
      if (window.paypal?.HostedButtons && containerRef.current) {
        containerRef.current.innerHTML = '';
        try {
          const instance = window.paypal.HostedButtons({ hostedButtonId });
          void Promise.resolve(instance.render(`#${containerId}`)).catch(() => {});
          setSdkReady(true);
        } catch {
          // Ignore blocked SDK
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
  }, [hostedButtonId, gateway, isFreePlan]);

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedCoupon(couponInput.trim().toUpperCase());
  };

  const handleInitiateCheckout = async () => {
    if (!account || !currentPlan || isFreePlan) return;
    setInitiating(true);
    setErrorMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/payments/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planId: currentPlan.id,
          gateway,
          currency,
          couponCode: appliedCoupon,
          idempotencyKey,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        mode?: string;
        txRef?: string;
        checkoutUrl?: string;
        approveUrl?: string;
        accountNumber?: string;
        instructions?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Could not initiate checkout session.');
        return;
      }
      setInitResult({
        mode: data.mode || 'gateway_reference',
        txRef: data.txRef || `CTG-${Date.now()}`,
        checkoutUrl: data.checkoutUrl,
        approveUrl: data.approveUrl,
        accountNumber: data.accountNumber,
        instructions: data.instructions,
      });
    } catch {
      setErrorMsg('Network error starting payment session.');
    } finally {
      setInitiating(false);
    }
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account || !currentPlan || !displayBreakdown || isFreePlan) return;
    const cleanTx = txId.trim();
    if (cleanTx.length < 4) {
      setErrorMsg('Please enter your transaction or receipt ID (at least 4 characters).');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      // Server verification check (never activates paid access solely on frontend claim)
      let receiptNumber = `RCT-${Date.now().toString(36).toUpperCase()}`;
      try {
        const token = await auth.currentUser?.getIdToken();
        if (token) {
          const vRes = await fetch('/api/payments/verify', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              gateway,
              gatewayTxId: cleanTx,
              planId: currentPlan.id,
              currency,
              couponCode: appliedCoupon,
              idempotencyKey,
            }),
          });
          if (vRes.ok) {
            const vJson = (await vRes.json()) as { receiptNumber?: string };
            if (vJson.receiptNumber) receiptNumber = vJson.receiptNumber;
          }
        }
      } catch {
        // Proceed with pending ledger + review queue submission
      }

      // Record pending payment in Payments ledger (server/admin verifies before completing)
      const payRef = doc(collection(db, 'payments'));
      await setDoc(payRef, {
        id: payRef.id,
        idempotencyKey,
        uid: account.uid,
        userEmail: account.email,
        userName: displayName || account.email.split('@')[0],
        planId: currentPlan.id,
        planName: currentPlan.name,
        tierKey: currentPlan.tierKey,
        gateway,
        gatewayTxId: cleanTx,
        currency: displayBreakdown.currency,
        baseAmount: displayBreakdown.baseAmount,
        discountAmount: displayBreakdown.discountAmount,
        couponCode: displayBreakdown.couponCode || '',
        taxAmount: displayBreakdown.taxAmount,
        serviceFeeAmount: displayBreakdown.serviceFeeAmount,
        processingFeeAmount: displayBreakdown.processingFeeAmount,
        totalAmount: displayBreakdown.totalAmount,
        refundedAmount: 0,
        status: 'pending',
        verificationMethod: 'admin_verified',
        receiptNumber,
        notes: notes.trim().slice(0, 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const submissionRef = doc(collection(db, 'payment_submissions'));
      await setDoc(submissionRef, {
        id: submissionRef.id,
        uid: account.uid,
        userEmail: account.email,
        userName: displayName || account.email.split('@')[0],
        plan: currentPlan.tierKey === 'free' ? 'gold' : currentPlan.tierKey,
        planId: currentPlan.id,
        planName: currentPlan.name,
        gateway,
        currency: displayBreakdown.currency,
        couponCode: displayBreakdown.couponCode || '',
        amountUsd:
          displayBreakdown.currency === 'ETB'
            ? Number((displayBreakdown.totalAmount / (settings.etbPerUsdRate || 125)).toFixed(2))
            : displayBreakdown.totalAmount,
        totalAmount: displayBreakdown.totalAmount,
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

  const freeLimit = settings.freeMessageLimit ?? 3;
  const freeMessagesLeft = account ? Math.max(0, freeLimit - (account.freeMessagesUsed || 0)) : freeLimit;
  const reachedFreeQuota = Boolean(account && account.freeMessagesUsed >= freeLimit);

  return (
    <div className="space-y-5">
      {/* Dynamic Plan & Currency Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-[#B43E46]">
          Select Plan & Currency
        </span>
        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-stone-100">
          {(settings.supportedCurrencies && settings.supportedCurrencies.length > 0
            ? settings.supportedCurrencies
            : (['USD', 'ETB'] as CurrencyCode[])
          ).map((curr) => (
            <button
              key={curr}
              type="button"
              onClick={() => setCurrency(curr)}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                currency === curr ? 'bg-white text-[#2A1C19] shadow-sm' : 'text-stone-600'
              }`}
            >
              {curr}
            </button>
          ))}
        </div>
      </div>

      {/* Dynamic Plans from Database */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {activePlans.map((p) => {
          const active = currentPlan?.id === p.id;
          const isPlanFree = p.tierKey === 'free' || (p.price === 0 && (p.etbPrice || 0) === 0);
          const rate = settings.etbPerUsdRate || 125;
          const shownPrice =
            currency === 'ETB' ? p.etbPrice || Math.round(p.price * rate) : p.price;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPlanId(p.id);
                setInitResult(null);
              }}
              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[#B43E46] bg-[#B43E46]/5 text-[#2A1C19]'
                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold">{p.name}</span>
                {p.promoDiscountPercent ? (
                  <span className="text-[10px] font-bold text-[#C84B31]">
                    -{p.promoDiscountPercent}%
                  </span>
                ) : null}
              </div>
              <div className="text-base font-extrabold tabular-nums mt-0.5">
                {isPlanFree ? 'Free' : formatMoney(shownPrice, currency)}
              </div>
              <div className="text-[11px] text-stone-500">
                {isPlanFree ? '$0 forever' : `per ${p.billingCycle}`}
              </div>
            </button>
          );
        })}
      </div>

      {isFreePlan ? (
        <div className="rounded-xl border border-stone-200 bg-[#FBF8F5] p-5 space-y-3 text-center">
          <div className="text-xs font-bold uppercase tracking-wide text-[#B43E46]">
            No Payment Required — Free Plan
          </div>
          <p className="text-xs text-stone-700 leading-relaxed max-w-md mx-auto">
            {reachedFreeQuota
              ? `You have already used all ${freeLimit} free intro messages included in the Free Plan. Select Gold, Premium, or Platinum above to unlock unlimited messaging and HD voice & video calls.`
              : `Your Free Plan is active with profile browsing, Likes, Community Stories, and ${freeMessagesLeft} of ${freeLimit} free intro chat messages remaining.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {!reachedFreeQuota && onContinueFree && (
              <button
                type="button"
                onClick={onContinueFree}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
              >
                Continue on Free Plan
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {firstPaidPlan && firstPaidPlan.id !== currentPlan?.id && (
              <button
                type="button"
                onClick={() => setPlanId(firstPaidPlan.id)}
                className="px-4 py-2.5 rounded-xl border border-[#B43E46] text-[#B43E46] text-xs font-semibold hover:bg-[#B43E46]/5 cursor-pointer"
              >
                Select {firstPaidPlan.name} Plan
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Coupon Code Application */}
          <form onSubmit={handleApplyCoupon} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Promo / Coupon code (optional)"
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 text-xs font-mono uppercase"
              />
            </div>
            <button
              type="submit"
              disabled={loadingQuote || !account}
              className="px-4 py-2 rounded-xl border border-[#B43E46] text-[#B43E46] text-xs font-semibold hover:bg-[#B43E46]/5 cursor-pointer"
            >
              {loadingQuote ? 'Checking...' : 'Apply'}
            </button>
          </form>
          {quoteError && <div className="text-xs text-[#C84B31] font-medium">{quoteError}</div>}

          {/* Itemized Authoritative Price Summary */}
          {displayBreakdown && (
            <div className="rounded-xl border border-stone-200 bg-[#FBF8F5] p-4 space-y-1.5 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-stone-600">
                  {displayBreakdown.planName} ({displayBreakdown.billingCycle})
                </span>
                <span className="font-semibold">
                  {formatMoney(displayBreakdown.baseAmount, displayBreakdown.currency)}
                </span>
              </div>
              {displayBreakdown.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>
                    Discount {displayBreakdown.couponCode ? `(${displayBreakdown.couponCode})` : ''}
                  </span>
                  <span>-{formatMoney(displayBreakdown.discountAmount, displayBreakdown.currency)}</span>
                </div>
              )}
              {displayBreakdown.taxAmount > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>Tax</span>
                  <span>{formatMoney(displayBreakdown.taxAmount, displayBreakdown.currency)}</span>
                </div>
              )}
              {(displayBreakdown.serviceFeeAmount > 0 || displayBreakdown.processingFeeAmount > 0) && (
                <div className="flex justify-between text-stone-600">
                  <span>Service & Processing Fees</span>
                  <span>
                    {formatMoney(
                      displayBreakdown.serviceFeeAmount + displayBreakdown.processingFeeAmount,
                      displayBreakdown.currency
                    )}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-extrabold text-[#2A1C19] pt-2 border-t border-stone-200">
                <span>Total Due</span>
                <span>{formatMoney(displayBreakdown.totalAmount, displayBreakdown.currency)}</span>
              </div>
              {displayBreakdown.freeTrialEnabled && displayBreakdown.trialDays > 0 && (
                <div className="text-[11px] font-semibold text-[#B43E46]">
                  Includes {displayBreakdown.trialDays}-day free trial window per plan policy.
                </div>
              )}
            </div>
          )}

          {/* Modular Payment Gateway Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-stone-600">
              Choose Payment Gateway
            </label>
            <div className="flex flex-wrap gap-2">
              {activeGateways.map((gw) => (
                <button
                  key={gw.id}
                  type="button"
                  onClick={() => {
                    setGateway(gw.provider);
                    setInitResult(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    gateway === gw.provider
                      ? 'border-[#B43E46] bg-[#B43E46] text-white'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <Wallet className="w-3.5 h-3.5" />
                  {gw.displayName}
                </button>
              ))}
            </div>
          </div>

          {/* PayPal Hosted / Official Checkout Panel OR Alternative Gateway Checkout */}
          {gateway === 'paypal' ? (
            <div className="rounded-xl border border-stone-200 bg-[#FBF8F5] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#2A1C19]">PayPal Checkout</span>
                <a
                  href={paypalLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#B43E46] hover:underline whitespace-nowrap"
                >
                  Direct PayPal Link
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              <div
                id={`paypal-container-${hostedButtonId}`}
                ref={containerRef}
                className="min-h-[44px]"
              />
              {!sdkReady && (
                <p className="text-xs text-stone-500">
                  Loading PayPal checkout buttons, or use the official Buy Now button below.
                </p>
              )}

              <div className="pt-2 border-t border-stone-200 flex flex-col items-center">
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
                  <section style={{ fontSize: '0.75rem', color: '#57534e' }}>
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
          ) : (
            <div className="rounded-xl border border-stone-200 bg-[#FBF8F5] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#2A1C19]">
                  {currentGateway?.displayName || gateway.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={handleInitiateCheckout}
                  disabled={initiating || !account}
                  className="px-3.5 py-1.5 rounded-lg bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] disabled:opacity-50 cursor-pointer"
                >
                  {initiating ? 'Preparing...' : 'Generate Payment Reference'}
                </button>
              </div>
              {currentGateway?.accountNumber && (
                <div className="text-xs text-stone-700">
                  Merchant Account / ShortCode:{' '}
                  <strong className="font-mono">{currentGateway.accountNumber}</strong>
                </div>
              )}
              <p className="text-xs text-stone-600">
                {initResult?.instructions ||
                  currentGateway?.instructions ||
                  'Generate a payment reference, complete your transfer, and enter your receipt/transaction reference below.'}
              </p>
              {initResult && (
                <div className="p-3 rounded-lg bg-white border border-stone-200 text-xs space-y-1.5">
                  <div>
                    Reference ID: <strong className="font-mono">{initResult.txRef}</strong>
                  </div>
                  {(initResult.checkoutUrl || initResult.approveUrl) && (
                    <a
                      href={initResult.checkoutUrl || initResult.approveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#B43E46] font-semibold hover:underline"
                    >
                      Open {currentGateway?.displayName} Checkout Page
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Transaction Verification Submission Form */}
          <form onSubmit={handleConfirmPayment} className="space-y-3 border-t border-stone-200 pt-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#2A1C19]">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Confirm & Verify Payment Receipt</span>
            </div>
            <p className="text-xs text-stone-600">
              After completing payment, enter your Transaction ID below so Finance Admin or automatic webhook verification unlocks your membership.
            </p>

            {submittedOk || account?.paymentStatus === 'pending' ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Verification submitted!</strong> Your transaction is queued for server/admin verification. Access activates once confirmed.
                </div>
              </div>
            ) : null}

            {errorMsg && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-800">
                {errorMsg}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={txId}
                onChange={(e) => setTxId(e.target.value)}
                placeholder={`${gateway.toUpperCase()} Transaction / Receipt ID`}
                required
                maxLength={120}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional payer phone / email note"
                maxLength={200}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !account}
              className="w-full py-2.5 px-4 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Submit Payment for Verification
            </button>
          </form>
        </>
      )}
    </div>
  );
};
