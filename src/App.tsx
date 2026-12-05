import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  or,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Bell,
  Download,
  LogOut,
  Megaphone,
  Menu,
  Search,
  Share2,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  isAuthVerificationInProgress,
  OperationType,
} from './firebase';
import {
  AdCampaign,
  AdNetworkSettings,
  AdminMessage,
  AdminUser,
  AdPlacement,
  AppPage,
  AppRelease,
  AppSettings,
  AsoMetadata,
  BlogArticle,
  CallSession,
  LocalLandingPage,
  MatchRecord,
  PaymentGatewayConfig,
  PaymentRecord,
  PricingPlan,
  PrivateAccount,
  PublicProfile,
  SeoRedirectRule,
  SeoRouteConfig,
  SubscriptionRecord,
  SupportTicket,
  SwipeAction,
  UILanguage,
  UserFileMetadata,
  UserNotification,
} from './types';
import {
  DEFAULT_ASO_METADATA_DATA,
  DEFAULT_GSC_TOKEN,
  STARTER_BLOG_ARTICLES_DATA,
  STARTER_LOCAL_PAGES_DATA,
  STARTER_SEO_ROUTES_DATA,
} from './shared/seoStarterData';
import { DEFAULT_ADMIN_ROLES, DEFAULT_PLATFORM_SETTINGS } from './utils/adminDefaults';
import { t, UI_LANGUAGES } from './utils/i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthModal } from './components/AuthModal';
import { LandingPage } from './components/LandingPage';
import { Footer } from './components/Footer';
import { DiscoverPage } from './components/DiscoverPage';
import { MatchesAndNetworkPage } from './components/MatchesAndNetworkPage';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { MessagesPage } from './components/MessagesPage';
import { CallCenter } from './components/CallCenter';
import { CommunityPage } from './components/CommunityPage';
import { ProfileAndSettingsPage } from './components/ProfileAndSettingsPage';
import { MembershipPage } from './components/MembershipPage';
import { BlogAndPublicPages } from './components/BlogAndPublicPages';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginGate } from './components/admin/AdminLoginGate';
import { PaymentGateModal, PersistentPaymentBar } from './components/PaymentGateModal';
import { ShareInviteModal } from './components/ShareInviteModal';
import { DownloadCenterPage } from './components/DownloadCenterPage';
import { AdvertiserPortalPage } from './components/AdvertiserPortalPage';
import { VerifyEmailConfirmPage, EmailVerifyBanner } from './components/EmailVerifyBannerModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AdSlot } from './components/AdSlot';

const PATH_TO_PAGE: Record<string, AppPage> = {
  '/': 'home',
  '/home': 'home',
  '/discover': 'discover',
  '/matches': 'matches',
  '/messages': 'messages',
  '/community': 'community',
  '/membership': 'membership',
  '/features': 'features',
  '/profile': 'profile',
  '/about': 'about',
  '/contact': 'contact',
  '/safety': 'safety',
  '/blog': 'blog',
  '/privacy': 'privacy',
  '/terms': 'terms',
  '/download': 'download',
  '/advertise': 'advertise',
  '/verify-email': 'verify_email',
  '/admin': 'admin',
};

function resolveInitialRoute(): { page: AppPage; slug?: string; blogPage: number } {
  if (typeof window === 'undefined') return { page: 'home', blogPage: 1 };
  const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const bPage = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);

  if (cleanPath.startsWith('/blog/') && cleanPath.length > '/blog/'.length) {
    return { page: 'blog_post', slug: cleanPath.slice('/blog/'.length), blogPage: bPage };
  }
  if (cleanPath.startsWith('/dating/') && cleanPath.length > '/dating/'.length) {
    return { page: 'local_seo', slug: cleanPath.slice('/dating/'.length), blogPage: 1 };
  }
  if (PATH_TO_PAGE[cleanPath]) {
    return { page: PATH_TO_PAGE[cleanPath], blogPage: bPage };
  }
  return { page: 'home', blogPage: bPage };
}

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<PrivateAccount | null>(null);
  const [adminUserRecord, setAdminUserRecord] = useState<AdminUser | null>(null);
  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  const [initialRoute] = useState(() => resolveInitialRoute());
  const [page, setPage] = useState<AppPage>(initialRoute.page);
  const [routeSlug, setRouteSlug] = useState<string | undefined>(initialRoute.slug);
  const [blogPageNum, setBlogPageNum] = useState<number>(initialRoute.blogPage);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uiLang, setUiLang] = useState<UILanguage>('en');
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_PLATFORM_SETTINGS);

  const [pricingPlans, setPricingPlans] = useState<PricingPlan[]>([]);
  const [paymentGateways, setPaymentGateways] = useState<PaymentGatewayConfig[]>([]);
  const [adPlacements, setAdPlacements] = useState<AdPlacement[]>([]);
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);
  const [adNetworkSettings, setAdNetworkSettings] = useState<AdNetworkSettings | null>(null);
  const [seoConfigs, setSeoConfigs] = useState<SeoRouteConfig[]>(STARTER_SEO_ROUTES_DATA as SeoRouteConfig[]);
  const [seoRedirects, setSeoRedirects] = useState<SeoRedirectRule[]>([]);
  const [blogArticles, setBlogArticles] = useState<BlogArticle[]>(STARTER_BLOG_ARTICLES_DATA as BlogArticle[]);
  const [localPages, setLocalPages] = useState<LocalLandingPage[]>(STARTER_LOCAL_PAGES_DATA as LocalLandingPage[]);
  const [asoMetadata, setAsoMetadata] = useState<AsoMetadata>(DEFAULT_ASO_METADATA_DATA);
  const [appReleases, setAppReleases] = useState<AppRelease[]>([]);

  const [mySubscriptions, setMySubscriptions] = useState<SubscriptionRecord[]>([]);
  const [myPayments, setMyPayments] = useState<PaymentRecord[]>([]);
  const [mySupportTickets, setMySupportTickets] = useState<SupportTicket[]>([]);
  const [myNotifications, setMyNotifications] = useState<UserNotification[]>([]);
  const [userFiles, setUserFiles] = useState<UserFileMetadata[]>([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

  const [profiles, setProfiles] = useState<PublicProfile[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [swipedUids, setSwipedUids] = useState<Set<string>>(new Set());
  const [sentLikeUids, setSentLikeUids] = useState<Set<string>>(new Set());
  const [likedByUids, setLikedByUids] = useState<Set<string>>(new Set());
  const [favoriteUids, setFavoriteUids] = useState<Set<string>>(new Set());
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [adminMessages, setAdminMessages] = useState<AdminMessage[]>([]);
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<CallSession | null>(null);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [unverifiedNoticeEmail, setUnverifiedNoticeEmail] = useState('');
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [payModalState, setPayModalState] = useState<{
    open: boolean;
    reason: 'verified' | 'chat_limit' | 'upgrade';
  }>({ open: false, reason: 'verified' });

  const shownVerifyPopupRef = useRef(false);

  // Sync RTL direction & dynamic SEO / branding metadata
  useEffect(() => {
    const langMeta = UI_LANGUAGES.find((l) => l.code === uiLang);
    document.documentElement.dir = langMeta?.dir || 'ltr';
    document.documentElement.lang = uiLang;
  }, [uiLang]);

  // Sync URL popstate & SEO per-route metadata
  useEffect(() => {
    const onPopState = () => {
      const next = resolveInitialRoute();
      setPage(next.page);
      setRouteSlug(next.slug);
      setBlogPageNum(next.blogPage);
      setMobileMenuOpen(false);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate persistent server SEO store (Blog CMS, Local SEO, GSC/GA4/GTM, routes, redirects)
  useEffect(() => {
    fetch('/api/seo/store')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (Array.isArray(data.routes) && data.routes.length > 0) {
          setSeoConfigs((prev) => (prev.length > data.routes.length ? prev : data.routes));
        }
        if (Array.isArray(data.blogArticles) && data.blogArticles.length > 0) {
          setBlogArticles((prev) => (prev.length > data.blogArticles.length ? prev : data.blogArticles));
        }
        if (Array.isArray(data.localPages) && data.localPages.length > 0) {
          setLocalPages((prev) => (prev.length > data.localPages.length ? prev : data.localPages));
        }
        if (Array.isArray(data.redirects) && data.redirects.length > 0) {
          setSeoRedirects((prev) => (prev.length > 0 ? prev : data.redirects));
        }
        if (data.aso) {
          setAsoMetadata((prev) => ({ ...prev, ...data.aso }));
        }
        setSettings((prev) => ({
          ...prev,
          seoIndexingEnabled:
            typeof data.indexingEnabled === 'boolean' ? data.indexingEnabled : prev.seoIndexingEnabled,
          googleSearchConsoleToken: data.googleSearchConsoleToken || prev.googleSearchConsoleToken,
          gtmContainerId: data.gtmContainerId || prev.gtmContainerId,
        }));
      })
      .catch(() => {});
  }, []);

  // Record non-PII public organic pageview attribution
  useEffect(() => {
    const privatePages: AppPage[] = ['admin', 'messages', 'profile', 'discover', 'matches', 'community', 'verify_email'];
    if (privatePages.includes(page)) return;
    const trackPath =
      page === 'home'
        ? '/'
        : page === 'blog_post' && routeSlug
        ? `/blog/${routeSlug}`
        : page === 'local_seo' && routeSlug
        ? `/dating/${routeSlug}`
        : `/${page}`;
    const utmSource = new URLSearchParams(window.location.search).get('utm_source') || '';
    void fetch('/api/seo/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: trackPath,
        referrer: document.referrer || '',
        utmSource,
        eventType: 'pageview',
      }),
    }).catch(() => {});
  }, [page, routeSlug]);

  useEffect(() => {
    const origin = window.location.origin;
    const routePath =
      page === 'home'
        ? '/'
        : page === 'verify_email'
        ? '/verify-email'
        : page === 'blog_post' && routeSlug
        ? `/blog/${routeSlug}`
        : page === 'local_seo' && routeSlug
        ? `/dating/${routeSlug}`
        : `/${page}`;

    const activeArticle =
      page === 'blog_post'
        ? blogArticles.find((a) => a.slug === routeSlug && a.isPublished !== false)
        : undefined;
    const activeLocal =
      page === 'local_seo'
        ? localPages.find((l) => l.slug === routeSlug && l.isPublished !== false)
        : undefined;
    const matchedSeo = seoConfigs.find((s) => s.routePath === routePath || s.id === `route_${page}` || s.id === page);

    const noIndexPages: AppPage[] = ['admin', 'messages', 'profile', 'discover', 'matches', 'community', 'verify_email'];
    const isPrivate = noIndexPages.includes(page);

    const siteName = settings.siteName || 'COTTAGE';
    const title = isPrivate
      ? `${siteName} — Private Area`
      : activeArticle
      ? activeArticle.metaTitle || `${activeArticle.title} — ${siteName}`
      : activeLocal
      ? activeLocal.metaTitle || `${activeLocal.title} — ${siteName}`
      : matchedSeo?.pageTitle ||
        settings.seoTitle ||
        `${siteName} — ${settings.tagline || ''}`;
    if (title) document.title = title;

    const desc = isPrivate
      ? 'Private verified member section of COTTAGE.'
      : activeArticle
      ? activeArticle.metaDescription || activeArticle.excerpt
      : activeLocal
      ? activeLocal.metaDescription || activeLocal.heroSubtitle
      : matchedSeo?.metaDescription || settings.seoDescription || settings.description || '';

    const setOrCreateMeta = (attr: 'name' | 'property', key: string, content: string) => {
      if (!content) return;
      let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    if (desc) {
      setOrCreateMeta('name', 'description', desc);
      setOrCreateMeta('property', 'og:description', activeArticle?.ogDescription || matchedSeo?.ogDescription || desc);
      setOrCreateMeta('name', 'twitter:description', activeArticle?.ogDescription || matchedSeo?.ogDescription || desc);
    }

    const ogTitle = activeArticle?.ogTitle || matchedSeo?.ogTitle || title;
    setOrCreateMeta('property', 'og:title', ogTitle);
    setOrCreateMeta('name', 'twitter:title', ogTitle);
    setOrCreateMeta('property', 'og:type', activeArticle ? 'article' : 'website');
    setOrCreateMeta('property', 'og:url', `${origin}${routePath}`);

    const rawImg =
      activeArticle?.featuredImage ||
      activeLocal?.featuredImage ||
      matchedSeo?.ogImage ||
      settings.seoOgImage ||
      '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png';
    const absImg = /^https?:\/\//i.test(rawImg)
      ? rawImg
      : `${origin}${rawImg.startsWith('/') ? rawImg : `/${rawImg}`}`;
    setOrCreateMeta('property', 'og:image', absImg);
    setOrCreateMeta('name', 'twitter:image', absImg);

    const gscToken =
      settings.googleSearchConsoleToken ||
      asoMetadata.googleSearchConsoleToken ||
      DEFAULT_GSC_TOKEN;
    if (gscToken) {
      setOrCreateMeta('name', 'google-site-verification', gscToken);
    }

    const keywordsList = activeArticle
      ? [activeArticle.focusKeyword, ...(activeArticle.secondaryKeywords || []), ...(activeArticle.tags || [])]
      : activeLocal
      ? [activeLocal.focusKeyword, ...(activeLocal.secondaryKeywords || [])]
      : [matchedSeo?.focusKeyword || '', ...(matchedSeo?.secondaryKeywords || []), ...(matchedSeo?.keywords || [])];
    const cleanKeywords = keywordsList.filter(Boolean).slice(0, 12).join(', ');
    if (cleanKeywords && !isPrivate) {
      setOrCreateMeta('name', 'keywords', cleanKeywords);
    }

    const robotsDirective = isPrivate
      ? 'noindex, nofollow'
      : settings.seoIndexingEnabled === false
      ? 'noindex, nofollow'
      : activeArticle?.robotsDirective || activeLocal?.robotsDirective || matchedSeo?.robotsDirective || 'index, follow';
    setOrCreateMeta('name', 'robots', robotsDirective);

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    const rawCanonical = activeArticle?.canonicalUrl || matchedSeo?.canonicalUrl;
    canonical.href =
      rawCanonical && rawCanonical !== '/'
        ? /^https?:\/\//i.test(rawCanonical)
          ? rawCanonical
          : `${origin}${rawCanonical.startsWith('/') ? rawCanonical : `/${rawCanonical}`}`
        : `${origin}${routePath}`;

    // Pagination SEO link tags on /blog
    document.querySelectorAll('link[rel="prev"], link[rel="next"]').forEach((el) => el.remove());
    if (page === 'blog') {
      const pubCount = blogArticles.filter((a) => a.isPublished !== false).length;
      const totalPages = Math.max(1, Math.ceil(pubCount / 4));
      if (blogPageNum > 1) {
        const prev = document.createElement('link');
        prev.rel = 'prev';
        prev.href = blogPageNum === 2 ? `${origin}/blog` : `${origin}/blog?page=${blogPageNum - 1}`;
        document.head.appendChild(prev);
      }
      if (blogPageNum < totalPages) {
        const next = document.createElement('link');
        next.rel = 'next';
        next.href = `${origin}/blog?page=${blogPageNum + 1}`;
        document.head.appendChild(next);
      }
    }

    // Dynamic JSON-LD Structured Data (Strictly public metadata; zero user PII)
    const existingLd = document.getElementById('cottage-client-ldjson');
    if (existingLd) existingLd.remove();
    if (!isPrivate) {
      const ldObjects: unknown[] = [
        {
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: siteName,
          url: origin,
          logo: `${origin}/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png`,
        },
      ];
      if (activeArticle) {
        ldObjects.push({
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: activeArticle.title,
          description: desc,
          image: [absImg],
          datePublished: activeArticle.publishedAt,
          author: { '@type': 'Person', name: activeArticle.authorName },
          publisher: { '@type': 'Organization', name: siteName, url: origin },
          mainEntityOfPage: canonical.href,
        });
      } else if (page === 'download') {
        ldObjects.push({
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: asoMetadata.appName || siteName,
          operatingSystem: 'Android, iOS, Windows, macOS, Linux, Web',
          applicationCategory: 'SocialNetworkingApplication',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        });
      } else if (page === 'home') {
        ldObjects.push({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: siteName,
          url: origin,
        });
      } else {
        ldObjects.push({
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          description: desc,
          url: canonical.href,
        });
      }
      const script = document.createElement('script');
      script.id = 'cottage-client-ldjson';
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(ldObjects);
      document.head.appendChild(script);
    }

    if (settings.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = settings.faviconUrl;
    }
  }, [
    page,
    routeSlug,
    blogPageNum,
    seoConfigs,
    blogArticles,
    localPages,
    asoMetadata.appName,
    asoMetadata.googleSearchConsoleToken,
    settings.seoTitle,
    settings.seoDescription,
    settings.seoOgImage,
    settings.seoIndexingEnabled,
    settings.googleSearchConsoleToken,
    settings.siteName,
    settings.tagline,
    settings.description,
    settings.faviconUrl,
  ]);

  // Apply configured SEO Redirect rules when pathname matches
  useEffect(() => {
    if (seoRedirects.length === 0) return;
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const rule = seoRedirects.find((r) => r.isActive && r.fromPath === currentPath);
    if (rule && rule.toPath) {
      if (/^https?:\/\//i.test(rule.toPath)) {
        window.location.replace(rule.toPath);
      } else {
        const cleanTo = rule.toPath.startsWith('/') ? rule.toPath : `/${rule.toPath}`;
        window.history.replaceState(null, '', cleanTo);
        setPage(PATH_TO_PAGE[cleanTo] || 'home');
      }
    }
  }, [seoRedirects]);

  // Public real-time listeners for platformSettings, pricingPlans, Ads, SEO, Releases
  useEffect(() => {
    const unsubPlatform = onSnapshot(
      doc(db, 'platformSettings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as AppSettings;
          setSettings((prev) => ({ ...DEFAULT_PLATFORM_SETTINGS, ...prev, ...data }));
        }
      },
      () => {}
    );

    const unsubLegacy = onSnapshot(
      doc(db, 'app_settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AppSettings>;
          setSettings((prev) => ({ ...prev, ...data }));
        }
      },
      () => {}
    );

    const unsubPlans = onSnapshot(
      query(collection(db, 'pricingPlans'), where('isActive', '==', true)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PricingPlan)
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
        setPricingPlans(list);
      },
      () => {}
    );

    const unsubAdPlacements = onSnapshot(
      collection(db, 'adPlacements'),
      (snap) => {
        setAdPlacements(
          snap.docs.map((d) => d.data() as AdPlacement).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
        );
      },
      () => {}
    );

    const unsubAdCampaigns = onSnapshot(
      query(collection(db, 'adCampaigns'), where('status', '==', 'active')),
      (snap) => {
        setAdCampaigns(snap.docs.map((d) => d.data() as AdCampaign));
      },
      () => {}
    );

    const unsubAdNetwork = onSnapshot(
      doc(db, 'adNetworks', 'global'),
      (snap) => {
        if (snap.exists()) setAdNetworkSettings(snap.data() as AdNetworkSettings);
      },
      () => {}
    );

    const unsubSeoConfigs = onSnapshot(
      collection(db, 'seoConfigs'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SeoRouteConfig);
        if (list.length > 0) setSeoConfigs(list);
      },
      () => {}
    );

    const unsubSeoRedirects = onSnapshot(
      collection(db, 'seoRedirects'),
      (snap) => {
        setSeoRedirects(snap.docs.map((d) => d.data() as SeoRedirectRule));
      },
      () => {}
    );

    const unsubBlogArticles = onSnapshot(
      collection(db, 'blogArticles'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as BlogArticle);
        if (list.length > 0) setBlogArticles(list);
      },
      () => {}
    );

    const unsubLocalPages = onSnapshot(
      collection(db, 'localLandingPages'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as LocalLandingPage);
        if (list.length > 0) setLocalPages(list);
      },
      () => {}
    );

    const unsubReleases = onSnapshot(
      query(collection(db, 'appReleases'), where('isPublished', '==', true)),
      (snap) => {
        setAppReleases(snap.docs.map((d) => d.data() as AppRelease));
      },
      () => {}
    );

    return () => {
      unsubPlatform();
      unsubLegacy();
      unsubPlans();
      unsubAdPlacements();
      unsubAdCampaigns();
      unsubAdNetwork();
      unsubSeoConfigs();
      unsubSeoRedirects();
      unsubBlogArticles();
      unsubLocalPages();
      unsubReleases();
    };
  }, []);

  // Auth listener with email-verification block & Firestore profile/account hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setFirebaseUser(null);
        setAuthReady(true);
        setAccount(null);
        setAdminUserRecord(null);
        setMyProfile(null);
        setUserFiles([]);
        setNeedsOnboarding(false);
        setProfiles([]);
        setMatches([]);
        setMySubscriptions([]);
        setMyPayments([]);
        setMySupportTickets([]);
        setMyNotifications([]);
        setActiveCall(null);
        shownVerifyPopupRef.current = false;
        return;
      }

      // Block unverified sessions completely — do not log in or open app routes
      if (!user.emailVerified) {
        setFirebaseUser(null);
        setAuthReady(true);
        setAccount(null);
        setAdminUserRecord(null);
        setMyProfile(null);
        setUserFiles([]);
        setNeedsOnboarding(false);
        if (!isAuthVerificationInProgress()) {
          setUnverifiedNoticeEmail(user.email || '');
          if (window.location.pathname.replace(/\/+$/, '') !== '/admin') {
            setShowAuthModal(true);
          }
          await signOut(auth).catch(() => {});
        }
        return;
      }

      setUnverifiedNoticeEmail('');
      setFirebaseUser(user);
      setAuthReady(true);
      setNeedsOnboarding(false);
      setShowAuthModal(false);

      const isStaff = isAuthorizedAdminEmail(user.email) && user.emailVerified;
      const fallbackDisplayName =
        user.displayName || (user.email ? user.email.split('@')[0] : 'Member');

      const defaultAccount: PrivateAccount = {
        uid: user.uid,
        email: user.email || '',
        role: isStaff ? 'admin' : 'user',
        adminRoleId: isStaff ? 'super_admin' : undefined,
        paymentStatus: isStaff ? 'paid' : 'unpaid',
        membershipTier: isStaff ? 'vip' : 'free',
        freeMessagesUsed: 0,
        coins: isStaff ? 1000 : 20,
        referredBy: '',
        profileCompleted: true,
        emailVerified: true,
        suspended: false,
        preferredLanguage: 'en',
      };

      const defaultProfile: PublicProfile = {
        uid: user.uid,
        displayName: fallbackDisplayName.slice(0, 80),
        age: 25,
        gender: 'Woman',
        lookingFor: 'Everyone',
        city: '',
        country: 'Global',
        bio: '',
        interests: ['Culture'],
        languages: ['English'],
        intent: 'Serious Relationship',
        photoUrl:
          user.photoURL ||
          '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png',
        photos: user.photoURL ? [user.photoURL] : [],
        verified: false,
        membershipTier: 'free',
        isOnline: true,
        referralCode: user.uid.slice(0, 10),
        isHidden: false,
      };

      setAccount(defaultAccount);

      if (isStaff) {
        setAdminUserRecord({
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || 'Administrator',
          roleId: 'super_admin',
          roleName: 'Super Admin',
          permissions: DEFAULT_ADMIN_ROLES[0].permissions,
          isActive: true,
          requireStepUpAuth: false,
        });
        if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
          setPage('admin');
        }
      } else {
        setAdminUserRecord(null);
        setMyProfile(defaultProfile);
      }

      // Ensure verified user records exist in Cloud Firestore
      try {
        if (isStaff) {
          const adminDocRef = doc(db, 'admins', user.uid);
          const adminSnap = await getDoc(adminDocRef).catch(() => null);
          if (adminSnap && !adminSnap.exists()) {
            await setDoc(adminDocRef, {
              uid: user.uid,
              email: user.email || '',
              createdAt: serverTimestamp(),
            }).catch(() => {});
          }
        }

        const accRef = doc(db, 'accounts', user.uid);
        const accSnap = await getDoc(accRef);
        if (!accSnap.exists()) {
          const payload: Record<string, unknown> = {
            uid: user.uid,
            email: user.email || '',
            role: isStaff ? 'admin' : 'user',
            paymentStatus: isStaff ? 'paid' : 'unpaid',
            membershipTier: isStaff ? 'vip' : 'free',
            freeMessagesUsed: 0,
            coins: isStaff ? 1000 : 20,
            referredBy: '',
            profileCompleted: true,
            emailVerified: true,
            suspended: false,
            preferredLanguage: 'en',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (isStaff) {
            payload.adminRoleId = 'super_admin';
          }
          await setDoc(accRef, payload);
          // Record organic registration attribution when a new verified member is created
          void fetch('/api/seo/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              path: window.location.pathname || '/',
              referrer: document.referrer || '',
              utmSource: new URLSearchParams(window.location.search).get('utm_source') || '',
              eventType: 'signup',
            }),
          }).catch(() => {});
        } else {
          const existingAcc = accSnap.data() as PrivateAccount;
          setAccount(existingAcc);
          if (existingAcc.emailVerified !== true) {
            await updateDoc(accRef, {
              emailVerified: true,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }

        if (!isStaff) {
          const profRef = doc(db, 'profiles', user.uid);
          const profSnap = await getDoc(profRef);
          if (!profSnap.exists()) {
            await setDoc(profRef, {
              uid: user.uid,
              displayName: defaultProfile.displayName,
              age: defaultProfile.age,
              gender: defaultProfile.gender,
              lookingFor: defaultProfile.lookingFor,
              city: defaultProfile.city,
              country: defaultProfile.country,
              bio: defaultProfile.bio,
              interests: defaultProfile.interests,
              languages: defaultProfile.languages,
              intent: defaultProfile.intent,
              photoUrl: defaultProfile.photoUrl,
              photos: defaultProfile.photos,
              verified: false,
              membershipTier: 'free',
              isOnline: true,
              referralCode: defaultProfile.referralCode,
              isHidden: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            setMyProfile(profSnap.data() as PublicProfile);
          }
        }
      } catch (err) {
        console.error('Firestore user bootstrap error:', err);
      }
    });

    return () => unsub();
  }, []);

  // Real-time Firestore subscriptions once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const uid = firebaseUser.uid;

    const unsubAcc = onSnapshot(
      doc(db, 'accounts', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PrivateAccount;
          setAccount(data);
          if (data.preferredLanguage) setUiLang(data.preferredLanguage);
        }
      },
      (err) => console.warn('accounts listener:', err.message)
    );

    const unsubAdminUser = onSnapshot(
      doc(db, 'adminUsers', uid),
      (snap) => {
        setAdminUserRecord(snap.exists() ? (snap.data() as AdminUser) : null);
      },
      () => {}
    );

    const unsubMyProf = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          setMyProfile(snap.data() as PublicProfile);
        }
      },
      () => {}
    );

    const unsubProfiles = onSnapshot(
      query(collection(db, 'profiles'), where('isHidden', '==', false)),
      (snap) => {
        setProfiles(snap.docs.map((d) => d.data() as PublicProfile));
      },
      (err) => console.warn('profiles listener:', err.message)
    );

    const unsubGateways = onSnapshot(
      query(collection(db, 'paymentGateways'), where('enabled', '==', true)),
      (snap) => {
        setPaymentGateways(snap.docs.map((d) => d.data() as PaymentGatewayConfig));
      },
      () => {}
    );

    const unsubSubs = onSnapshot(
      query(collection(db, 'subscriptions'), where('uid', '==', uid)),
      (snap) => {
        setMySubscriptions(snap.docs.map((d) => d.data() as SubscriptionRecord));
      },
      () => {}
    );

    const unsubPays = onSnapshot(
      query(collection(db, 'payments'), where('uid', '==', uid)),
      (snap) => {
        setMyPayments(snap.docs.map((d) => d.data() as PaymentRecord));
      },
      () => {}
    );

    const unsubTickets = onSnapshot(
      query(collection(db, 'supportTickets'), where('uid', '==', uid)),
      (snap) => {
        setMySupportTickets(snap.docs.map((d) => d.data() as SupportTicket));
      },
      () => {}
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('targetUid', '==', uid)),
      (snap) => {
        setMyNotifications(snap.docs.map((d) => d.data() as UserNotification));
      },
      () => {}
    );

    const unsubMatches = onSnapshot(
      query(collection(db, 'matches'), where('participants', 'array-contains', uid)),
      (snap) => {
        setMatches(snap.docs.map((d) => ({ id: d.id, ...d.data() } as MatchRecord)));
      },
      (err) => console.warn('matches listener:', err.message)
    );

    const unsubSwipesSent = onSnapshot(
      query(collection(db, 'swipes'), where('fromUid', '==', uid)),
      (snap) => {
        const all = new Set<string>();
        const likes = new Set<string>();
        snap.docs.forEach((d) => {
          const s = d.data() as SwipeAction;
          all.add(s.toUid);
          if (s.action === 'like' || s.action === 'superlike') likes.add(s.toUid);
        });
        setSwipedUids(all);
        setSentLikeUids(likes);
      },
      (err) => console.warn('swipes sent listener:', err.message)
    );

    const unsubSwipesReceived = onSnapshot(
      query(collection(db, 'swipes'), where('toUid', '==', uid)),
      (snap) => {
        const likes = new Set<string>();
        snap.docs.forEach((d) => {
          const s = d.data() as SwipeAction;
          if (s.action === 'like' || s.action === 'superlike') likes.add(s.fromUid);
        });
        setLikedByUids(likes);
      },
      (err) => console.warn('swipes received listener:', err.message)
    );

    const unsubFavs = onSnapshot(
      query(collection(db, 'favorites'), where('ownerId', '==', uid)),
      (snap) => {
        setFavoriteUids(new Set(snap.docs.map((d) => (d.data() as { targetUid: string }).targetUid)));
      },
      (err) => console.warn('favorites listener:', err.message)
    );

    const unsubBlocks = onSnapshot(
      query(collection(db, 'blocks'), where('blockerId', '==', uid)),
      (snap) => {
        setBlockedUids(new Set(snap.docs.map((d) => (d.data() as { blockedUid: string }).blockedUid)));
      },
      (err) => console.warn('blocks listener:', err.message)
    );

    let unsubAdminMsgsFallback: (() => void) | null = null;
    const unsubAdminMsgs = onSnapshot(
      query(
        collection(db, 'admin_messages'),
        or(where('targetUid', '==', 'ALL'), where('targetUid', '==', uid)),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setAdminMessages(snap.docs.map((d) => d.data() as AdminMessage));
      },
      () => {
        const qSimple = query(
          collection(db, 'admin_messages'),
          where('targetUid', '==', 'ALL')
        );
        unsubAdminMsgsFallback = onSnapshot(
          qSimple,
          (s) => {
            setAdminMessages(s.docs.map((d) => d.data() as AdminMessage));
          },
          () => {}
        );
      }
    );

    const unsubCalls = onSnapshot(
      query(
        collection(db, 'calls'),
        or(where('calleeId', '==', uid), where('callerId', '==', uid))
      ),
      (snap) => {
        const calls = snap.docs.map((d) => d.data() as CallSession);
        const live = calls.find((c) => c.status === 'ringing' || c.status === 'active') || null;
        setActiveCall(live);
      },
      (err) => console.warn('calls listener:', err.message)
    );

    const unsubUserFiles = onSnapshot(
      query(collection(db, 'users', uid, 'files'), orderBy('createdAt', 'desc')),
      (snap) => {
        setUserFiles(snap.docs.map((d) => ({ id: d.id, ...d.data() } as UserFileMetadata)));
      },
      (err) => console.warn('user files listener:', err.message)
    );

    return () => {
      unsubAcc();
      unsubAdminUser();
      unsubMyProf();
      unsubProfiles();
      unsubGateways();
      unsubSubs();
      unsubPays();
      unsubTickets();
      unsubNotifs();
      unsubMatches();
      unsubSwipesSent();
      unsubSwipesReceived();
      unsubFavs();
      unsubBlocks();
      unsubAdminMsgs();
      if (unsubAdminMsgsFallback) unsubAdminMsgsFallback();
      unsubCalls();
      unsubUserFiles();
    };
  }, [authReady, firebaseUser?.uid]);

  useEffect(() => {
    if (
      account &&
      account.role !== 'admin' &&
      account.profileCompleted &&
      account.emailVerified !== false &&
      account.paymentStatus !== 'paid' &&
      settings.requirePaymentAfterVerify &&
      !shownVerifyPopupRef.current
    ) {
      shownVerifyPopupRef.current = true;
      setPayModalState({ open: true, reason: 'verified' });
    }
  }, [account, settings.requirePaymentAfterVerify]);

  // Online / Offline presence tracking for non-admin users
  useEffect(() => {
    if (!firebaseUser || !myProfile || account?.role === 'admin') return;
    const profRef = doc(db, 'profiles', firebaseUser.uid);

    void updateDoc(profRef, {
      isOnline: true,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    const onUnload = () => {
      void updateDoc(profRef, {
        isOnline: false,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };

    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [firebaseUser?.uid, Boolean(myProfile), account?.role]);

  const profilesById = useMemo(() => {
    const map: Record<string, PublicProfile> = {};
    profiles.forEach((p) => {
      map[p.uid] = p;
    });
    return map;
  }, [profiles]);

  const isAdminUser =
    Boolean(firebaseUser?.emailVerified) && isAuthorizedAdminEmail(firebaseUser?.email);

  const unreadNotifsCount = myNotifications.filter((n) => !n.read).length;

  const handleMarkNotifRead = async (n: UserNotification) => {
    if (!n.read) {
      await updateDoc(doc(db, 'notifications', n.id), { read: true }).catch(() => {});
    }
    if (n.actionPage) {
      setShowNotifPanel(false);
      handleNavigate(n.actionPage);
    }
  };

  const handleOpenChatWith = async (other: PublicProfile) => {
    if (!firebaseUser) {
      setShowAuthModal(true);
      return;
    }
    const sorted = [firebaseUser.uid, other.uid].sort();
    const matchId = `${sorted[0]}_${sorted[1]}`;
    const existing = matches.find((m) => m.id === matchId);
    if (!existing) {
      const matchRef = doc(db, 'matches', matchId);
      const snap = await getDoc(matchRef);
      if (!snap.exists()) {
        await setDoc(matchRef, {
          userA: sorted[0],
          userB: sorted[1],
          participants: sorted,
          lastMessage: `Connected on ${settings.siteName || 'COTTAGE'}`,
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }
    }
    setActiveMatchId(matchId);
    setPage('messages');
  };

  const handleStartCall = async (other: PublicProfile, callType: 'audio' | 'video') => {
    if (!firebaseUser) return;
    try {
      const callRef = doc(collection(db, 'calls'));
      await setDoc(callRef, {
        callId: callRef.id,
        callerId: firebaseUser.uid,
        callerName: myProfile?.displayName || firebaseUser.displayName || 'Member',
        callerPhoto: myProfile?.photoUrl || '',
        calleeId: other.uid,
        calleeName: other.displayName,
        calleePhoto: other.photoUrl || '',
        callType,
        status: 'ringing',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'calls');
    }
  };

  const handleSignOut = async () => {
    if (firebaseUser && myProfile) {
      await updateDoc(doc(db, 'profiles', firebaseUser.uid), {
        isOnline: false,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    if (isAdminUser) {
      await updateDoc(doc(db, 'admin_session', 'active'), {
        isActive: false,
        lastHeartbeat: serverTimestamp(),
      }).catch(() => {});
    }
    await signOut(auth);
    setPage('home');
  };

  const handleNavigate = (target: AppPage, slug?: string, nextBlogPage = 1) => {
    const protectedPages: AppPage[] = ['discover', 'matches', 'messages', 'community', 'profile'];
    if (protectedPages.includes(target) && !firebaseUser) {
      setShowAuthModal(true);
      setMobileMenuOpen(false);
      return;
    }
    if (target === 'admin' && !isAdminUser) {
      setPage('home');
      setRouteSlug(undefined);
      window.history.pushState(null, '', '/');
      setMobileMenuOpen(false);
      return;
    }
    setPage(target);
    setRouteSlug(slug);
    if (target === 'blog') setBlogPageNum(nextBlogPage);
    setMobileMenuOpen(false);
    const nextUrl =
      target === 'home'
        ? '/'
        : target === 'verify_email'
        ? '/verify-email'
        : target === 'blog_post' && slug
        ? `/blog/${slug}`
        : target === 'local_seo' && slug
        ? `/dating/${slug}`
        : target === 'blog' && nextBlogPage > 1
        ? `/blog?page=${nextBlogPage}`
        : `/${target}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState(null, '', nextUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Private /admin route gateway (never linked in normal user UI; no public signup)
  if (page === 'admin') {
    if (!firebaseUser || !isAdminUser) {
      return (
        <AdminLoginGate
          deniedMessage={
            firebaseUser && !isAdminUser
              ? 'Access denied: your current account does not hold administrator privileges.'
              : undefined
          }
          onSuccess={() => {
            setPage('admin');
            window.history.replaceState(null, '', '/admin');
          }}
          onExitPublic={() => handleNavigate('home')}
        />
      );
    }
    return (
      <AdminDashboard
        adminUid={firebaseUser.uid}
        adminEmail={firebaseUser.email || ''}
        adminUserRecord={adminUserRecord}
        settings={settings}
        onExitAdmin={() => handleNavigate('home')}
      />
    );
  }

  // Maintenance mode gate for non-admins
  if (settings.maintenanceMode && !isAdminUser) {
    return (
      <div className="min-h-screen bg-[#FBF8F5] flex flex-col items-center justify-center p-6 text-center space-y-4">
        <img
          src={
            settings.logoUrl ||
            '/assets/aistudio/Cottage_Dating_logo-removebg-preview_d931e52e.png'
          }
          alt={settings.siteName || 'COTTAGE'}
          className="h-16 object-contain"
        />
        <h1 className="text-2xl font-bold text-[#2A1C19]">
          {settings.siteName || 'COTTAGE'} Scheduled Maintenance
        </h1>
        <p className="text-sm text-stone-600 max-w-md">
          {settings.maintenanceMessage ||
            'We are performing brief platform updates. Please check back shortly.'}
        </p>
        <AuthModal
          isOpen={showAuthModal}
          pendingUser={firebaseUser}
          needsOnboarding={needsOnboarding}
          settings={settings}
          onClose={() => setShowAuthModal(false)}
          onCompleted={() => setNeedsOnboarding(false)}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF8F5]">
      {/* Top Responsive Ad Banner (only renders when an active campaign or approved AdSense exists) */}
      <AdSlot
        slotKey="top_header_banner"
        placements={adPlacements}
        campaigns={adCampaigns}
        adNetworkSettings={adNetworkSettings}
        className="max-w-7xl mx-auto w-full px-4 pt-2"
      />
      <AdSlot
        slotKey="mobile_top_banner"
        placements={adPlacements}
        campaigns={adCampaigns}
        adNetworkSettings={adNetworkSettings}
        className="max-w-7xl mx-auto w-full px-3 pt-2"
      />

      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark + Mobile Hamburger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 rounded-xl text-stone-700 hover:bg-stone-100 touch-target cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-[#2A1C19] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <img
                src={
                  settings.appIconUrl ||
                  '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                }
                alt={settings.siteName || 'COTTAGE'}
                className="w-8 h-8 rounded-lg object-contain"
              />
              <span>{settings.siteName || 'COTTAGE'}</span>
            </button>
          </div>

          {/* Zone 2: Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium text-stone-600">
            {[
              { id: 'home', label: t(uiLang, 'home') },
              { id: 'discover', label: t(uiLang, 'discover') },
              { id: 'matches', label: t(uiLang, 'matches') },
              { id: 'messages', label: t(uiLang, 'messages') },
              { id: 'community', label: t(uiLang, 'community') },
              { id: 'membership', label: t(uiLang, 'membership') },
              { id: 'download', label: t(uiLang, 'downloadApp') },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id as AppPage)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
                  page === item.id
                    ? 'text-[#2A1C19] font-semibold border-b-2 border-[#E86F52]'
                    : 'hover:text-[#2A1C19]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Primary Action & Utility Controls (NO Admin link ever shown to users) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 relative">
            <div className="hidden sm:block">
              <PWAInstallButton
                compact
                onOpenDownloadCenter={() => handleNavigate('download')}
              />
            </div>
            <select
              value={uiLang}
              onChange={(e) => setUiLang(e.target.value as UILanguage)}
              aria-label="Interface language"
              className="hidden sm:block text-xs font-semibold text-stone-700 bg-stone-100 rounded-lg px-2 py-1.5 focus:outline-none"
            >
              {UI_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.code.toUpperCase()}
                </option>
              ))}
            </select>

            {firebaseUser ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowSearchModal(true)}
                  aria-label="Search members"
                  className="p-2 rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer touch-target"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(true)}
                  aria-label="Invite friends"
                  className="hidden sm:inline-flex p-2 rounded-lg text-stone-600 hover:bg-stone-100 cursor-pointer touch-target"
                >
                  <Share2 className="w-4 h-4" />
                </button>
                {myNotifications.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowNotifPanel((s) => !s)}
                    aria-label="Notifications"
                    className="p-2 rounded-lg text-stone-600 hover:bg-stone-100 relative cursor-pointer touch-target"
                  >
                    <Bell className="w-4 h-4" />
                    {unreadNotifsCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 text-[10px] font-extrabold text-white bg-[#E86F52] rounded-full w-4 h-4 flex items-center justify-center tabular-nums">
                        {unreadNotifsCount}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl bg-stone-100 text-[#2A1C19] text-xs font-semibold hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer touch-target"
                >
                  <UserIcon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t(uiLang, 'profile')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-stone-500 hover:text-[#B43E46] hover:bg-rose-50 cursor-pointer touch-target"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] transition-colors whitespace-nowrap shrink-0 cursor-pointer touch-target"
              >
                {t(uiLang, 'signIn')}
              </button>
            )}

            {/* Notifications Popover */}
            {showNotifPanel && myNotifications.length > 0 && (
              <div className="absolute right-0 top-12 w-80 bg-white border border-stone-200 rounded-2xl shadow-xl p-3 space-y-2 z-50">
                <div className="text-xs font-bold text-[#2A1C19] px-1">Notifications</div>
                <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
                  {myNotifications.slice(0, 8).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => void handleMarkNotifRead(n)}
                      className={`w-full text-left p-2 rounded-lg hover:bg-stone-50 space-y-0.5 cursor-pointer ${
                        !n.read ? 'bg-[#B43E46]/5' : ''
                      }`}
                    >
                      <div className="text-xs font-bold text-[#2A1C19]">{n.title}</div>
                      <div className="text-[11px] text-stone-600">{n.body}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mobile Hamburger Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-3 shadow-lg">
            <div className="grid grid-cols-2 gap-2">
              {(['home', 'discover', 'matches', 'messages', 'community', 'membership'] as AppPage[]).map(
                (id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleNavigate(id)}
                    className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold touch-target cursor-pointer ${
                      page === id ? 'bg-[#B43E46] text-white' : 'bg-stone-50 text-stone-700'
                    }`}
                  >
                    {t(uiLang, id)}
                  </button>
                )
              )}
              <button
                type="button"
                onClick={() => handleNavigate('download')}
                className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold inline-flex items-center gap-1.5 touch-target cursor-pointer ${
                  page === 'download' ? 'bg-[#B43E46] text-white' : 'bg-stone-50 text-stone-700'
                }`}
              >
                <Download className="w-3.5 h-3.5" />
                {t(uiLang, 'downloadApp')}
              </button>
              <button
                type="button"
                onClick={() => handleNavigate('advertise')}
                className={`px-3 py-2.5 rounded-xl text-left text-xs font-semibold inline-flex items-center gap-1.5 touch-target cursor-pointer ${
                  page === 'advertise' ? 'bg-[#B43E46] text-white' : 'bg-stone-50 text-stone-700'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5" />
                {t(uiLang, 'advertise')}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-stone-100">
              <select
                value={uiLang}
                onChange={(e) => setUiLang(e.target.value as UILanguage)}
                aria-label="Mobile interface language"
                className="text-xs font-semibold text-stone-700 bg-stone-100 rounded-lg px-2.5 py-2"
              >
                {UI_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label} ({l.code.toUpperCase()})
                  </option>
                ))}
              </select>
              <PWAInstallButton
                compact
                onOpenDownloadCenter={() => handleNavigate('download')}
              />
            </div>
          </div>
        )}
      </header>

      {/* Email Verification Reminder Banner */}
      {firebaseUser && !firebaseUser.emailVerified && account && !account.emailVerified && !isAdminUser && (
        <EmailVerifyBanner
          userEmail={firebaseUser.email || account.email}
          displayName={myProfile?.displayName || firebaseUser.displayName || ''}
        />
      )}

      {/* Non-Dismissible Persistent Payment Bar */}
      <PersistentPaymentBar
        account={account}
        settings={settings}
        onOpenPayModal={() => setPayModalState({ open: true, reason: 'verified' })}
      />

      {/* Suspended Account Notice */}
      {account?.suspended && (
        <div className="bg-[#B43E46] text-white text-center py-2.5 px-4 text-xs font-semibold">
          Your account is currently suspended by {settings.siteName || 'COTTAGE'} Administration. Please contact support.
        </div>
      )}

      {/* Main Route Viewport */}
      <main className="flex-1">
        {page === 'home' && (
          <LandingPage
            lang={uiLang}
            isSignedIn={Boolean(firebaseUser)}
            onPrimaryAction={() =>
              firebaseUser ? handleNavigate('discover') : setShowAuthModal(true)
            }
            onNavigate={handleNavigate}
            onOpenInvite={() => setShowInviteModal(true)}
            adPlacements={adPlacements}
            adCampaigns={adCampaigns}
            adNetworkSettings={adNetworkSettings}
          />
        )}

        {(page === 'discover' ||
          page === 'matches' ||
          page === 'messages' ||
          page === 'community' ||
          page === 'profile') &&
          authReady &&
          !firebaseUser && (
            <div className="max-w-md mx-auto my-16 px-6 py-8 bg-white rounded-3xl border border-stone-200 text-center space-y-4 shadow-sm">
              <h2 className="text-xl font-bold text-[#2A1C19]">Sign in to continue</h2>
              <p className="text-sm text-stone-600">
                Please sign in with your verified COTTAGE account to view this page.
              </p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="px-5 py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('home')}
                  className="px-4 py-2.5 rounded-xl border border-stone-300 text-sm font-semibold text-[#2A1C19] hover:bg-stone-50 cursor-pointer"
                >
                  Back Home
                </button>
              </div>
            </div>
          )}

        {page === 'discover' && firebaseUser && (
          <DiscoverPage
            currentUserUid={firebaseUser.uid}
            myProfile={myProfile}
            profiles={profiles}
            swipedUids={swipedUids}
            favoriteUids={favoriteUids}
            blockedUids={blockedUids}
            onOpenChatWith={handleOpenChatWith}
          />
        )}

        {page === 'matches' && firebaseUser && (
          <MatchesAndNetworkPage
            currentUserUid={firebaseUser.uid}
            matches={matches}
            profilesById={profilesById}
            likedByUids={likedByUids}
            sentLikeUids={sentLikeUids}
            favoriteUids={favoriteUids}
            onOpenChat={(m) => {
              setActiveMatchId(m.id);
              setPage('messages');
            }}
            onStartCall={handleStartCall}
            onConnectProfile={handleOpenChatWith}
          />
        )}

        {page === 'messages' && firebaseUser && account && (
          <MessagesPage
            currentUserUid={firebaseUser.uid}
            account={account}
            settings={settings}
            matches={matches}
            profilesById={profilesById}
            adminMessages={adminMessages}
            activeMatchId={activeMatchId}
            onSelectMatch={setActiveMatchId}
            onStartCall={handleStartCall}
            onTriggerPaymentGate={(reason) => setPayModalState({ open: true, reason })}
          />
        )}

        {page === 'community' && firebaseUser && (
          <CommunityPage currentUserUid={firebaseUser.uid} myProfile={myProfile} />
        )}

        {page === 'membership' && (
          <MembershipPage
            account={account}
            displayName={myProfile?.displayName || firebaseUser?.displayName || ''}
            settings={settings}
            plans={pricingPlans}
            gateways={paymentGateways}
            onRequireSignIn={() => setShowAuthModal(true)}
            onContinueFree={() => handleNavigate('discover')}
          />
        )}

        {page === 'profile' && account && (
          <ProfileAndSettingsPage
            account={account}
            profile={myProfile}
            blockedUids={blockedUids}
            profilesById={profilesById}
            subscriptions={mySubscriptions}
            payments={myPayments}
            supportTickets={mySupportTickets}
            userFiles={userFiles}
            uiLang={uiLang}
            onChangeUiLang={setUiLang}
            onOpenInvite={() => setShowInviteModal(true)}
            onOpenMembership={() => setPage('membership')}
          />
        )}

        {(page === 'about' ||
          page === 'safety' ||
          page === 'blog' ||
          page === 'blog_post' ||
          page === 'local_seo' ||
          page === 'contact' ||
          page === 'features' ||
          page === 'privacy' ||
          page === 'terms') && (
          <BlogAndPublicPages
            page={page}
            settings={settings}
            blogArticles={blogArticles}
            localPages={localPages}
            activeSlug={routeSlug}
            blogPage={blogPageNum}
            onBlogPageChange={(nextP) => handleNavigate('blog', undefined, nextP)}
            onNavigate={handleNavigate}
            onPrimaryAction={() =>
              firebaseUser ? handleNavigate('discover') : setShowAuthModal(true)
            }
          />
        )}

        {page === 'download' && (
          <DownloadCenterPage
            releases={appReleases}
            settings={settings}
            onBackHome={() => handleNavigate('home')}
          />
        )}

        {page === 'advertise' && (
          <AdvertiserPortalPage
            account={account}
            placements={adPlacements}
            settings={settings}
            onRequireAuth={() => setShowAuthModal(true)}
          />
        )}

        {page === 'verify_email' && (
          <VerifyEmailConfirmPage onGoHome={() => handleNavigate('home')} />
        )}

        {/* Contextual Footer & Mobile Bottom Ad Placements */}
        <AdSlot
          slotKey="bottom_footer"
          placements={adPlacements}
          campaigns={adCampaigns}
          adNetworkSettings={adNetworkSettings}
          className="max-w-7xl mx-auto w-full px-4 py-4"
        />
        <AdSlot
          slotKey="mobile_bottom_banner"
          placements={adPlacements}
          campaigns={adCampaigns}
          adNetworkSettings={adNetworkSettings}
          className="max-w-7xl mx-auto w-full px-3 pb-3"
        />
      </main>

      {/* Footer */}
      <Footer
        onNavigate={handleNavigate}
        onOpenInvite={() => setShowInviteModal(true)}
        uid={firebaseUser?.uid}
      />

      {/* Non-intrusive Frequency-Capped Pop-up & Floating Corner Ad Slots */}
      <AdSlot
        slotKey="popup_overlay"
        placements={adPlacements}
        campaigns={adCampaigns}
        adNetworkSettings={adNetworkSettings}
      />
      <AdSlot
        slotKey="floating_corner"
        placements={adPlacements}
        campaigns={adCampaigns}
        adNetworkSettings={adNetworkSettings}
      />

      {/* Offline Connection Indicator */}
      <OfflineIndicator />

      {/* Modals & Call Overlay */}
      <AuthModal
        isOpen={showAuthModal}
        pendingUser={firebaseUser}
        needsOnboarding={needsOnboarding}
        unverifiedEmail={unverifiedNoticeEmail}
        settings={settings}
        onClose={() => {
          setShowAuthModal(false);
          setUnverifiedNoticeEmail('');
        }}
        onCompleted={() => {
          setNeedsOnboarding(false);
          setUnverifiedNoticeEmail('');
          setShowAuthModal(false);
          if (page === 'home') {
            setPage('discover');
          }
        }}
      />

      <GlobalSearchModal
        isOpen={showSearchModal}
        onClose={() => setShowSearchModal(false)}
        profiles={profiles}
        currentUserUid={firebaseUser?.uid}
        onSelectMember={handleOpenChatWith}
      />

      <ShareInviteModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        uid={firebaseUser?.uid}
        customMessage={settings.inviteMessage}
      />

      <PaymentGateModal
        isOpen={payModalState.open}
        reason={payModalState.reason}
        account={account}
        displayName={myProfile?.displayName || firebaseUser?.displayName || ''}
        settings={settings}
        plans={pricingPlans}
        gateways={paymentGateways}
        onClose={() => setPayModalState((s) => ({ ...s, open: false }))}
      />

      {firebaseUser && (
        <CallCenter
          currentUserUid={firebaseUser.uid}
          activeCall={activeCall}
          onEndCallLocal={() => setActiveCall(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
