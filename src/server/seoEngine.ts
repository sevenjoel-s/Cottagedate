import fs from 'fs';
import path from 'path';
import type {
  AsoMetadata,
  BlogArticle,
  LocalLandingPage,
  SeoAnalyticsSummary,
  SeoAuditIssue,
  SeoAuditReport,
  SeoRedirectRule,
  SeoRouteConfig,
} from '../types';
import {
  DEFAULT_ASO_METADATA_DATA,
  DEFAULT_GSC_TOKEN,
  STARTER_BLOG_ARTICLES_DATA,
  STARTER_LOCAL_PAGES_DATA,
  STARTER_SEO_ROUTES_DATA,
} from '../shared/seoStarterData';

export interface PersistentSeoStore {
  indexingEnabled: boolean;
  siteName: string;
  organizationUrl: string;
  googleSearchConsoleToken: string;
  searchConsoleProperty: string;
  ga4MeasurementId: string;
  gtmContainerId: string;
  robotsCustomRules: string;
  routes: SeoRouteConfig[];
  redirects: SeoRedirectRule[];
  blogArticles: BlogArticle[];
  localPages: LocalLandingPage[];
  aso: AsoMetadata;
  lastAudit?: SeoAuditReport;
  updatedAt: string;
}

export interface PersistentSeoAnalytics {
  totalPageviews: number;
  organicVisits: number;
  organicSignups: number;
  totalSignups: number;
  sources: Record<string, number>;
  landingPages: Record<string, { visits: number; organicVisits: number }>;
  daily: Record<string, { visits: number; organic: number; signups: number }>;
}

const PRIVATE_PATHS = new Set([
  '/admin',
  '/messages',
  '/profile',
  '/settings',
  '/discover',
  '/matches',
  '/verify-email',
  '/community',
]);

export function normalizePath(rawPath: string): string {
  const withoutQuery = rawPath.split('?')[0].split('#')[0];
  const clean = withoutQuery.replace(/\/+$/, '') || '/';
  return clean;
}

export function isPrivateRoutePath(rawPath: string): boolean {
  const clean = normalizePath(rawPath);
  if (clean.startsWith('/api/')) return true;
  if (PRIVATE_PATHS.has(clean)) return true;
  return Array.from(PRIVATE_PATHS).some((p) => clean.startsWith(`${p}/`));
}

export function escapeHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeJsonLdStringify(obj: unknown): string {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
}

export function sanitizeGa4Id(val?: string): string {
  const clean = String(val || '').trim();
  return /^G-[A-Z0-9]{4,20}$/.test(clean) ? clean : '';
}

export function sanitizeGtmId(val?: string): string {
  const clean = String(val || '').trim();
  return /^GTM-[A-Z0-9]{4,20}$/.test(clean) ? clean : '';
}

export function sanitizeGscToken(val?: string): string {
  const clean = String(val || '').trim();
  return /^[-_a-zA-Z0-9]{10,120}$/.test(clean) ? clean : '';
}

export class SeoEngineService {
  private readonly storePath: string;
  private readonly analyticsPath: string;
  private readonly contactsPath: string;

  constructor(dataDir: string) {
    this.storePath = path.resolve(dataDir, 'seo-store.json');
    this.analyticsPath = path.resolve(dataDir, 'seo-analytics.json');
    this.contactsPath = path.resolve(dataDir, 'contact-inquiries.json');
  }

  getDefaultStore(): PersistentSeoStore {
    return {
      indexingEnabled: true,
      siteName: 'COTTAGE',
      organizationUrl: '',
      googleSearchConsoleToken: DEFAULT_GSC_TOKEN,
      searchConsoleProperty: '',
      ga4MeasurementId: '',
      gtmContainerId: '',
      robotsCustomRules: '',
      routes: STARTER_SEO_ROUTES_DATA as SeoRouteConfig[],
      redirects: [],
      blogArticles: STARTER_BLOG_ARTICLES_DATA as BlogArticle[],
      localPages: STARTER_LOCAL_PAGES_DATA as LocalLandingPage[],
      aso: DEFAULT_ASO_METADATA_DATA,
      updatedAt: new Date().toISOString(),
    };
  }

  readStore(): PersistentSeoStore {
    const fallback = this.getDefaultStore();
    try {
      if (!fs.existsSync(this.storePath)) {
        this.writeStore(fallback);
        return fallback;
      }
      const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf-8')) as Partial<PersistentSeoStore>;
      return {
        ...fallback,
        ...parsed,
        routes: Array.isArray(parsed.routes) && parsed.routes.length > 0 ? parsed.routes : fallback.routes,
        redirects: Array.isArray(parsed.redirects) ? parsed.redirects : [],
        blogArticles:
          Array.isArray(parsed.blogArticles) && parsed.blogArticles.length > 0
            ? parsed.blogArticles
            : fallback.blogArticles,
        localPages:
          Array.isArray(parsed.localPages) && parsed.localPages.length > 0
            ? parsed.localPages
            : fallback.localPages,
        aso: parsed.aso ? { ...fallback.aso, ...parsed.aso } : fallback.aso,
      };
    } catch {
      return fallback;
    }
  }

  writeStore(store: PersistentSeoStore): void {
    try {
      fs.writeFileSync(
        this.storePath,
        JSON.stringify({ ...store, updatedAt: new Date().toISOString() }, null, 2),
        'utf-8'
      );
    } catch {
      // ignore fs error
    }
  }

  mergeStoreUpdate(partial: Partial<PersistentSeoStore>): PersistentSeoStore {
    const current = this.readStore();
    const next: PersistentSeoStore = {
      ...current,
      indexingEnabled:
        typeof partial.indexingEnabled === 'boolean' ? partial.indexingEnabled : current.indexingEnabled,
      siteName: typeof partial.siteName === 'string' && partial.siteName.trim() ? partial.siteName.trim().slice(0, 80) : current.siteName,
      organizationUrl:
        typeof partial.organizationUrl === 'string' ? partial.organizationUrl.trim().slice(0, 200) : current.organizationUrl,
      googleSearchConsoleToken:
        typeof partial.googleSearchConsoleToken === 'string'
          ? partial.googleSearchConsoleToken.trim().slice(0, 120)
          : current.googleSearchConsoleToken,
      searchConsoleProperty:
        typeof partial.searchConsoleProperty === 'string'
          ? partial.searchConsoleProperty.trim().slice(0, 200)
          : current.searchConsoleProperty,
      ga4MeasurementId:
        typeof partial.ga4MeasurementId === 'string' ? partial.ga4MeasurementId.trim().slice(0, 40) : current.ga4MeasurementId,
      gtmContainerId:
        typeof partial.gtmContainerId === 'string' ? partial.gtmContainerId.trim().slice(0, 40) : current.gtmContainerId,
      robotsCustomRules:
        typeof partial.robotsCustomRules === 'string' ? partial.robotsCustomRules.slice(0, 2000) : current.robotsCustomRules,
      routes: Array.isArray(partial.routes) && partial.routes.length > 0 ? partial.routes : current.routes,
      redirects: Array.isArray(partial.redirects) ? partial.redirects : current.redirects,
      blogArticles: Array.isArray(partial.blogArticles) ? partial.blogArticles : current.blogArticles,
      localPages: Array.isArray(partial.localPages) ? partial.localPages : current.localPages,
      aso: partial.aso ? { ...current.aso, ...partial.aso } : current.aso,
      lastAudit: partial.lastAudit || current.lastAudit,
      updatedAt: new Date().toISOString(),
    };
    this.writeStore(next);
    return next;
  }

  readAnalytics(): PersistentSeoAnalytics {
    try {
      if (fs.existsSync(this.analyticsPath)) {
        return JSON.parse(fs.readFileSync(this.analyticsPath, 'utf-8')) as PersistentSeoAnalytics;
      }
    } catch {
      // ignore
    }
    return {
      totalPageviews: 0,
      organicVisits: 0,
      organicSignups: 0,
      totalSignups: 0,
      sources: {},
      landingPages: {},
      daily: {},
    };
  }

  recordAnalyticsEvent(params: {
    path: string;
    referrer?: string;
    utmSource?: string;
    eventType: 'pageview' | 'signup';
  }): void {
    const cleanPath = normalizePath(params.path || '/');
    if (isPrivateRoutePath(cleanPath)) return;

    const data = this.readAnalytics();
    const today = new Date().toISOString().slice(0, 10);
    if (!data.daily[today]) {
      data.daily[today] = { visits: 0, organic: 0, signups: 0 };
    }

    const refLower = String(params.referrer || '').toLowerCase();
    const utmLower = String(params.utmSource || '').toLowerCase();
    let sourceLabel = 'direct';
    let isOrganic = false;

    if (refLower.includes('google.')) {
      sourceLabel = 'Google Search';
      isOrganic = true;
    } else if (refLower.includes('bing.')) {
      sourceLabel = 'Bing Search';
      isOrganic = true;
    } else if (refLower.includes('duckduckgo.')) {
      sourceLabel = 'DuckDuckGo';
      isOrganic = true;
    } else if (refLower.includes('yahoo.')) {
      sourceLabel = 'Yahoo Search';
      isOrganic = true;
    } else if (refLower.includes('t.co') || refLower.includes('twitter.') || refLower.includes('x.com')) {
      sourceLabel = 'X / Twitter';
    } else if (refLower.includes('facebook.') || refLower.includes('instagram.')) {
      sourceLabel = 'Social (Meta)';
    } else if (utmLower) {
      sourceLabel = utmLower.slice(0, 40);
      if (utmLower.includes('organic') || utmLower.includes('seo')) isOrganic = true;
    }

    if (params.eventType === 'pageview') {
      data.totalPageviews += 1;
      data.daily[today].visits += 1;
      if (isOrganic) {
        data.organicVisits += 1;
        data.daily[today].organic += 1;
      }
      data.sources[sourceLabel] = (data.sources[sourceLabel] || 0) + 1;
      if (!data.landingPages[cleanPath]) {
        data.landingPages[cleanPath] = { visits: 0, organicVisits: 0 };
      }
      data.landingPages[cleanPath].visits += 1;
      if (isOrganic) {
        data.landingPages[cleanPath].organicVisits += 1;
      }
    } else if (params.eventType === 'signup') {
      data.totalSignups += 1;
      if (isOrganic) data.organicSignups += 1;
      data.daily[today].signups += 1;
    }

    try {
      fs.writeFileSync(this.analyticsPath, JSON.stringify(data, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  getAnalyticsSummary(): SeoAnalyticsSummary {
    const store = this.readStore();
    const raw = this.readAnalytics();

    const topSources = Object.entries(raw.sources)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([source, visits]) => ({ source, visits }));

    const topLandingPages = Object.entries(raw.landingPages)
      .sort((a, b) => b[1].visits - a[1].visits)
      .slice(0, 10)
      .map(([landingPath, counts]) => ({
        path: landingPath,
        visits: counts.visits,
        organicVisits: counts.organicVisits,
      }));

    const dailyTrend: Array<{ date: string; visits: number; organic: number; signups: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      const dayEntry = raw.daily[d] || { visits: 0, organic: 0, signups: 0 };
      dailyTrend.push({ date: d, ...dayEntry });
    }

    const conversionRatePct =
      raw.totalPageviews > 0
        ? Math.round(((raw.totalSignups / raw.totalPageviews) * 100 + Number.EPSILON) * 100) / 100
        : 0;

    return {
      totalPageviews: raw.totalPageviews,
      organicVisits: raw.organicVisits,
      organicSignups: raw.organicSignups,
      totalSignups: raw.totalSignups,
      conversionRatePct,
      searchConsoleConfigured: Boolean(
        sanitizeGscToken(store.googleSearchConsoleToken || store.aso.googleSearchConsoleToken)
      ),
      ga4Configured: Boolean(sanitizeGa4Id(store.ga4MeasurementId || store.aso.ga4MeasurementId)),
      gtmConfigured: Boolean(sanitizeGtmId(store.gtmContainerId || store.aso.gtmContainerId)),
      topSources,
      topLandingPages,
      dailyTrend,
    };
  }

  saveContactInquiry(entry: {
    name: string;
    email: string;
    topic: string;
    message: string;
  }): { id: string; createdAt: string } {
    let list: Array<Record<string, unknown>> = [];
    try {
      if (fs.existsSync(this.contactsPath)) {
        list = JSON.parse(fs.readFileSync(this.contactsPath, 'utf-8')) as Array<Record<string, unknown>>;
      }
    } catch {
      list = [];
    }
    const item = {
      id: `inq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: entry.name.slice(0, 100),
      email: entry.email.slice(0, 150),
      topic: entry.topic.slice(0, 80),
      message: entry.message.slice(0, 2000),
      createdAt: new Date().toISOString(),
    };
    list.unshift(item);
    if (list.length > 500) list = list.slice(0, 500);
    try {
      fs.writeFileSync(this.contactsPath, JSON.stringify(list, null, 2), 'utf-8');
    } catch {
      // ignore
    }
    return { id: item.id, createdAt: item.createdAt };
  }

  readContactInquiries(): Array<Record<string, unknown>> {
    try {
      if (fs.existsSync(this.contactsPath)) {
        return JSON.parse(fs.readFileSync(this.contactsPath, 'utf-8')) as Array<Record<string, unknown>>;
      }
    } catch {
      // ignore
    }
    return [];
  }

  generateRobotsTxt(origin: string): string {
    const store = this.readStore();
    if (!store.indexingEnabled) {
      return 'User-agent: *\nDisallow: /\n';
    }
    const baseLines = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /messages',
      'Disallow: /profile',
      'Disallow: /settings',
      'Disallow: /discover',
      'Disallow: /matches',
      'Disallow: /verify-email',
      'Disallow: /community',
      'Disallow: /api/',
    ];
    const customLines = (store.robotsCustomRules || '')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.toLowerCase().startsWith('sitemap:'));

    return [...baseLines, ...customLines, `Sitemap: ${origin}/sitemap.xml`].join('\n') + '\n';
  }

  generateSitemapXml(origin: string): string {
    const store = this.readStore();
    const today = new Date().toISOString().slice(0, 10);

    const urls: Array<{ loc: string; lastmod: string; changefreq: string; priority: string }> = [];
    const seen = new Set<string>();

    const addUrl = (routePath: string, lastmod: string, changefreq: string, priority: string) => {
      const clean = normalizePath(routePath);
      if (isPrivateRoutePath(clean) || seen.has(clean)) return;
      seen.add(clean);
      urls.push({ loc: `${origin}${clean === '/' ? '/' : clean}`, lastmod, changefreq, priority });
    };

    for (const r of store.routes) {
      if (r.robotsDirective === 'noindex, nofollow') continue;
      const priority = r.routePath === '/' ? '1.0' : r.routePath === '/features' || r.routePath === '/membership' ? '0.9' : '0.8';
      const freq = r.routePath === '/' || r.routePath === '/blog' ? 'daily' : 'weekly';
      addUrl(r.routePath, r.lastModified || today, freq, priority);
    }

    // Ensure core public pages exist in sitemap even if deleted from route table
    ['/', '/features', '/membership', '/blog', '/download', '/about', '/contact', '/safety', '/privacy', '/terms', '/advertise'].forEach((p) => {
      addUrl(p, today, p === '/' || p === '/blog' ? 'daily' : 'weekly', p === '/' ? '1.0' : '0.7');
    });

    for (const article of store.blogArticles) {
      if (!article.isPublished || article.robotsDirective === 'noindex, nofollow') continue;
      addUrl(`/blog/${article.slug}`, article.publishedAt || today, 'monthly', '0.8');
    }

    for (const lp of store.localPages) {
      if (!lp.isPublished || lp.robotsDirective === 'noindex, nofollow') continue;
      addUrl(`/dating/${lp.slug}`, today, 'weekly', '0.85');
    }

    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeHtml(u.loc)}</loc>\n    <lastmod>${escapeHtml(u.lastmod)}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n')}\n</urlset>\n`;
  }

  resolveRouteSeoMeta(
    rawUrl: string,
    origin: string
  ): {
    statusCode: number;
    cleanPath: string;
    isPrivate: boolean;
    title: string;
    description: string;
    keywords: string[];
    robots: string;
    canonicalUrl: string;
    ogTitle: string;
    ogDescription: string;
    ogImage: string;
    ogType: 'website' | 'article';
    twitterCard: 'summary' | 'summary_large_image';
    prevUrl?: string;
    nextUrl?: string;
    h1Heading: string;
    ssrHtmlSnapshot: string;
    jsonLdScripts: unknown[];
  } {
    const store = this.readStore();
    const urlObj = new URL(rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`);
    const cleanPath = normalizePath(urlObj.pathname);
    const isPrivate = isPrivateRoutePath(cleanPath);
    const siteName = store.siteName || 'COTTAGE';
    const defaultOgImg = `${origin}/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png`;

    const absImg = (imgPath?: string) => {
      if (!imgPath) return defaultOgImg;
      if (/^https?:\/\//i.test(imgPath)) return imgPath;
      return `${origin}${imgPath.startsWith('/') ? imgPath : `/${imgPath}`}`;
    };

    const orgSchema = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: siteName,
      url: store.organizationUrl || origin,
      logo: `${origin}/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png`,
      description:
        'International dating and social networking platform with real-time translated chat, live voice and video calling, and verified global members.',
    };

    const websiteSchema = {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: siteName,
      url: origin,
      potentialAction: {
        '@type': 'SearchAction',
        target: `${origin}/blog?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    };

    if (isPrivate) {
      return {
        statusCode: 200,
        cleanPath,
        isPrivate: true,
        title: `${siteName} — Private Area`,
        description: 'Private authenticated section of COTTAGE.',
        keywords: [],
        robots: 'noindex, nofollow',
        canonicalUrl: `${origin}${cleanPath}`,
        ogTitle: `${siteName} — Private`,
        ogDescription: 'Sign in with a verified account to access private features.',
        ogImage: defaultOgImg,
        ogType: 'website',
        twitterCard: 'summary',
        h1Heading: `${siteName} Member Area`,
        ssrHtmlSnapshot: '',
        jsonLdScripts: [],
      };
    }

    // Blog Article slug match: /blog/:slug
    if (cleanPath.startsWith('/blog/')) {
      const slug = cleanPath.slice('/blog/'.length);
      const article = store.blogArticles.find((a) => a.slug === slug && a.isPublished);
      if (!article) {
        return {
          statusCode: 404,
          cleanPath,
          isPrivate: false,
          title: `Article Not Found — ${siteName}`,
          description: 'The requested article could not be found.',
          keywords: [],
          robots: 'noindex, nofollow',
          canonicalUrl: `${origin}/blog`,
          ogTitle: `Article Not Found — ${siteName}`,
          ogDescription: 'Explore dating guides and advice on COTTAGE.',
          ogImage: defaultOgImg,
          ogType: 'website',
          twitterCard: 'summary',
          h1Heading: 'Article Not Found',
          ssrHtmlSnapshot: `<h1>Article Not Found</h1><p>Return to <a href="/blog">COTTAGE Dating Journal</a>.</p>`,
          jsonLdScripts: [orgSchema],
        };
      }

      const canonical = article.canonicalUrl
        ? /^https?:\/\//i.test(article.canonicalUrl)
          ? article.canonicalUrl
          : `${origin}${article.canonicalUrl.startsWith('/') ? article.canonicalUrl : `/${article.canonicalUrl}`}`
        : `${origin}/blog/${article.slug}`;
      const robots = store.indexingEnabled ? article.robotsDirective || 'index, follow' : 'noindex, nofollow';

      return {
        statusCode: 200,
        cleanPath,
        isPrivate: false,
        title: article.metaTitle || `${article.title} — ${siteName}`,
        description: article.metaDescription || article.excerpt,
        keywords: [article.focusKeyword, ...(article.secondaryKeywords || []), ...(article.tags || [])].filter(Boolean),
        robots,
        canonicalUrl: canonical,
        ogTitle: article.ogTitle || article.title,
        ogDescription: article.ogDescription || article.metaDescription || article.excerpt,
        ogImage: absImg(article.featuredImage),
        ogType: 'article',
        twitterCard: 'summary_large_image',
        h1Heading: article.h1Heading || article.title,
        ssrHtmlSnapshot: `<article><h1>${escapeHtml(article.h1Heading || article.title)}</h1><p>${escapeHtml(article.authorName)} · ${escapeHtml(article.publishedAt)}</p><p>${escapeHtml(article.excerpt)}</p><img src="${escapeHtml(article.featuredImage)}" alt="${escapeHtml(article.featuredImageAlt || article.title)}" /><div>${escapeHtml(article.content)}</div></article>`,
        jsonLdScripts: [
          orgSchema,
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: article.title,
            description: article.metaDescription || article.excerpt,
            image: [absImg(article.featuredImage)],
            datePublished: article.publishedAt,
            dateModified: article.publishedAt,
            author: { '@type': 'Person', name: article.authorName },
            publisher: { '@type': 'Organization', name: siteName, url: origin },
            mainEntityOfPage: canonical,
          },
          {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
              { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog` },
              { '@type': 'ListItem', position: 3, name: article.title, item: canonical },
            ],
          },
        ],
      };
    }

    // Local SEO Landing Page match: /dating/:slug
    if (cleanPath.startsWith('/dating/')) {
      const slug = cleanPath.slice('/dating/'.length);
      const lp = store.localPages.find((p) => p.slug === slug && p.isPublished);
      if (!lp) {
        return {
          statusCode: 404,
          cleanPath,
          isPrivate: false,
          title: `Location Guide Not Found — ${siteName}`,
          description: 'Explore COTTAGE dating cities and countries.',
          keywords: [],
          robots: 'noindex, nofollow',
          canonicalUrl: `${origin}/`,
          ogTitle: `Location Not Found — ${siteName}`,
          ogDescription: 'Discover international dating on COTTAGE.',
          ogImage: defaultOgImg,
          ogType: 'website',
          twitterCard: 'summary',
          h1Heading: 'Location Guide Not Found',
          ssrHtmlSnapshot: `<h1>Location Guide Not Found</h1><p><a href="/">Back to COTTAGE</a></p>`,
          jsonLdScripts: [orgSchema],
        };
      }

      const canonical = `${origin}/dating/${lp.slug}`;
      const robots = store.indexingEnabled ? lp.robotsDirective || 'index, follow' : 'noindex, nofollow';
      const jsonLd: unknown[] = [
        orgSchema,
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: lp.metaTitle || lp.title,
          description: lp.metaDescription,
          url: canonical,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: lp.title, item: canonical },
          ],
        },
      ];
      if (lp.faqJson && lp.faqJson.length > 0) {
        jsonLd.push({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: lp.faqJson.map((f) => ({
            '@type': 'Question',
            name: f.question,
            acceptedAnswer: { '@type': 'Answer', text: f.answer },
          })),
        });
      }

      return {
        statusCode: 200,
        cleanPath,
        isPrivate: false,
        title: lp.metaTitle || `${lp.title} — ${siteName}`,
        description: lp.metaDescription,
        keywords: [lp.focusKeyword, ...(lp.secondaryKeywords || [])].filter(Boolean),
        robots,
        canonicalUrl: canonical,
        ogTitle: lp.metaTitle || lp.title,
        ogDescription: lp.metaDescription,
        ogImage: absImg(lp.featuredImage),
        ogType: 'website',
        twitterCard: 'summary_large_image',
        h1Heading: lp.h1Heading || lp.title,
        ssrHtmlSnapshot: `<section><h1>${escapeHtml(lp.h1Heading || lp.title)}</h1><p>${escapeHtml(lp.heroSubtitle)}</p><p>${escapeHtml(lp.introBody)}</p><img src="${escapeHtml(lp.featuredImage)}" alt="${escapeHtml(lp.featuredImageAlt)}" /></section>`,
        jsonLdScripts: jsonLd,
      };
    }

    // Blog Pagination SEO (/blog?page=N)
    let prevUrl: string | undefined;
    let nextUrl: string | undefined;
    if (cleanPath === '/blog') {
      const pageNum = Math.max(1, parseInt(urlObj.searchParams.get('page') || '1', 10) || 1);
      const publishedCount = store.blogArticles.filter((a) => a.isPublished).length;
      const totalPages = Math.max(1, Math.ceil(publishedCount / 4));
      if (pageNum > 1) {
        prevUrl = pageNum === 2 ? `${origin}/blog` : `${origin}/blog?page=${pageNum - 1}`;
      }
      if (pageNum < totalPages) {
        nextUrl = `${origin}/blog?page=${pageNum + 1}`;
      }
    }

    // Standard route lookup
    const matched = store.routes.find((r) => normalizePath(r.routePath) === cleanPath);
    const knownPublicPaths = new Set([
      '/',
      '/features',
      '/membership',
      '/blog',
      '/download',
      '/about',
      '/contact',
      '/advertise',
      '/safety',
      '/privacy',
      '/terms',
    ]);
    const isKnown = Boolean(matched) || knownPublicPaths.has(cleanPath);
    const route = matched || store.routes[0];
    const canonical =
      matched?.canonicalUrl && matched.canonicalUrl !== '/'
        ? /^https?:\/\//i.test(matched.canonicalUrl)
          ? matched.canonicalUrl
          : `${origin}${matched.canonicalUrl.startsWith('/') ? matched.canonicalUrl : `/${matched.canonicalUrl}`}`
        : `${origin}${cleanPath === '/' ? '/' : cleanPath}`;

    const robots = !store.indexingEnabled
      ? 'noindex, nofollow'
      : !isKnown
      ? 'noindex, follow'
      : matched?.robotsDirective || 'index, follow';

    const title = matched?.pageTitle || route?.pageTitle || `${siteName} — International Dating & Social Network`;
    const description = matched?.metaDescription || route?.metaDescription || '';
    const h1 = matched?.h1Heading || title;

    const jsonLd: unknown[] = [orgSchema];
    if (cleanPath === '/') {
      jsonLd.push(websiteSchema);
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: siteName,
        url: origin,
        applicationCategory: 'SocialNetworkingApplication',
        operatingSystem: 'Web, Android, iOS, Windows, macOS, Linux',
        description,
      });
    } else if (cleanPath === '/download') {
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: store.aso.appName || siteName,
        operatingSystem: 'Android, iOS, Windows, macOS, Linux, Web',
        applicationCategory: 'SocialNetworkingApplication',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        description,
      });
    } else {
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: canonical,
      });
    }

    if (cleanPath !== '/') {
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: h1, item: canonical },
        ],
      });
    }

    if (matched?.faqJson && matched.faqJson.length > 0) {
      jsonLd.push({
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: matched.faqJson.map((f) => ({
          '@type': 'Question',
          name: f.question,
          acceptedAnswer: { '@type': 'Answer', text: f.answer },
        })),
      });
    }

    const publishedBlogs = store.blogArticles
      .filter((b) => b.isPublished)
      .slice(0, 4)
      .map((b) => `<li><a href="/blog/${escapeHtml(b.slug)}">${escapeHtml(b.title)}</a></li>`)
      .join('');
    const publishedLocal = store.localPages
      .filter((l) => l.isPublished)
      .map((l) => `<li><a href="/dating/${escapeHtml(l.slug)}">${escapeHtml(l.title)}</a></li>`)
      .join('');

    const ssrHtmlSnapshot = `<section><h1>${escapeHtml(h1)}</h1><p>${escapeHtml(description)}</p><nav aria-label="Public SEO navigation"><a href="/">Home</a> <a href="/features">Features</a> <a href="/membership">Membership</a> <a href="/blog">Dating Journal</a> <a href="/download">Download App</a> <a href="/about">About</a> <a href="/contact">Contact</a> <a href="/safety">Safety</a><ul>${publishedLocal}</ul><ul>${publishedBlogs}</ul></nav></section>`;

    return {
      statusCode: isKnown ? 200 : 404,
      cleanPath,
      isPrivate: false,
      title,
      description,
      keywords: [matched?.focusKeyword || '', ...(matched?.secondaryKeywords || []), ...(matched?.keywords || [])].filter(
        Boolean
      ),
      robots,
      canonicalUrl: canonical,
      ogTitle: matched?.ogTitle || title,
      ogDescription: matched?.ogDescription || description,
      ogImage: absImg(matched?.ogImage),
      ogType: cleanPath === '/blog' ? 'article' : 'website',
      twitterCard: matched?.twitterCard || 'summary_large_image',
      prevUrl,
      nextUrl,
      h1Heading: h1,
      ssrHtmlSnapshot,
      jsonLdScripts: jsonLd,
    };
  }

  injectSeoIntoHtml(html: string, rawUrl: string, origin: string): { html: string; statusCode: number; isPrivate: boolean } {
    const store = this.readStore();
    const meta = this.resolveRouteSeoMeta(rawUrl, origin);

    const gscToken = sanitizeGscToken(store.googleSearchConsoleToken || store.aso.googleSearchConsoleToken || DEFAULT_GSC_TOKEN);
    const ga4Id = sanitizeGa4Id(store.ga4MeasurementId || store.aso.ga4MeasurementId);
    const gtmId = sanitizeGtmId(store.gtmContainerId || store.aso.gtmContainerId);

    // Strip existing dynamic meta/title/canonical/json-ld tags cleanly to prevent duplicates
    let out = html
      .replace(/<title>[\s\S]*?<\/title>/i, '')
      .replace(/<meta[^>]+name=["']description["'][^>]*>/gi, '')
      .replace(/<meta[^>]+name=["']keywords["'][^>]*>/gi, '')
      .replace(/<meta[^>]+name=["']robots["'][^>]*>/gi, '')
      .replace(/<meta[^>]+name=["']google-site-verification["'][^>]*>/gi, '')
      .replace(/<meta[^>]+property=["']og:[^"']+["'][^>]*>/gi, '')
      .replace(/<meta[^>]+name=["']twitter:[^"']+["'][^>]*>/gi, '')
      .replace(/<link[^>]+rel=["'](canonical|prev|next)["'][^>]*>/gi, '')
      .replace(/<script[^>]+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

    const headTags: string[] = [
      `<title>${escapeHtml(meta.title)}</title>`,
      meta.description ? `<meta name="description" content="${escapeHtml(meta.description)}" />` : '',
      meta.keywords.length > 0 ? `<meta name="keywords" content="${escapeHtml(meta.keywords.slice(0, 12).join(', '))}" />` : '',
      `<meta name="robots" content="${escapeHtml(meta.robots)}" />`,
      gscToken ? `<meta name="google-site-verification" content="${escapeHtml(gscToken)}" />` : '',
      `<link rel="canonical" href="${escapeHtml(meta.canonicalUrl)}" />`,
      meta.prevUrl ? `<link rel="prev" href="${escapeHtml(meta.prevUrl)}" />` : '',
      meta.nextUrl ? `<link rel="next" href="${escapeHtml(meta.nextUrl)}" />` : '',
      `<meta property="og:site_name" content="${escapeHtml(store.siteName || 'COTTAGE')}" />`,
      `<meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />`,
      `<meta property="og:description" content="${escapeHtml(meta.ogDescription)}" />`,
      `<meta property="og:type" content="${meta.ogType}" />`,
      `<meta property="og:url" content="${escapeHtml(meta.canonicalUrl)}" />`,
      `<meta property="og:image" content="${escapeHtml(meta.ogImage)}" />`,
      `<meta name="twitter:card" content="${meta.twitterCard}" />`,
      `<meta name="twitter:title" content="${escapeHtml(meta.ogTitle)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(meta.ogDescription)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(meta.ogImage)}" />`,
    ];

    for (const ld of meta.jsonLdScripts) {
      headTags.push(`<script type="application/ld+json">${safeJsonLdStringify(ld)}</script>`);
    }

    if (ga4Id && !meta.isPrivate) {
      headTags.push(
        `<script async src="https://www.googletagmanager.com/gtag/js?id=${ga4Id}"></script>`,
        `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4Id}');</script>`
      );
    }
    if (gtmId && !meta.isPrivate) {
      headTags.push(
        `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');</script>`
      );
    }

    out = out.replace('</head>', `  ${headTags.filter(Boolean).join('\n    ')}\n  </head>`);

    if (meta.ssrHtmlSnapshot && !meta.isPrivate) {
      const ssrBlock = `<div id="seo-ssr-snapshot" style="position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;">${meta.ssrHtmlSnapshot}</div>`;
      out = out.replace('<div id="root"></div>', `${ssrBlock}\n    <div id="root"></div>`);
    }

    return { html: out, statusCode: meta.statusCode, isPrivate: meta.isPrivate };
  }

  async runFullSiteAudit(localBaseOrigin: string, publicOrigin: string): Promise<SeoAuditReport> {
    const store = this.readStore();
    const issues: SeoAuditIssue[] = [];
    const seenTitles = new Map<string, string[]>();
    const brokenLinks: Array<{ sourceRoute: string; href: string; status: number }> = [];

    const publicRoutesToCheck: string[] = [
      '/',
      '/features',
      '/membership',
      '/blog',
      '/download',
      '/about',
      '/contact',
      '/safety',
      '/privacy',
      '/terms',
      '/advertise',
      ...store.blogArticles.filter((a) => a.isPublished).map((a) => `/blog/${a.slug}`),
      ...store.localPages.filter((l) => l.isPublished).map((l) => `/dating/${l.slug}`),
    ];

    let passedChecks = 0;
    let totalChecks = 0;

    // 1. Check robots.txt
    totalChecks += 1;
    let robotsValid = false;
    try {
      const rResp = await fetch(`${localBaseOrigin}/robots.txt`);
      const rText = await rResp.text();
      if (rResp.ok && rText.includes('Disallow: /admin') && rText.includes('Disallow: /messages') && rText.includes('Sitemap:')) {
        robotsValid = true;
        passedChecks += 1;
      } else {
        issues.push({
          id: 'robots_privacy',
          routePath: '/robots.txt',
          severity: 'critical',
          category: 'robots',
          message: 'robots.txt is missing required private disallows or Sitemap directive.',
          recommendation: 'Ensure /admin, /messages, /profile, and Sitemap URL are present in robots.txt.',
        });
      }
    } catch {
      issues.push({
        id: 'robots_fetch',
        routePath: '/robots.txt',
        severity: 'critical',
        category: 'robots',
        message: 'robots.txt could not be reached.',
        recommendation: 'Verify /robots.txt endpoint returns HTTP 200.',
      });
    }

    // 2. Check sitemap.xml
    totalChecks += 1;
    let sitemapValid = false;
    let sitemapUrlCount = 0;
    try {
      const sResp = await fetch(`${localBaseOrigin}/sitemap.xml`);
      const sText = await sResp.text();
      const locMatches = sText.match(/<loc>/g) || [];
      sitemapUrlCount = locMatches.length;
      const leaksPrivate =
        sText.includes('/admin</loc>') ||
        sText.includes('/messages</loc>') ||
        sText.includes('/profile</loc>');
      if (sResp.ok && sText.includes('<urlset') && sitemapUrlCount >= 5 && !leaksPrivate) {
        sitemapValid = true;
        passedChecks += 1;
      } else {
        issues.push({
          id: 'sitemap_invalid',
          routePath: '/sitemap.xml',
          severity: 'critical',
          category: 'sitemap',
          message: leaksPrivate ? 'Sitemap contains private route paths!' : 'Sitemap XML failed structural validation.',
          recommendation: 'Ensure sitemap.xml returns valid XML with only public URLs.',
        });
      }
    } catch {
      issues.push({
        id: 'sitemap_fetch',
        routePath: '/sitemap.xml',
        severity: 'critical',
        category: 'sitemap',
        message: 'Failed to fetch /sitemap.xml.',
        recommendation: 'Verify dynamic XML sitemap generation route is active.',
      });
    }

    // 3. Check private routes enforce noindex
    for (const privRoute of ['/admin', '/messages', '/profile']) {
      totalChecks += 1;
      try {
        const pResp = await fetch(`${localBaseOrigin}${privRoute}`);
        const pHtml = await pResp.text();
        const xRobots = (pResp.headers.get('x-robots-tag') || '').toLowerCase();
        if (xRobots.includes('noindex') && /<meta[^>]+name=["']robots["'][^>]+content=["']noindex/i.test(pHtml)) {
          passedChecks += 1;
        } else {
          issues.push({
            id: `priv_noindex_${privRoute}`,
            routePath: privRoute,
            severity: 'critical',
            category: 'privacy',
            message: `Private route ${privRoute} does not enforce both X-Robots-Tag and meta robots noindex.`,
            recommendation: 'Enforce noindex, nofollow headers and meta tags on all private/dating profile/chat routes.',
          });
        }
      } catch {
        // ignore network hiccup on local audit
      }
    }

    // 4. Inspect public SSR routes
    let gscTokenPresent = false;
    for (const routePath of publicRoutesToCheck) {
      try {
        const resp = await fetch(`${localBaseOrigin}${routePath}`);
        const html = await resp.text();

        totalChecks += 6; // status, title, description, canonical, h1, jsonld
        if (resp.status >= 200 && resp.status < 300) {
          passedChecks += 1;
        } else {
          brokenLinks.push({ sourceRoute: 'sitemap', href: routePath, status: resp.status });
          issues.push({
            id: `status_${routePath}`,
            routePath,
            severity: 'critical',
            category: 'links',
            message: `Public route ${routePath} returned HTTP ${resp.status}.`,
            recommendation: 'Fix route handler or remove unpublished slug from sitemap.',
          });
        }

        const title = (html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || '').trim();
        if (!title) {
          issues.push({
            id: `title_missing_${routePath}`,
            routePath,
            severity: 'critical',
            category: 'title',
            message: 'Missing <title> tag.',
            recommendation: 'Add a unique 45–60 character SEO title in On-Page SEO Editor.',
          });
        } else {
          passedChecks += 1;
          const prevList = seenTitles.get(title) || [];
          prevList.push(routePath);
          seenTitles.set(title, prevList);
          if (title.length > 72 || title.length < 18) {
            issues.push({
              id: `title_len_${routePath}`,
              routePath,
              severity: 'warning',
              category: 'title',
              message: `Title length is ${title.length} chars (recommended 25–65 chars).`,
              recommendation: 'Refine page title length so search snippets do not truncate.',
            });
          }
        }

        const desc = (html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] || '').trim();
        if (!desc) {
          issues.push({
            id: `desc_missing_${routePath}`,
            routePath,
            severity: 'critical',
            category: 'description',
            message: 'Missing meta description.',
            recommendation: 'Write a compelling 110–160 character meta description with focus keywords.',
          });
        } else {
          passedChecks += 1;
          if (desc.length < 70 || desc.length > 175) {
            issues.push({
              id: `desc_len_${routePath}`,
              routePath,
              severity: 'info',
              category: 'description',
              message: `Meta description is ${desc.length} chars (ideal 110–160 chars).`,
              recommendation: 'Adjust meta description copy for stronger organic CTR.',
            });
          }
        }

        const canonical = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i)?.[1] || '').trim();
        if (!canonical) {
          issues.push({
            id: `canonical_missing_${routePath}`,
            routePath,
            severity: 'warning',
            category: 'canonical',
            message: 'Missing canonical link element.',
            recommendation: 'Ensure canonical URL points cleanly to the preferred public URL.',
          });
        } else {
          passedChecks += 1;
        }

        const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
        if (h1Count === 0) {
          issues.push({
            id: `h1_missing_${routePath}`,
            routePath,
            severity: 'warning',
            category: 'h1',
            message: 'No <h1> heading rendered in SSR HTML.',
            recommendation: 'Set a clear H1 heading for this page.',
          });
        } else {
          passedChecks += 1;
        }

        const hasJsonLd = /<script[^>]+type=["']application\/ld\+json["'][^>]*>/i.test(html);
        if (!hasJsonLd) {
          issues.push({
            id: `schema_missing_${routePath}`,
            routePath,
            severity: 'warning',
            category: 'schema',
            message: 'No Schema.org JSON-LD structured data detected.',
            recommendation: 'Add Organization, WebPage, Article, or FAQPage structured data.',
          });
        } else {
          passedChecks += 1;
        }

        if (routePath === '/') {
          totalChecks += 2;
          if (/<meta[^>]+name=["']viewport["'][^>]+width=device-width/i.test(html)) {
            passedChecks += 1;
          } else {
            issues.push({
              id: 'mobile_viewport',
              routePath: '/',
              severity: 'critical',
              category: 'mobile',
              message: 'Mobile-first viewport meta tag missing.',
              recommendation: 'Include <meta name="viewport" content="width=device-width, initial-scale=1.0" />.',
            });
          }
          if (/<meta[^>]+name=["']google-site-verification["'][^>]+content=["'][^"']+["']/i.test(html)) {
            gscTokenPresent = true;
            passedChecks += 1;
          } else {
            issues.push({
              id: 'gsc_token',
              routePath: '/',
              severity: 'warning',
              category: 'mobile',
              message: 'Google Search Console verification meta tag not detected on homepage.',
              recommendation: 'Configure your Search Console verification token in Google Integrations.',
            });
          }
        }
      } catch {
        brokenLinks.push({ sourceRoute: 'audit', href: routePath, status: 500 });
      }
    }

    // 5. Image alt text checks across blog & local pages
    for (const article of store.blogArticles.filter((a) => a.isPublished)) {
      totalChecks += 1;
      if (article.featuredImage && (!article.featuredImageAlt || article.featuredImageAlt.trim().length < 5)) {
        issues.push({
          id: `alt_blog_${article.slug}`,
          routePath: `/blog/${article.slug}`,
          severity: 'warning',
          category: 'images',
          message: `Blog article "${article.title}" has missing or short featured image alt text.`,
          recommendation: 'Write descriptive alt text describing the image for Image SEO & accessibility.',
        });
      } else {
        passedChecks += 1;
      }
    }

    for (const lp of store.localPages.filter((l) => l.isPublished)) {
      totalChecks += 1;
      if (lp.featuredImage && (!lp.featuredImageAlt || lp.featuredImageAlt.trim().length < 5)) {
        issues.push({
          id: `alt_local_${lp.slug}`,
          routePath: `/dating/${lp.slug}`,
          severity: 'warning',
          category: 'images',
          message: `Local page "${lp.title}" is missing descriptive image alt text.`,
          recommendation: 'Add location-relevant descriptive alt text.',
        });
      } else {
        passedChecks += 1;
      }
    }

    const duplicateTitles: string[] = [];
    for (const [title, paths] of seenTitles.entries()) {
      if (paths.length > 1) {
        duplicateTitles.push(`${title} (${paths.join(', ')})`);
        issues.push({
          id: `dup_title_${paths.join('_')}`,
          routePath: paths.join(', '),
          severity: 'critical',
          category: 'title',
          message: `Duplicate <title> shared by ${paths.length} routes: "${title}".`,
          recommendation: 'Assign a unique SEO title to every public page.',
        });
      }
    }

    const rawScore = totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : 100;
    const criticalPenalty = issues.filter((i) => i.severity === 'critical').length * 6;
    const warningPenalty = issues.filter((i) => i.severity === 'warning').length * 2;
    const score = Math.max(0, Math.min(100, rawScore - criticalPenalty - warningPenalty));

    const report: SeoAuditReport = {
      id: `audit_${Date.now()}`,
      score,
      checkedRoutes: publicRoutesToCheck.length,
      passedChecks,
      totalChecks,
      issues,
      sitemapValid,
      sitemapUrlCount,
      robotsValid,
      gscTokenPresent,
      duplicateTitles,
      brokenLinks,
      auditedAt: new Date().toISOString(),
    };

    const current = this.readStore();
    current.lastAudit = report;
    current.organizationUrl = current.organizationUrl || publicOrigin;
    this.writeStore(current);
    return report;
  }
}
