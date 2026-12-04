import React, { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from '../../utils/localDataStore';
import {
  History,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import {
  AuditLog,
  CouponCode,
  CurrencyCode,
  PricingPlan,
} from '../../types';
import {
  formatMoney,
  recordAuditLog,
  toDateObj,
} from '../../utils/adminDefaults';
import { AdminSettingsPricing } from './AdminSettingsPricing';

interface PricingManagementPanelProps {
  adminUid: string;
  adminEmail: string;
  adminRoleName: string;
  canEditPricing: boolean;
  canManageCoupons: boolean;
  plans: PricingPlan[];
  coupons: CouponCode[];
  auditLogs: AuditLog[];
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'ETB', 'EUR', 'GBP', 'KES', 'AED'];

export const PricingManagementPanel: React.FC<PricingManagementPanelProps> = ({
  adminUid,
  adminEmail,
  adminRoleName,
  canEditPricing,
  canManageCoupons,
  plans,
  coupons,
  auditLogs,
  onNotify,
}) => {
  const [subView, setSubView] = useState<'plans' | 'coupons' | 'history'>('plans');

  // Coupon form state
  const [couponCode, setCouponCode] = useState('');
  const [couponDesc, setCouponDesc] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('20');
  const [couponCurrency, setCouponCurrency] = useState<CurrencyCode>('USD');
  const [couponMaxUses, setCouponMaxUses] = useState('100');
  const [couponValidUntil, setCouponValidUntil] = useState('');
  const [couponPlans, setCouponPlans] = useState<string[]>([]);

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCoupons) return;
    const cleanCode = couponCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 2) {
      onNotify('error', 'Coupon code must be at least 2 alphanumeric characters.');
      return;
    }
    const val = Number(couponValue);
    if (Number.isNaN(val) || val <= 0) {
      onNotify('error', 'Coupon discount must be greater than 0.');
      return;
    }
    try {
      await setDoc(doc(db, 'coupons', cleanCode), {
        id: cleanCode,
        code: cleanCode,
        description: couponDesc.trim().slice(0, 200),
        discountType: couponType,
        discountValue: val,
        currency: couponCurrency,
        maxUses: Math.max(0, Math.round(Number(couponMaxUses) || 0)),
        usedCount: 0,
        validUntil: couponValidUntil,
        applicablePlanIds: couponPlans,
        isActive: true,
        createdBy: adminEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'CREATE_COUPON',
        targetType: 'coupon',
        targetId: cleanCode,
        summary: `Created coupon ${cleanCode} (${couponType === 'percent' ? `${val}%` : `${val} ${couponCurrency}`} off).`,
        newValue: { code: cleanCode, discountType: couponType, discountValue: val },
      });
      setCouponCode('');
      setCouponDesc('');
      onNotify('success', `Coupon ${cleanCode} created.`);
    } catch (err) {
      onNotify('error', 'Failed to create coupon.');
      handleFirestoreError(err, OperationType.CREATE, `coupons/${cleanCode}`);
    }
  };

  const handleToggleCoupon = async (c: CouponCode) => {
    if (!canManageCoupons) return;
    try {
      await updateDoc(doc(db, 'coupons', c.id), {
        isActive: !c.isActive,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: !c.isActive ? 'ACTIVATE_COUPON' : 'DEACTIVATE_COUPON',
        targetType: 'coupon',
        targetId: c.id,
        summary: `${!c.isActive ? 'Activated' : 'Deactivated'} coupon ${c.code}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `coupons/${c.id}`);
    }
  };

  const handleDeleteCoupon = async (c: CouponCode) => {
    if (!canManageCoupons) return;
    try {
      await deleteDoc(doc(db, 'coupons', c.id));
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'DELETE_COUPON',
        targetType: 'coupon',
        targetId: c.id,
        summary: `Deleted coupon ${c.code}.`,
      });
      onNotify('success', `Coupon ${c.code} deleted.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coupons/${c.id}`);
    }
  };

  const priceLogs = auditLogs.filter(
    (l) => l.targetType === 'pricingPlan' || l.targetType === 'coupon'
  );

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-white/10">
          {[
            { id: 'plans', label: `Subscription Plans (${plans.length})`, icon: Sparkles },
            { id: 'coupons', label: `Coupons & Promos (${coupons.length})`, icon: Tag },
            { id: 'history', label: `Price Change History (${priceLogs.length})`, icon: History },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubView(item.id as typeof subView)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  subView === item.id
                    ? 'bg-white dark:bg-[#2A1C19] text-[#2A1C19] dark:text-white shadow-sm'
                    : 'text-stone-600 dark:text-stone-300 hover:text-[#2A1C19] dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Plans View delegated to Firestore-backed AdminSettingsPricing */}
      {subView === 'plans' && (
        <AdminSettingsPricing
          adminUid={adminUid}
          adminEmail={adminEmail}
          adminRoleName={adminRoleName}
          canEditPricing={canEditPricing}
          onNotify={onNotify}
          embedded
        />
      )}

      {/* Coupons View */}
      {subView === 'coupons' && (
        <div className="grid lg:grid-cols-12 gap-6">
          {canManageCoupons && (
            <form
              onSubmit={handleCreateCoupon}
              className="lg:col-span-5 bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-5 space-y-4 h-fit"
            >
              <h3 className="text-base font-bold text-[#2A1C19] dark:text-white">
                Create Coupon / Promo Code
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    Coupon Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={32}
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="COTTAGE20"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    Discount Type
                  </label>
                  <select
                    value={couponType}
                    onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed Amount</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    Value
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0.01}
                    required
                    value={couponValue}
                    onChange={(e) => setCouponValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                    Currency
                  </label>
                  <select
                    value={couponCurrency}
                    onChange={(e) => setCouponCurrency(e.target.value as CurrencyCode)}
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
                    Max Uses
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={couponMaxUses}
                    onChange={(e) => setCouponMaxUses(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Expiration Date (optional)
                </label>
                <input
                  type="date"
                  value={couponValidUntil}
                  onChange={(e) => setCouponValidUntil(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Applicable Plans (leave unchecked for all)
                </label>
                <div className="flex flex-wrap gap-2">
                  {plans.map((p) => {
                    const checked = couponPlans.includes(p.id);
                    return (
                      <label key={p.id} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setCouponPlans((prev) =>
                              e.target.checked ? [...prev, p.id] : prev.filter((x) => x !== p.id)
                            )
                          }
                          className="accent-[#B43E46]"
                        />
                        {p.name}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={couponDesc}
                  onChange={(e) => setCouponDesc(e.target.value)}
                  placeholder="Holiday welcome promotion"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-semibold cursor-pointer"
              >
                Create Coupon Code
              </button>
            </form>
          )}

          <div
            className={`${
              canManageCoupons ? 'lg:col-span-7' : 'lg:col-span-12'
            } bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden`}
          >
            <div className="p-4 border-b border-stone-200 dark:border-white/10">
              <h3 className="font-bold text-sm text-[#2A1C19] dark:text-white">
                Active & Scheduled Promotional Coupons
              </h3>
            </div>
            <div className="divide-y divide-stone-100 dark:divide-white/10">
              {coupons.length === 0 ? (
                <div className="p-8 text-center text-sm text-stone-500">
                  No coupon codes created yet.
                </div>
              ) : (
                coupons.map((c) => (
                  <div key={c.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-[#B43E46] dark:text-[#F4A259]">
                          {c.code}
                        </span>
                        <span className="text-xs text-stone-500 dark:text-stone-400">
                          {c.discountType === 'percent'
                            ? `${c.discountValue}% off`
                            : `${formatMoney(c.discountValue, c.currency)} off`}{' '}
                          · {c.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <div className="text-xs text-stone-600 dark:text-stone-300 tabular-nums">
                        Uses: {c.usedCount}/{c.maxUses || '∞'}
                        {c.validUntil ? ` · Expires ${c.validUntil}` : ''}
                        {c.description ? ` · ${c.description}` : ''}
                      </div>
                    </div>
                    {canManageCoupons && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleCoupon(c)}
                          className="px-3 py-1.5 rounded-lg border border-stone-200 dark:border-white/15 text-xs font-semibold cursor-pointer"
                        >
                          {c.isActive ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCoupon(c)}
                          aria-label={`Delete coupon ${c.code}`}
                          className="p-1.5 text-stone-400 hover:text-[#E86F52] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Price Change History View */}
      {subView === 'history' && (
        <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-stone-200 dark:border-white/10">
            <h3 className="font-bold text-sm text-[#2A1C19] dark:text-white">
              Price & Promotion Change History
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FBF8F5] dark:bg-white/5 border-b border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Administrator</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                  <th className="px-4 py-3 font-semibold">Old → New</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-white/10">
                {priceLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-stone-500">
                      No pricing edits recorded yet.
                    </td>
                  </tr>
                ) : (
                  priceLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-stone-50/70 dark:hover:bg-white/5">
                      <td className="px-4 py-3 tabular-nums text-stone-500 whitespace-nowrap">
                        {toDateObj(log.createdAt)?.toLocaleString() || 'Pending'}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#2A1C19] dark:text-white">
                        {log.actorEmail}
                      </td>
                      <td className="px-4 py-3 font-mono text-[#B43E46] dark:text-[#F4A259]">
                        {log.action}
                      </td>
                      <td className="px-4 py-3 text-stone-700 dark:text-stone-200">{log.summary}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-stone-500 max-w-xs truncate">
                        {log.oldValue ? `${log.oldValue} → ` : ''}
                        {log.newValue || ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
