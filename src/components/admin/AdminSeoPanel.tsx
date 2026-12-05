import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  Gauge,
  Globe,
  Info,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { auth, db } from '../../firebase';
import {
  DEFAULT_GSC_TOKEN,
  STARTER_BLOG_ARTICLES_DATA,
  STARTER_LOCAL_PAGES_DATA,
} from '../../shared/seoStarterData';
import {
  AsoMetadata,
  BlogArticle,
  BlogCategory,
  LocalLandingPage,
  SeoAnalyticsSummary,
  SeoAuditReport,
  SeoRedirectRule,
  SeoRouteConfig,
} from '../../types';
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

type SeoTab = 'overview' | 'routes' | 'blog' | 'local' | 'technical' | 'google_aso';

const BLOG_CATEGORY_OPTIONS: BlogCategory[] = [
  'Online Dating Advice',
  'Relationship Advice',
  'First-Date Tips',
  'Dating Safety',
  'Meeting People',
  'Healthy Relationships',
  'Success Stories',
];

function slugifyTitle(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export const AdminSeoPanel: React.FC<AdminSeoPanelProps> = ({
  actorUid,
  actorEmail,
  actorRole,
}) => {
  const [subTab, setSubTab] = useState<SeoTab>('overview');

  // Core SEO state (synced with both backend /api/seo/store + Firestore)
  const [routes, setRoutes] = useState<SeoRouteConfig[]>(STARTER_SEO_ROUTES as SeoRouteConfig[]);
  const [selectedRoute, setSelectedRoute] = useState<SeoRouteConfig>(
    STARTER_SEO_ROUTES[0] as SeoRouteConfig
  );
  const [redirects, setRedirects] = useState<SeoRedirectRule[]>([]);
  const [blogArticles, setBlogArticles] = useState<BlogArticle[]>(
    STARTER_BLOG_ARTICLES_DATA as BlogArticle[]
  );
  const [selectedArticleId, setSelectedArticleId] = useState<string>(
    STARTER_BLOG_ARTICLES_DATA[0].id
  );
  const [localPages, setLocalPages] = useState<LocalLandingPage[]>(
    STARTER_LOCAL_PAGES_DATA as LocalLandingPage[]
  );
  const [selectedLocalId, setSelectedLocalId] = useState<string>(STARTER_LOCAL_PAGES_DATA[0].id);
  const [aso, setAso] = useState<AsoMetadata>(DEFAULT_ASO_METADATA);

  // Technical & Google Integration state
  const [indexingEnabled, setIndexingEnabled] = useState(true);
  const [robotsCustomRules, setRobotsCustomRules] = useState('');
  const [gscToken, setGscToken] = useState(DEFAULT_GSC_TOKEN);
  const [gscProperty, setGscProperty] = useState('');
  const [ga4Id, setGa4Id] = useState('');
  const [gtmId, setGtmId] = useState('');

  // Analytics & Site Audit
  const [analytics, setAnalytics] = useState<SeoAnalyticsSummary | null>(null);
  const [auditReport, setAuditReport] = useState<SeoAuditReport | null>(null);
  const [runningSiteAudit, setRunningSiteAudit] = useState(false);

  // GSC live check & PageSpeed Insights
  const [verifyingGsc, setVerifyingGsc] = useState(false);
  const [gscCheckResult, setGscCheckResult] = useState<{
    verified?: boolean;
    foundMetaToken?: string;
    sitemapValid?: boolean;
    sitemapUrlCount?: number;
    robotsValid?: boolean;
    sitemapEndpoint?: string;
    checkedAt?: string;
    error?: string;
  } | null>(null);

  const [psiUrl, setPsiUrl] = useState('');
  const [psiStrategy, setPsiStrategy] = useState<'mobile' | 'desktop'>('mobile');
  const [runningPsi, setRunningPsi] = useState(false);
  const [psiResult, setPsiResult] = useState<{
    url?: string;
    strategy?: string;
    scores?: { performance: number; seo: number; accessibility: number; bestPractices: number };
    vitals?: { lcp: string; cls: string; fcp: string; tbt: string };
    error?: string;
  } | null>(null);

  // SSRF URL inspector
  const [auditUrl, setAuditUrl] = useState('https://example.com');
  const [auditingUrl, setAuditingUrl] = useState(false);
  const [urlAuditResult, setUrlAuditResult] = useState<{
    status?: number;
    title?: string;
    metaDescription?: string;
    canonical?: string;
    h1Count?: number;
    error?: string;
  } | null>(null);

  // Gemini AI generator
  const [aiTopic, setAiTopic] = useState(
    'International dating with live chat translation and video calls'
  );
  const [aiGenerating, setAiGenerating] = useState(false);

  // Redirect creation inputs
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [statusCode, setStatusCode] = useState<301 | 302>(301);

  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedSitemap, setCopiedSitemap] = useState(false);

  const publicOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://cottage.app';

  const getBearerHeaders = async () => {
    const token = await auth.currentUser?.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token || ''}`,
    };
  };

  const syncToBackendStore = async (payload: Record<string, unknown>) => {
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/seo/store', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const j = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(j.error || 'Failed to sync SEO store to backend.');
      }
    } catch (err) {
      console.warn('Backend SEO sync notice:', err);
    }
  };

  const refreshAnalyticsAndAudit = async () => {
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/seo/analytics', { headers });
      if (res.ok) {
        setAnalytics((await res.json()) as SeoAnalyticsSummary);
      }
    } catch {
      // ignore
    }
  };

  // Load initial backend store + Firestore real-time listeners
  useEffect(() => {
    fetch('/api/seo/store')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.routes) && data.routes.length > 0) {
          setRoutes(data.routes);
          setSelectedRoute((prev) => data.routes.find((r: SeoRouteConfig) => r.id === prev.id) || data.routes[0]);
        }
        if (Array.isArray(data.blogArticles) && data.blogArticles.length > 0) {
          setBlogArticles(data.blogArticles);
        }
        if (Array.isArray(data.localPages) && data.localPages.length > 0) {
          setLocalPages(data.localPages);
        }
        if (Array.isArray(data.redirects)) {
          setRedirects(data.redirects);
        }
        if (data.aso) {
          setAso((prev) => ({ ...prev, ...data.aso }));
        }
        if (typeof data.indexingEnabled === 'boolean') setIndexingEnabled(data.indexingEnabled);
        if (typeof data.robotsCustomRules === 'string') setRobotsCustomRules(data.robotsCustomRules);
        if (data.googleSearchConsoleToken) setGscToken(data.googleSearchConsoleToken);
        if (data.searchConsoleProperty) setGscProperty(data.searchConsoleProperty);
        if (data.ga4MeasurementId) setGa4Id(data.ga4MeasurementId);
        if (data.gtmContainerId) setGtmId(data.gtmContainerId);
        if (data.lastAudit) setAuditReport(data.lastAudit as SeoAuditReport);
      })
      .catch(() => {});

    void refreshAnalyticsAndAudit();

    const u1 = onSnapshot(
      collection(db, 'seoConfigs'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SeoRouteConfig);
        if (list.length > 0) {
          setRoutes(list);
        }
      },
      () => {}
    );
    const u2 = onSnapshot(
      collection(db, 'seoRedirects'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SeoRedirectRule);
        if (list.length > 0) setRedirects(list);
      },
      () => {}
    );
    const u3 = onSnapshot(
      doc(db, 'asoMetadata', 'global'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as AsoMetadata;
          setAso(data);
          if (data.googleSearchConsoleToken) setGscToken(data.googleSearchConsoleToken);
          if (data.searchConsoleProperty) setGscProperty(data.searchConsoleProperty);
          if (data.ga4MeasurementId) setGa4Id(data.ga4MeasurementId);
          if (data.gtmContainerId) setGtmId(data.gtmContainerId);
        }
      },
      () => {}
    );
    const u4 = onSnapshot(
      collection(db, 'blogArticles'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as BlogArticle);
        if (list.length > 0) setBlogArticles(list);
      },
      () => {}
    );
    const u5 = onSnapshot(
      collection(db, 'localLandingPages'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as LocalLandingPage);
        if (list.length > 0) setLocalPages(list);
      },
      () => {}
    );

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, []);

  const showToast = (msg: string) => {
    setErrorMsg('');
    setToast(msg);
  };

  const seedStarterRoutes = async () => {
    setToast('');
    setErrorMsg('');
    const nextRoutes = STARTER_SEO_ROUTES as SeoRouteConfig[];
    const nextArticles = STARTER_BLOG_ARTICLES_DATA as BlogArticle[];
    const nextLocal = STARTER_LOCAL_PAGES_DATA as LocalLandingPage[];

    setRoutes(nextRoutes);
    setBlogArticles(nextArticles);
    setLocalPages(nextLocal);
    setAso(DEFAULT_ASO_METADATA);

    await syncToBackendStore({
      routes: nextRoutes,
      blogArticles: nextArticles,
      localPages: nextLocal,
      aso: DEFAULT_ASO_METADATA,
      googleSearchConsoleToken: gscToken || DEFAULT_GSC_TOKEN,
    });

    try {
      for (const r of nextRoutes) {
        await setDoc(doc(db, 'seoConfigs', r.id), {
          ...r,
          updatedBy: actorEmail,
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      for (const b of nextArticles) {
        await setDoc(doc(db, 'blogArticles', b.id), {
          ...b,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      for (const lp of nextLocal) {
        await setDoc(doc(db, 'localLandingPages', lp.id), {
          ...lp,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }
      await setDoc(doc(db, 'asoMetadata', 'global'), {
        ...DEFAULT_ASO_METADATA,
        updatedBy: actorEmail,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
      await recordAuditLog({
        actorUid,
        actorEmail,
        actorRole,
        action: 'SEED_SEO_DEFAULTS',
        targetType: 'seoConfig',
        targetId: 'all',
        summary: 'Synchronized starter routes, blog guides, local SEO pages, and ASO metadata.',
      }).catch(() => {});
    } catch {
      // Backend store already synced
    }

    showToast('All SEO routes, Blog guides, Local pages, and ASO defaults synchronized.');
  };

  const handleRunSiteAudit = async () => {
    setRunningSiteAudit(true);
    setErrorMsg('');
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/seo/audit-site', { method: 'POST', headers });
      const data = (await resp.json()) as SeoAuditReport & { error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Automated SEO audit failed.');
        return;
      }
      setAuditReport(data);
      void refreshAnalyticsAndAudit();
      showToast(`SEO Audit completed — Health Score: ${data.score}/100`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'SEO audit failed.');
    } finally {
      setRunningSiteAudit(false);
    }
  };

  const handleSaveRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    const updatedRoute: SeoRouteConfig = {
      ...selectedRoute,
      lastModified: new Date().toISOString().slice(0, 10),
    };
    const nextRoutes = routes.some((r) => r.id === updatedRoute.id)
      ? routes.map((r) => (r.id === updatedRoute.id ? updatedRoute : r))
      : [...routes, updatedRoute];
    setRoutes(nextRoutes);
    await syncToBackendStore({ routes: nextRoutes });

    await setDoc(doc(db, 'seoConfigs', updatedRoute.id), {
      ...updatedRoute,
      updatedBy: actorEmail,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'UPDATE_SEO_ROUTE',
      targetType: 'seoConfig',
      targetId: updatedRoute.id,
      summary: `Updated SEO config for ${updatedRoute.routePath}`,
    }).catch(() => {});
    showToast(`Saved SEO settings for ${updatedRoute.routePath}`);
  };

  const handleGenerateWithGemini = async () => {
    setAiGenerating(true);
    setErrorMsg('');
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/seo/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          routePath: selectedRoute.routePath,
          topic: aiTopic,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        pageTitle?: string;
        metaDescription?: string;
        h1Suggestion?: string;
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
        h1Heading: json.h1Suggestion || selectedRoute.h1Heading,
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
      showToast('Gemini generated optimized SEO & H1 suggestions — review and save below.');
    } finally {
      setAiGenerating(false);
    }
  };

  // Blog CMS actions
  const activeArticle = useMemo(
    () => blogArticles.find((a) => a.id === selectedArticleId) || blogArticles[0],
    [blogArticles, selectedArticleId]
  );

  const updateActiveArticle = (patch: Partial<BlogArticle>) => {
    if (!activeArticle) return;
    setBlogArticles((prev) =>
      prev.map((a) => (a.id === activeArticle.id ? { ...a, ...patch } : a))
    );
  };

  const handleNewArticle = () => {
    const id = `blog_${Date.now()}`;
    const fresh: BlogArticle = {
      id,
      slug: `dating-guide-${Date.now().toString().slice(-5)}`,
      title: 'New International Dating Guide',
      metaTitle: 'New International Dating Guide | COTTAGE',
      metaDescription: 'Thoughtful dating advice and privacy-safe guidance for connecting across cultures on COTTAGE.',
      focusKeyword: 'international dating tips',
      secondaryKeywords: ['cross cultural dating', 'safe online dating'],
      h1Heading: 'New International Dating Guide',
      category: 'Online Dating Advice',
      tags: ['Dating Tips', 'COTTAGE'],
      authorName: 'COTTAGE Editorial Team',
      publishedAt: new Date().toISOString().slice(0, 10),
      readTimeMinutes: 4,
      featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
      featuredImageAlt: 'Couple smiling together over coffee after meeting on COTTAGE',
      excerpt: 'Practical insights for thoughtful conversations and authentic connection.',
      content: 'Write your full dating advice article here...',
      robotsDirective: 'index, follow',
      canonicalUrl: `/blog/dating-guide-${Date.now().toString().slice(-5)}`,
      isPublished: false,
    };
    setBlogArticles((prev) => [fresh, ...prev]);
    setSelectedArticleId(id);
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeArticle) return;
    const cleanSlug = slugifyTitle(activeArticle.slug || activeArticle.title) || activeArticle.id;
    const finalized: BlogArticle = {
      ...activeArticle,
      slug: cleanSlug,
      canonicalUrl: activeArticle.canonicalUrl || `/blog/${cleanSlug}`,
    };
    const nextList = blogArticles.map((a) => (a.id === finalized.id ? finalized : a));
    setBlogArticles(nextList);
    await syncToBackendStore({ blogArticles: nextList });
    await setDoc(doc(db, 'blogArticles', finalized.id), {
      ...finalized,
      updatedBy: actorEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'SAVE_BLOG_ARTICLE',
      targetType: 'blogArticle',
      targetId: finalized.id,
      summary: `Saved blog guide /blog/${finalized.slug} (${finalized.isPublished ? 'Published' : 'Draft'})`,
    }).catch(() => {});
    showToast(`Saved article "/blog/${finalized.slug}". Sitemap updated automatically.`);
  };

  const handleDeleteArticle = async (id: string) => {
    const nextList = blogArticles.filter((a) => a.id !== id);
    setBlogArticles(nextList);
    if (nextList[0]) setSelectedArticleId(nextList[0].id);
    await syncToBackendStore({ blogArticles: nextList });
    await deleteDoc(doc(db, 'blogArticles', id)).catch(() => {});
    showToast('Article deleted from Blog CMS and sitemap.');
  };

  // Local SEO actions
  const activeLocal = useMemo(
    () => localPages.find((l) => l.id === selectedLocalId) || localPages[0],
    [localPages, selectedLocalId]
  );

  const updateActiveLocal = (patch: Partial<LocalLandingPage>) => {
    if (!activeLocal) return;
    setLocalPages((prev) => prev.map((l) => (l.id === activeLocal.id ? { ...l, ...patch } : l)));
  };

  const handleNewLocalPage = () => {
    const id = `local_${Date.now()}`;
    const fresh: LocalLandingPage = {
      id,
      slug: `city-${Date.now().toString().slice(-4)}`,
      locationType: 'city',
      city: 'Berlin',
      country: 'Germany',
      title: 'Meet Singles in Berlin',
      h1Heading: 'Meet Singles in Berlin — International Dating on COTTAGE',
      metaTitle: 'Meet Singles in Berlin — Translated Dating & Video Chat | COTTAGE',
      metaDescription:
        'Connect with verified singles in Berlin on COTTAGE using real-time translated messaging, community stories, and privacy-first matching.',
      focusKeyword: 'meet singles in Berlin',
      secondaryKeywords: ['Berlin international dating', 'Germany dating app'],
      heroSubtitle: 'Thoughtful local & international connections across Berlin.',
      introBody:
        'COTTAGE helps Berlin singles build real connections with multilingual support and strong email-verified privacy.',
      culturalHighlights: ['Multilingual chat translation in 12+ languages', 'Verified 18+ community'],
      safetyTips: ['Start with an in-app video date before meeting in public venues'],
      faqJson: [
        {
          question: 'Is COTTAGE free to join in Berlin?',
          answer: 'Yes, creating a profile and matching starts free forever.',
        },
      ],
      featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
      featuredImageAlt: 'Singles meeting warmly in Berlin through COTTAGE',
      robotsDirective: 'index, follow',
      isPublished: false,
    };
    setLocalPages((prev) => [fresh, ...prev]);
    setSelectedLocalId(id);
  };

  const handleSaveLocalPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLocal) return;
    const cleanSlug = slugifyTitle(activeLocal.slug || activeLocal.title) || activeLocal.id;
    const finalized: LocalLandingPage = { ...activeLocal, slug: cleanSlug };
    const nextList = localPages.map((l) => (l.id === finalized.id ? finalized : l));
    setLocalPages(nextList);
    await syncToBackendStore({ localPages: nextList });
    await setDoc(doc(db, 'localLandingPages', finalized.id), {
      ...finalized,
      updatedBy: actorEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'SAVE_LOCAL_SEO_PAGE',
      targetType: 'localLandingPage',
      targetId: finalized.id,
      summary: `Saved Local SEO page /dating/${finalized.slug}`,
    }).catch(() => {});
    showToast(`Saved Local SEO guide "/dating/${finalized.slug}".`);
  };

  // Redirects & Robots actions
  const handleSaveRobotsAndIndexing = async (e: React.FormEvent) => {
    e.preventDefault();
    await syncToBackendStore({
      indexingEnabled,
      robotsCustomRules,
    });
    showToast('Updated robots.txt rules and indexing settings live.');
  };

  const handleAddRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromPath.startsWith('/') || !toPath.trim()) return;
    const id = `redir_${Date.now()}`;
    const newRule: SeoRedirectRule = {
      id,
      fromPath: fromPath.trim(),
      toPath: toPath.trim(),
      statusCode,
      isActive: true,
      hitsCount: 0,
      createdBy: actorEmail,
    };
    const nextList = [newRule, ...redirects];
    setRedirects(nextList);
    await syncToBackendStore({ redirects: nextList });
    await setDoc(doc(db, 'seoRedirects', id), {
      ...newRule,
      createdAt: serverTimestamp(),
    }).catch(() => {});
    setFromPath('');
    setToPath('');
    showToast(`Added ${statusCode} redirect: ${newRule.fromPath} → ${newRule.toPath}`);
  };

  const handleDeleteRedirect = async (id: string) => {
    const nextList = redirects.filter((r) => r.id !== id);
    setRedirects(nextList);
    await syncToBackendStore({ redirects: nextList });
    await deleteDoc(doc(db, 'seoRedirects', id)).catch(() => {});
    showToast('Redirect rule removed.');
  };

  // Google Search Console + GA4 + GTM + ASO
  const handleSaveGoogleAndAso = async (e: React.FormEvent) => {
    e.preventDefault();
    const updatedAso: AsoMetadata = {
      ...aso,
      id: 'global',
      searchConsoleProperty: gscProperty,
      googleSearchConsoleToken: gscToken,
      ga4MeasurementId: ga4Id,
      gtmContainerId: gtmId,
      searchConsoleConnected: Boolean(gscToken.trim()),
    };
    setAso(updatedAso);
    await syncToBackendStore({
      googleSearchConsoleToken: gscToken,
      searchConsoleProperty: gscProperty,
      ga4MeasurementId: ga4Id,
      gtmContainerId: gtmId,
      aso: updatedAso,
    });
    await setDoc(doc(db, 'asoMetadata', 'global'), {
      ...updatedAso,
      updatedBy: actorEmail,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    showToast('Saved Google Search Console, GA4, GTM, and App Store ASO settings.');
  };

  const handleVerifySearchConsole = async () => {
    setVerifyingGsc(true);
    setGscCheckResult(null);
    try {
      const headers = await getBearerHeaders();
      const resp = await fetch('/api/seo/search-console/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          propertyUrl: gscProperty,
          verificationToken: gscToken,
          testOrigin: /^https:\/\//i.test(gscProperty) ? gscProperty : undefined,
        }),
      });
      const json = await resp.json();
      setGscCheckResult(json);
      if (resp.ok && json.verified) {
        showToast('Google Search Console verification meta tag & XML sitemap verified live!');
      }
    } finally {
      setVerifyingGsc(false);
    }
  };

  const handleRunPageSpeed = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunningPsi(true);
    setPsiResult(null);
    try {
      const headers = await getBearerHeaders();
      const target = psiUrl.trim() || (/^https:\/\//i.test(publicOrigin) ? publicOrigin : 'https://cottage.app');
      const resp = await fetch('/api/seo/pagespeed', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: target, strategy: psiStrategy }),
      });
      setPsiResult(await resp.json());
    } finally {
      setRunningPsi(false);
    }
  };

  const handleAuditUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuditingUrl(true);
    setUrlAuditResult(null);
    try {
      const headers = await getBearerHeaders();
      const res = await fetch('/api/seo/audit-url', {
        method: 'POST',
        headers,
        body: JSON.stringify({ url: auditUrl }),
      });
      setUrlAuditResult(await res.json());
    } finally {
      setAuditingUrl(false);
    }
  };

  const handleCopySitemapUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${publicOrigin}/sitemap.xml`);
      setCopiedSitemap(true);
      setTimeout(() => setCopiedSitemap(false), 2000);
    } catch {
      // ignore
    }
  };

  const indexedRouteCount = useMemo(() => {
    const rCount = routes.filter((r) => r.robotsDirective !== 'noindex, nofollow').length;
    const bCount = blogArticles.filter((a) => a.isPublished).length;
    const lCount = localPages.filter((l) => l.isPublished).length;
    return rCount + bCount + lCount;
  }, [routes, blogArticles, localPages]);

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2A1C19] dark:text-white flex items-center gap-2">
            <Search className="w-5 h-5 text-[#B43E46] dark:text-[#F4A259]" />
            Professional SEO, Content CMS & Search Console Suite
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Manage SSR metadata, XML sitemaps, robots.txt privacy, Blog & Local guides, Google Search Console, GA4, PageSpeed & Automated Audits.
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
            <RefreshCw className="w-3.5 h-3.5" /> Sync Starter SEO/CMS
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

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'Overview, Analytics & Audit', icon: Activity },
            { id: 'routes', label: `On-Page SEO (${routes.length})`, icon: Sparkles },
            { id: 'blog', label: `Blog & Guides CMS (${blogArticles.length})`, icon: BookOpen },
            { id: 'local', label: `Local SEO (${localPages.length})`, icon: MapPin },
            { id: 'technical', label: `Sitemap, Robots & Redirects (${redirects.length})`, icon: FileCode2 },
            { id: 'google_aso', label: 'Google Search Console, GA4 & ASO', icon: Gauge },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#B43E46] text-white'
                  : 'bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 text-stone-600 dark:text-stone-300 hover:text-[#2A1C19] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW, ANALYTICS & AUTOMATED SITE AUDIT */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          {/* Top KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4 space-y-1">
              <div className="text-[11px] font-semibold text-stone-500">SEO Health Score</div>
              <div className="text-3xl font-extrabold text-[#B43E46] dark:text-[#F4A259] tabular-nums">
                {auditReport ? `${auditReport.score}/100` : 'Ready'}
              </div>
              <div className="text-[11px] text-stone-500">
                {auditReport
                  ? `${auditReport.passedChecks}/${auditReport.totalChecks} checks passed`
                  : 'Click Run Full Audit below'}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4 space-y-1">
              <div className="text-[11px] font-semibold text-stone-500">Indexable Public URLs</div>
              <div className="text-3xl font-extrabold text-[#2A1C19] dark:text-white tabular-nums">
                {indexedRouteCount}
              </div>
              <div className="text-[11px] text-stone-500">
                Private profiles & chats strictly noindex
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4 space-y-1">
              <div className="text-[11px] font-semibold text-stone-500">Public Pageviews / Organic</div>
              <div className="text-3xl font-extrabold text-[#2A1C19] dark:text-white tabular-nums">
                {analytics?.totalPageviews ?? 0}{' '}
                <span className="text-sm font-semibold text-emerald-600">
                  ({analytics?.organicVisits ?? 0} organic)
                </span>
              </div>
              <div className="text-[11px] text-stone-500">
                {analytics?.organicSignups ?? 0} organic signups · {analytics?.conversionRatePct ?? 0}% conv.
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-4 space-y-1">
              <div className="text-[11px] font-semibold text-stone-500">Google Integrations</div>
              <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-bold">
                <span
                  className={`px-2 py-0.5 rounded-md ${
                    gscToken ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  GSC: {gscToken ? 'Token Active' : 'Pending'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md ${
                    ga4Id ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  GA4: {ga4Id ? 'Configured' : 'Optional'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md ${
                    gtmId ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-100 text-stone-700'
                  }`}
                >
                  GTM: {gtmId ? 'Configured' : 'Optional'}
                </span>
              </div>
            </div>
          </div>

          {/* Automated SEO Audit Engine Card */}
          <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#2A1C19] dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#B43E46] dark:text-[#F4A259]" />
                  Automated Site-Wide SEO & Privacy Audit Engine
                </h3>
                <p className="text-xs text-stone-500">
                  Verifies SSR meta titles, duplicate titles, meta descriptions, H1 headings, canonical links, JSON-LD, XML sitemap, robots.txt, and private route noindex protection.
                </p>
              </div>
              <button
                type="button"
                disabled={runningSiteAudit}
                onClick={() => void handleRunSiteAudit()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {runningSiteAudit ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Activity className="w-4 h-4" />
                )}
                {runningSiteAudit ? 'Auditing Live SSR Routes...' : 'Run Full Automated Site Audit'}
              </button>
            </div>

            {auditReport && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                    <div className="text-stone-500">Routes Audited</div>
                    <div className="font-bold text-sm">{auditReport.checkedRoutes}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                    <div className="text-stone-500">Sitemap Status</div>
                    <div className="font-bold text-sm">
                      {auditReport.sitemapValid ? `Valid (${auditReport.sitemapUrlCount} URLs)` : 'Error'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                    <div className="text-stone-500">Robots.txt Privacy</div>
                    <div className="font-bold text-sm">
                      {auditReport.robotsValid ? 'Protected' : 'Warning'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                    <div className="text-stone-500">Duplicate Titles</div>
                    <div className="font-bold text-sm">{auditReport.duplicateTitles.length}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10">
                    <div className="text-stone-500">Broken Links</div>
                    <div className="font-bold text-sm">{auditReport.brokenLinks.length}</div>
                  </div>
                </div>

                {auditReport.issues.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30 text-xs text-emerald-800 dark:text-emerald-100 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Zero SEO or privacy protection issues detected across all audited routes!
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {auditReport.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold font-mono text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                            {issue.severity === 'critical' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                            ) : (
                              <Info className="w-3.5 h-3.5 text-amber-600" />
                            )}
                            {issue.routePath}
                          </span>
                          <span
                            className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded ${
                              issue.severity === 'critical'
                                ? 'bg-rose-100 text-rose-800'
                                : issue.severity === 'warning'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-stone-200 text-stone-700'
                            }`}
                          >
                            {issue.severity}
                          </span>
                        </div>
                        <div className="text-stone-700 dark:text-stone-200">{issue.message}</div>
                        <div className="text-stone-500">Recommendation: {issue.recommendation}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Organic Traffic & Top Landing Pages */}
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                  <BarChart3 className="w-4 h-4 text-[#B43E46]" /> Top Traffic Sources
                </h3>
                <button
                  type="button"
                  onClick={() => void refreshAnalyticsAndAudit()}
                  className="text-[11px] font-semibold text-[#B43E46] hover:underline cursor-pointer"
                >
                  Refresh
                </button>
              </div>
              {analytics && analytics.topSources.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {analytics.topSources.map((s) => (
                    <div
                      key={s.source}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210]"
                    >
                      <span className="font-medium">{s.source}</span>
                      <span className="font-bold tabular-nums">{s.visits} visits</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-500">
                  Real visitor and search referral events will populate automatically as visitors browse public pages.
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                Top Public Landing Pages
              </h3>
              {analytics && analytics.topLandingPages.length > 0 ? (
                <div className="space-y-2 text-xs">
                  {analytics.topLandingPages.map((lp) => (
                    <div
                      key={lp.path}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210]"
                    >
                      <span className="font-mono">{lp.path}</span>
                      <span className="tabular-nums">
                        <strong>{lp.visits}</strong> ({lp.organicVisits} organic)
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-stone-500">No landing page metrics recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ON-PAGE SEO EDITOR */}
      {subTab === 'routes' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            {routes.map((r) => (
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
            className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#2A1C19] dark:text-white">
                Editing Route: <code className="font-mono">{selectedRoute.routePath}</code>
              </span>
              <span className="text-[11px] text-stone-500">
                Title: {selectedRoute.pageTitle.length}/60 · Desc: {selectedRoute.metaDescription.length}/160
              </span>
            </div>

            <div>
              <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                SEO Title
              </label>
              <input
                type="text"
                value={selectedRoute.pageTitle}
                onChange={(e) => setSelectedRoute({ ...selectedRoute, pageTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
                required
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                H1 Heading
              </label>
              <input
                type="text"
                value={selectedRoute.h1Heading || ''}
                onChange={(e) => setSelectedRoute({ ...selectedRoute, h1Heading: e.target.value })}
                placeholder="Primary H1 Heading rendered on page"
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Meta Description
              </label>
              <textarea
                rows={3}
                value={selectedRoute.metaDescription}
                onChange={(e) =>
                  setSelectedRoute({ ...selectedRoute, metaDescription: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Focus Keyword
                </label>
                <input
                  type="text"
                  value={selectedRoute.focusKeyword || ''}
                  onChange={(e) =>
                    setSelectedRoute({ ...selectedRoute, focusKeyword: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Secondary Keywords (comma-separated)
                </label>
                <input
                  type="text"
                  value={(selectedRoute.secondaryKeywords || []).join(', ')}
                  onChange={(e) =>
                    setSelectedRoute({
                      ...selectedRoute,
                      secondaryKeywords: e.target.value
                        .split(',')
                        .map((k) => k.trim())
                        .filter(Boolean),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Canonical URL
                </label>
                <input
                  type="text"
                  value={selectedRoute.canonicalUrl}
                  onChange={(e) =>
                    setSelectedRoute({ ...selectedRoute, canonicalUrl: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Meta Robots Directive
                </label>
                <select
                  value={selectedRoute.robotsDirective}
                  onChange={(e) =>
                    setSelectedRoute({
                      ...selectedRoute,
                      robotsDirective: e.target.value as SeoRouteConfig['robotsDirective'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                >
                  <option value="index, follow">index, follow</option>
                  <option value="noindex, nofollow">noindex, nofollow</option>
                  <option value="noindex, follow">noindex, follow</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Open Graph Title
                </label>
                <input
                  type="text"
                  value={selectedRoute.ogTitle}
                  onChange={(e) => setSelectedRoute({ ...selectedRoute, ogTitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Social Sharing Image URL
                </label>
                <input
                  type="text"
                  value={selectedRoute.ogImage}
                  onChange={(e) => setSelectedRoute({ ...selectedRoute, ogImage: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                Open Graph Description
              </label>
              <input
                type="text"
                value={selectedRoute.ogDescription}
                onChange={(e) =>
                  setSelectedRoute({ ...selectedRoute, ogDescription: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
              />
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
            >
              Save & Publish Route SEO
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: BLOG & CONTENT CMS */}
      {subTab === 'blog' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2.5">
            <button
              type="button"
              onClick={handleNewArticle}
              className="w-full py-2.5 px-4 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New Dating Guide Article
            </button>

            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {blogArticles.map((art) => (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => setSelectedArticleId(art.id)}
                  className={`w-full text-left p-3.5 rounded-xl border text-xs cursor-pointer space-y-1 ${
                    activeArticle?.id === art.id
                      ? 'bg-[#B43E46]/10 border-[#B43E46] text-[#2A1C19] dark:text-white'
                      : 'bg-white dark:bg-[#261B18] border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold truncate">{art.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        art.isPublished
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {art.isPublished ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono opacity-75 truncate">/blog/{art.slug}</div>
                </button>
              ))}
            </div>
          </div>

          {activeArticle && (
            <form
              onSubmit={handleSaveArticle}
              className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                  Edit Blog Article
                </h3>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeArticle.isPublished}
                      onChange={(e) => updateActiveArticle({ isPublished: e.target.checked })}
                      className="accent-[#B43E46]"
                    />
                    Published in Journal & Sitemap
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleDeleteArticle(activeArticle.id)}
                    className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-600 mb-1">Article Title</label>
                  <input
                    type="text"
                    required
                    value={activeArticle.title}
                    onChange={(e) => updateActiveArticle({ title: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 mb-1">URL Slug</label>
                  <input
                    type="text"
                    required
                    value={activeArticle.slug}
                    onChange={(e) => updateActiveArticle({ slug: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl font-mono border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 mb-1">Category</label>
                  <select
                    value={activeArticle.category}
                    onChange={(e) =>
                      updateActiveArticle({ category: e.target.value as BlogCategory })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                  >
                    {BLOG_CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 mb-1">
                    Author & Date
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={activeArticle.authorName}
                      onChange={(e) => updateActiveArticle({ authorName: e.target.value })}
                      className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                    />
                    <input
                      type="date"
                      value={activeArticle.publishedAt}
                      onChange={(e) => updateActiveArticle({ publishedAt: e.target.value })}
                      className="px-2.5 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-stone-600 mb-1">
                    Featured Image URL
                  </label>
                  <input
                    type="text"
                    value={activeArticle.featuredImage}
                    onChange={(e) => updateActiveArticle({ featuredImage: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-600 mb-1">
                    Image SEO Alt Text (Required)
                  </label>
                  <input
                    type="text"
                    required
                    value={activeArticle.featuredImageAlt}
                    onChange={(e) => updateActiveArticle({ featuredImageAlt: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-600 mb-1">Excerpt</label>
                <textarea
                  rows={2}
                  value={activeArticle.excerpt}
                  onChange={(e) => updateActiveArticle({ excerpt: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
              </div>

              <div>
                <label className="block font-semibold text-stone-600 mb-1">Article Body</label>
                <textarea
                  rows={6}
                  value={activeArticle.content}
                  onChange={(e) => updateActiveArticle({ content: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3 pt-2 border-t border-stone-100 dark:border-white/10">
                <input
                  type="text"
                  value={activeArticle.metaTitle}
                  onChange={(e) => updateActiveArticle({ metaTitle: e.target.value })}
                  placeholder="SEO Meta Title"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
                <input
                  type="text"
                  value={activeArticle.focusKeyword}
                  onChange={(e) => updateActiveArticle({ focusKeyword: e.target.value })}
                  placeholder="Focus Keyword"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
                <input
                  type="text"
                  value={activeArticle.tags.join(', ')}
                  onChange={(e) =>
                    updateActiveArticle({
                      tags: e.target.value
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Tags (comma separated)"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
              >
                Save Article & Refresh Sitemap
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 4: LOCAL SEO LANDING PAGES */}
      {subTab === 'local' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2.5">
            <button
              type="button"
              onClick={handleNewLocalPage}
              className="w-full py-2.5 px-4 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> New City / Country Guide
            </button>
            <div className="space-y-2">
              {localPages.map((lp) => (
                <button
                  key={lp.id}
                  type="button"
                  onClick={() => setSelectedLocalId(lp.id)}
                  className={`w-full text-left p-3.5 rounded-xl border text-xs cursor-pointer space-y-1 ${
                    activeLocal?.id === lp.id
                      ? 'bg-[#B43E46]/10 border-[#B43E46] text-[#2A1C19] dark:text-white'
                      : 'bg-white dark:bg-[#261B18] border-stone-200 dark:border-white/10 text-stone-700 dark:text-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">{lp.title}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        lp.isPublished
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-stone-200 text-stone-700'
                      }`}
                    >
                      {lp.isPublished ? 'Live' : 'Draft'}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono opacity-75">/dating/{lp.slug}</div>
                </button>
              ))}
            </div>
          </div>

          {activeLocal && (
            <form
              onSubmit={handleSaveLocalPage}
              className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                  Local Landing Page: <code className="font-mono">/dating/{activeLocal.slug}</code>
                </h3>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeLocal.isPublished}
                    onChange={(e) => updateActiveLocal({ isPublished: e.target.checked })}
                    className="accent-[#B43E46]"
                  />
                  Published (Unique Service Availability Only)
                </label>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={activeLocal.title}
                  onChange={(e) => updateActiveLocal({ title: e.target.value })}
                  placeholder="Page Title"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
                <input
                  type="text"
                  value={activeLocal.slug}
                  onChange={(e) => updateActiveLocal({ slug: e.target.value })}
                  placeholder="slug (e.g. addis-ababa)"
                  className="px-3 py-2 rounded-xl font-mono border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
                <input
                  type="text"
                  value={activeLocal.country}
                  onChange={(e) => updateActiveLocal({ country: e.target.value })}
                  placeholder="Country"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
              </div>

              <input
                type="text"
                value={activeLocal.h1Heading}
                onChange={(e) => updateActiveLocal({ h1Heading: e.target.value })}
                placeholder="H1 Heading"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
              />

              <input
                type="text"
                value={activeLocal.metaTitle}
                onChange={(e) => updateActiveLocal({ metaTitle: e.target.value })}
                placeholder="SEO Meta Title"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
              />

              <textarea
                rows={2}
                value={activeLocal.metaDescription}
                onChange={(e) => updateActiveLocal({ metaDescription: e.target.value })}
                placeholder="SEO Meta Description"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
              />

              <textarea
                rows={3}
                value={activeLocal.introBody}
                onChange={(e) => updateActiveLocal({ introBody: e.target.value })}
                placeholder="Unique regional intro copy"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={activeLocal.featuredImage}
                  onChange={(e) => updateActiveLocal({ featuredImage: e.target.value })}
                  placeholder="Featured Image URL"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
                <input
                  type="text"
                  value={activeLocal.featuredImageAlt}
                  onChange={(e) => updateActiveLocal({ featuredImageAlt: e.target.value })}
                  placeholder="Descriptive Image Alt Text"
                  className="px-3 py-2 rounded-xl border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
              >
                Save Local Landing Page
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 5: TECHNICAL SEO (SITEMAP, ROBOTS.TXT, PRIVACY PROTECTION, REDIRECTS) */}
      {subTab === 'technical' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveRobotsAndIndexing}
              className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                  Robots.txt & Dating Privacy Shield
                </h3>
                <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={indexingEnabled}
                    onChange={(e) => setIndexingEnabled(e.target.checked)}
                    className="accent-[#B43E46]"
                  />
                  Public Indexing Enabled
                </label>
              </div>
              <p className="text-stone-500">
                Protected by default: <code>/admin</code>, <code>/messages</code>,{' '}
                <code>/profile</code>, <code>/discover</code>, <code>/matches</code>,{' '}
                <code>/community</code>, and <code>/api/</code> automatically enforce{' '}
                <code>Disallow</code> + HTTP <code>X-Robots-Tag: noindex, nofollow</code>.
              </p>
              <div>
                <label className="block font-semibold text-stone-600 mb-1">
                  Custom Additional robots.txt Rules (Optional)
                </label>
                <textarea
                  rows={4}
                  value={robotsCustomRules}
                  onChange={(e) => setRobotsCustomRules(e.target.value)}
                  placeholder="Disallow: /private-preview/"
                  className="w-full px-3 py-2 rounded-xl font-mono border border-stone-300 dark:border-white/15 bg-[#FBF8F5] dark:bg-[#1A1210]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
                >
                  Save Robots Configuration
                </button>
                <a
                  href="/robots.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 rounded-xl border border-stone-300 text-[#2A1C19] dark:text-white font-bold inline-flex items-center gap-1"
                >
                  Preview /robots.txt <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </form>

            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs">
              <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                Dynamic XML Sitemap Management
              </h3>
              <p className="text-stone-600 dark:text-stone-300">
                Your dynamic XML sitemap currently indexes <strong>{indexedRouteCount}</strong> public routes, articles, and regional guides—zero private member profiles or PII included.
              </p>
              <div className="p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 font-mono text-[11px] flex items-center justify-between gap-2">
                <span className="truncate">{publicOrigin}/sitemap.xml</span>
                <button
                  type="button"
                  onClick={() => void handleCopySitemapUrl()}
                  className="shrink-0 inline-flex items-center gap-1 font-sans font-bold text-[#B43E46] cursor-pointer"
                >
                  {copiedSitemap ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSitemap ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="space-y-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Auth required for Discover, Matches, Messages & Profiles
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> HTTP X-Robots-Tag: noindex, nofollow on private routes
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Never emits private member PII inside JSON-LD
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
              Server-Side HTTP 301 / 302 Redirect Manager
            </h3>
            <form onSubmit={handleAddRedirect} className="grid sm:grid-cols-4 gap-2 text-xs">
              <input
                type="text"
                value={fromPath}
                onChange={(e) => setFromPath(e.target.value)}
                placeholder="/old-path"
                required
                className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
              />
              <input
                type="text"
                value={toPath}
                onChange={(e) => setToPath(e.target.value)}
                placeholder="/features"
                required
                className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
              />
              <select
                value={statusCode}
                onChange={(e) => setStatusCode(Number(e.target.value) as 301 | 302)}
                className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
              >
                <option value={301}>301 Permanent</option>
                <option value={302}>302 Temporary</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
              >
                Add Redirect
              </button>
            </form>
            <div className="space-y-2 text-xs">
              {redirects.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between p-3 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10"
                >
                  <div>
                    <span className="font-mono text-[#B43E46] dark:text-[#F4A259]">{r.fromPath}</span>{' '}
                    → <span className="font-mono">{r.toPath}</span> ({r.statusCode})
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRedirect(r.id)}
                    className="text-rose-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: GOOGLE SEARCH CONSOLE, GA4, GTM, PAGESPEED & ASO */}
      {subTab === 'google_aso' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveGoogleAndAso}
            className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white">
                  Google Search Console, Analytics (GA4) & Tag Manager
                </h3>
                <p className="text-stone-500">
                  Injected cleanly into public SSR HTML and verified live against your domain.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={verifyingGsc}
                  onClick={() => void handleVerifySearchConsole()}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {verifyingGsc ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  Verify Search Console Tag & Sitemap Live
                </button>
                <a
                  href="https://search.google.com/search-console"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl border border-stone-300 text-[#2A1C19] dark:text-white font-bold inline-flex items-center gap-1"
                >
                  Open Search Console <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>

            {gscCheckResult && (
              <div
                className={`p-3.5 rounded-xl border space-y-1 ${
                  gscCheckResult.verified
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {gscCheckResult.error ? (
                  <div>{gscCheckResult.error}</div>
                ) : (
                  <>
                    <div className="font-bold">
                      Meta Tag Verified: {gscCheckResult.verified ? 'YES' : 'Mismatch'} · Found Token:{' '}
                      <code>{gscCheckResult.foundMetaToken || 'None'}</code>
                    </div>
                    <div>
                      XML Sitemap Valid: {gscCheckResult.sitemapValid ? 'YES' : 'No'} (
                      {gscCheckResult.sitemapUrlCount} URLs) · Robots Valid:{' '}
                      {gscCheckResult.robotsValid ? 'YES' : 'No'}
                    </div>
                    <div>
                      Submit Sitemap URL in Google Search Console:{' '}
                      <code>{gscCheckResult.sitemapEndpoint}</code>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Google Search Console Verification Token
                </label>
                <input
                  type="text"
                  value={gscToken}
                  onChange={(e) => setGscToken(e.target.value)}
                  placeholder="ZhWzMXwoa7QP3dEXLL9UTxSOK93zLbXgwqM2kitvDeo"
                  className="w-full px-3 py-2 rounded-xl font-mono bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Search Console Property URL (e.g. https://yourdomain.com)
                </label>
                <input
                  type="text"
                  value={gscProperty}
                  onChange={(e) => setGscProperty(e.target.value)}
                  placeholder="https://cottage.app"
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  GA4 Measurement ID
                </label>
                <input
                  type="text"
                  value={ga4Id}
                  onChange={(e) => setGa4Id(e.target.value)}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full px-3 py-2 rounded-xl font-mono bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-600 dark:text-stone-300 mb-1">
                  Google Tag Manager Container ID
                </label>
                <input
                  type="text"
                  value={gtmId}
                  onChange={(e) => setGtmId(e.target.value)}
                  placeholder="GTM-XXXXXXX"
                  className="w-full px-3 py-2 rounded-xl font-mono bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-stone-100 dark:border-white/10 space-y-3">
              <h4 className="font-bold text-[#2A1C19] dark:text-white">
                App Store & Google Play Store Listing Metadata (ASO)
              </h4>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={aso.appName}
                  onChange={(e) => setAso({ ...aso, appName: e.target.value })}
                  placeholder="Store App Title"
                  className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
                <input
                  type="text"
                  value={aso.iosSubtitle}
                  onChange={(e) => setAso({ ...aso, iosSubtitle: e.target.value })}
                  placeholder="iOS Subtitle"
                  className="px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
                <input
                  type="text"
                  value={aso.androidShortDesc}
                  onChange={(e) => setAso({ ...aso, androidShortDesc: e.target.value })}
                  placeholder="Android Short Description"
                  className="sm:col-span-2 px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
            >
              Save Google Integrations & ASO
            </button>
          </form>

          <div className="grid md:grid-cols-2 gap-6">
            {/* PageSpeed Insights */}
            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs">
              <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-[#B43E46]" /> Google PageSpeed Insights & Core Web Vitals
              </h3>
              <form onSubmit={handleRunPageSpeed} className="flex flex-wrap gap-2">
                <input
                  type="url"
                  value={psiUrl}
                  onChange={(e) => setPsiUrl(e.target.value)}
                  placeholder="https://yourdomain.com"
                  className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
                <select
                  value={psiStrategy}
                  onChange={(e) => setPsiStrategy(e.target.value as 'mobile' | 'desktop')}
                  className="px-2.5 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                >
                  <option value="mobile">Mobile</option>
                  <option value="desktop">Desktop</option>
                </select>
                <button
                  type="submit"
                  disabled={runningPsi}
                  className="px-4 py-2 rounded-xl bg-[#B43E46] text-white font-bold cursor-pointer"
                >
                  {runningPsi ? 'Testing...' : 'Analyze Speed'}
                </button>
              </form>
              {psiResult && (
                <div className="p-3.5 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 space-y-2">
                  {psiResult.error ? (
                    <div className="text-rose-600">{psiResult.error}</div>
                  ) : (
                    <>
                      <div className="grid grid-cols-4 gap-2 text-center font-bold">
                        <div>Perf: {psiResult.scores?.performance}</div>
                        <div>SEO: {psiResult.scores?.seo}</div>
                        <div>A11y: {psiResult.scores?.accessibility}</div>
                        <div>BP: {psiResult.scores?.bestPractices}</div>
                      </div>
                      <div className="text-stone-600 flex flex-wrap gap-3">
                        <span>LCP: {psiResult.vitals?.lcp}</span>
                        <span>CLS: {psiResult.vitals?.cls}</span>
                        <span>FCP: {psiResult.vitals?.fcp}</span>
                        <span>TBT: {psiResult.vitals?.tbt}</span>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* SSRF-Safe Public HTTPS URL Inspector */}
            <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-6 space-y-4 text-xs">
              <h3 className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#B43E46]" /> SSRF-Safe Public HTTPS Metadata Inspector
              </h3>
              <form onSubmit={handleAuditUrl} className="flex gap-2">
                <input
                  type="url"
                  value={auditUrl}
                  onChange={(e) => setAuditUrl(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15"
                />
                <button
                  type="submit"
                  disabled={auditingUrl}
                  className="px-4 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer"
                >
                  {auditingUrl ? 'Inspecting...' : 'Inspect'}
                </button>
              </form>
              {urlAuditResult && (
                <div className="p-3.5 rounded-xl bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 space-y-1">
                  {urlAuditResult.error ? (
                    <div className="text-rose-600">{urlAuditResult.error}</div>
                  ) : (
                    <>
                      <div className="text-emerald-700 font-bold">
                        HTTP {urlAuditResult.status} (HTTPS Valid)
                      </div>
                      <div><strong>Title:</strong> {urlAuditResult.title || 'Missing'}</div>
                      <div><strong>Meta Description:</strong> {urlAuditResult.metaDescription || 'Missing'}</div>
                      <div><strong>Canonical:</strong> {urlAuditResult.canonical || 'Missing'}</div>
                      <div><strong>H1 Count:</strong> {urlAuditResult.h1Count ?? 0}</div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
