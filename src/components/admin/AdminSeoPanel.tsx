import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from '../../utils/localDataStore';
import {
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { auth, db } from '../../firebase';
import { AsoMetadata, SeoRedirectRule, SeoRouteConfig } from '../../types';
import {
  DEFAULT_ASO_METADATA,
  recordAuditLog,
  STARTER_SEO_ROUTES,
} from '../../utils/adminDefaults';

interface AdminSeoPanelProps {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
}

export const AdminSeoPanel: React.FC<AdminSeoPanelProps> = ({
  actorUid,
  actorEmail,
  actorRole,
}) => {
  const [subTab, setSubTab] = useState<'routes' | 'aso' | 'redirects' | 'audit'>('routes');
  const [routes, setRoutes] = useState<SeoRouteConfig[]>([]);
  const [redirects, setRedirects] = useState<SeoRedirectRule[]>([]);
  const [aso, setAso] = useState<AsoMetadata>(DEFAULT_ASO_METADATA);
  const [selectedRoute, setSelectedRoute] = useState<SeoRouteConfig>(
    STARTER_SEO_ROUTES[0] as SeoRouteConfig
  );

  // AI SEO generator state
  const [aiTopic, setAiTopic] = useState('International dating with live chat translation and video calls');
  const [aiGenerating, setAiGenerating] = useState(false);

  // Redirect form
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);

  // URL audit tool
  const [auditUrl, setAuditUrl] = useState('https://example.com');
  const [auditing, setAuditing] = useState(false);
  const [auditResult, setAuditResult] = useState<{
    status?: number;
    title?: string;
    metaDescription?: string;
    canonical?: string;
    h1Count?: number;
    error?: string;
  } | null>(null);

  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'seoConfigs'), (snap) => {
      const list = snap.docs.map((d) => d.data() as SeoRouteConfig);
      setRoutes(list);
      if (list.length > 0 && !list.some((r) => r.id === selectedRoute.id)) {
        setSelectedRoute(list[0]);
      }
    });
    const u2 = onSnapshot(collection(db, 'seoRedirects'), (snap) => {
      setRedirects(snap.docs.map((d) => d.data() as SeoRedirectRule));
    });
    const u3 = onSnapshot(doc(db, 'asoMetadata', 'global'), (snap) => {
      if (snap.exists()) setAso(snap.data() as AsoMetadata);
    });
    return () => {
      u1();
      u2();
      u3();
    };
  }, []);

  const seedStarterRoutes = async () => {
    for (const r of STARTER_SEO_ROUTES) {
      await setDoc(doc(db, 'seoConfigs', r.id), {
        ...r,
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      });
    }
    await setDoc(doc(db, 'asoMetadata', 'global'), {
      ...DEFAULT_ASO_METADATA,
      updatedBy: actorEmail,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'SEED_SEO_DEFAULTS',
      targetType: 'seoConfig',
      targetId: 'all',
      summary: 'Initialized starter per-route SEO and ASO metadata.',
    });
    setToast('Starter SEO routes and ASO metadata initialized.');
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    await setDoc(doc(db, 'seoConfigs', selectedRoute.id), {
      ...selectedRoute,
      updatedBy: actorEmail,
      updatedAt: serverTimestamp(),
    });
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'UPDATE_SEO_ROUTE',
      targetType: 'seoConfig',
      targetId: selectedRoute.id,
      summary: `Updated SEO config for ${selectedRoute.routePath}`,
    });
    setToast(`Saved SEO config for ${selectedRoute.routePath}`);
  };

  const handleGenerateWithGemini = async () => {
    setAiGenerating(true);
    setErrorMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/seo/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          routePath: selectedRoute.routePath,
          topic: aiTopic,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        pageTitle?: string;
        metaDescription?: string;
        keywords?: string[];
        androidShortDesc?: string;
        iosSubtitle?: string;
        iosKeywords?: string;
        faqs?: Array<{ question: string; answer: string }>;
      };
      if (!res.ok) {
        setErrorMsg(json.error || 'AI SEO generation failed.');
        return;
      }
      setSelectedRoute({
        ...selectedRoute,
        pageTitle: json.pageTitle || selectedRoute.pageTitle,
        metaDescription: json.metaDescription || selectedRoute.metaDescription,
        ogTitle: json.pageTitle || selectedRoute.ogTitle,
        ogDescription: json.metaDescription || selectedRoute.ogDescription,
        keywords: json.keywords || selectedRoute.keywords,
        faqJson: json.faqs || selectedRoute.faqJson,
      });
      if (json.androidShortDesc || json.iosSubtitle) {
        setAso((prev) => ({
          ...prev,
          androidShortDesc: json.androidShortDesc || prev.androidShortDesc,
          iosSubtitle: json.iosSubtitle || prev.iosSubtitle,
          iosKeywords: json.iosKeywords || prev.iosKeywords,
        }));
      }
      setToast('Gemini generated SEO & ASO suggestions — review and save below.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSaveAso = async (e: React.FormEvent) => {
    e.preventDefault();
    await setDoc(doc(db, 'asoMetadata', 'global'), {
      ...aso,
      id: 'global',
      updatedBy: actorEmail,
      updatedAt: serverTimestamp(),
    });
    setToast('App Store Optimization (ASO) metadata saved.');
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromPath.startsWith('/') || !toPath.trim()) return;
    const ref = doc(collection(db, 'seoRedirects'));
    await setDoc(ref, {
      id: ref.id,
      fromPath: fromPath.trim(),
      toPath: toPath.trim(),
      statusCode,
      isActive: true,
      hitsCount: 0,
      createdBy: actorEmail,
      createdAt: serverTimestamp(),
    });
    setFromPath('');
    setToPath('');
    setToast('Redirect rule added.');
  };

  const handleAuditUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuditing(true);
    setAuditResult(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/seo/audit-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ url: auditUrl }),
      });
      setAuditResult(await res.json());
    } finally {
      setAuditing(false);
    }
  };

  const effectiveRoutes =
    routes.length > 0 ? routes : (STARTER_SEO_ROUTES as SeoRouteConfig[]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2A1C19] dark:text-white flex items-center gap-2">
            <Search className="w-5 h-5 text-[#B43E46] dark:text-[#F4A259]" />
            SEO & App Store Optimization (ASO)
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Manage per-route metadata, Schema.org FAQ JSON-LD, 301/302 redirects, sitemaps, and Play Store / App Store listings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#261B18] border border-stone-300 dark:border-white/15 text-xs font-bold text-[#2A1C19] dark:text-white inline-flex items-center gap-1"
          >
            sitemap.xml <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="/robots.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-white dark:bg-[#261B18] border border-stone-300 dark:border-white/15 text-xs font-bold text-[#2A1C19] dark:text-white inline-flex items-center gap-1"
          >
            robots.txt <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={seedStarterRoutes}
            className="px-3.5 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync Starter SEO/ASO
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-100">
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-400/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-100">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'routes', label: 'On-Page SEO & Gemini AI' },
            { id: 'aso', label: 'Google Play & App Store ASO' },
            { id: 'redirects', label: `301/302 Redirects (${redirects.length})` },
            { id: 'audit', label: 'HTTPS / URL SEO Audit' },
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

      {subTab === 'routes' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            {effectiveRoutes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRoute(r)}
                className={`w-full text-left p-3.5 rounded-xl border text-xs cursor-pointer ${
                  selectedRoute.id === r.id
                    ? 'bg-[#B43E46]/10 dark:bg-[#B43E46]/25 border-[#B43E46] text-[#2A1C19] dark:text-white'
                    : 'bg-white dark:bg-[#261B18] border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300'
                }`}
              >
                <div className="font-bold font-mono">{r.routePath}</div>
                <div className="text-[11px] truncate opacity-80 mt-0.5">{r.pageTitle}</div>
              </button>
            ))}

            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-[#E86F52]/40 p-4 space-y-3 mt-4">
              <div className="text-xs font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#F4A259]" /> Gemini SEO & Keyword Assistant
              </div>
              <input
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
              <button
                type="button"
                disabled={aiGenerating}
                onClick={handleGenerateWithGemini}
                className="w-full py-2 rounded-xl bg-[#E86F52] hover:bg-[#C84B31] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {aiGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                Generate Optimized Tags
              </button>
            </div>
          </div>

          <form
            onSubmit={handleSaveRoute}
            className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-[#2A1C19] dark:text-white">Editing Route: {selectedRoute.routePath}</span>
              <span className="text-[11px] text-stone-500 dark:text-stone-300">
                Title: {selectedRoute.pageTitle.length}/60 recommended · Desc: {selectedRoute.metaDescription.length}/160
              </span>
            </div>
            <input
              type="text"
              value={selectedRoute.pageTitle}
              onChange={(e) => setSelectedRoute({ ...selectedRoute, pageTitle: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              placeholder="Page Title"
            />
            <textarea
              rows={3}
              value={selectedRoute.metaDescription}
              onChange={(e) => setSelectedRoute({ ...selectedRoute, metaDescription: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              placeholder="Meta Description"
            />
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={selectedRoute.canonicalUrl}
                onChange={(e) => setSelectedRoute({ ...selectedRoute, canonicalUrl: e.target.value })}
                placeholder="Canonical URL"
                className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              />
              <select
                value={selectedRoute.robotsDirective}
                onChange={(e) =>
                  setSelectedRoute({
                    ...selectedRoute,
                    robotsDirective: e.target.value as SeoRouteConfig['robotsDirective'],
                  })
                }
                className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
              >
                <option value="index, follow">index, follow</option>
                <option value="noindex, nofollow">noindex, nofollow</option>
                <option value="noindex, follow">noindex, follow</option>
              </select>
            </div>
            <input
              type="text"
              value={selectedRoute.keywords.join(', ')}
              onChange={(e) =>
                setSelectedRoute({
                  ...selectedRoute,
                  keywords: e.target.value.split(',').map((k) => k.trim()).filter(Boolean),
                })
              }
              placeholder="Comma-separated SEO keywords"
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            />
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold cursor-pointer"
            >
              Save Route SEO
            </button>
          </form>
        </div>
      )}

      {subTab === 'aso' && (
        <form onSubmit={handleSaveAso} className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 max-w-4xl">
          <h3 className="font-bold text-[#2A1C19] dark:text-white">App Store & Google Play Store Listing Metadata</h3>
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block text-stone-600 dark:text-stone-300 mb-1">Store App Title (max 30 chars)</label>
              <input
                type="text"
                value={aso.appName}
                onChange={(e) => setAso({ ...aso, appName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-300 mb-1">iOS Subtitle (max 30 chars)</label>
              <input
                type="text"
                value={aso.iosSubtitle}
                onChange={(e) => setAso({ ...aso, iosSubtitle: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-stone-600 dark:text-stone-300 mb-1">Android Play Store Short Description (80 chars)</label>
              <input
                type="text"
                value={aso.androidShortDesc}
                onChange={(e) => setAso({ ...aso, androidShortDesc: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-stone-600 dark:text-stone-300 mb-1">iOS Keywords (comma-separated, max 100 chars)</label>
              <input
                type="text"
                value={aso.iosKeywords}
                onChange={(e) => setAso({ ...aso, iosKeywords: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-300 mb-1">Google Search Console Property (Honest status)</label>
              <input
                type="text"
                value={aso.searchConsoleProperty || ''}
                onChange={(e) => setAso({ ...aso, searchConsoleProperty: e.target.value })}
                placeholder="sc-domain:cottage.app (optional)"
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-stone-600 dark:text-stone-300 mb-1">GA4 Measurement ID</label>
              <input
                type="text"
                value={aso.ga4MeasurementId || ''}
                onChange={(e) => setAso({ ...aso, ga4MeasurementId: e.target.value })}
                placeholder="G-XXXXXXXXXX"
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold cursor-pointer"
          >
            Save ASO Metadata
          </button>
        </form>
      )}

      {subTab === 'redirects' && (
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4">
          <form onSubmit={handleAddRedirect} className="grid sm:grid-cols-4 gap-2 text-xs">
            <input
              type="text"
              value={fromPath}
              onChange={(e) => setFromPath(e.target.value)}
              placeholder="/old-path"
              required
              className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
            />
            <input
              type="text"
              value={toPath}
              onChange={(e) => setToPath(e.target.value)}
              placeholder="/download"
              required
              className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
            />
            <select
              value={statusCode}
              onChange={(e) => setStatusCode(Number(e.target.value) as 301 | 302)}
              className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
            >
              <option value={301}>301 Permanent</option>
              <option value={302}>302 Temporary</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer">
              Add Redirect
            </button>
          </form>
          <div className="space-y-2 text-xs">
            {redirects.map((r) => (
              <div key={r.id} className="flex items-center justify-between p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                <div>
                  <span className="font-mono text-[#B43E46] dark:text-[#F4A259]">{r.fromPath}</span> → <span className="font-mono text-[#2A1C19] dark:text-white">{r.toPath}</span> ({r.statusCode})
                </div>
                <button
                  type="button"
                  onClick={() => deleteDoc(doc(db, 'seoRedirects', r.id))}
                  className="text-rose-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'audit' && (
        <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 max-w-2xl">
          <h3 className="font-bold text-[#2A1C19] dark:text-white flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#B43E46] dark:text-[#F4A259]" /> SSRF-Safe Public HTTPS Metadata Inspector
          </h3>
          <form onSubmit={handleAuditUrl} className="flex gap-2">
            <input
              type="url"
              value={auditUrl}
              onChange={(e) => setAuditUrl(e.target.value)}
              required
              className="flex-1 px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-xs text-[#2A1C19] dark:text-white"
            />
            <button
              type="submit"
              disabled={auditing}
              className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold cursor-pointer"
            >
              {auditing ? 'Inspecting...' : 'Run Audit'}
            </button>
          </form>
          {auditResult && (
            <div className="p-4 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 text-xs space-y-1.5">
              {auditResult.error ? (
                <div className="text-rose-600 dark:text-rose-300">{auditResult.error}</div>
              ) : (
                <>
                  <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold">
                    <CheckCircle2 className="w-4 h-4" /> HTTP {auditResult.status} (HTTPS Valid)
                  </div>
                  <div><strong>Title:</strong> {auditResult.title || 'Missing'}</div>
                  <div><strong>Meta Description:</strong> {auditResult.metaDescription || 'Missing'}</div>
                  <div><strong>Canonical:</strong> {auditResult.canonical || 'Missing'}</div>
                  <div><strong>H1 Count:</strong> {auditResult.h1Count ?? 0}</div>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
