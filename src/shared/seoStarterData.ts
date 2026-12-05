import type { AsoMetadata, BlogArticle, LocalLandingPage, SeoRouteConfig } from '../types';

export const DEFAULT_GSC_TOKEN = 'ZhWzMXwoa7QP3dEXLL9UTxSOK93zLbXgwqM2kitvDeo';

export const STARTER_SEO_ROUTES_DATA: Array<Omit<SeoRouteConfig, 'updatedAt'>> = [
  {
    id: 'route_home',
    routePath: '/',
    pageTitle: 'COTTAGE — Meet People. Build Connections. Find Your Story.',
    metaDescription:
      'COTTAGE is an international dating and social networking platform with real-time translated chat, live voice & video calling, community stories, and verified global members.',
    h1Heading: 'Meet People. Build Connections. Find Your Story.',
    focusKeyword: 'international dating app',
    secondaryKeywords: ['translated dating chat', 'global singles', 'video dating platform'],
    keywords: ['international dating', 'global social network', 'translated chat', 'video dating', 'COTTAGE'],
    canonicalUrl: '/',
    ogTitle: 'COTTAGE — International Dating & Social Network',
    ogDescription: 'Real-time translated chat, live voice & video calls, and verified members worldwide.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'WebApplication',
    faqJson: [
      {
        question: 'What languages does COTTAGE support?',
        answer: 'COTTAGE supports English, Amharic, Afaan Oromo, Arabic (RTL), French, Spanish, and real-time chat translation across 12+ languages.',
      },
      {
        question: 'Are voice and video calls included?',
        answer: 'Yes, verified members can initiate encrypted peer-to-peer WebRTC audio and video calls right from their match conversations.',
      },
    ],
  },
  {
    id: 'route_features',
    routePath: '/features',
    pageTitle: 'COTTAGE Dating Features — Live Translation, Video Calls & Verified Profiles',
    metaDescription:
      'Explore COTTAGE dating features including 12+ language real-time chat translation, HD voice and video calling, community stories, and email-verified privacy controls.',
    h1Heading: 'Dating Features Built for Real Cross-Border Connection',
    focusKeyword: 'international dating features',
    secondaryKeywords: ['live chat translator', 'HD video dating', 'verified dating profiles'],
    keywords: ['dating features', 'chat translation', 'video calling', 'verified safety'],
    canonicalUrl: '/features',
    ogTitle: 'COTTAGE Dating Features',
    ogDescription: 'Break language barriers with instant chat translation, HD WebRTC video calling, and strong member verification.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
  {
    id: 'route_membership',
    routePath: '/membership',
    pageTitle: 'COTTAGE Membership Plans — Free Forever, Gold, Premium & Platinum',
    metaDescription:
      'Compare COTTAGE membership plans. Start free forever or unlock unlimited messaging, live chat translation, and HD video calls with Gold, Premium, or Platinum.',
    h1Heading: 'Choose Your COTTAGE Membership Plan',
    focusKeyword: 'COTTAGE membership plans',
    secondaryKeywords: ['free international dating', 'Gold dating plan', 'Premium video chat'],
    keywords: ['membership plans', 'free dating account', 'Gold', 'Premium', 'Platinum'],
    canonicalUrl: '/membership',
    ogTitle: 'COTTAGE Membership Plans',
    ogDescription: 'Start free forever or upgrade for unlimited translated messaging and HD video calling.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
  {
    id: 'route_blog',
    routePath: '/blog',
    pageTitle: 'COTTAGE Dating Journal — Advice, Safety Guides & Success Stories',
    metaDescription:
      'Read expert online dating advice, relationship guides, first-date tips, safety checklists, and inspiring cross-cultural stories on the COTTAGE Dating Journal.',
    h1Heading: 'International Dating & Relationship Journal',
    focusKeyword: 'online dating advice',
    secondaryKeywords: ['relationship advice', 'first date tips', 'dating safety guide'],
    keywords: ['online dating advice', 'relationship tips', 'dating safety', 'first date guide'],
    canonicalUrl: '/blog',
    ogTitle: 'COTTAGE Dating Journal',
    ogDescription: 'Thoughtful dating advice, safety guides, and cross-cultural relationship stories.',
    ogImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'BlogPosting',
  },
  {
    id: 'route_download',
    routePath: '/download',
    pageTitle: 'Download COTTAGE — Android, iOS, Windows, macOS, Linux & PWA',
    metaDescription:
      'Install COTTAGE on iPhone, iPad, Android, Windows, macOS, Linux, or Chromebook. Scan the official QR code or download the verified app for your device.',
    h1Heading: 'Download COTTAGE on Any Device',
    focusKeyword: 'download COTTAGE app',
    secondaryKeywords: ['COTTAGE Android app', 'COTTAGE iOS app', 'dating web app'],
    keywords: ['download COTTAGE app', 'COTTAGE APK', 'COTTAGE iOS', 'COTTAGE desktop app', 'dating PWA'],
    canonicalUrl: '/download',
    ogTitle: 'Download COTTAGE for Every Device',
    ogDescription: 'Get COTTAGE on mobile, desktop, or browser with verified checksums and QR quick install.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'SoftwareApplication',
  },
  {
    id: 'route_about',
    routePath: '/about',
    pageTitle: 'About COTTAGE — Global Connections Without Borders',
    metaDescription: 'Learn how COTTAGE connects thoughtful singles across cultures with live translation, verified safety, and authentic community.',
    h1Heading: 'About COTTAGE',
    focusKeyword: 'about COTTAGE dating',
    secondaryKeywords: ['cross-cultural dating', 'verified dating community'],
    keywords: ['about COTTAGE', 'cross-cultural dating', 'verified community'],
    canonicalUrl: '/about',
    ogTitle: 'About COTTAGE',
    ogDescription: 'Global connections built on trust, real-time language translation, and authentic community.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'Organization',
  },
  {
    id: 'route_contact',
    routePath: '/contact',
    pageTitle: 'Contact COTTAGE — Support, Trust & Partnership Inquiries',
    metaDescription:
      'Reach the COTTAGE support and trust team for membership assistance, safety questions, press inquiries, or partnerships.',
    h1Heading: 'Contact COTTAGE Support & Trust Team',
    focusKeyword: 'contact COTTAGE support',
    secondaryKeywords: ['dating app support', 'COTTAGE help center'],
    keywords: ['contact COTTAGE', 'member support', 'partnerships'],
    canonicalUrl: '/contact',
    ogTitle: 'Contact COTTAGE',
    ogDescription: 'Get help with your COTTAGE account, memberships, or safety questions.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
  {
    id: 'route_advertise',
    routePath: '/advertise',
    pageTitle: 'Advertise on COTTAGE — Global Sponsorship & Banner Bookings',
    metaDescription:
      'Reach international members on COTTAGE. Book header, sidebar, homepage, video, and mobile banner placements with daily, weekly, monthly, or CPM pricing.',
    h1Heading: 'Advertise with COTTAGE',
    focusKeyword: 'advertise on COTTAGE',
    secondaryKeywords: ['banner advertising', 'international sponsorships'],
    keywords: ['advertise on COTTAGE', 'banner advertising', 'international sponsor placements', 'CPM ads'],
    canonicalUrl: '/advertise',
    ogTitle: 'Advertise on COTTAGE',
    ogDescription: 'Self-service banner & video ad booking with instant pricing and verified performance tracking.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
  {
    id: 'route_safety',
    routePath: '/safety',
    pageTitle: 'Dating Safety & Community Guidelines — COTTAGE',
    metaDescription:
      'Read COTTAGE dating safety practices, email verification standards, privacy protections, and community guidelines for safe global matching.',
    h1Heading: 'Safety & Community Guidelines',
    focusKeyword: 'online dating safety',
    secondaryKeywords: ['safe video dating', 'verified profiles'],
    keywords: ['dating safety', 'community guidelines', 'verified profiles'],
    canonicalUrl: '/safety',
    ogTitle: 'COTTAGE Safety & Community Guidelines',
    ogDescription: 'How COTTAGE protects member privacy and promotes safe, respectful international dating.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary_large_image',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
  {
    id: 'route_privacy',
    routePath: '/privacy',
    pageTitle: 'Privacy Policy — COTTAGE Dating & Social Network',
    metaDescription:
      'Understand how COTTAGE protects private emails, messages, photos, and personal data with strict isolation and member privacy controls.',
    h1Heading: 'Privacy Policy',
    focusKeyword: 'COTTAGE privacy policy',
    secondaryKeywords: ['dating privacy protection', 'private chat security'],
    keywords: ['privacy policy', 'data isolation', 'private messages'],
    canonicalUrl: '/privacy',
    ogTitle: 'COTTAGE Privacy Policy',
    ogDescription: 'Strict PII isolation, private messaging security, and user-controlled indexing preferences.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
  {
    id: 'route_terms',
    routePath: '/terms',
    pageTitle: 'Terms of Service — COTTAGE',
    metaDescription: 'Review the COTTAGE Terms of Service, age eligibility (18+), community conduct expectations, and membership policies.',
    h1Heading: 'Terms of Service',
    focusKeyword: 'COTTAGE terms of service',
    secondaryKeywords: ['membership terms', 'community conduct'],
    keywords: ['terms of service', 'age policy', 'conduct'],
    canonicalUrl: '/terms',
    ogTitle: 'COTTAGE Terms of Service',
    ogDescription: 'Platform eligibility, conduct standards, and transparent membership policies.',
    ogImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    twitterCard: 'summary',
    robotsDirective: 'index, follow',
    schemaType: 'WebPage',
  },
];

export const DEFAULT_ASO_METADATA_DATA: AsoMetadata = {
  id: 'global',
  appName: 'COTTAGE: Global Dating & Chat',
  androidShortDesc: 'International dating with live chat translation, voice & video calls.',
  androidFullDesc:
    'Meet verified members across continents on COTTAGE. Break language barriers with live translated chat in 12+ languages, crystal-clear WebRTC voice and video calls, cultural community stories, and safe global matching.',
  iosSubtitle: 'Global Dating & Live Chat',
  iosPromotionalText: 'Connect internationally with instant message translation and verified global profiles.',
  iosKeywords: 'international dating,translated chat,global singles,video call dating,ethiopian dating,social network',
  playStoreUrl: '',
  appStoreUrl: '',
  testFlightUrl: '',
  privacyPolicyUrl: '/privacy',
  supportUrl: '/safety',
  searchConsoleConnected: true,
  searchConsoleProperty: '',
  googleSearchConsoleToken: DEFAULT_GSC_TOKEN,
  ga4MeasurementId: '',
  gtmContainerId: '',
};

export const STARTER_BLOG_ARTICLES_DATA: Array<Omit<BlogArticle, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'blog_cross_cultural_conversations',
    slug: 'navigating-cross-cultural-first-conversations',
    title: 'Navigating Cross-Cultural First Conversations with Confidence',
    metaTitle: 'Cross-Cultural First Conversations: Online Dating Advice | COTTAGE',
    metaDescription:
      'Learn how curiosity, active listening, and real-time chat translation help turn language differences into genuine romantic connection.',
    focusKeyword: 'cross-cultural dating advice',
    secondaryKeywords: ['first message tips', 'translated dating chat', 'international relationships'],
    h1Heading: 'Navigating Cross-Cultural First Conversations with Confidence',
    category: 'Online Dating Advice',
    tags: ['First Messages', 'Cross-Cultural', 'Translation'],
    authorName: 'COTTAGE Editorial Team',
    publishedAt: '2026-02-14',
    readTimeMinutes: 4,
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'International couple enjoying coffee together while talking on COTTAGE',
    excerpt:
      'How curiosity, active listening, and live chat translation turn language differences into warm, memorable shared moments.',
    content: `Starting a conversation with someone in another city or country is one of the most rewarding parts of modern online dating. When backgrounds differ, small acts of genuine curiosity go much further than generic openers.

Start by referencing a specific detail from their profile—a favorite dish from home, a creative hobby, or a place they love walking on weekends. Asking open questions invites real stories instead of one-word replies.

With COTTAGE's live chat translator across Amharic, Afaan Oromo, Arabic, English, French, and Spanish, you never have to hesitate because of vocabulary gaps. Write warmly in the tone that feels most natural to you, check nuances when needed, and focus on kindness and clarity.

Finally, respect pacing across time zones. Letting someone know when you usually unwind in the evening builds effortless rhythm from the very first week.`,
    robotsDirective: 'index, follow',
    canonicalUrl: '/blog/navigating-cross-cultural-first-conversations',
    ogTitle: 'Navigating Cross-Cultural First Conversations with Confidence',
    ogDescription: 'Practical online dating advice for warm conversations across borders and languages.',
    isPublished: true,
  },
  {
    id: 'blog_first_video_date_tips',
    slug: 'preparing-for-your-first-video-date',
    title: 'Preparing for Your First Video Date Across Time Zones',
    metaTitle: 'First Video Date Tips: How to Build Real Comfort | COTTAGE',
    metaDescription:
      'Practical first-date tips for lighting, natural conversation starters, and creating comfort during a video date before meeting in person.',
    focusKeyword: 'first video date tips',
    secondaryKeywords: ['video dating advice', 'long distance first date', 'dating confidence'],
    h1Heading: 'Preparing for Your First Video Date Across Time Zones',
    category: 'First-Date Tips',
    tags: ['Video Date', 'First Date', 'Long Distance'],
    authorName: 'Hanna T.',
    publishedAt: '2026-02-20',
    readTimeMinutes: 3,
    featuredImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    featuredImageAlt: 'COTTAGE mobile and desktop video calling experience preview',
    excerpt:
      'Simple tips for warm lighting, relaxed conversation starters, and choosing the right time for your first voice or video call.',
    content: `Transitioning from text chat to a live video call brings voice tone, humor, and body language into focus—and it is one of the smartest ways to confirm genuine chemistry early.

Keep your first call short and relaxed, around 20 to 30 minutes over morning coffee or evening tea. Natural window lighting or a warm table lamp in front of you makes the call feel cozy rather than formal.

Have two light conversation topics ready—a neighborhood café you love, or a song you cannot stop replaying—while leaving plenty of room for spontaneous laughter. Remember, you can start calls safely directly inside COTTAGE without sharing your private phone number until you feel completely ready.`,
    robotsDirective: 'index, follow',
    canonicalUrl: '/blog/preparing-for-your-first-video-date',
    ogTitle: 'Preparing for Your First Video Date Across Time Zones',
    ogDescription: 'How to plan a comfortable, authentic first video date on COTTAGE.',
    isPublished: true,
  },
  {
    id: 'blog_dating_safety_checklist',
    slug: 'essential-online-dating-safety-guide',
    title: 'Essential Online Dating Safety Guide: Protecting Your Peace & Privacy',
    metaTitle: 'Online Dating Safety Guide & Privacy Checklist | COTTAGE',
    metaDescription:
      'Stay safe while meeting new people online. Learn how to guard personal financial info, keep chats on-platform, and plan safe first meetings.',
    focusKeyword: 'online dating safety guide',
    secondaryKeywords: ['safe online dating', 'dating privacy checklist', 'verified dating'],
    h1Heading: 'Essential Online Dating Safety Guide: Protecting Your Peace & Privacy',
    category: 'Dating Safety',
    tags: ['Safety', 'Privacy', 'Verification'],
    authorName: 'COTTAGE Trust & Safety Team',
    publishedAt: '2026-02-28',
    readTimeMinutes: 5,
    featuredImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    featuredImageAlt: 'COTTAGE verified privacy and safety protection shield visual',
    excerpt:
      'Clear habits for keeping personal details private, spotting early red flags, and planning safe real-world meetups.',
    content: `Authentic dating thrives when everyone feels respected and protected. Before moving conversations off a verified platform or sharing personal phone numbers, take time to build trust through consistent dialogue and in-app video calls.

Key safety principles every dater should follow:
1. Keep private details private: Never share banking info, home addresses, or IDs with someone you have not met safely.
2. Never send money: No matter how urgent or compelling a story sounds, legitimate romantic connections never require financial transfers.
3. Meet in public places: For first in-person dates, choose bright daytime cafés or busy public spots and tell a trusted friend where you are going.
4. Use block and report tools immediately: On COTTAGE, your email and personal contact records remain hidden from public discovery cards, and moderation responds quickly to any safety report.`,
    robotsDirective: 'index, follow',
    canonicalUrl: '/blog/essential-online-dating-safety-guide',
    ogTitle: 'Essential Online Dating Safety Guide',
    ogDescription: 'Essential steps to protect your privacy and stay safe when meeting singles online.',
    isPublished: true,
  },
  {
    id: 'blog_how_to_meet_new_people',
    slug: 'how-to-meet-new-people-thoughtfully',
    title: 'How to Meet New People Locally and Globally Without Burnout',
    metaTitle: 'How to Meet New People Without Dating Burnout | COTTAGE',
    metaDescription:
      'Discover how shared interests, community stories, and intentional pacing help you meet compatible people locally and internationally.',
    focusKeyword: 'how to meet new people',
    secondaryKeywords: ['intentional dating', 'cultural community', 'meet singles'],
    h1Heading: 'How to Meet New People Locally and Globally Without Burnout',
    category: 'Meeting People',
    tags: ['Community', 'Mindful Dating', 'Social Networking'],
    authorName: 'Selamawit K.',
    publishedAt: '2026-03-04',
    readTimeMinutes: 4,
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'Couple laughing outdoors over coffee after connecting on COTTAGE',
    excerpt:
      'Why focusing on shared cultural interests and thoughtful pacing outperforms endless swiping.',
    content: `Meeting new people should feel energizing, not exhausting. Instead of rushing through dozens of superficial matches, focus on two or three conversations where curiosity feels mutual.

Share authentic glimpses of everyday life in Community Stories—whether it is weekend Ethiopian coffee ceremonies, a sketchbook on a rainy afternoon, or travel photography. People who resonate with your real rhythm naturally gravitate toward deeper conversation.

Set small boundaries for your screen time and lead with honesty about what you are looking for: serious partnership, cultural friendship, or meaningful companionship.`,
    robotsDirective: 'index, follow',
    canonicalUrl: '/blog/how-to-meet-new-people-thoughtfully',
    ogTitle: 'How to Meet New People Without Dating Burnout',
    ogDescription: 'Build deeper connections through shared stories and intentional pacing.',
    isPublished: true,
  },
  {
    id: 'blog_healthy_relationship_habits',
    slug: 'building-healthy-cross-border-relationships',
    title: 'Five Habits That Build Lasting, Healthy Relationships',
    metaTitle: 'Healthy Relationship Habits for Modern Couples | COTTAGE',
    metaDescription:
      'Explore five everyday communication and empathy habits that strengthen long-term trust in local and international relationships.',
    focusKeyword: 'healthy relationship advice',
    secondaryKeywords: ['relationship communication', 'long term trust', 'modern couples'],
    h1Heading: 'Five Habits That Build Lasting, Healthy Relationships',
    category: 'Healthy Relationships',
    tags: ['Healthy Relationships', 'Communication', 'Trust'],
    authorName: 'COTTAGE Editorial Team',
    publishedAt: '2026-03-10',
    readTimeMinutes: 5,
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'Happy couple sharing a relaxed conversation together',
    excerpt:
      'Warm communication, cultural humility, and consistent small promises are the quiet foundation of lasting love.',
    content: `Healthy relationships rarely depend on grand gestures—they grow from daily consistency, emotional safety, and genuine respect for each other's heritage and goals.

1. Assume good intent when phrasing feels unfamiliar, especially across second languages.
2. Keep promises on small things—showing up on time for a scheduled video call speaks volumes.
3. Celebrate each other's traditions, music, and family values with open-minded enthusiasm.
4. Speak honestly about long-term plans early on.
5. Protect space for shared joy and laughter even during busy weeks.`,
    robotsDirective: 'index, follow',
    canonicalUrl: '/blog/building-healthy-cross-border-relationships',
    ogTitle: 'Five Habits That Build Lasting, Healthy Relationships',
    ogDescription: 'Daily habits for stronger trust and warmer communication in relationships.',
    isPublished: true,
  },
  {
    id: 'blog_addis_to_london_story',
    slug: 'from-addis-ababa-to-london-cottage-story',
    title: 'From Addis Ababa to London: A Community Story Shared with Permission',
    metaTitle: 'COTTAGE Dating Success Story: Addis Ababa to London',
    metaDescription:
      'Read how shared music, live Amharic-English chat translation, and thoughtful video calls helped two COTTAGE members build a lasting bond.',
    focusKeyword: 'dating success story',
    secondaryKeywords: ['COTTAGE couple story', 'Addis Ababa London dating', 'international match'],
    h1Heading: 'From Addis Ababa to London: A Community Story Shared with Permission',
    category: 'Success Stories',
    tags: ['Success Story', 'Addis Ababa', 'London'],
    authorName: 'Dawit & Maya (Shared with Permission)',
    publishedAt: '2026-03-18',
    readTimeMinutes: 4,
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'COTTAGE community members celebrating their connection over coffee',
    excerpt:
      'How a conversation about coffee roasting and jazz playlists grew into weekly video dinners across continents.',
    content: `Note: Published with explicit written permission from both members, using first names only to protect personal privacy.

When Dawit in Addis Ababa replied to Maya's community post about jazz vinyls and fresh Sidamo espresso in London, neither expected a casual weekend chat to turn into a deeply grounding partnership.

"Being able to switch smoothly between Amharic phrases and English while chatting made our early conversations feel effortless and heartfelt," Maya shares. After three weeks of daily voice notes and Sunday video calls, they planned their first in-person coffee walk during Dawit's autumn conference trip.

Their advice for anyone starting out: keep profiles authentic, take time to talk on video, and prioritize warmth over perfection.`,
    robotsDirective: 'index, follow',
    canonicalUrl: '/blog/from-addis-ababa-to-london-cottage-story',
    ogTitle: 'From Addis Ababa to London: A COTTAGE Community Story',
    ogDescription: 'A real international connection shared with permission on COTTAGE.',
    isPublished: true,
  },
];

export const STARTER_LOCAL_PAGES_DATA: Array<Omit<LocalLandingPage, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'local_ethiopia',
    slug: 'ethiopia',
    locationType: 'country',
    country: 'Ethiopia',
    title: 'Online Dating in Ethiopia',
    h1Heading: 'Online Dating in Ethiopia — Meet Verified Singles on COTTAGE',
    metaTitle: 'Online Dating in Ethiopia — Amharic, Oromo & Global Chat | COTTAGE',
    metaDescription:
      'Connect with verified Ethiopian singles and diaspora members worldwide on COTTAGE with native Amharic & Afaan Oromo support, live translation, and HD video calls.',
    focusKeyword: 'online dating in Ethiopia',
    secondaryKeywords: ['Ethiopian singles', 'Amharic dating app', 'Afaan Oromo chat'],
    heroSubtitle:
      'Built with native Amharic (አማርኛ) and Afaan Oromo interface support, local Telebirr/Chapa/CBE Birr compatibility, and global diaspora connections.',
    introBody:
      'Whether you live in Addis Ababa, Adama, Hawassa, Bahir Dar, or are part of the Ethiopian diaspora abroad, COTTAGE creates a respectful space for serious relationships, friendship, and cultural exchange.',
    culturalHighlights: [
      'Full interface localization in English, Amharic (አማርኛ), and Afaan Oromo.',
      'Real-time chat translator lets diaspora and local members communicate naturally.',
      'Transparent free plan plus local ETB payment options alongside PayPal.',
    ],
    safetyTips: [
      'Every member verifies their email address before entering member discovery.',
      'Private phone numbers and emails are isolated and never published publicly.',
      'Meet in welcoming daytime cafés and verify comfort first with in-app WebRTC video calls.',
    ],
    faqJson: [
      {
        question: 'Can I use COTTAGE in Amharic or Afaan Oromo?',
        answer: 'Yes. Switch the app language anytime between English, Amharic, and Afaan Oromo, and translate chat messages live.',
      },
      {
        question: 'Is there a free plan in Ethiopia?',
        answer: 'Yes. Joining COTTAGE, creating a profile, browsing matches, and starting intro chats are available on the Free Forever plan.',
      },
    ],
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'Ethiopian singles connecting warmly over coffee on COTTAGE',
    robotsDirective: 'index, follow',
    isPublished: true,
  },
  {
    id: 'local_addis_ababa',
    slug: 'addis-ababa',
    locationType: 'city',
    city: 'Addis Ababa',
    country: 'Ethiopia',
    title: 'Meet Singles in Addis Ababa',
    h1Heading: 'Meet Singles in Addis Ababa — Authentic Connections on COTTAGE',
    metaTitle: 'Meet Singles in Addis Ababa — Verified Dating & Video Chat | COTTAGE',
    metaDescription:
      'Meet thoughtful singles in Addis Ababa on COTTAGE. Browse verified profiles, chat in Amharic, Afaan Oromo, or English, and enjoy HD video calls.',
    focusKeyword: 'meet singles in Addis Ababa',
    secondaryKeywords: ['Addis Ababa dating', 'Ethiopia dating app', 'Bole singles'],
    heroSubtitle:
      'Connect across Bole, Kazanchis, Piassa, and the wider Addis Ababa community with warm design and privacy-first matching.',
    introBody:
      'Addis Ababa is a vibrant crossroads of art, coffee culture, diplomacy, and technology. COTTAGE brings together thoughtful professionals, creatives, and students seeking sincere local and international relationships.',
    culturalHighlights: [
      'Filter discovery by city, spoken languages, and relationship intent.',
      'Share neighborhood stories and cultural moments in Community Stories.',
      'Seamless mobile PWA and desktop access designed for fast connections.',
    ],
    safetyTips: [
      'Verify vibes over a brief in-app video date before planning coffee in town.',
      'Keep your personal phone number private until mutual trust is clear.',
    ],
    faqJson: [
      {
        question: 'How does COTTAGE protect privacy for Addis Ababa members?',
        answer: 'Your email, birthday, and private messages are never visible publicly or indexed by search engines.',
      },
    ],
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'Singles meeting for coffee in Addis Ababa through COTTAGE',
    robotsDirective: 'index, follow',
    isPublished: true,
  },
  {
    id: 'local_nairobi',
    slug: 'nairobi',
    locationType: 'city',
    city: 'Nairobi',
    country: 'Kenya',
    title: 'Online Dating in Nairobi',
    h1Heading: 'Online Dating in Nairobi — Connect Locally & Across Borders',
    metaTitle: 'Online Dating in Nairobi — Meet Verified Kenyan Singles | COTTAGE',
    metaDescription:
      'Discover genuine connections in Nairobi on COTTAGE. Chat seamlessly with live Swahili & English translation, HD voice/video calls, and email-verified members.',
    focusKeyword: 'online dating in Nairobi',
    secondaryKeywords: ['Nairobi singles', 'Kenya dating site', 'Swahili English chat'],
    heroSubtitle:
      'Designed for Nairobi creatives, founders, and thoughtful singles open to East African and international connection.',
    introBody:
      'From Westlands cafés to Kilimani art spaces and global friendships beyond Kenya, COTTAGE makes it simple to meet verified singles who share your curiosity and values.',
    culturalHighlights: [
      'Live chat translation supporting Swahili, English, French, Amharic, and 12+ languages.',
      'Zero fake bot clutter with mandatory email verification on sign-up.',
      'Start free and connect via voice or video right inside the browser or mobile app.',
    ],
    safetyTips: [
      'Use in-app audio/video calling to build comfort safely before meeting.',
      'Report suspicious behavior with one click directly to COTTAGE moderation.',
    ],
    faqJson: [
      {
        question: 'Does COTTAGE support Swahili message translation?',
        answer: 'Yes! Real-time message translation includes Swahili alongside English, Amharic, Arabic, French, and more.',
      },
    ],
    featuredImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
    featuredImageAlt: 'COTTAGE mobile dating and chat experience for Nairobi members',
    robotsDirective: 'index, follow',
    isPublished: true,
  },
  {
    id: 'local_london',
    slug: 'london',
    locationType: 'city',
    city: 'London',
    country: 'United Kingdom',
    title: 'Meet Singles in London',
    h1Heading: 'Meet Singles in London — Multicultural & International Dating',
    metaTitle: 'Meet Singles in London — International & Cultural Dating | COTTAGE',
    metaDescription:
      'Meet open-minded singles in London on COTTAGE. Connect across cultures with verified profiles, real-time translated messaging, and HD video dates.',
    focusKeyword: 'meet singles in London',
    secondaryKeywords: ['London international dating', 'multicultural singles UK', 'video dating London'],
    heroSubtitle:
      'Connecting cosmopolitan Londoners and global diaspora communities who value warmth, culture, and authentic conversation.',
    introBody:
      'London brings together cultures and languages from every corner of the world. COTTAGE helps singles across Greater London meet partners who value thoughtful communication, heritage, and meaningful relationships.',
    culturalHighlights: [
      'Multilingual support across English, French, Spanish, Arabic, Amharic, and more.',
      'Verified member discovery focused on real intentions rather than endless swiping.',
      'Free Forever tier plus flexible GBP/USD PayPal membership options.',
    ],
    safetyTips: [
      'Enjoy an easy 20-minute video call on COTTAGE before scheduling a first walk in London.',
      'Control your visibility anytime from Profile & Privacy Settings.',
    ],
    faqJson: [
      {
        question: 'Can I pay in GBP on COTTAGE?',
        answer: 'Yes. Members in the UK can choose GBP, EUR, or USD seamlessly when upgrading.',
      },
    ],
    featuredImage: '/assets/aistudio/hero_cottage_couple_1795853937940.jpg',
    featuredImageAlt: 'Multicultural couple smiling on a date in London via COTTAGE',
    robotsDirective: 'index, follow',
    isPublished: true,
  },
];
