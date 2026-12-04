import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc } from '../../utils/localDataStore';
import { CheckCircle2, KeyRound, Plus, RefreshCw, ShieldCheck, Webhook } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { CurrencyCode, PaymentGatewayConfig, PaymentGatewayProvider } from '../../types';
import { DEFAULT_PAYMENT_GATEWAYS, recordAuditLog } from '../../utils/adminDefaults';
import { ConfirmDialog } from './ConfirmDialog';

interface PaymentGatewaysPanelProps {
  adminUid: string;
  adminEmail: string;
  adminRoleName: string;
  canManageGateways: boolean;
  gateways: PaymentGatewayConfig[];
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

interface GatewayHealth {
  paypal?: { restConfigured: boolean; mode: string };
  chapa?: { secretConfigured: boolean; webhookSecretConfigured: boolean };
  telebirr?: { secretConfigured: boolean };
  ebirr?: { secretConfigured: boolean };
  cbe_birr?: { secretConfigured: boolean };
  webhook?: { sharedSecretConfigured: boolean };
}

const CURRENCIES: CurrencyCode[] = ['USD', 'ETB', 'EUR', 'GBP', 'KES', 'AED'];

export const PaymentGatewaysPanel: React.FC<PaymentGatewaysPanelProps> = ({
  adminUid,
  adminEmail,
  adminRoleName,
  canManageGateways,
  gateways,
  onNotify,
}) => {
  const [health, setHealth] = useState<GatewayHealth>({});
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [editing, setEditing] = useState<PaymentGatewayConfig | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);

  const fetchHealth = async () => {
    setLoadingHealth(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/gateway-health', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setHealth((await res.json()) as GatewayHealth);
      }
    } finally {
      setLoadingHealth(false);
    }
  };

  useEffect(() => {
    if (canManageGateways) {
      void fetchHealth();
    }
  }, [canManageGateways]);

  const handleSeedGateways = async () => {
    if (!canManageGateways) return;
    try {
      for (const gw of DEFAULT_PAYMENT_GATEWAYS) {
        await setDoc(doc(db, 'paymentGateways', gw.id), {
          ...gw,
          updatedBy: adminEmail,
          updatedAt: serverTimestamp(),
        });
      }
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'SEED_PAYMENT_GATEWAYS',
        targetType: 'paymentGateway',
        targetId: 'all',
        summary: 'Initialized PayPal, Chapa, Telebirr, eBirr, and CBE Birr gateway configs.',
      });
      onNotify('success', 'Initialized modular payment gateways.');
    } catch (err) {
      onNotify('error', 'Failed to initialize payment gateways.');
      handleFirestoreError(err, OperationType.WRITE, 'paymentGateways');
    }
  };

  const executeSaveGateway = async () => {
    if (!editing || !canManageGateways) return;
    const prev = gateways.find((g) => g.id === editing.id);
    try {
      await setDoc(doc(db, 'paymentGateways', editing.id), {
        id: editing.id,
        provider: editing.provider,
        displayName: editing.displayName.trim(),
        enabled: editing.enabled,
        mode: editing.mode,
        supportedCurrencies: editing.supportedCurrencies,
        merchantId: (editing.merchantId || '').trim(),
        publicKey: (editing.publicKey || '').trim(),
        hostedLink: (editing.hostedLink || '').trim(),
        hostedButtonId: (editing.hostedButtonId || '').trim(),
        accountNumber: (editing.accountNumber || '').trim(),
        webhookUrl: (editing.webhookUrl || `/api/webhooks/${editing.provider}`).trim(),
        secretEnvKeys: editing.secretEnvKeys,
        supportsRefunds: editing.supportsRefunds,
        supportsWebhooks: editing.supportsWebhooks,
        instructions: (editing.instructions || '').trim(),
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'UPDATE_PAYMENT_GATEWAY',
        targetType: 'paymentGateway',
        targetId: editing.id,
        summary: `Updated ${editing.displayName} (${editing.enabled ? 'Enabled' : 'Disabled'}, ${editing.mode} mode).`,
        oldValue: prev ? { enabled: prev.enabled, mode: prev.mode, currencies: prev.supportedCurrencies } : undefined,
        newValue: {
          enabled: editing.enabled,
          mode: editing.mode,
          currencies: editing.supportedCurrencies,
        },
      });
      setEditing(null);
      setConfirmSave(false);
      onNotify('success', `Saved ${editing.displayName} configuration.`);
    } catch (err) {
      onNotify('error', 'Could not save gateway configuration.');
      handleFirestoreError(err, OperationType.WRITE, `paymentGateways/${editing.id}`);
    }
  };

  const getSecretStatus = (provider: PaymentGatewayProvider): boolean => {
    switch (provider) {
      case 'paypal':
        return Boolean(health.paypal?.restConfigured);
      case 'chapa':
        return Boolean(health.chapa?.secretConfigured);
      case 'telebirr':
        return Boolean(health.telebirr?.secretConfigured);
      case 'ebirr':
        return Boolean(health.ebirr?.secretConfigured);
      case 'cbe_birr':
        return Boolean(health.cbe_birr?.secretConfigured);
      default:
        return Boolean(health.webhook?.sharedSecretConfigured);
    }
  };

  const displayGateways =
    gateways.length > 0
      ? gateways
      : DEFAULT_PAYMENT_GATEWAYS.map((g) => ({ ...g, updatedAt: null } as PaymentGatewayConfig));

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#B43E46] dark:text-[#F4A259]">
            <ShieldCheck className="w-4 h-4" />
            <span>Zero-Browser-Secret Architecture</span>
          </div>
          <h2 className="text-lg font-bold text-[#2A1C19] dark:text-white">
            Modular Payment Gateways & Webhook Security
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            API secrets stay exclusively in server environment variables (`Settings → Secrets`). Frontend only receives public merchant routing & backend verification status.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchHealth}
            disabled={loadingHealth}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingHealth ? 'animate-spin' : ''}`} />
            Check Server Secrets
          </button>
          {canManageGateways && gateways.length === 0 && (
            <button
              type="button"
              onClick={handleSeedGateways}
              className="px-3.5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
            >
              Initialize Gateways in DB
            </button>
          )}
          {canManageGateways && (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  id: `custom_${Date.now()}`,
                  provider: 'custom',
                  displayName: 'Approved Regional Gateway',
                  enabled: false,
                  mode: 'sandbox',
                  supportedCurrencies: ['USD', 'ETB'],
                  merchantId: '',
                  publicKey: '',
                  hostedLink: '',
                  hostedButtonId: '',
                  accountNumber: '',
                  webhookUrl: '/api/webhooks/custom',
                  secretEnvKeys: ['PAYMENT_WEBHOOK_SECRET'],
                  supportsRefunds: false,
                  supportsWebhooks: true,
                  instructions: '',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Provider
            </button>
          )}
        </div>
      </div>

      {/* Gateway Cards Grid */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
        {displayGateways.map((gw) => {
          const secretOk = getSecretStatus(gw.provider);
          return (
            <div
              key={gw.id}
              className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-stone-500 dark:text-stone-400 uppercase">
                      {gw.provider.replace('_', ' ')} · {gw.mode}
                    </div>
                    <h3 className="text-base font-bold text-[#2A1C19] dark:text-white mt-0.5">
                      {gw.displayName}
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-bold ${
                      gw.enabled ? 'text-emerald-600 dark:text-emerald-400' : 'text-stone-400'
                    }`}
                  >
                    {gw.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>

                <div className="text-xs text-stone-600 dark:text-stone-300 space-y-1.5">
                  <div>
                    Currencies:{' '}
                    <strong className="font-mono">{gw.supportedCurrencies.join(', ')}</strong>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#B43E46] dark:text-[#F4A259]" />
                    <span>
                      Backend Secret:{' '}
                      <strong className={secretOk ? 'text-emerald-600' : 'text-amber-600'}>
                        {secretOk ? 'Configured in Server Env' : 'Pending Server Secret'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Webhook className="w-3.5 h-3.5 text-stone-400" />
                    <span className="font-mono text-[11px] truncate">
                      {gw.webhookUrl || `/api/webhooks/${gw.provider}`}
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400">
                    Env Keys: <span className="font-mono">{gw.secretEnvKeys.join(', ')}</span>
                  </div>
                  {gw.supportsRefunds && (
                    <div className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      Refunds supported
                    </div>
                  )}
                </div>
              </div>

              {canManageGateways && (
                <button
                  type="button"
                  onClick={() => setEditing({ ...gw })}
                  className="w-full py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold text-[#2A1C19] dark:text-white hover:bg-stone-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  Configure Gateway
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Gateway Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#2A1C19] border border-stone-200 dark:border-white/10 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#2A1C19] dark:text-white">
                Configure {editing.displayName}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="text-xs font-semibold text-stone-500 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={editing.displayName}
                  onChange={(e) => setEditing({ ...editing, displayName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Environment Mode
                </label>
                <select
                  value={editing.mode}
                  onChange={(e) =>
                    setEditing({ ...editing, mode: e.target.value as 'sandbox' | 'live' })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  <option value="sandbox">Sandbox / Testing</option>
                  <option value="live">Live Production</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Supported Currencies
              </label>
              <div className="flex flex-wrap gap-3">
                {CURRENCIES.map((curr) => (
                  <label key={curr} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editing.supportedCurrencies.includes(curr)}
                      onChange={(e) =>
                        setEditing({
                          ...editing,
                          supportedCurrencies: e.target.checked
                            ? [...editing.supportedCurrencies, curr]
                            : editing.supportedCurrencies.filter((c) => c !== curr),
                        })
                      }
                      className="accent-[#B43E46]"
                    />
                    {curr}
                  </label>
                ))}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Merchant ID / Short Code
                </label>
                <input
                  type="text"
                  value={editing.merchantId || ''}
                  onChange={(e) => setEditing({ ...editing, merchantId: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Account / Paybill Number
                </label>
                <input
                  type="text"
                  value={editing.accountNumber || ''}
                  onChange={(e) => setEditing({ ...editing, accountNumber: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Hosted Checkout URL (if applicable)
                </label>
                <input
                  type="url"
                  value={editing.hostedLink || ''}
                  onChange={(e) => setEditing({ ...editing, hostedLink: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Public Key / Hosted Button ID
                </label>
                <input
                  type="text"
                  value={editing.hostedButtonId || editing.publicKey || ''}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      hostedButtonId: editing.provider === 'paypal' ? e.target.value : editing.hostedButtonId,
                      publicKey: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Checkout Instructions Shown to Members
              </label>
              <textarea
                rows={2}
                maxLength={600}
                value={editing.instructions || ''}
                onChange={(e) => setEditing({ ...editing, instructions: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.enabled}
                  onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                  className="accent-[#B43E46]"
                />
                Gateway Enabled
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.supportsWebhooks}
                  onChange={(e) => setEditing({ ...editing, supportsWebhooks: e.target.checked })}
                  className="accent-[#B43E46]"
                />
                Supports Webhooks
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.supportsRefunds}
                  onChange={(e) => setEditing({ ...editing, supportsRefunds: e.target.checked })}
                  className="accent-[#B43E46]"
                />
                Supports Refunds
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 dark:border-white/15 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => setConfirmSave(true)}
                className="px-5 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-semibold cursor-pointer"
              >
                Save Gateway
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmSave}
        title="Confirm Payment Gateway Update"
        description={`Save configuration changes for ${editing?.displayName || 'gateway'} in ${
          editing?.mode || 'sandbox'
        } mode? This immediately affects checkout availability.`}
        confirmLabel="Confirm Gateway Update"
        onConfirm={executeSaveGateway}
        onCancel={() => setConfirmSave(false)}
      />
    </div>
  );
};
