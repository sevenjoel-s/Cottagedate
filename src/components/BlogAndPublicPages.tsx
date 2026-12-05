import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Globe,
  HeartHandshake,
  Languages,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
} from 'lucide-react';
import {
  STARTER_BLOG_ARTICLES_DATA,
  STARTER_LOCAL_PAGES_DATA,
} from '../shared/seoStarterData';
import { AppPage, AppSettings, BlogArticle, BlogCategory, LocalLandingPage } from '../types';

type PublicViewPage = Extract<
  AppPage,
  'about' | 'safety' | 'blog' | 'blog_post' | 'local_seo' | 'contact' | 'features' | 'privacy' | 'terms'
>;

interface BlogAndPublicPagesProps {
  page: PublicViewPage;
  settings?: AppSettings;
  blogArticles?: BlogArticle[];
  localPages?: LocalLandingPage[];
  activeSlug?: string;
  blogPage?: number;
  onBlogPageChange?: (pageNum: number) => void;
  onNavigate: (page: AppPage, slug?: string) => void;
  onPrimaryAction?: () => void;
}

const BLOG_CATEGORIES: Array<'All' | BlogCategory> = [
  'All',
  'Online Dating Advice',
  'Relationship Advice',
  'First-Date Tips',
  'Dating Safety',
  'Meeting People',
  'Healthy Relationships',
  'Success Stories',
];

const ARTICLES_PER_PAGE = 4;

export const BlogAndPublicPages: React.FC<BlogAndPublicPagesProps> = ({
  page,
  settings,
  blogArticles,
  localPages,
  activeSlug,
  blogPage = 1,
  onBlogPageChange,
  onNavigate,
  onPrimaryAction,
}) => {
  const siteName = settings?.siteName || 'COTTAGE';
  const [selectedCategory, setSelectedCategory] = useState<'All' | BlogCategory>('All');
  const [blogSearch, setBlogSearch] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactTopic, setContactTopic] = useState('General Support');
  const [contactMessage, setContactMessage] = useState('');
  const [sendingContact, setSendingContact] = useState(false);
  const [contactStatus, setContactStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const publishedArticles = useMemo(() => {
    const source =
      blogArticles && blogArticles.length > 0
        ? blogArticles
        : (STARTER_BLOG_ARTICLES_DATA as BlogArticle[]);
    return source.filter((a) => a.isPublished !== false);
  }, [blogArticles]);

  const publishedLocalPages = useMemo(() => {
    const source =
      localPages && localPages.length > 0
        ? localPages
        : (STARTER_LOCAL_PAGES_DATA as LocalLandingPage[]);
    return source.filter((l) => l.isPublished !== false);
  }, [localPages]);

  const filteredArticles = useMemo(() => {
    const q = blogSearch.trim().toLowerCase();
    return publishedArticles.filter((a) => {
      const catOk = selectedCategory === 'All' || a.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.excerpt.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q)) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [publishedArticles, selectedCategory, blogSearch]);

  const totalBlogPages = Math.max(1, Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE));
  const safeBlogPage = Math.min(Math.max(1, blogPage), totalBlogPages);
  const paginatedArticles = filteredArticles.slice(
    (safeBlogPage - 1) * ARTICLES_PER_PAGE,
    safeBlogPage * ARTICLES_PER_PAGE
  );

  const activeArticle = useMemo(() => {
    if (page !== 'blog_post') return null;
    return (
      publishedArticles.find((a) => a.slug === activeSlug) || publishedArticles[0] || null
    );
  }, [page, publishedArticles, activeSlug]);

  const activeLocalPage = useMemo(() => {
    if (page !== 'local_seo') return null;
    return (
      publishedLocalPages.find((l) => l.slug === activeSlug) || publishedLocalPages[0] || null
    );
  }, [page, publishedLocalPages, activeSlug]);

  const handleCopyShareLink = async (urlToCopy: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingContact(true);
    setContactStatus(null);
    try {
      const resp = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          topic: contactTopic,
          message: contactMessage,
        }),
      });
      const json = (await resp.json()) as { ok?: boolean; error?: string; id?: string };
      if (!resp.ok || !json.ok) {
        setContactStatus({
          type: 'err',
          text: json.error || 'Could not send inquiry. Please verify your inputs.',
        });
        return;
      }
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      setContactStatus({
        type: 'ok',
        text: `Thank you! Your message (Ref: ${json.id}) has been received by the ${siteName} Trust & Support Team.`,
      });
    } catch {
      setContactStatus({
        type: 'err',
        text: 'Network error while sending message. Please try again.',
      });
    } finally {
      setSendingContact(false);
    }
  };

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://cottage.app';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="text-xs font-semibold text-[#B43E46] hover:underline cursor-pointer"
        >
          ← Back to Home
        </button>

        {page === 'blog_post' && (
          <button
            type="button"
            onClick={() => onNavigate('blog')}
            className="text-xs font-semibold text-stone-600 hover:text-[#2A1C19] cursor-pointer"
          >
            All Dating Journal Articles →
          </button>
        )}
      </div>

      {page === 'features' && (
        <div className="space-y-8">
          <section className="bg-white border border-stone-200 rounded-3xl p-6 sm:p-10 space-y-5 shadow-sm">
            <div className="text-xs font-bold uppercase tracking-wider text-[#B43E46]">
              Platform Capabilities
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#2A1C19] tracking-tight">
              Dating Features Built for Real Cross-Border Connection
            </h1>
            <p className="text-base text-stone-600 max-w-2xl leading-relaxed">
              {siteName} brings together thoughtful international singles with instant chat translation,
              encrypted voice & video calling, cultural stories, and strict email-verified privacy.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => (onPrimaryAction ? onPrimaryAction() : onNavigate('membership'))}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] cursor-pointer"
              >
                Start Free on {siteName}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('membership')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-stone-300 bg-white text-[#2A1C19] text-sm font-semibold hover:bg-stone-50 cursor-pointer"
              >
                Compare Plans
              </button>
            </div>
          </section>

          <div className="grid sm:grid-cols-2 gap-5">
            {[
              {
                icon: Languages,
                title: 'Live Translated Chat (12+ Languages)',
                desc: 'Speak in the language closest to your heart—English, Amharic, Afaan Oromo, Arabic, French, Spanish, Swahili, and more—with seamless instant translation.',
              },
              {
                icon: Video,
                title: 'HD Voice & Video Calling',
                desc: 'Get to know tone, humor, and real chemistry directly inside COTTAGE via WebRTC voice and video calls without sharing your personal phone number.',
              },
              {
                icon: ShieldCheck,
                title: 'Email-Verified & Privacy-Isolated',
                desc: 'Every member starts with verified email authentication. Private emails, personal chats, and account details are never exposed to search engines.',
              },
              {
                icon: Users,
                title: 'Community Stories & Cultural Discovery',
                desc: 'Share everyday moments, coffee rituals, travel notes, and language tips in Community Stories to connect authentically before matching.',
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <article
                  key={feat.title}
                  className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#B43E46]/10 text-[#B43E46] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-lg font-bold text-[#2A1C19]">{feat.title}</h2>
                  <p className="text-sm text-stone-600 leading-relaxed">{feat.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {page === 'about' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-8 space-y-5">
          <h1 className="text-3xl font-bold text-[#2A1C19]">About {siteName}</h1>
          <p className="text-stone-700 leading-relaxed">
            {settings?.description ||
              `${siteName} was created to bring warmth, clarity, and real human trust to international dating and social networking. Whether you are connecting across cities or across continents, ${siteName} removes language barriers with instant chat translation and brings people face-to-face through integrated voice and video calling.`}
          </p>
          <div className="grid sm:grid-cols-3 gap-4 pt-3">
            <div className="p-4 rounded-xl bg-[#FBF8F5] border border-stone-200 space-y-1">
              <div className="text-xs font-bold text-[#B43E46]">Multilingual First</div>
              <div className="text-sm font-semibold text-[#2A1C19]">12+ Chat Languages</div>
              <p className="text-xs text-stone-600">Including Amharic, Afaan Oromo, Arabic, English, French, and Spanish.</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FBF8F5] border border-stone-200 space-y-1">
              <div className="text-xs font-bold text-[#B43E46]">Privacy Isolated</div>
              <div className="text-sm font-semibold text-[#2A1C19]">Verified Accounts</div>
              <p className="text-xs text-stone-600">Email verification mandatory; private chats and PII stay off search indexes.</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FBF8F5] border border-stone-200 space-y-1">
              <div className="text-xs font-bold text-[#B43E46]">Cross-Platform</div>
              <div className="text-sm font-semibold text-[#2A1C19]">Web, Mobile & Desktop</div>
              <p className="text-xs text-stone-600">Installable PWA and native download packages across all devices.</p>
            </div>
          </div>
          {(settings?.contactEmail || settings?.supportPhone) && (
            <div className="pt-3 border-t border-stone-100 text-xs text-stone-600 space-y-1">
              {settings.contactEmail && <div>Support Email: {settings.contactEmail}</div>}
              {settings.supportPhone && <div>Support Phone: {settings.supportPhone}</div>}
            </div>
          )}
        </article>
      )}

      {page === 'contact' && (
        <div className="grid md:grid-cols-12 gap-6">
          <div className="md:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-5 h-fit">
            <h1 className="text-2xl font-bold text-[#2A1C19]">Contact {siteName}</h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              Have a question about memberships, safety moderation, press, or partnerships? Send us a direct note below.
            </p>
            <div className="space-y-3 text-xs text-stone-700 pt-2 border-t border-stone-100">
              <div className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#B43E46]" />
                <span>{settings?.contactEmail || 'support@cottage.app'}</span>
              </div>
              {settings?.supportPhone && (
                <div className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4 text-[#B43E46]" />
                  <span>{settings.supportPhone}</span>
                </div>
              )}
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#B43E46]" />
                <span>Trust & Safety moderation desk active daily</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="md:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#2A1C19]">Send a Message</h2>
            {contactStatus && (
              <div
                className={`rounded-xl px-4 py-3 text-xs font-medium ${
                  contactStatus.type === 'ok'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border border-rose-200 text-rose-700'
                }`}
              >
                {contactStatus.text}
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Topic</label>
              <select
                value={contactTopic}
                onChange={(e) => setContactTopic(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
              >
                <option value="General Support">General Support</option>
                <option value="Membership & PayPal Billing">Membership & PayPal Billing</option>
                <option value="Safety & Privacy Concern">Safety & Privacy Concern</option>
                <option value="Advertising & Partnerships">Advertising & Partnerships</option>
                <option value="Press & Media">Press & Media</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Message</label>
              <textarea
                rows={4}
                required
                minLength={5}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="How can we help?"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={sendingContact}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              {sendingContact ? 'Sending...' : 'Send Inquiry'}
            </button>
          </form>
        </div>
      )}

      {page === 'safety' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-8 space-y-5">
          <h1 className="text-3xl font-bold text-[#2A1C19]">Safety & Community Guidelines</h1>
          {settings?.communityGuidelines && (
            <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
              {settings.communityGuidelines}
            </p>
          )}
          <ul className="space-y-3 text-stone-700 list-disc pl-5 text-sm">
            <li>Verified email authentication ensures every account starts with a confirmed identity.</li>
            <li>Private emails, phone numbers, and dates of birth are strictly isolated from discovery browsing and search indexes.</li>
            <li>In-app blocking and one-click safety reporting route directly to our moderation queue.</li>
            <li>Never send money or personal financial details to strangers online; report suspicious behavior immediately.</li>
          </ul>
        </article>
      )}

      {page === 'blog' && (
        <div className="space-y-6">
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-[#2A1C19]">
                  International Dating & Relationship Journal
                </h1>
                <p className="text-sm text-stone-600 mt-1">
                  Online dating advice, first-date tips, safety checklists, and permission-shared community stories.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={blogSearch}
                  onChange={(e) => {
                    setBlogSearch(e.target.value);
                    onBlogPageChange?.(1);
                  }}
                  placeholder="Search dating guides..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {BLOG_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(cat);
                    onBlogPageChange?.(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#B43E46] text-white'
                      : 'bg-[#FBF8F5] text-stone-700 border border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {paginatedArticles.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center text-sm text-stone-500">
              No matching articles found in this category. Try clearing your filter.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {paginatedArticles.map((post) => (
                <article
                  key={post.id || post.slug}
                  className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-shadow"
                >
                  {post.featuredImage && (
                    <a
                      href={`/blog/${post.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('blog_post', post.slug);
                      }}
                      className="block overflow-hidden aspect-video bg-stone-100"
                    >
                      <img
                        src={post.featuredImage}
                        alt={post.featuredImageAlt || post.title}
                        width={800}
                        height={450}
                        loading="lazy"
                        className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                      />
                    </a>
                  )}
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#B43E46]">
                        <span>{post.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-stone-500">{post.readTimeMinutes || 4} min read</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-stone-500">{post.publishedAt}</span>
                      </div>
                      <h2 className="text-xl font-bold text-[#2A1C19] leading-snug">
                        <a
                          href={`/blog/${post.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate('blog_post', post.slug);
                          }}
                          className="hover:text-[#B43E46] transition-colors"
                        >
                          {post.title}
                        </a>
                      </h2>
                      <p className="text-sm text-stone-600 leading-relaxed">{post.excerpt}</p>
                    </div>
                    <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs">
                      <span className="text-stone-500">By {post.authorName}</span>
                      <a
                        href={`/blog/${post.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate('blog_post', post.slug);
                        }}
                        className="font-bold text-[#B43E46] hover:underline inline-flex items-center gap-1"
                      >
                        Read Guide <ArrowRight className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Pagination SEO Bar */}
          {totalBlogPages > 1 && (
            <nav
              aria-label="Blog pagination"
              className="flex items-center justify-center gap-2 pt-2"
            >
              {safeBlogPage > 1 && (
                <a
                  href={safeBlogPage === 2 ? '/blog' : `/blog?page=${safeBlogPage - 1}`}
                  rel="prev"
                  onClick={(e) => {
                    e.preventDefault();
                    onBlogPageChange?.(safeBlogPage - 1);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-[#2A1C19] hover:bg-stone-50"
                >
                  ← Previous
                </a>
              )}
              {Array.from({ length: totalBlogPages }, (_, idx) => idx + 1).map((num) => (
                <a
                  key={num}
                  href={num === 1 ? '/blog' : `/blog?page=${num}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onBlogPageChange?.(num);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold ${
                    num === safeBlogPage
                      ? 'bg-[#B43E46] text-white'
                      : 'border border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  {num}
                </a>
              ))}
              {safeBlogPage < totalBlogPages && (
                <a
                  href={`/blog?page=${safeBlogPage + 1}`}
                  rel="next"
                  onClick={(e) => {
                    e.preventDefault();
                    onBlogPageChange?.(safeBlogPage + 1);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-[#2A1C19] hover:bg-stone-50"
                >
                  Next →
                </a>
              )}
            </nav>
          )}

          {/* Explore Regional Guides */}
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-[#2A1C19] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#B43E46]" /> Local Dating Guides
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {publishedLocalPages.map((lp) => (
                <a
                  key={lp.slug}
                  href={`/dating/${lp.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('local_seo', lp.slug);
                  }}
                  className="p-3.5 rounded-xl bg-[#FBF8F5] border border-stone-200 hover:border-[#B43E46] transition-colors space-y-1"
                >
                  <div className="text-xs font-bold text-[#2A1C19]">{lp.title}</div>
                  <div className="text-[11px] text-stone-500">
                    {lp.city ? `${lp.city}, ${lp.country}` : lp.country}
                  </div>
                </a>
              ))}
            </div>
          </section>
        </div>
      )}

      {page === 'blog_post' && activeArticle && (
        <article className="bg-white border border-stone-200 rounded-3xl overflow-hidden shadow-sm">
          {activeArticle.featuredImage && (
            <img
              src={activeArticle.featuredImage}
              alt={activeArticle.featuredImageAlt || activeArticle.title}
              width={1200}
              height={630}
              className="w-full max-h-[380px] object-cover"
            />
          )}
          <div className="p-6 sm:p-10 space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
              <span className="font-bold text-[#B43E46]">{activeArticle.category}</span>
              <span aria-hidden="true">·</span>
              <span>{activeArticle.authorName}</span>
              <span aria-hidden="true">·</span>
              <span>{activeArticle.publishedAt}</span>
              <span aria-hidden="true">·</span>
              <span>{activeArticle.readTimeMinutes || 4} min read</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#2A1C19] leading-tight">
              {activeArticle.h1Heading || activeArticle.title}
            </h1>

            <p className="text-base text-stone-700 font-medium leading-relaxed border-l-4 border-[#E86F52] pl-4">
              {activeArticle.excerpt}
            </p>

            <div className="space-y-4 text-sm sm:text-base text-stone-700 leading-relaxed whitespace-pre-line">
              {activeArticle.content}
            </div>

            {activeArticle.tags && activeArticle.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-4 border-t border-stone-100">
                {activeArticle.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-1 rounded-lg bg-[#FBF8F5] border border-stone-200 text-xs font-medium text-stone-700"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Social Sharing Strip (WhatsApp, Facebook, X, Copy Link) */}
            {(() => {
              const articleUrl = `${currentOrigin}/blog/${activeArticle.slug}`;
              const shareText = `${activeArticle.title} — Read on ${siteName}`;
              return (
                <div className="p-4 rounded-2xl bg-[#FBF8F5] border border-stone-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-bold text-[#2A1C19]">Share this guide:</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${articleUrl}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </a>
                    <a
                      href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(articleUrl)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      Facebook
                    </a>
                    <a
                      href={`https://twitter.com/intent/tweet?url=${encodeURIComponent(articleUrl)}&text=${encodeURIComponent(shareText)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2A1C19] text-white text-xs font-semibold hover:opacity-90"
                    >
                      X / Twitter
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(articleUrl)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-[#2A1C19] text-xs font-semibold hover:bg-stone-50 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedUrl ? 'Copied' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </article>
      )}

      {page === 'local_seo' && activeLocalPage && (
        <div className="space-y-6">
          <section className="bg-white border border-stone-200 rounded-3xl overflow-hidden shadow-sm">
            {activeLocalPage.featuredImage && (
              <img
                src={activeLocalPage.featuredImage}
                alt={activeLocalPage.featuredImageAlt || activeLocalPage.title}
                width={1200}
                height={520}
                className="w-full max-h-[340px] object-cover"
              />
            )}
            <div className="p-6 sm:p-10 space-y-5">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#B43E46]">
                <Globe className="w-3.5 h-3.5" />
                {activeLocalPage.city
                  ? `${activeLocalPage.city}, ${activeLocalPage.country}`
                  : activeLocalPage.country}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-[#2A1C19] tracking-tight">
                {activeLocalPage.h1Heading || activeLocalPage.title}
              </h1>
              <p className="text-base text-stone-700 font-medium leading-relaxed">
                {activeLocalPage.heroSubtitle}
              </p>
              <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
                {activeLocalPage.introBody}
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => (onPrimaryAction ? onPrimaryAction() : onNavigate('membership'))}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] cursor-pointer"
                >
                  Join {siteName} Free
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('blog')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-stone-300 bg-white text-[#2A1C19] text-sm font-semibold hover:bg-stone-50 cursor-pointer"
                >
                  Read Dating Advice
                </button>
              </div>
            </div>
          </section>

          <div className="grid md:grid-cols-2 gap-6">
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#2A1C19] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#E86F52]" /> Local & Cultural Highlights
              </h2>
              <ul className="space-y-2.5 text-sm text-stone-700">
                {activeLocalPage.culturalHighlights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
              <h2 className="text-lg font-bold text-[#2A1C19] flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-[#B43E46]" /> Dating Safety & Privacy Tips
              </h2>
              <ul className="space-y-2.5 text-sm text-stone-700">
                {activeLocalPage.safetyTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#B43E46] shrink-0 mt-0.5" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {activeLocalPage.faqJson && activeLocalPage.faqJson.length > 0 && (
            <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#2A1C19]">
                Frequently Asked Questions
              </h2>
              <div className="space-y-3">
                {activeLocalPage.faqJson.map((f, i) => (
                  <div key={i} className="p-4 rounded-xl bg-[#FBF8F5] border border-stone-200 space-y-1">
                    <h3 className="text-sm font-bold text-[#2A1C19]">{f.question}</h3>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{f.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Other Published Local Guides */}
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-bold text-[#2A1C19]">More Regional Communities</h2>
            <div className="flex flex-wrap gap-2">
              {publishedLocalPages
                .filter((other) => other.slug !== activeLocalPage.slug)
                .map((other) => (
                  <a
                    key={other.slug}
                    href={`/dating/${other.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('local_seo', other.slug);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#FBF8F5] border border-stone-200 hover:border-[#B43E46] text-xs font-semibold text-[#2A1C19]"
                  >
                    {other.title}
                  </a>
                ))}
            </div>
          </section>
        </div>
      )}

      {page === 'privacy' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
          <h1 className="text-3xl font-bold text-[#2A1C19]">Privacy Policy</h1>
          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
            {settings?.privacyContent ||
              `${siteName} isolates personally identifiable account information (email address, phone, payment verification records) from public discovery profiles. Only authenticated members can view discovery profiles, and private chat messages and WebRTC call signals are accessible strictly to conversation participants. Search engine indexing is blocked on all private member, chat, photo, and account pages.`}
          </p>
        </article>
      )}

      {page === 'terms' && (
        <article className="bg-white border border-stone-200 rounded-2xl p-8 space-y-4">
          <h1 className="text-3xl font-bold text-[#2A1C19]">Terms of Service</h1>
          <p className="text-sm text-stone-700 leading-relaxed whitespace-pre-wrap">
            {settings?.termsContent ||
              `You must be at least ${settings?.minimumAge || 18} years old to register and participate on ${siteName}. Respectful conduct, authentic representation, and compliance with community safety standards are required at all times.`}
          </p>
        </article>
      )}
    </div>
  );
};
