import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '../../utils/localDataStore';
import {
  CheckCircle2,
  Download,
  Megaphone,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { db } from '../../firebase';
import { AdCampaign, AdNetworkSettings, AdPlacement, AppSettings } from '../../types';
import {
  DEFAULT_AD_NETWORK_SETTINGS,
  downloadCsv,
  formatMoney,
  recordAuditLog,
  STARTER_AD_PLACEMENTS,
} from '../../utils/adminDefaults';

interface AdminAdsPanelProps {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  settings: AppSettings;
}

export const AdminAdsPanel: React.FC<AdminAdsPanelProps> = ({
  actorUid,
  actorEmail,
  actorRole,
  settings,
}) => {
  const [subTab, setSubTab] = useState<'campaigns' | 'placements' | 'networks'>('campaigns');
  const [placements, setPlacements] = useState<AdPlacement[]>([]);
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [adNetwork, setAdNetwork] = useState<AdNetworkSettings>(DEFAULT_AD_NETWORK_SETTINGS);
  const [stats, setStats] = useState<Record<string, { impressions: number; clicks: number }>>({});
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'adPlacements'), (snap) => {
      setPlacements(
        snap.docs.map((d) => d.data() as AdPlacement).sort((a, b) => a.sortOrder - b.sortOrder)
      );
    });
    const u2 = onSnapshot(collection(db, 'adCampaigns'), (snap) => {
      setCampaigns(snap.docs.map((d) => d.data() as AdCampaign));
    });
    const u3 = onSnapshot(doc(db, 'adNetworks', 'global'), (snap) => {
      if (snap.exists()) setAdNetwork(snap.data() as AdNetworkSettings);
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  useEffect(() => {
    fetch('/api/ads/stats')
      .then((r) => (r.ok ? r.json() : { metrics: {} }))
      .then((d: { metrics?: Record<string, { impressions: number; clicks: number }> }) => {
        if (d.metrics) setStats(d.metrics);
      })
      .catch(() => {});
  }, []);

  const seedPlacements = async () => {
    setSaving(true);
    try {
      for (const p of STARTER_AD_PLACEMENTS) {
        await setDoc(doc(db, 'adPlacements', p.id), {
          ...p,
          updatedBy: actorEmail,
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog({
        actorUid,
        actorEmail,
        actorRole,
        action: 'SEED_AD_PLACEMENTS',
        targetType: 'adPlacement',
        targetId: 'all',
        summary: 'Initialized starter ad placements & pricing schedule.',
      });
      setToast('Starter ad placements seeded to Firestore.');
    } finally {
      setSaving(false);
    }
  };

  const updatePlacementField = async (p: AdPlacement, patch: Partial<AdPlacement>) => {
    await setDoc(
      doc(db, 'adPlacements', p.id),
      {
        ...p,
        ...patch,
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'UPDATE_AD_PLACEMENT',
      targetType: 'adPlacement',
      targetId: p.id,
      summary: `Updated placement ${p.name}`,
      oldValue: { daily: p.dailyPriceUsd, weekly: p.weeklyPriceUsd, monthly: p.monthlyPriceUsd, enabled: p.enabled },
      newValue: patch,
    });
    setToast(`Saved ${p.name}`);
  };

  const handleCampaignDecision = async (
    c: AdCampaign,
    decision: 'active' | 'paused' | 'rejected' | 'refunded'
  ) => {
    let reason = c.rejectionReason || '';
    if (decision === 'rejected') {
      reason = 'Creative or destination URL did not pass moderation policy.';
    }
    await updateDoc(doc(db, 'adCampaigns', c.id), {
      status: decision,
      paymentStatus: decision === 'active' ? 'paid' : decision === 'refunded' ? 'refunded' : c.paymentStatus,
      rejectionReason: reason,
      approvedBy: actorEmail,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: `AD_${decision.toUpperCase()}`,
      targetType: 'adCampaign',
      targetId: c.id,
      summary: `Set campaign "${c.title}" to ${decision}`,
    });
    setToast(`Campaign "${c.title}" marked ${decision}.`);
  };

  const handleSaveNetworks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await setDoc(doc(db, 'adNetworks', 'global'), {
        ...adNetwork,
        id: 'global',
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid,
        actorEmail,
        actorRole,
        action: 'UPDATE_AD_NETWORKS',
        targetType: 'adNetwork',
        targetId: 'global',
        summary: 'Updated Google AdSense/AdMob and ad policy settings.',
      });
      setToast('Ad Network & Policy settings saved.');
    } finally {
      setSaving(false);
    }
  };

  const effectivePlacements =
    placements.length > 0 ? placements : (STARTER_AD_PLACEMENTS as AdPlacement[]);

  const filteredCampaigns = useMemo(
    () =>
      campaigns.filter((c) => (statusFilter === 'all' ? true : c.status === statusFilter)),
    [campaigns, statusFilter]
  );

  const revenueUsd = useMemo(() => {
    const rate = settings.etbPerUsdRate || 125;
    return campaigns
      .filter((c) => c.paymentStatus === 'paid' || c.status === 'active' || c.status === 'completed')
      .reduce(
        (acc, c) =>
          acc + (c.currency === 'ETB' ? (c.totalAmount || 0) / rate : c.totalAmount || 0),
        0
      );
  }, [campaigns, settings.etbPerUsdRate]);

  const totalImpressions = useMemo(
    () =>
      campaigns.reduce(
        (acc, c) => acc + Math.max(c.impressions || 0, stats[c.id]?.impressions || 0),
        0
      ),
    [campaigns, stats]
  );

  const totalClicks = useMemo(
    () =>
      campaigns.reduce(
        (acc, c) => acc + Math.max(c.clicks || 0, stats[c.id]?.clicks || 0),
        0
      ),
    [campaigns, stats]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2A1C19] dark:text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-[#F4A259]" />
            Advertising Manager & Revenue
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Manage ad slots, rates, campaign moderation, Google AdSense/AdMob configuration, and ad revenue.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'cottage-ad-campaigns.csv',
                ['Invoice', 'Company', 'Title', 'Slot', 'Status', 'Payment', 'Total', 'Currency', 'Impressions', 'Clicks'],
                campaigns.map((c) => [
                  c.invoiceNumber,
                  c.companyName,
                  c.title,
                  c.placementName,
                  c.status,
                  c.paymentStatus,
                  c.totalAmount,
                  c.currency,
                  Math.max(c.impressions || 0, stats[c.id]?.impressions || 0),
                  Math.max(c.clicks || 0, stats[c.id]?.clicks || 0),
                ])
              )
            }
            className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#261B18] border border-stone-300 dark:border-white/15 hover:bg-stone-50 dark:hover:bg-white/10 text-xs font-bold text-[#2A1C19] dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export Ads CSV
          </button>
          <button
            type="button"
            onClick={seedPlacements}
            disabled={saving}
            className="px-3.5 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} /> Sync Starter Slots
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-100">
          {toast}
        </div>
      )}

      {/* Revenue & Performance KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4">
          <div className="text-xs text-stone-500 dark:text-stone-300">Ad Revenue (USD eq.)</div>
          <div className="text-2xl font-extrabold text-[#B43E46] dark:text-[#F4A259] tabular-nums mt-1">
            {formatMoney(revenueUsd, 'USD')}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4">
          <div className="text-xs text-stone-500 dark:text-stone-300">Active / Pending Review</div>
          <div className="text-2xl font-extrabold text-[#2A1C19] dark:text-white tabular-nums mt-1">
            {campaigns.filter((c) => c.status === 'active').length} /{' '}
            <span className="text-[#E86F52]">
              {campaigns.filter((c) => c.status === 'pending_approval' || c.status === 'pending_payment').length}
            </span>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4">
          <div className="text-xs text-stone-500 dark:text-stone-300">Verified Impressions</div>
          <div className="text-2xl font-extrabold text-[#C84B31] dark:text-[#F4A259] tabular-nums mt-1">
            {totalImpressions.toLocaleString()}
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4">
          <div className="text-xs text-stone-500 dark:text-stone-300">Total Clicks (Avg CTR)</div>
          <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-1">
            {totalClicks} ({totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(2) : '0.00'}%)
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'campaigns', label: `Campaigns & Approvals (${campaigns.length})` },
            { id: 'placements', label: `Placements & Pricing (${effectivePlacements.length})` },
            { id: 'networks', label: 'Google AdSense / AdMob & Policies' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              subTab === t.id
                ? 'bg-[#B43E46] text-white'
                : 'bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:text-[#2A1C19] dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'campaigns' && (
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap gap-2">
            {['all', 'pending_approval', 'pending_payment', 'active', 'paused', 'rejected', 'completed'].map(
              (s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                    statusFilter === s
                      ? 'bg-[#F4A259] text-[#2A1C19]'
                      : 'bg-stone-100 dark:bg-white/10 text-stone-600 dark:text-stone-200'
                  }`}
                >
                  {s.replace(/_/g, ' ')}
                </button>
              )
            )}
          </div>

          {filteredCampaigns.length === 0 ? (
            <p className="text-xs text-stone-500 dark:text-stone-300">No campaigns match this filter.</p>
          ) : (
            <div className="space-y-3">
              {filteredCampaigns.map((c) => {
                const impr = Math.max(c.impressions || 0, stats[c.id]?.impressions || 0);
                const clicks = Math.max(c.clicks || 0, stats[c.id]?.clicks || 0);
                return (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3">
                      {c.mediaType === 'video' ? (
                        <video src={c.mediaUrl} className="w-24 h-16 rounded-lg object-cover bg-black shrink-0" muted />
                      ) : (
                        <img src={c.mediaUrl} alt={c.title} className="w-24 h-16 rounded-lg object-cover bg-stone-900 shrink-0" />
                      )}
                      <div className="space-y-1 text-xs">
                        <div className="font-bold text-[#2A1C19] dark:text-white text-sm">
                          {c.title} · <span className="text-[#B43E46] dark:text-[#F4A259]">{c.companyName}</span>
                        </div>
                        <div className="text-stone-600 dark:text-stone-300">
                          {c.placementName} · {c.startDate} → {c.endDate} · Ref: <span className="font-mono">{c.paymentReference || 'None'}</span>
                        </div>
                        <div className="text-stone-500 dark:text-stone-400">
                          {formatMoney(c.totalAmount, c.currency)} · Impr: {impr} · Clicks: {clicks} · Status:{' '}
                          <strong className="text-[#C84B31] dark:text-[#F4A259] uppercase">{c.status}</strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleCampaignDecision(c, 'active')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Activate
                      </button>
                      {c.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleCampaignDecision(c, 'paused')}
                          className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PauseCircle className="w-3.5 h-3.5" /> Pause
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCampaignDecision(c, 'active')}
                          className="px-3 py-1.5 rounded-lg bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" /> Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCampaignDecision(c, 'rejected')}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'placements' && (
        <div className="grid md:grid-cols-2 gap-4">
          {effectivePlacements.map((p) => (
            <div key={p.id} className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#2A1C19] dark:text-white">{p.name}</div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-300">
                    {p.recommendedDimensions} · Target: {p.deviceTarget}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updatePlacementField(p, { enabled: !p.enabled })}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                    p.enabled ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {p.enabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">Daily ($)</label>
                  <input
                    type="number"
                    step="0.5"
                    defaultValue={p.dailyPriceUsd}
                    onBlur={(e) =>
                      updatePlacementField(p, { dailyPriceUsd: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">Weekly ($)</label>
                  <input
                    type="number"
                    step="0.5"
                    defaultValue={p.weeklyPriceUsd}
                    onBlur={(e) =>
                      updatePlacementField(p, { weeklyPriceUsd: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">Monthly ($)</label>
                  <input
                    type="number"
                    step="1"
                    defaultValue={p.monthlyPriceUsd}
                    onBlur={(e) =>
                      updatePlacementField(p, { monthlyPriceUsd: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">CPM ($/1k)</label>
                  <input
                    type="number"
                    step="0.5"
                    defaultValue={p.cpmPriceUsd}
                    onBlur={(e) =>
                      updatePlacementField(p, { cpmPriceUsd: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white tabular-nums"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-3 text-[11px] text-stone-600 dark:text-stone-300">
                <label className="flex items-center gap-1">
                  Rotation:
                  <select
                    value={p.rotationMode}
                    onChange={(e) =>
                      updatePlacementField(p, { rotationMode: e.target.value as 'equal' | 'weighted' })
                    }
                    className="bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 rounded px-1.5 py-0.5 text-[#2A1C19] dark:text-white"
                  >
                    <option value="equal">Equal</option>
                    <option value="weighted">Weighted</option>
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  Fit:
                  <select
                    value={p.imageFit}
                    onChange={(e) =>
                      updatePlacementField(p, { imageFit: e.target.value as 'cover' | 'contain' })
                    }
                    className="bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 rounded px-1.5 py-0.5 text-[#2A1C19] dark:text-white"
                  >
                    <option value="cover">Cover</option>
                    <option value="contain">Contain</option>
                  </select>
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      {subTab === 'networks' && (
        <form
          onSubmit={handleSaveNetworks}
          className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-5 max-w-3xl"
        >
          <div className="flex items-center gap-2 text-base font-bold text-[#2A1C19] dark:text-white">
            <ShieldCheck className="w-5 h-5 text-[#B43E46] dark:text-[#F4A259]" />
            Google AdSense, AdMob & Brand Safety Configuration
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Configure external network IDs honestly based on your actual Google AdSense / AdMob account review state. AdSense slots only render on unfilled placements when Approval Status is set to <strong>Approved</strong>.
          </p>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="flex items-center gap-2 text-xs font-bold text-[#2A1C19] dark:text-white">
              <input
                type="checkbox"
                checked={adNetwork.adsenseEnabled}
                onChange={(e) => setAdNetwork({ ...adNetwork, adsenseEnabled: e.target.checked })}
                className="accent-[#B43E46]"
              />
              Enable Google AdSense Fallback
            </label>
            <div>
              <label className="block text-[11px] text-stone-600 dark:text-stone-300 mb-1">AdSense Approval Status</label>
              <select
                value={adNetwork.adsenseApprovalStatus}
                onChange={(e) =>
                  setAdNetwork({
                    ...adNetwork,
                    adsenseApprovalStatus: e.target.value as AdNetworkSettings['adsenseApprovalStatus'],
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              >
                <option value="not_configured">Not Configured</option>
                <option value="pending_review">Pending Google Review</option>
                <option value="approved">Approved by Google</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 dark:text-stone-300 mb-1">AdSense Publisher Client ID</label>
              <input
                type="text"
                value={adNetwork.adsenseClientId}
                onChange={(e) => setAdNetwork({ ...adNetwork, adsenseClientId: e.target.value })}
                placeholder="ca-pub-xxxxxxxxxxxxxxxx"
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 dark:text-stone-300 mb-1">Ad Revenue Tax (%)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={100}
                value={adNetwork.adRevenueTaxPercent}
                onChange={(e) =>
                  setAdNetwork({ ...adNetwork, adRevenueTaxPercent: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 dark:text-stone-300 mb-1">Google AdMob App ID (Native Mobile)</label>
              <input
                type="text"
                value={adNetwork.admobAppId}
                onChange={(e) => setAdNetwork({ ...adNetwork, admobAppId: e.target.value })}
                placeholder="ca-app-pub-xxxxxxxxxxxxxxxx~yyyyyyyyyy"
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 dark:text-stone-300 mb-1">AdMob Banner Unit ID</label>
              <input
                type="text"
                value={adNetwork.admobBannerUnitId}
                onChange={(e) => setAdNetwork({ ...adNetwork, admobBannerUnitId: e.target.value })}
                placeholder="ca-app-pub-xxxxxxxxxxxxxxxx/zzzzzzzzzz"
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-xs font-bold text-white cursor-pointer"
          >
            Save Ad Network Settings
          </button>
        </form>
      )}
    </div>
  );
};
