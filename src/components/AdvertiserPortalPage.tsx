import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Loader2,
  Megaphone,
  PauseCircle,
  PlayCircle,
  Printer,
  ShieldCheck,
  Tag,
  Upload,
} from 'lucide-react';
import { auth, db } from '../firebase';
import {
  AdCampaign,
  AdPlacement,
  AdPricingModel,
  AdvertiserProfile,
  AppSettings,
  CurrencyCode,
  PaymentGatewayProvider,
  PrivateAccount,
} from '../types';
import { formatMoney, STARTER_AD_PLACEMENTS } from '../utils/adminDefaults';
import { uploadUserFileToFirebase } from '../utils/firebaseFiles';

interface AdvertiserPortalPageProps {
  account: PrivateAccount | null;
  placements: AdPlacement[];
  settings: AppSettings;
  onRequireAuth: () => void;
}

function addDaysIso(baseDate: string, days: number): string {
  const d = new Date(`${baseDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return baseDate;
  d.setUTCDate(d.getUTCDate() + Math.max(1, days));
  return d.toISOString().slice(0, 10);
}

export const AdvertiserPortalPage: React.FC<AdvertiserPortalPageProps> = ({
  account,
  placements,
  settings,
  onRequireAuth,
}) => {
  const activePlacements = useMemo(() => {
    const base = placements.length > 0 ? placements : (STARTER_AD_PLACEMENTS as AdPlacement[]);
    return base.filter((p) => p.enabled !== false).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [placements]);

  const [myCampaigns, setMyCampaigns] = useState<AdCampaign[]>([]);
  const [adStats, setAdStats] = useState<Record<string, { impressions: number; clicks: number }>>({});
  const [profile, setProfile] = useState<AdvertiserProfile | null>(null);
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [placementId, setPlacementId] = useState(activePlacements[0]?.id || 'top_header_banner');
  const [pricingModel, setPricingModel] = useState<AdPricingModel>('weekly');
  const [durationCount, setDurationCount] = useState(1);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.defaultCurrency || 'USD');
  const [couponCode, setCouponCode] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));

  const [title, setTitle] = useState('');
  const [headline, setHeadline] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Learn More');
  const [targetUrl, setTargetUrl] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'gif' | 'video'>('image');
  const [deviceVisibility, setDeviceVisibility] = useState<Array<'desktop' | 'tablet' | 'mobile'>>([
    'desktop',
    'tablet',
    'mobile',
  ]);
  const [gateway, setGateway] = useState<PaymentGatewayProvider>('paypal');
  const [paymentRef, setPaymentRef] = useState('');

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [invoiceCampaign, setInvoiceCampaign] = useState<AdCampaign | null>(null);

  const [quote, setQuote] = useState<{
    baseAmount: number;
    discountAmount: number;
    taxAmount: number;
    totalAmount: number;
  } | null>(null);

  const selectedPlacement = useMemo(
    () => activePlacements.find((p) => p.id === placementId) || activePlacements[0],
    [activePlacements, placementId]
  );

  // Subscribe to advertiser profile & own campaigns
  useEffect(() => {
    if (!account) {
      setMyCampaigns([]);
      return;
    }
    const unsubProf = onSnapshot(doc(db, 'advertiserProfiles', account.uid), (snap) => {
      if (snap.exists()) {
        const d = snap.data() as AdvertiserProfile;
        setProfile(d);
        setCompanyName(d.companyName || '');
        setContactName(d.contactName || '');
        setWebsiteUrl(d.websiteUrl || '');
      }
    });
    const unsubCamps = onSnapshot(
      query(collection(db, 'adCampaigns'), where('advertiserUid', '==', account.uid)),
      (snap) => {
        setMyCampaigns(snap.docs.map((d) => d.data() as AdCampaign));
      }
    );
    return () => {
      unsubProf();
      unsubCamps();
    };
  }, [account?.uid]);

  useEffect(() => {
    fetch('/api/ads/stats')
      .then((r) => (r.ok ? r.json() : { metrics: {} }))
      .then((d: { metrics?: Record<string, { impressions: number; clicks: number }> }) => {
        if (d.metrics) setAdStats(d.metrics);
      })
      .catch(() => {});
  }, []);

  // Calculate price preview + authoritative backend quote when signed in
  const clientBreakdown = useMemo(() => {
    if (!selectedPlacement) return { base: 0, discount: 0, tax: 0, total: 0 };
    const rate = settings.etbPerUsdRate || 125;
    let unitUsd = selectedPlacement.dailyPriceUsd;
    if (pricingModel === 'weekly') unitUsd = selectedPlacement.weeklyPriceUsd;
    else if (pricingModel === 'monthly') unitUsd = selectedPlacement.monthlyPriceUsd;
    else if (pricingModel === 'cpm') unitUsd = selectedPlacement.cpmPriceUsd;

    const unit = currency === 'ETB' ? Math.round(unitUsd * rate) : unitUsd;
    const base = Number((unit * Math.max(1, durationCount)).toFixed(2));
    return { base, discount: 0, tax: 0, total: base };
  }, [selectedPlacement, pricingModel, durationCount, currency, settings.etbPerUsdRate]);

  useEffect(() => {
    if (!account || !selectedPlacement) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const res = await fetch('/api/ads/calculate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            placementId: selectedPlacement.id,
            pricingModel,
            durationCount,
            currency,
            couponCode,
          }),
        });
        if (res.ok && !cancelled) {
          const d = await res.json();
          setQuote({
            baseAmount: d.baseAmount,
            discountAmount: d.discountAmount,
            taxAmount: d.taxAmount,
            totalAmount: d.totalAmount,
          });
        }
      } catch {
        // fallback to clientBreakdown
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [account?.uid, selectedPlacement?.id, pricingModel, durationCount, currency, couponCode]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      onRequireAuth();
      return;
    }
    if (!companyName.trim() || !contactName.trim()) {
      setErrorMsg('Company name and contact name are required.');
      return;
    }
    setSavingProfile(true);
    setErrorMsg('');
    try {
      await setDoc(doc(db, 'advertiserProfiles', account.uid), {
        uid: account.uid,
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        contactEmail: account.email,
        websiteUrl: websiteUrl.trim(),
        isSuspended: profile?.isSuspended ?? false,
        createdAt: profile?.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFeedback('Advertiser profile saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save advertiser profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadCreative = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!account) {
      onRequireAuth();
      return;
    }
    setUploading(true);
    setErrorMsg('');
    try {
      const uploaded = await uploadUserFileToFirebase(file, {
        category: 'ad_creative',
      });
      setMediaUrl(uploaded.downloadUrl);
      if (uploaded.mediaType === 'gif' || file.type === 'image/gif') setMediaType('gif');
      else if (uploaded.mediaType === 'video' || file.type.startsWith('video/')) setMediaType('video');
      else setMediaType('image');
      setFeedback(`Creative uploaded to Firebase Storage (${uploaded.originalName}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleBookCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account) {
      onRequireAuth();
      return;
    }
    if (!selectedPlacement) return;
    if (!title.trim() || !targetUrl.trim() || !mediaUrl.trim()) {
      setErrorMsg('Campaign title, destination URL, and banner/video creative are required.');
      return;
    }
    if (!/^https?:\/\//i.test(targetUrl.trim())) {
      setErrorMsg('Destination URL must start with https:// or http://');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const days =
        pricingModel === 'daily'
          ? durationCount
          : pricingModel === 'weekly'
          ? durationCount * 7
          : pricingModel === 'monthly'
          ? durationCount * 30
          : 30;
      const endDate = addDaysIso(startDate, days);
      const ref = doc(collection(db, 'adCampaigns'));
      const invoiceNumber = `INV-AD-${Date.now().toString(36).toUpperCase()}`;

      const cleanRef = paymentRef.trim();
      const baseAmount = quote?.baseAmount ?? clientBreakdown.base;
      const discountAmount = quote?.discountAmount ?? clientBreakdown.discount;
      const taxAmount = quote?.taxAmount ?? clientBreakdown.tax;
      const totalAmount = quote?.totalAmount ?? clientBreakdown.total;

      await setDoc(ref, {
        id: ref.id,
        advertiserUid: account.uid,
        advertiserEmail: account.email,
        companyName: companyName.trim() || account.email.split('@')[0],
        placementId: selectedPlacement.id,
        slotKey: selectedPlacement.slotKey,
        placementName: selectedPlacement.name,
        title: title.trim().slice(0, 120),
        headline: headline.trim().slice(0, 200),
        ctaLabel: ctaLabel.trim().slice(0, 40) || 'Learn More',
        targetUrl: targetUrl.trim().slice(0, 1000),
        openInNewTab: true,
        mediaUrl: mediaUrl.trim().slice(0, 1000),
        mediaType,
        deviceVisibility,
        pricingModel,
        durationCount,
        targetImpressions: pricingModel === 'cpm' ? durationCount * 1000 : 0,
        weight: 1,
        currency,
        baseAmount,
        discountAmount,
        taxAmount,
        totalAmount,
        couponCode: couponCode.trim().toUpperCase(),
        paymentGateway: gateway,
        paymentReference: cleanRef,
        paymentStatus: cleanRef ? 'pending' : 'unpaid',
        status: cleanRef ? 'pending_approval' : 'pending_payment',
        startDate,
        endDate,
        impressions: 0,
        clicks: 0,
        invoiceNumber,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      setFeedback(
        cleanRef
          ? `Ad booking ${invoiceNumber} submitted with payment ref ${cleanRef}. Pending Admin review.`
          : `Ad booking ${invoiceNumber} saved. Complete PayPal/gateway checkout and submit your transaction reference.`
      );
      setTitle('');
      setHeadline('');
      setTargetUrl('');
      setMediaUrl('');
      setPaymentRef('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create ad booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePause = async (c: AdCampaign) => {
    if (c.status !== 'active' && c.status !== 'paused') return;
    await updateDoc(doc(db, 'adCampaigns', c.id), {
      status: c.status === 'active' ? 'paused' : 'active',
      updatedAt: serverTimestamp(),
    });
  };

  const paypalLink = settings.paypalLink || 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU';
  const paypalButtonId = settings.paypalHostedButtonId || 'E5UA4KSL9FVFU';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      {/* Hero */}
      <section className="rounded-3xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xs">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B43E46]/10 text-[#B43E46] dark:text-[#F4A259] text-xs font-bold">
            <Megaphone className="w-4 h-4" />
            COTTAGE Global Advertising Portal
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#2A1C19] dark:text-white tracking-tight">
            Promote your brand across verified global communities
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-300">
            Book Desktop, Mobile, Sidebar, Pop-Up, or Video banners with transparent Daily, Weekly, Monthly, and CPM rates, real-time bot-filtered impression tracking, and instant invoice generation.
          </p>
        </div>
        {!account && (
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-5 py-3 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] shrink-0 cursor-pointer touch-target"
          >
            Sign In to Book Ad Slots
          </button>
        )}
      </section>

      {/* Rate Card Overview */}
      <section className="space-y-4">
        <h2 className="text-xl font-extrabold text-[#2A1C19] dark:text-white">
          Available Ad Placements & Rates
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {activePlacements.map((p) => {
            const rate = settings.etbPerUsdRate || 125;
            const selected = placementId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlacementId(p.id)}
                className={`text-left p-5 rounded-2xl border transition-colors cursor-pointer ${
                  selected
                    ? 'border-[#B43E46] bg-[#B43E46]/5 dark:bg-[#B43E46]/15'
                    : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#261B18] hover:border-[#B43E46]/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="font-bold text-sm text-[#2A1C19] dark:text-white">{p.name}</span>
                  <span className="text-[11px] font-semibold uppercase text-stone-500">
                    {p.deviceTarget}
                  </span>
                </div>
                <p className="text-xs text-stone-500 dark:text-stone-400 mb-3">{p.description}</p>
                <div className="grid grid-cols-2 gap-1.5 text-xs tabular-nums">
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-stone-800">
                    Daily: <strong>${p.dailyPriceUsd}</strong> / {Math.round(p.dailyPriceUsd * rate)} ETB
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-stone-800">
                    Weekly: <strong>${p.weeklyPriceUsd}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-stone-800">
                    Monthly: <strong>${p.monthlyPriceUsd}</strong>
                  </div>
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-stone-800">
                    CPM (/1k): <strong>${p.cpmPriceUsd}</strong>
                  </div>
                </div>
                <div className="text-[11px] text-stone-400 mt-2">
                  Recommended size: {p.recommendedDimensions}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Booking Form + Advertiser Profile */}
      <section className="grid lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleBookCampaign}
          className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-6 space-y-5 shadow-xs"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-lg font-extrabold text-[#2A1C19] dark:text-white">
              Create & Pay Ad Campaign
            </h2>
            <div className="flex gap-1 bg-stone-100 dark:bg-stone-800 p-1 rounded-lg">
              {(['USD', 'ETB'] as CurrencyCode[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrency(c)}
                  className={`px-3 py-1 rounded-md text-xs font-bold cursor-pointer ${
                    currency === c
                      ? 'bg-white dark:bg-stone-700 text-[#2A1C19] dark:text-white shadow-xs'
                      : 'text-stone-500'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}
          {feedback && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                Placement Position
              </label>
              <select
                value={placementId}
                onChange={(e) => setPlacementId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
              >
                {activePlacements.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.recommendedDimensions})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                Campaign Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Summer International Travel Deals"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                Pricing Model
              </label>
              <select
                value={pricingModel}
                onChange={(e) => setPricingModel(e.target.value as AdPricingModel)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
              >
                <option value="daily">Per Day (${selectedPlacement?.dailyPriceUsd}/day)</option>
                <option value="weekly">Per Week (${selectedPlacement?.weeklyPriceUsd}/week)</option>
                <option value="monthly">Per Month (${selectedPlacement?.monthlyPriceUsd}/month)</option>
                <option value="cpm">CPM (${selectedPlacement?.cpmPriceUsd} / 1,000 views)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                {pricingModel === 'cpm' ? 'Thousands of Impressions' : `Number of ${pricingModel} units`}
              </label>
              <input
                type="number"
                min={1}
                max={365}
                value={durationCount}
                onChange={(e) => setDurationCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                Destination URL
              </label>
              <input
                type="url"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://your-business.com/landing"
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600 dark:text-stone-300 mb-1">
                Optional Headline & CTA Button
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="Short tagline"
                  className="px-3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                />
                <input
                  type="text"
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="CTA text"
                  className="px-3 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Media Upload */}
          <div className="rounded-xl border border-dashed border-stone-300 dark:border-stone-700 p-4 space-y-3 bg-[#FBF8F5]/70 dark:bg-stone-900/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-stone-700 dark:text-stone-200">
                Banner Image / GIF / Video Creative ({selectedPlacement?.recommendedDimensions})
              </div>
              <label className="px-3.5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-bold hover:bg-[#963138] inline-flex items-center gap-1.5 cursor-pointer">
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                {uploading ? 'Uploading...' : 'Upload Creative'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                  className="hidden"
                  onChange={handleUploadCreative}
                />
              </label>
            </div>
            <input
              type="text"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="Uploaded creative URL or direct HTTPS image/video link"
              className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs"
            />
            {mediaUrl && (
              <div className="rounded-xl overflow-hidden border border-stone-200 bg-white max-h-48">
                {mediaType === 'video' ? (
                  <video src={mediaUrl} controls muted className="w-full max-h-48 object-cover" />
                ) : (
                  <img src={mediaUrl} alt="Banner preview" className="w-full max-h-48 object-contain" />
                )}
              </div>
            )}
          </div>

          {/* Device Visibility & Coupon */}
          <div className="grid sm:grid-cols-2 gap-4 items-center">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-stone-600 dark:text-stone-300">Show on:</span>
              {(['desktop', 'tablet', 'mobile'] as const).map((dev) => {
                const on = deviceVisibility.includes(dev);
                return (
                  <button
                    key={dev}
                    type="button"
                    onClick={() => {
                      if (on && deviceVisibility.length > 1) {
                        setDeviceVisibility(deviceVisibility.filter((d) => d !== dev));
                      } else if (!on) {
                        setDeviceVisibility([...deviceVisibility, dev]);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg border font-semibold capitalize cursor-pointer ${
                      on
                        ? 'bg-[#B43E46] text-white border-[#B43E46]'
                        : 'bg-white dark:bg-stone-800 text-stone-600 border-stone-200'
                    }`}
                  >
                    {dev}
                  </button>
                );
              })}
            </div>
            <div className="relative">
              <Tag className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Promo / Coupon code (optional)"
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-xs font-mono uppercase"
              />
            </div>
          </div>

          {/* Authoritative Cost Breakdown */}
          <div className="rounded-xl bg-[#FBF8F5] dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 p-4 space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-stone-600 dark:text-stone-300">
                Base ({selectedPlacement?.name} · {durationCount} × {pricingModel})
              </span>
              <span className="font-bold">
                {formatMoney(quote?.baseAmount ?? clientBreakdown.base, currency)}
              </span>
            </div>
            {(quote?.discountAmount ?? 0) > 0 && (
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>Coupon Discount</span>
                <span>-{formatMoney(quote?.discountAmount ?? 0, currency)}</span>
              </div>
            )}
            {(quote?.taxAmount ?? 0) > 0 && (
              <div className="flex justify-between text-stone-600">
                <span>Tax</span>
                <span>{formatMoney(quote?.taxAmount ?? 0, currency)}</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-extrabold pt-2 border-t border-stone-200 dark:border-stone-700">
              <span>Total Advertising Fee</span>
              <span>{formatMoney(quote?.totalAmount ?? clientBreakdown.total, currency)}</span>
            </div>
          </div>

          {/* Payment Selection & Single PayPal Button + Transaction Ref */}
          <div className="rounded-xl border border-stone-200 dark:border-stone-700 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-stone-600 dark:text-stone-300 flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-[#B43E46]" /> Payment Method
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(['paypal', 'chapa', 'telebirr', 'cbe_birr'] as PaymentGatewayProvider[]).map((gw) => (
                  <button
                    key={gw}
                    type="button"
                    onClick={() => setGateway(gw)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase cursor-pointer ${
                      gateway === gw
                        ? 'bg-[#B43E46] text-white'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-600'
                    }`}
                  >
                    {gw.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            {gateway === 'paypal' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-stone-600 dark:text-stone-300">
                  Complete payment via PayPal Buy Now button, then enter your transaction ID below.
                </p>
                <form action={paypalLink} method="post" target="_blank" className="shrink-0">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-lg bg-[#FFD140] text-black font-bold text-sm hover:brightness-95 cursor-pointer"
                  >
                    Buy Now ({paypalButtonId.slice(0, 6)}…)
                  </button>
                </form>
              </div>
            )}

            <input
              type="text"
              value={paymentRef}
              onChange={(e) => setPaymentRef(e.target.value)}
              placeholder={`${gateway.toUpperCase()} Transaction / Receipt Reference ID (submit now or later)`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer touch-target"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Submit Campaign Booking & Verification
          </button>
        </form>

        {/* Advertiser Profile & Performance Card */}
        <div className="lg:col-span-4 space-y-6">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-center gap-2 font-bold text-base text-[#2A1C19] dark:text-white">
              <ShieldCheck className="w-5 h-5 text-[#B43E46]" />
              Advertiser Billing Profile
            </div>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Business / Brand Name"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
            />
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Primary Contact Person"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
            />
            <input
              type="url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://company-website.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-sm"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2.5 rounded-xl border border-[#B43E46] text-[#B43E46] text-xs font-bold hover:bg-[#B43E46]/5 cursor-pointer"
            >
              {savingProfile ? 'Saving...' : 'Save Advertiser Profile'}
            </button>
          </form>

          <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-6 space-y-3 shadow-xs">
            <div className="flex items-center gap-2 font-bold text-sm text-[#2A1C19] dark:text-white">
              <BarChart3 className="w-4 h-4 text-[#B43E46]" />
              Your Campaign Totals
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-stone-900">
                <div className="text-lg font-extrabold text-[#2A1C19] dark:text-white tabular-nums">
                  {myCampaigns.length}
                </div>
                <div className="text-[11px] text-stone-500">Campaigns</div>
              </div>
              <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-stone-900">
                <div className="text-lg font-extrabold text-[#B43E46] tabular-nums">
                  {myCampaigns.reduce(
                    (acc, c) => acc + Math.max(c.impressions || 0, adStats[c.id]?.impressions || 0),
                    0
                  )}
                </div>
                <div className="text-[11px] text-stone-500">Impressions</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* My Campaigns Table */}
      {account && (
        <section className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-6 space-y-4 shadow-xs">
          <h2 className="text-lg font-extrabold text-[#2A1C19] dark:text-white">
            Your Advertising Campaigns & Invoices
          </h2>
          {myCampaigns.length === 0 ? (
            <p className="text-xs text-stone-500">No ad bookings submitted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-700 text-stone-500">
                    <th className="py-2.5 pr-3">Campaign</th>
                    <th className="py-2.5 px-3">Slot</th>
                    <th className="py-2.5 px-3">Schedule</th>
                    <th className="py-2.5 px-3">Impr / Clicks (CTR)</th>
                    <th className="py-2.5 px-3">Total</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {myCampaigns.map((c) => {
                    const impr = Math.max(c.impressions || 0, adStats[c.id]?.impressions || 0);
                    const clicks = Math.max(c.clicks || 0, adStats[c.id]?.clicks || 0);
                    const ctr = impr > 0 ? ((clicks / impr) * 100).toFixed(2) : '0.00';
                    return (
                      <tr key={c.id} className="border-b border-stone-100 dark:border-stone-800">
                        <td className="py-3 pr-3 font-bold text-[#2A1C19] dark:text-white">
                          {c.title}
                          <div className="text-[11px] font-mono text-stone-400">{c.invoiceNumber}</div>
                        </td>
                        <td className="py-3 px-3">{c.placementName}</td>
                        <td className="py-3 px-3 tabular-nums">
                          {c.startDate} → {c.endDate}
                        </td>
                        <td className="py-3 px-3 tabular-nums">
                          {impr} / {clicks} ({ctr}%)
                        </td>
                        <td className="py-3 px-3 font-bold tabular-nums">
                          {formatMoney(c.totalAmount, c.currency)}
                        </td>
                        <td className="py-3 px-3">
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-100 dark:bg-stone-800 capitalize">
                            {c.status.replace(/_/g, ' ')}
                          </span>
                          {c.rejectionReason && (
                            <div className="text-[10px] text-rose-600 mt-0.5">{c.rejectionReason}</div>
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right space-x-2 whitespace-nowrap">
                          {(c.status === 'active' || c.status === 'paused') && (
                            <button
                              type="button"
                              onClick={() => handleTogglePause(c)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer"
                            >
                              {c.status === 'active' ? (
                                <>
                                  <PauseCircle className="w-3.5 h-3.5" /> Pause
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="w-3.5 h-3.5" /> Resume
                                </>
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInvoiceCampaign(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 hover:bg-stone-50 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" /> Invoice
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Printable Invoice Modal */}
      {invoiceCampaign && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4"
          onClick={() => setInvoiceCampaign(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-white p-7 text-[#2A1C19] space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold">COTTAGE Advertising Invoice</h3>
                <div className="text-xs font-mono text-stone-500">{invoiceCampaign.invoiceNumber}</div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print px-3 py-1.5 rounded-xl bg-[#B43E46] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print Invoice
              </button>
            </div>
            <div className="border-t border-b border-stone-200 py-3 text-xs space-y-1.5">
              <div><strong>Advertiser:</strong> {invoiceCampaign.companyName} ({invoiceCampaign.advertiserEmail})</div>
              <div><strong>Campaign:</strong> {invoiceCampaign.title}</div>
              <div><strong>Placement:</strong> {invoiceCampaign.placementName}</div>
              <div><strong>Schedule:</strong> {invoiceCampaign.startDate} to {invoiceCampaign.endDate}</div>
              <div><strong>Payment Reference:</strong> {invoiceCampaign.paymentReference || 'Pending'}</div>
            </div>
            <div className="text-sm flex justify-between font-extrabold tabular-nums">
              <span>Total</span>
              <span>{formatMoney(invoiceCampaign.totalAmount, invoiceCampaign.currency)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
