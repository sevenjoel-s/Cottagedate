import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Globe, ImagePlus, Loader2, Palette, Save, ShieldCheck, Sparkles } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../../firebase';
import { AppSettings, CurrencyCode, UILanguage } from '../../types';
import { DEFAULT_PLATFORM_SETTINGS, recordAuditLog } from '../../utils/adminDefaults';
import { uploadUserFileToFirebase } from '../../utils/firebaseFiles';
import { UI_LANGUAGES } from '../../utils/i18n';
import { ConfirmDialog } from './ConfirmDialog';

interface PlatformSettingsPanelProps {
  adminUid: string;
  adminEmail: string;
  adminRoleName: string;
  canManageSettings: boolean;
  canManageSeo: boolean;
  settings: AppSettings;
  onNotify: (type: 'success' | 'error', msg: string) => void;
}

const CURRENCIES: CurrencyCode[] = ['USD', 'ETB', 'EUR', 'GBP', 'KES', 'AED'];

export const PlatformSettingsPanel: React.FC<PlatformSettingsPanelProps> = ({
  adminUid,
  adminEmail,
  adminRoleName,
  canManageSettings,
  canManageSeo,
  settings,
  onNotify,
}) => {
  const [form, setForm] = useState<AppSettings>({
    ...DEFAULT_PLATFORM_SETTINGS,
    ...settings,
    socialLinks: {
      ...DEFAULT_PLATFORM_SETTINGS.socialLinks,
      ...(settings.socialLinks || {}),
    },
  });
  const [section, setSection] = useState<'branding' | 'regional' | 'access' | 'legal' | 'seo'>(
    !canManageSettings && canManageSeo ? 'seo' : 'branding'
  );
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);

  useEffect(() => {
    setForm({
      ...DEFAULT_PLATFORM_SETTINGS,
      ...settings,
      socialLinks: {
        ...DEFAULT_PLATFORM_SETTINGS.socialLinks,
        ...(settings.socialLinks || {}),
      },
    });
  }, [settings]);

  const handleUploadAsset = async (
    field: 'logoUrl' | 'appIconUrl' | 'faviconUrl' | 'seoOgImage',
    file?: File
  ) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const uploaded = await uploadUserFileToFirebase(file, {
        category: 'platform_asset',
      });
      setForm((prev) => ({ ...prev, [field]: uploaded.downloadUrl }));
      onNotify('success', 'Uploaded to Firebase Storage. Save settings to publish globally.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setUploadingField(null);
    }
  };

  const executeSave = async () => {
    if (!canManageSettings && !canManageSeo) return;
    setSaving(true);
    try {
      const minAge = Math.min(100, Math.max(18, Number(form.minimumAge || 18)));
      const freeLimit = Math.min(100, Math.max(0, Number(form.freeMessageLimit ?? 3)));
      const etbRate = Math.max(1, Number(form.etbPerUsdRate || 125));

      const platformPayload = {
        siteName: (form.siteName || 'COTTAGE').trim().slice(0, 80),
        tagline: (form.tagline || '').trim().slice(0, 200),
        description: (form.description || '').trim().slice(0, 600),
        logoUrl: (form.logoUrl || '').trim().slice(0, 1000),
        appIconUrl: (form.appIconUrl || '').trim().slice(0, 1000),
        faviconUrl: (form.faviconUrl || '').trim().slice(0, 1000),
        contactEmail: (form.contactEmail || '').trim().slice(0, 200),
        supportPhone: (form.supportPhone || '').trim().slice(0, 60),
        socialLinks: {
          instagram: (form.socialLinks?.instagram || '').trim().slice(0, 200),
          twitter: (form.socialLinks?.twitter || '').trim().slice(0, 200),
          facebook: (form.socialLinks?.facebook || '').trim().slice(0, 200),
          tiktok: (form.socialLinks?.tiktok || '').trim().slice(0, 200),
          telegram: (form.socialLinks?.telegram || '').trim().slice(0, 200),
          youtube: (form.socialLinks?.youtube || '').trim().slice(0, 200),
        },
        primaryColor: (form.primaryColor || '#B43E46').trim(),
        secondaryColor: (form.secondaryColor || '#E86F52').trim(),
        accentColor: (form.accentColor || '#F4A259').trim(),
        defaultTheme: form.defaultTheme === 'dark' ? 'dark' : 'light',
        maintenanceMode: Boolean(form.maintenanceMode),
        maintenanceMessage: (form.maintenanceMessage || '').trim().slice(0, 400),
        registrationOpen: Boolean(form.registrationOpen),
        requireEmailVerification: form.requireEmailVerification !== false,
        requirePaymentAfterVerify: Boolean(form.requirePaymentAfterVerify),
        freeMessageLimit: freeLimit,
        translatorEnabled: Boolean(form.translatorEnabled),
        defaultLanguage: form.defaultLanguage || 'en',
        supportedLanguages:
          form.supportedLanguages && form.supportedLanguages.length > 0
            ? form.supportedLanguages
            : ['en'],
        defaultCurrency: form.defaultCurrency || 'USD',
        supportedCurrencies:
          form.supportedCurrencies && form.supportedCurrencies.length > 0
            ? form.supportedCurrencies
            : ['USD'],
        etbPerUsdRate: etbRate,
        timezone: (form.timezone || 'Africa/Addis_Ababa').trim().slice(0, 64),
        minimumAge: minAge,
        emailNotificationsEnabled: form.emailNotificationsEnabled !== false,
        pushNotificationsEnabled: form.pushNotificationsEnabled !== false,
        renewalReminderDays: Math.min(90, Math.max(0, Number(form.renewalReminderDays ?? 3))),
        termsContent: (form.termsContent || '').trim().slice(0, 6000),
        privacyContent: (form.privacyContent || '').trim().slice(0, 6000),
        communityGuidelines: (form.communityGuidelines || '').trim().slice(0, 6000),
        seoTitle: (form.seoTitle || '').trim().slice(0, 160),
        seoDescription: (form.seoDescription || '').trim().slice(0, 400),
        seoOgImage: (form.seoOgImage || '').trim().slice(0, 1000),
        seoIndexingEnabled: form.seoIndexingEnabled !== false,
        googleSearchConsoleToken: (form.googleSearchConsoleToken || '').trim().slice(0, 120),
        gtmContainerId: (form.gtmContainerId || '').trim().slice(0, 40),
        paypalLink: (form.paypalLink || '').trim().slice(0, 500),
        paypalHostedButtonId: (form.paypalHostedButtonId || '').trim().slice(0, 128),
        inviteMessage: (form.inviteMessage || '').trim().slice(0, 500),
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'platformSettings', 'general'), platformPayload);

      // Sync public indexing, siteName, GSC verification token & GTM ID to SSR/Sitemap engine
      try {
        const idToken = await auth.currentUser?.getIdToken();
        if (idToken) {
          await fetch('/api/seo/store', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              indexingEnabled: platformPayload.seoIndexingEnabled,
              siteName: platformPayload.siteName,
              googleSearchConsoleToken: platformPayload.googleSearchConsoleToken,
              gtmContainerId: platformPayload.gtmContainerId,
            }),
          });
        }
      } catch {
        // non-blocking sync
      }

      // Keep legacy app_settings/general synchronized for backwards compatibility
      await setDoc(doc(db, 'app_settings', 'general'), {
        maintenanceMode: platformPayload.maintenanceMode,
        registrationOpen: platformPayload.registrationOpen,
        requirePaymentAfterVerify: platformPayload.requirePaymentAfterVerify,
        freeMessageLimit: platformPayload.freeMessageLimit,
        translatorEnabled: platformPayload.translatorEnabled,
        defaultLanguage: platformPayload.defaultLanguage,
        paypalLink: platformPayload.paypalLink,
        paypalHostedButtonId: platformPayload.paypalHostedButtonId,
        inviteMessage: platformPayload.inviteMessage,
        updatedBy: adminEmail,
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog({
        actorUid: adminUid,
        actorEmail: adminEmail,
        actorRole: adminRoleName,
        action: 'UPDATE_PLATFORM_SETTINGS',
        targetType: 'platformSettings',
        targetId: 'general',
        summary: `Updated platform settings (${section} tab)`,
        oldValue: {
          siteName: settings.siteName,
          maintenanceMode: settings.maintenanceMode,
          defaultCurrency: settings.defaultCurrency,
          etbPerUsdRate: settings.etbPerUsdRate,
        },
        newValue: {
          siteName: platformPayload.siteName,
          maintenanceMode: platformPayload.maintenanceMode,
          defaultCurrency: platformPayload.defaultCurrency,
          etbPerUsdRate: platformPayload.etbPerUsdRate,
        },
      });

      setConfirmSave(false);
      onNotify('success', 'Platform settings saved and applied live.');
    } catch (err) {
      onNotify('error', 'Failed to save platform settings.');
      handleFirestoreError(err, OperationType.WRITE, 'platformSettings/general');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 dark:bg-white/5 rounded-xl">
          {canManageSettings && (
            <>
              {[
                { id: 'branding', label: 'Branding & Colors' },
                { id: 'regional', label: 'Language, Currency & Age' },
                { id: 'access', label: 'Access, Notifications & Maintenance' },
                { id: 'legal', label: 'Terms, Privacy & Guidelines' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id as typeof section)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                    section === t.id
                      ? 'bg-white dark:bg-[#261B18] text-[#2A1C19] dark:text-white shadow-sm'
                      : 'text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </>
          )}
          {(canManageSeo || canManageSettings) && (
            <button
              type="button"
              onClick={() => setSection('seo')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                section === 'seo'
                  ? 'bg-white dark:bg-[#261B18] text-[#2A1C19] dark:text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              SEO & Metadata
            </button>
          )}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => setConfirmSave(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] disabled:opacity-50 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Platform Settings'}
        </button>
      </div>

      <div className="bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 rounded-2xl p-6 space-y-6">
        {/* SECTION 1: Branding, Theme, Contact & Social */}
        {section === 'branding' && canManageSettings && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Website Name
                </label>
                <input
                  type="text"
                  value={form.siteName || ''}
                  onChange={(e) => setForm({ ...form, siteName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Tagline
                </label>
                <input
                  type="text"
                  value={form.tagline || ''}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Website Description
              </label>
              <textarea
                rows={2}
                value={form.description || ''}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>

            {/* Brand Assets Upload */}
            <div className="grid md:grid-cols-3 gap-4">
              {(
                [
                  { key: 'logoUrl', label: 'Website Logo' },
                  { key: 'appIconUrl', label: 'App Icon' },
                  { key: 'faviconUrl', label: 'Favicon' },
                ] as const
              ).map((asset) => (
                <div
                  key={asset.key}
                  className="p-4 rounded-xl border border-stone-200 dark:border-white/10 space-y-2"
                >
                  <div className="text-xs font-semibold text-stone-700 dark:text-stone-200">
                    {asset.label}
                  </div>
                  {form[asset.key] && (
                    <img
                      src={form[asset.key]}
                      alt={asset.label}
                      className="h-12 object-contain rounded-lg bg-[#FBF8F5] p-1"
                    />
                  )}
                  <input
                    type="text"
                    value={form[asset.key] || ''}
                    onChange={(e) => setForm({ ...form, [asset.key]: e.target.value })}
                    placeholder="URL or upload below"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B43E46] dark:text-[#F4A259] cursor-pointer">
                    {uploadingField === asset.key ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    {uploadingField === asset.key ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingField === asset.key}
                      onChange={(e) => void handleUploadAsset(asset.key, e.target.files?.[0])}
                      className="hidden"
                    />
                  </label>
                </div>
              ))}
            </div>

            {/* Colors & Theme */}
            <div className="grid sm:grid-cols-4 gap-4 pt-2 border-t border-stone-100 dark:border-white/10">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1 flex items-center gap-1">
                  <Palette className="w-3.5 h-3.5" /> Primary Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.primaryColor || '#B43E46'}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    className="w-9 h-9 rounded cursor-pointer border-0"
                  />
                  <input
                    type="text"
                    value={form.primaryColor || '#B43E46'}
                    onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Secondary Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.secondaryColor || '#E86F52'}
                    onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                    className="w-9 h-9 rounded cursor-pointer border-0"
                  />
                  <input
                    type="text"
                    value={form.secondaryColor || '#E86F52'}
                    onChange={(e) => setForm({ ...form, secondaryColor: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Accent Color
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.accentColor || '#F4A259'}
                    onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                    className="w-9 h-9 rounded cursor-pointer border-0"
                  />
                  <input
                    type="text"
                    value={form.accentColor || '#F4A259'}
                    onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Default Theme
                </label>
                <select
                  value={form.defaultTheme || 'light'}
                  onChange={(e) =>
                    setForm({ ...form, defaultTheme: e.target.value as 'light' | 'dark' })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  <option value="light">Light (#FBF8F5)</option>
                  <option value="dark">Dark (#261B18)</option>
                </select>
              </div>
            </div>

            {/* Contact & Social */}
            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100 dark:border-white/10">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={form.contactEmail || ''}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Support Phone
                </label>
                <input
                  type="text"
                  value={form.supportPhone || ''}
                  onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              {(['instagram', 'telegram', 'tiktok', 'twitter', 'facebook', 'youtube'] as const).map(
                (net) => (
                  <div key={net}>
                    <label className="block text-xs font-semibold capitalize text-stone-700 dark:text-stone-200 mb-1">
                      {net} URL
                    </label>
                    <input
                      type="text"
                      value={form.socialLinks?.[net] || ''}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          socialLinks: { ...(form.socialLinks || {}), [net]: e.target.value },
                        })
                      }
                      placeholder={`https://${net}.com/cottage`}
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs"
                    />
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* SECTION 2: Languages, Currencies, Timezone & Minimum Age */}
        {section === 'regional' && canManageSettings && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Default Language
                </label>
                <select
                  value={form.defaultLanguage}
                  onChange={(e) =>
                    setForm({ ...form, defaultLanguage: e.target.value as UILanguage })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                >
                  {UI_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Default Currency
                </label>
                <select
                  value={form.defaultCurrency || 'USD'}
                  onChange={(e) =>
                    setForm({ ...form, defaultCurrency: e.target.value as CurrencyCode })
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
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  ETB Exchange Rate (ETB per 1 USD)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  value={form.etbPerUsdRate ?? 125}
                  onChange={(e) => setForm({ ...form, etbPerUsdRate: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Platform Time Zone
                </label>
                <input
                  type="text"
                  value={form.timezone || 'Africa/Addis_Ababa'}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Minimum Age Requirement (18+)
                </label>
                <input
                  type="number"
                  min={18}
                  max={100}
                  value={form.minimumAge ?? 18}
                  onChange={(e) => setForm({ ...form, minimumAge: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200">
                Supported UI Languages
              </label>
              <div className="flex flex-wrap gap-2">
                {UI_LANGUAGES.map((l) => {
                  const active = (form.supportedLanguages || []).includes(l.code);
                  return (
                    <label
                      key={l.code}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-white/10 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => {
                          const curr = form.supportedLanguages || [];
                          setForm({
                            ...form,
                            supportedLanguages: e.target.checked
                              ? [...curr, l.code]
                              : curr.filter((x) => x !== l.code),
                          });
                        }}
                        className="accent-[#B43E46]"
                      />
                      {l.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200">
                Supported Checkout Currencies
              </label>
              <div className="flex flex-wrap gap-2">
                {CURRENCIES.map((c) => {
                  const active = (form.supportedCurrencies || []).includes(c);
                  return (
                    <label
                      key={c}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-white/10 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => {
                          const curr = form.supportedCurrencies || [];
                          setForm({
                            ...form,
                            supportedCurrencies: e.target.checked
                              ? [...curr, c]
                              : curr.filter((x) => x !== c),
                          });
                        }}
                        className="accent-[#B43E46]"
                      />
                      {c}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* SECTION 3: Registration, Messaging, Notifications & Maintenance */}
        {section === 'access' && canManageSettings && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { key: 'registrationOpen', label: 'Registration Open' },
                { key: 'requireEmailVerification', label: 'Require Verified Email' },
                { key: 'requirePaymentAfterVerify', label: 'Payment Modal After Verify' },
                { key: 'translatorEnabled', label: 'AI Chat Translation Enabled' },
                { key: 'emailNotificationsEnabled', label: 'Email Billing Alerts' },
                { key: 'pushNotificationsEnabled', label: 'In-App Push Notifications' },
                { key: 'maintenanceMode', label: 'Maintenance Mode (Non-Admins Locked)' },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-center justify-between p-3.5 rounded-xl border border-stone-200 dark:border-white/10 cursor-pointer"
                >
                  <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                    {toggle.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(form[toggle.key as keyof AppSettings])}
                    onChange={(e) =>
                      setForm({ ...form, [toggle.key]: e.target.checked })
                    }
                    className={
                      toggle.key === 'maintenanceMode' ? 'accent-[#E86F52]' : 'accent-[#B43E46]'
                    }
                  />
                </label>
              ))}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Free Message Limit Before Checkout Gate
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={form.freeMessageLimit}
                  onChange={(e) => setForm({ ...form, freeMessageLimit: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Renewal Reminder Notice (Days Before Expiry)
                </label>
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={form.renewalReminderDays ?? 3}
                  onChange={(e) =>
                    setForm({ ...form, renewalReminderDays: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Maintenance Mode Banner Message
              </label>
              <input
                type="text"
                value={form.maintenanceMessage || ''}
                onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Default Friend Invite Share Message
              </label>
              <input
                type="text"
                value={form.inviteMessage || ''}
                onChange={(e) => setForm({ ...form, inviteMessage: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
          </div>
        )}

        {/* SECTION 4: Terms, Privacy & Community Guidelines */}
        {section === 'legal' && canManageSettings && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#B43E46]" /> Terms and Conditions
              </label>
              <textarea
                rows={4}
                value={form.termsContent || ''}
                onChange={(e) => setForm({ ...form, termsContent: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Privacy Policy
              </label>
              <textarea
                rows={4}
                value={form.privacyContent || ''}
                onChange={(e) => setForm({ ...form, privacyContent: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Community & Safety Guidelines
              </label>
              <textarea
                rows={4}
                value={form.communityGuidelines || ''}
                onChange={(e) => setForm({ ...form, communityGuidelines: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>
          </div>
        )}

        {/* SECTION 5: SEO Manager */}
        {section === 'seo' && (canManageSeo || canManageSettings) && (
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 rounded-xl bg-[#FBF8F5] dark:bg-white/5 border border-stone-200 dark:border-white/10">
              <div>
                <div className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-[#B43E46]" /> Search Engine Indexing
                </div>
                <p className="text-xs text-stone-500">
                  Controls public robots.txt directives. Private chat, profile, and admin pages always remain noindex.
                </p>
              </div>
              <input
                type="checkbox"
                checked={form.seoIndexingEnabled !== false}
                onChange={(e) => setForm({ ...form, seoIndexingEnabled: e.target.checked })}
                className="accent-[#B43E46] w-4 h-4 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Public SEO Title
              </label>
              <input
                type="text"
                maxLength={160}
                value={form.seoTitle || ''}
                onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                Meta Description
              </label>
              <textarea
                rows={3}
                maxLength={400}
                value={form.seoDescription || ''}
                onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  OpenGraph Share Image URL
                </label>
                <input
                  type="text"
                  value={form.seoOgImage || ''}
                  onChange={(e) => setForm({ ...form, seoOgImage: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-sm"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B43E46] dark:text-[#F4A259] mt-2 cursor-pointer">
                  {uploadingField === 'seoOgImage' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {uploadingField === 'seoOgImage' ? 'Uploading...' : 'Upload New OG Social Banner'}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingField === 'seoOgImage'}
                    onChange={(e) => void handleUploadAsset('seoOgImage', e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
              </div>
              {form.seoOgImage && (
                <img
                  src={form.seoOgImage}
                  alt="SEO OpenGraph preview"
                  className="h-28 w-full object-cover rounded-xl border border-stone-200 dark:border-white/10"
                />
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-stone-100 dark:border-white/10">
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Google Search Console Verification Meta Token
                </label>
                <input
                  type="text"
                  value={form.googleSearchConsoleToken || ''}
                  onChange={(e) =>
                    setForm({ ...form, googleSearchConsoleToken: e.target.value })
                  }
                  placeholder="ZhWzMXwoa7QP3dEXLL9UTxSOK93zLbXgwqM2kitvDeo"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1">
                  Google Tag Manager Container ID (Optional)
                </label>
                <input
                  type="text"
                  value={form.gtmContainerId || ''}
                  onChange={(e) => setForm({ ...form, gtmContainerId: e.target.value })}
                  placeholder="GTM-XXXXXXX"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1210] text-xs font-mono"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={confirmSave}
        title="Publish Platform Settings?"
        description={
          form.maintenanceMode
            ? 'Maintenance Mode is ENABLED. Non-admin users will see the maintenance screen immediately upon saving.'
            : 'Updated branding, regional, policy, and SEO settings will apply immediately across COTTAGE.'
        }
        confirmLabel="Publish Settings"
        danger={form.maintenanceMode}
        onConfirm={executeSave}
        onCancel={() => setConfirmSave(false)}
      />
    </div>
  );
};
