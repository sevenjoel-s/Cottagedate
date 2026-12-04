import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from '../../utils/localDataStore';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from '../../firebase';
import {
  BillingCycle,
  CurrencyCode,
  MembershipTier,
  PricingPlan,
} from '../../types';
import {
  formatMoney,
  recordAuditLog,
  STARTER_PRICING_PLANS,
} from '../../utils/adminDefaults';
import { ConfirmDialog } from './ConfirmDialog';

export interface AdminSettingsPricingProps {
  adminUid?: string;
  adminEmail?: string;
  adminRoleName?: string;
  canEditPricing?: boolean;
  onNotify?: (type: 'success' | 'error', msg: string) => void;
  embedded?: boolean;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'ETB', 'EUR', 'GBP', 'KES', 'AED'];
const CYCLES: BillingCycle[] = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'];
const TIERS: MembershipTier[] = ['gold', 'platinum', 'vip', 'free'];

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function createEmptyPlan(nextSortOrder: number): Omit<PricingPlan, 'createdAt' | 'updatedAt'> {
  return {
    id: `plan_${Date.now()}`,
    tierKey: 'gold',
    name: '',
    audience: 'For global members',
    description: '',
    billingCycle: 'monthly',
    currency: 'USD',
    price: 9.99,
    etbPrice: 1249,
    isActive: true,
    isFeatured: false,
    sortOrder: clampInt(nextSortOrder, 0, 1000, 10),
    freeTrialEnabled: false,
    trialDays: 0,
    promoLabel: '',
    promoDiscountPercent: 0,
    promoExpiresAt: '',
    taxPercent: 0,
    serviceFeePercent: 0,
    processingFeePercent: 0,
    processingFeeFixed: 0,
    autoRenewDefault: true,
    renewalPolicy: 'Auto-renews at locked price until cancelled.',
    cancellationPolicy: 'Cancel anytime; remains active until period ends.',
    refundPolicy: 'Refunds evaluated within 7 days of billing.',
    refundWindowDays: 7,
    applyPriceChangesToExisting: 'grandfathered',
    features: ['Unlimited messaging', 'Live chat translation', 'Voice & Video calls'],
  };
}

export const AdminSettingsPricing: React.FC<AdminSettingsPricingProps> = ({
  adminUid: propUid,
  adminEmail: propEmail,
  adminRoleName = 'Administrator',
  canEditPricing: propCanEdit,
  onNotify,
  embedded = false,
}) => {
  const [authUser, setAuthUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(() => Boolean(auth.currentUser));
  const [plans, setPlans] = useState<PricingPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [cycleFilter, setCycleFilter] = useState<'all' | BillingCycle>('all');

  const [editingPlan, setEditingPlan] = useState<Omit<PricingPlan, 'createdAt' | 'updatedAt'> | null>(
    null
  );
  const [isNewPlan, setIsNewPlan] = useState(false);
  const [featuresText, setFeaturesText] = useState('');
  const [saving, setSaving] = useState(false);
  const [localToast, setLocalToast] = useState<{ type: 'success' | 'error'; msg: string } | null>(
    null
  );

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    danger?: boolean;
    requirePhrase?: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const effectiveUid = propUid || authUser?.uid || '';
  const effectiveEmail = (propEmail || authUser?.email || '').toLowerCase();
  const canEditPricing =
    propCanEdit !== undefined
      ? propCanEdit
      : Boolean(authUser && authUser.emailVerified && isAuthorizedAdminEmail(effectiveEmail));

  const notify = (type: 'success' | 'error', msg: string) => {
    if (onNotify) {
      onNotify(type, msg);
      return;
    }
    setLocalToast({ type, msg });
    window.setTimeout(() => {
      setLocalToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Real-time Firestore listener for pricingPlans collection
  useEffect(() => {
    if (!authReady) return;
    setLoading(true);
    setFetchError(null);

    const isBootstrap = Boolean(authUser?.emailVerified && isAuthorizedAdminEmail(authUser.email));
    const plansSource = isBootstrap
      ? collection(db, 'pricingPlans')
      : query(collection(db, 'pricingPlans'), where('isActive', '==', true));

    const unsub = onSnapshot(
      plansSource,
      (snap) => {
        const loaded = snap.docs
          .map((d) => ({ ...(d.data() as PricingPlan), id: d.id }))
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        setPlans(loaded);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setFetchError('Unable to load pricing plans from Firestore.');
        handleFirestoreError(err, OperationType.LIST, 'pricingPlans');
      }
    );

    return () => unsub();
  }, [authReady, authUser?.uid, authUser?.email, authUser?.emailVerified]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return plans.filter((p) => {
      if (statusFilter === 'active' && !p.isActive) return false;
      if (statusFilter === 'inactive' && p.isActive) return false;
      if (cycleFilter !== 'all' && p.billingCycle !== cycleFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.tierKey.toLowerCase().includes(q) ||
        p.currency.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.audience || '').toLowerCase().includes(q)
      );
    });
  }, [plans, searchQuery, statusFilter, cycleFilter]);

  const openEditor = (plan?: PricingPlan) => {
    if (plan) {
      setIsNewPlan(false);
      setEditingPlan({
        id: plan.id,
        tierKey: plan.tierKey,
        name: plan.name,
        audience: plan.audience || '',
        description: plan.description || '',
        billingCycle: plan.billingCycle,
        currency: plan.currency,
        price: plan.price,
        etbPrice: plan.etbPrice,
        isActive: plan.isActive,
        isFeatured: Boolean(plan.isFeatured),
        sortOrder: plan.sortOrder ?? 1,
        freeTrialEnabled: Boolean(plan.freeTrialEnabled),
        trialDays: plan.trialDays ?? 0,
        promoLabel: plan.promoLabel || '',
        promoDiscountPercent: plan.promoDiscountPercent || 0,
        promoExpiresAt: plan.promoExpiresAt || '',
        taxPercent: plan.taxPercent || 0,
        serviceFeePercent: plan.serviceFeePercent || 0,
        processingFeePercent: plan.processingFeePercent || 0,
        processingFeeFixed: plan.processingFeeFixed || 0,
        autoRenewDefault: Boolean(plan.autoRenewDefault),
        renewalPolicy: plan.renewalPolicy || '',
        cancellationPolicy: plan.cancellationPolicy || '',
        refundPolicy: plan.refundPolicy || '',
        refundWindowDays: plan.refundWindowDays ?? 7,
        applyPriceChangesToExisting: plan.applyPriceChangesToExisting || 'grandfathered',
        features: plan.features || [],
      });
      setFeaturesText((plan.features || []).join('\n'));
    } else {
      const nextSort = plans.length > 0 ? Math.max(...plans.map((p) => p.sortOrder || 0)) + 1 : 1;
      const fresh = createEmptyPlan(nextSort);
      setIsNewPlan(true);
      setEditingPlan(fresh);
      setFeaturesText(fresh.features.join('\n'));
    }
  };

  const handleSeedStarterPlans = async () => {
    if (!canEditPricing || !effectiveUid) return;
    setSaving(true);
    try {
      for (const p of STARTER_PRICING_PLANS) {
        await setDoc(doc(db, 'pricingPlans', p.id), {
          ...p,
          lastEditedBy: effectiveEmail,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog({
        actorUid: effectiveUid,
        actorEmail: effectiveEmail,
        actorRole: adminRoleName,
        action: 'SEED_STARTER_PLANS',
        targetType: 'pricingPlan',
        targetId: 'starter_bundle',
        summary: 'Initialized editable starter subscription plans (Free, Gold, Premium, Platinum).',
      });
      notify('success', 'Starter pricing plans (including Free Plan) saved to Firestore.');
    } catch (err) {
      notify('error', 'Failed to initialize starter pricing plans.');
      handleFirestoreError(err, OperationType.CREATE, 'pricingPlans');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedFreePlan = async () => {
    if (!canEditPricing || !effectiveUid) return;
    const freeStarter = STARTER_PRICING_PLANS.find((p) => p.tierKey === 'free');
    if (!freeStarter) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'pricingPlans', freeStarter.id), {
        ...freeStarter,
        lastEditedBy: effectiveEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: effectiveUid,
        actorEmail: effectiveEmail,
        actorRole: adminRoleName,
        action: 'CREATE_PRICING_PLAN',
        targetType: 'pricingPlan',
        targetId: freeStarter.id,
        summary: 'Added editable Free Plan ($0) to Firestore pricingPlans.',
        newValue: { name: freeStarter.name, price: 0, tierKey: 'free' },
      });
      notify('success', 'Free Plan ($0) added to Firestore pricingPlans.');
    } catch (err) {
      notify('error', 'Failed to add Free Plan.');
      handleFirestoreError(err, OperationType.CREATE, `pricingPlans/${freeStarter.id}`);
    } finally {
      setSaving(false);
    }
  };

  const executeSavePlan = async () => {
    if (!editingPlan || !canEditPricing || !effectiveUid) return;
    const trimmedName = editingPlan.name.trim().slice(0, 80);
    if (!trimmedName) {
      notify('error', 'Plan name is required.');
      return;
    }

    setSaving(true);
    try {
      const features = featuresText
        .split('\n')
        .map((f) => f.trim().slice(0, 140))
        .filter(Boolean)
        .slice(0, 15);

      const safePrice = clampFloat(editingPlan.price, 0, 1000000, 0);
      const safeEtbPrice = clampFloat(editingPlan.etbPrice, 0, 100000000, 0);
      const safeSortOrder = clampInt(editingPlan.sortOrder, 0, 1000, 1);
      const safeTrialDays = editingPlan.freeTrialEnabled
        ? clampInt(editingPlan.trialDays, 1, 365, 3)
        : 0;
      const safePromoDiscount = clampFloat(editingPlan.promoDiscountPercent, 0, 100, 0);
      const safeTax = clampFloat(editingPlan.taxPercent, 0, 100, 0);
      const safeServiceFee = clampFloat(editingPlan.serviceFeePercent, 0, 100, 0);
      const safeProcessingPercent = clampFloat(editingPlan.processingFeePercent, 0, 100, 0);
      const safeProcessingFixed = clampFloat(editingPlan.processingFeeFixed, 0, 10000, 0);
      const safeRefundWindow = clampInt(editingPlan.refundWindowDays, 0, 365, 7);

      const token = await auth.currentUser?.getIdToken();
      if (token) {
        const valRes = await fetch('/api/admin/pricing/validate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            price: safePrice,
            etbPrice: safeEtbPrice,
            currency: editingPlan.currency,
            billingCycle: editingPlan.billingCycle,
            taxPercent: safeTax,
            serviceFeePercent: safeServiceFee,
            processingFeePercent: safeProcessingPercent,
            trialDays: safeTrialDays,
          }),
        });
        const valData = (await valRes.json()) as { valid?: boolean; error?: string };
        if (!valRes.ok || !valData.valid) {
          notify('error', valData.error || 'Backend pricing validation failed.');
          setSaving(false);
          return;
        }
      }

      const existingPlan = plans.find((p) => p.id === editingPlan.id);
      const cleanId = editingPlan.id.replace(/[^a-zA-Z0-9_-]/g, '') || `plan_${Date.now()}`;

      const updatePayload = {
        id: cleanId,
        tierKey: editingPlan.tierKey,
        name: trimmedName,
        audience: (editingPlan.audience || '').trim().slice(0, 140),
        description: (editingPlan.description || '').trim().slice(0, 400),
        billingCycle: editingPlan.billingCycle,
        currency: editingPlan.currency,
        price: safePrice,
        etbPrice: safeEtbPrice,
        isActive: Boolean(editingPlan.isActive),
        isFeatured: Boolean(editingPlan.isFeatured),
        sortOrder: safeSortOrder,
        freeTrialEnabled: Boolean(editingPlan.freeTrialEnabled),
        trialDays: safeTrialDays,
        promoLabel: (editingPlan.promoLabel || '').trim().slice(0, 80),
        promoDiscountPercent: safePromoDiscount,
        promoExpiresAt: (editingPlan.promoExpiresAt || '').trim().slice(0, 64),
        taxPercent: safeTax,
        serviceFeePercent: safeServiceFee,
        processingFeePercent: safeProcessingPercent,
        processingFeeFixed: safeProcessingFixed,
        autoRenewDefault: Boolean(editingPlan.autoRenewDefault),
        renewalPolicy: (editingPlan.renewalPolicy || '').trim().slice(0, 400),
        cancellationPolicy: (editingPlan.cancellationPolicy || '').trim().slice(0, 400),
        refundPolicy: (editingPlan.refundPolicy || '').trim().slice(0, 400),
        refundWindowDays: safeRefundWindow,
        applyPriceChangesToExisting: editingPlan.applyPriceChangesToExisting,
        features,
        lastEditedBy: effectiveEmail,
        updatedAt: serverTimestamp(),
      };

      if (isNewPlan || !existingPlan) {
        await setDoc(doc(db, 'pricingPlans', cleanId), {
          ...updatePayload,
          createdAt: serverTimestamp(),
        });
      } else {
        await updateDoc(doc(db, 'pricingPlans', cleanId), updatePayload);
      }

      await recordAuditLog({
        actorUid: effectiveUid,
        actorEmail: effectiveEmail,
        actorRole: adminRoleName,
        action: isNewPlan || !existingPlan ? 'CREATE_PRICING_PLAN' : 'UPDATE_PRICING_PLAN',
        targetType: 'pricingPlan',
        targetId: cleanId,
        summary:
          isNewPlan || !existingPlan
            ? `Created plan "${trimmedName}" at ${formatMoney(safePrice, editingPlan.currency)}/${editingPlan.billingCycle}`
            : `Updated plan "${trimmedName}" (${formatMoney(existingPlan.price, existingPlan.currency)} -> ${formatMoney(safePrice, editingPlan.currency)}/${editingPlan.billingCycle})`,
        oldValue: existingPlan
          ? {
              name: existingPlan.name,
              price: existingPlan.price,
              etbPrice: existingPlan.etbPrice,
              currency: existingPlan.currency,
              billingCycle: existingPlan.billingCycle,
              isActive: existingPlan.isActive,
            }
          : undefined,
        newValue: {
          name: trimmedName,
          price: safePrice,
          etbPrice: safeEtbPrice,
          currency: editingPlan.currency,
          billingCycle: editingPlan.billingCycle,
          isActive: Boolean(editingPlan.isActive),
        },
      });

      setEditingPlan(null);
      notify('success', `Saved "${trimmedName}" to Firestore pricingPlans.`);
    } catch (err) {
      notify('error', 'Failed to save pricing plan to Firestore.');
      handleFirestoreError(err, OperationType.WRITE, `pricingPlans/${editingPlan.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handlePlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan || !editingPlan.name.trim()) return;
    const existingPlan = plans.find((p) => p.id === editingPlan.id);
    const priceChanged =
      existingPlan &&
      (Number(existingPlan.price) !== Number(editingPlan.price) ||
        Number(existingPlan.etbPrice) !== Number(editingPlan.etbPrice) ||
        existingPlan.currency !== editingPlan.currency);

    if (priceChanged) {
      setConfirmState({
        open: true,
        title: `Confirm Price Change for ${editingPlan.name}`,
        description: `You are changing the price from ${formatMoney(
          existingPlan.price,
          existingPlan.currency
        )} (ETB ${existingPlan.etbPrice}) to ${formatMoney(
          Number(editingPlan.price),
          editingPlan.currency
        )} (ETB ${editingPlan.etbPrice}). Existing subscribers follow policy "${
          editingPlan.applyPriceChangesToExisting
        }".`,
        confirmLabel: 'Confirm & Update Live Price',
        requirePhrase: 'CONFIRM PRICE',
        onConfirm: async () => {
          setConfirmState(null);
          await executeSavePlan();
        },
      });
      return;
    }

    void executeSavePlan();
  };

  const handleTogglePlanActive = async (plan: PricingPlan) => {
    if (!canEditPricing || !effectiveUid) return;
    try {
      await updateDoc(doc(db, 'pricingPlans', plan.id), {
        isActive: !plan.isActive,
        lastEditedBy: effectiveEmail,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: effectiveUid,
        actorEmail: effectiveEmail,
        actorRole: adminRoleName,
        action: !plan.isActive ? 'ACTIVATE_PLAN' : 'DEACTIVATE_PLAN',
        targetType: 'pricingPlan',
        targetId: plan.id,
        summary: `${!plan.isActive ? 'Activated' : 'Deactivated'} pricing plan "${plan.name}".`,
        oldValue: { isActive: plan.isActive },
        newValue: { isActive: !plan.isActive },
      });
      notify('success', `${plan.name} ${!plan.isActive ? 'activated' : 'deactivated'}.`);
    } catch (err) {
      notify('error', 'Failed to update plan status.');
      handleFirestoreError(err, OperationType.UPDATE, `pricingPlans/${plan.id}`);
    }
  };

  const handleToggleFeatured = async (plan: PricingPlan) => {
    if (!canEditPricing || !effectiveUid) return;
    try {
      await updateDoc(doc(db, 'pricingPlans', plan.id), {
        isFeatured: !plan.isFeatured,
        lastEditedBy: effectiveEmail,
        updatedAt: serverTimestamp(),
      });
      notify(
        'success',
        `${plan.name} ${!plan.isFeatured ? 'marked as featured' : 'removed from featured'}.`
      );
    } catch (err) {
      notify('error', 'Failed to update featured flag.');
      handleFirestoreError(err, OperationType.UPDATE, `pricingPlans/${plan.id}`);
    }
  };

  const handleRequestDeletePlan = (plan: PricingPlan) => {
    if (!canEditPricing || !effectiveUid) return;
    setConfirmState({
      open: true,
      title: `Delete "${plan.name}"?`,
      description:
        'Deleting a pricing plan removes it from Firestore pricingPlans and public checkout. Historical receipts keep their locked snapshots.',
      confirmLabel: 'Delete Plan',
      danger: true,
      requirePhrase: 'DELETE',
      onConfirm: async () => {
        setConfirmState(null);
        try {
          await deleteDoc(doc(db, 'pricingPlans', plan.id));
          await recordAuditLog({
            actorUid: effectiveUid,
            actorEmail: effectiveEmail,
            actorRole: adminRoleName,
            action: 'DELETE_PRICING_PLAN',
            targetType: 'pricingPlan',
            targetId: plan.id,
            summary: `Deleted pricing plan "${plan.name}" (${formatMoney(plan.price, plan.currency)}).`,
            oldValue: { name: plan.name, price: plan.price, currency: plan.currency },
          });
          notify('success', `Deleted pricing plan "${plan.name}".`);
        } catch (err) {
          notify('error', 'Could not delete pricing plan.');
          handleFirestoreError(err, OperationType.DELETE, `pricingPlans/${plan.id}`);
        }
      },
    });
  };

  const activeCount = plans.filter((p) => p.isActive).length;

  return (
    <div className="space-y-5">
      {!embedded && localToast && (
        <div
          role="status"
          className={`px-4 py-3 rounded-xl text-xs font-semibold flex items-center justify-between ${
            localToast.type === 'success'
              ? 'bg-emerald-600 text-white'
              : 'bg-[#E86F52] text-white'
          }`}
        >
          <span>{localToast.msg}</span>
          <button
            type="button"
            onClick={() => setLocalToast(null)}
            className="opacity-80 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header & Controls */}
      <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#2A1C19] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#B43E46]" />
              Subscription Pricing Plans
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
              {plans.length} total · {activeCount} active in Firestore{' '}
              <code className="font-mono text-[11px] text-[#B43E46] dark:text-[#F4A259]">
                pricingPlans
              </code>
            </p>
          </div>

          {canEditPricing && (
            <div className="flex flex-wrap items-center gap-2">
              {plans.length === 0 && !loading && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSeedStarterPlans}
                  className="px-3.5 py-2 rounded-xl border border-[#B43E46] text-[#B43E46] dark:text-[#F4A259] dark:border-[#F4A259] text-xs font-semibold hover:bg-[#B43E46]/5 cursor-pointer disabled:opacity-50"
                >
                  Seed Starter Plans (Free / $9.99 / $14.99 / $19.99)
                </button>
              )}
              {plans.length > 0 && !loading && !plans.some((p) => p.tierKey === 'free') && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSeedFreePlan}
                  className="px-3.5 py-2 rounded-xl border border-[#B43E46] text-[#B43E46] dark:text-[#F4A259] dark:border-[#F4A259] text-xs font-semibold hover:bg-[#B43E46]/5 cursor-pointer disabled:opacity-50"
                >
                  + Add Free Plan ($0)
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditor()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add Subscription Plan
              </button>
            </div>
          )}
        </div>

        {/* Search & Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plan name, tier, currency..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-200 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210] text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210] text-xs font-medium"
            aria-label="Filter by status"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
          <select
            value={cycleFilter}
            onChange={(e) => setCycleFilter(e.target.value as typeof cycleFilter)}
            className="px-3 py-2 rounded-xl border border-stone-200 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210] text-xs font-medium"
            aria-label="Filter by billing cycle"
          >
            <option value="all">All Billing Cycles</option>
            {CYCLES.map((c) => (
              <option key={c} value={c}>
                {c.charAt(0).toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading / Error / Empty / Plan Cards */}
      {loading ? (
        <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-12 flex items-center justify-center gap-2 text-sm text-stone-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#B43E46]" />
          Loading pricing plans from Firestore...
        </div>
      ) : fetchError ? (
        <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 text-sm text-rose-700 dark:text-rose-300">
          {fetchError}
        </div>
      ) : filteredPlans.length === 0 ? (
        <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-10 text-center space-y-3">
          <h3 className="text-base font-bold text-[#2A1C19] dark:text-white">
            {plans.length === 0
              ? 'No pricing plans configured in Firestore yet'
              : 'No pricing plans match your filter'}
          </h3>
          <p className="text-sm text-stone-600 dark:text-stone-300 max-w-md mx-auto">
            {plans.length === 0
              ? 'Create a subscription plan or initialize editable starter plans. Changes sync immediately to Firestore pricingPlans.'
              : 'Clear your search query or status filter to view all subscription plans.'}
          </p>
          {plans.length === 0 && canEditPricing && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={handleSeedStarterPlans}
                className="px-5 py-2.5 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer disabled:opacity-50"
              >
                Initialize Starter Plans
              </button>
              <button
                type="button"
                onClick={() => openEditor()}
                className="px-5 py-2.5 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                Create Custom Plan
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPlans.map((p) => (
            <div
              key={p.id}
              className={`bg-white dark:bg-[#2A1C19] border rounded-2xl p-5 flex flex-col justify-between space-y-4 ${
                p.isActive
                  ? 'border-stone-200 dark:border-white/10'
                  : 'border-dashed border-stone-300 dark:border-white/15 opacity-75'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
                      {p.tierKey.toUpperCase()} · {p.billingCycle} ·{' '}
                      <span className={p.isActive ? 'text-emerald-600 font-semibold' : 'text-amber-600'}>
                        {p.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#2A1C19] dark:text-white mt-0.5 flex items-center gap-1.5">
                      <span>{p.name}</span>
                      {p.isFeatured && (
                        <Star className="w-3.5 h-3.5 text-[#F4A259] fill-[#F4A259] shrink-0" />
                      )}
                    </h3>
                  </div>
                  {p.promoLabel && (
                    <span className="text-[11px] font-semibold text-[#E86F52]">
                      {p.promoLabel}
                    </span>
                  )}
                </div>

                {p.description && (
                  <p className="text-xs text-stone-500 dark:text-stone-400 line-clamp-2">
                    {p.description}
                  </p>
                )}

                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold text-[#B43E46] dark:text-[#F4A259] tabular-nums">
                    {formatMoney(p.price, p.currency)}
                  </span>
                  <span className="text-xs text-stone-500 dark:text-stone-400 tabular-nums">
                    / {p.billingCycle} · ETB {(p.etbPrice || 0).toLocaleString()}
                  </span>
                </div>

                <div className="text-xs text-stone-600 dark:text-stone-300 space-y-1">
                  <div>
                    Trial:{' '}
                    <strong className="tabular-nums">
                      {p.freeTrialEnabled ? `${p.trialDays} days free` : 'None'}
                    </strong>
                    {' · '}
                    Promo:{' '}
                    <strong className="tabular-nums">
                      {p.promoDiscountPercent ? `${p.promoDiscountPercent}% off` : 'None'}
                    </strong>
                  </div>
                  <div className="tabular-nums">
                    Tax {p.taxPercent}% · Service {p.serviceFeePercent}% · Gateway{' '}
                    {p.processingFeePercent}% + {formatMoney(p.processingFeeFixed, p.currency)}
                  </div>
                  <div>
                    Existing subs:{' '}
                    <strong className="capitalize">
                      {(p.applyPriceChangesToExisting || 'grandfathered').replace(/_/g, ' ')}
                    </strong>
                  </div>
                </div>

                <ul className="space-y-1.5 pt-2 border-t border-stone-100 dark:border-white/10 text-xs text-stone-600 dark:text-stone-300">
                  {(p.features || []).slice(0, 4).map((f) => (
                    <li key={f} className="flex items-start gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {canEditPricing && (
                <div className="flex items-center justify-between gap-2 pt-3 border-t border-stone-100 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => openEditor(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-white/10 text-xs font-semibold text-[#2A1C19] dark:text-white hover:bg-stone-200/70 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleFeatured(p)}
                      title={p.isFeatured ? 'Unfeature plan' : 'Mark as featured'}
                      className={`p-1.5 rounded-lg border border-stone-200 dark:border-white/15 cursor-pointer ${
                        p.isFeatured
                          ? 'text-[#F4A259] bg-[#F4A259]/10'
                          : 'text-stone-400 hover:text-[#F4A259]'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePlanActive(p)}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-white/15 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer"
                    >
                      {p.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestDeletePlan(p)}
                      aria-label={`Delete ${p.name}`}
                      className="p-1.5 rounded-lg text-stone-400 hover:text-[#E86F52] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Subscription Plan Modal */}
      {editingPlan && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handlePlanSubmit}
            className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl max-w-3xl w-full p-6 shadow-2xl space-y-5 my-8 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#2A1C19] dark:text-white">
                {isNewPlan ? 'Add Subscription Plan' : `Edit Plan: ${editingPlan.name}`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Plan Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  placeholder="e.g. Premium Monthly"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Tier Mapping
                </label>
                <select
                  value={editingPlan.tierKey}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, tierKey: e.target.value as MembershipTier })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  {TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Billing Cycle
                </label>
                <select
                  value={editingPlan.billingCycle}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      billingCycle: e.target.value as BillingCycle,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  {CYCLES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Target Audience
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={editingPlan.audience}
                  onChange={(e) => setEditingPlan({ ...editingPlan, audience: e.target.value })}
                  placeholder="e.g. Most popular for serious matches"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Short Description
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={editingPlan.description}
                  onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                  placeholder="Summary shown on membership card"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Primary Currency
                </label>
                <select
                  value={editingPlan.currency}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, currency: e.target.value as CurrencyCode })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Price ({editingPlan.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={1000000}
                  required
                  value={editingPlan.price}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, price: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  ETB Price (Birr)
                </label>
                <input
                  type="number"
                  step="1"
                  min={0}
                  max={100000000}
                  required
                  value={editingPlan.etbPrice}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, etbPrice: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Sort Order
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={editingPlan.sortOrder}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, sortOrder: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
            </div>

            {/* Trial & Promotions */}
            <div className="grid sm:grid-cols-4 gap-3 pt-2 border-t border-stone-100 dark:border-white/10">
              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-200 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingPlan.freeTrialEnabled}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, freeTrialEnabled: e.target.checked })
                  }
                  className="accent-[#B43E46]"
                />
                Enable Free Trial
              </label>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Trial Days
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  disabled={!editingPlan.freeTrialEnabled}
                  value={editingPlan.trialDays}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, trialDays: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Promo Discount %
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={editingPlan.promoDiscountPercent || 0}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      promoDiscountPercent: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Promo Expiry Date
                </label>
                <input
                  type="date"
                  value={editingPlan.promoExpiresAt || ''}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, promoExpiresAt: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            {/* Taxes & Fees */}
            <div className="grid sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Tax / VAT %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={editingPlan.taxPercent}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, taxPercent: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Service Fee %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={editingPlan.serviceFeePercent}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      serviceFeePercent: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Processing Fee %
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  value={editingPlan.processingFeePercent}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      processingFeePercent: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Fixed Gateway Fee
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={10000}
                  value={editingPlan.processingFeeFixed}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      processingFeeFixed: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
            </div>

            {/* Policies & Existing Subscribers */}
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Existing Subscribers Policy
                </label>
                <select
                  value={editingPlan.applyPriceChangesToExisting}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      applyPriceChangesToExisting: e.target.value as
                        | 'grandfathered'
                        | 'with_notice_consent',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  <option value="grandfathered">Grandfathered (Never silently re-charge)</option>
                  <option value="with_notice_consent">Require Advance Notice & Consent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Refund Window (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={editingPlan.refundWindowDays}
                  onChange={(e) =>
                    setEditingPlan({
                      ...editingPlan,
                      refundWindowDays: Number(e.target.value),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Promo Label / Tag
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={editingPlan.promoLabel || ''}
                  onChange={(e) => setEditingPlan({ ...editingPlan, promoLabel: e.target.value })}
                  placeholder="e.g. Limited Offer"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Renewal Policy
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={editingPlan.renewalPolicy}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, renewalPolicy: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Cancellation Policy
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={editingPlan.cancellationPolicy}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, cancellationPolicy: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Refund Policy
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={editingPlan.refundPolicy}
                  onChange={(e) =>
                    setEditingPlan({ ...editingPlan, refundPolicy: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Included Features (one per line, max 15)
              </label>
              <textarea
                rows={3}
                value={featuresText}
                onChange={(e) => setFeaturesText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPlan.isActive}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, isActive: e.target.checked })
                    }
                    className="accent-[#B43E46]"
                  />
                  Active
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPlan.isFeatured}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, isFeatured: e.target.checked })
                    }
                    className="accent-[#B43E46]"
                  />
                  Featured
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPlan.autoRenewDefault}
                    onChange={(e) =>
                      setEditingPlan({ ...editingPlan, autoRenewDefault: e.target.checked })
                    }
                    className="accent-[#B43E46]"
                  />
                  Auto-renew default
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  className="px-4 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Save Plan to Firestore
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {confirmState && (
        <ConfirmDialog
          isOpen={confirmState.open}
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          requirePhrase={confirmState.requirePhrase}
          onConfirm={confirmState.onConfirm}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
};

export default AdminSettingsPricing;
