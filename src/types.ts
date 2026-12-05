import type { Timestamp } from 'firebase/firestore';

export type MembershipTier = 'free' | 'gold' | 'platinum' | 'vip';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid';
export type UILanguage = 'en' | 'am' | 'om' | 'ar' | 'fr' | 'es';
export type CurrencyCode = 'USD' | 'ETB' | 'EUR' | 'GBP' | 'KES' | 'AED';
export type BillingCycle = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export type AdminPermission =
  | 'view_analytics'
  | 'manage_users'
  | 'suspend_users'
  | 'manage_pricing'
  | 'manage_coupons'
  | 'manage_payments'
  | 'issue_refunds'
  | 'manage_gateways'
  | 'manage_subscriptions'
  | 'moderate_reports'
  | 'manage_support'
  | 'manage_settings'
  | 'manage_seo'
  | 'manage_roles'
  | 'view_audit_logs'
  | 'send_broadcasts'
  | 'manage_ads'
  | 'manage_emails'
  | 'manage_releases';

export type PaymentGatewayProvider =
  | 'paypal'
  | 'chapa'
  | 'telebirr'
  | 'ebirr'
  | 'cbe_birr'
  | 'custom';

export type AppPage =
  | 'home'
  | 'discover'
  | 'matches'
  | 'messages'
  | 'community'
  | 'membership'
  | 'profile'
  | 'admin'
  | 'about'
  | 'contact'
  | 'features'
  | 'safety'
  | 'blog'
  | 'blog_post'
  | 'local_seo'
  | 'privacy'
  | 'terms'
  | 'download'
  | 'advertise'
  | 'verify_email';

export interface PublicProfile {
  uid: string;
  displayName: string;
  age: number;
  gender?: string;
  lookingFor?: string;
  city?: string;
  country: string;
  bio?: string;
  interests?: string[];
  languages?: string[];
  intent?: string;
  photoUrl?: string;
  photos?: string[];
  verified?: boolean;
  membershipTier: MembershipTier;
  isOnline: boolean;
  lastSeen?: Timestamp | Date | null;
  referralCode?: string;
  isHidden: boolean;
  allowPublicIndexing?: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface PrivateAccount {
  uid: string;
  email: string;
  phone?: string;
  dateOfBirth?: string;
  role: 'user' | 'admin';
  adminRoleId?: string;
  paymentStatus: PaymentStatus;
  membershipTier: MembershipTier;
  activePlanId?: string;
  activeSubscriptionId?: string;
  freeMessagesUsed: number;
  coins: number;
  referredBy?: string;
  profileCompleted: boolean;
  emailVerified?: boolean;
  suspended: boolean;
  preferredLanguage?: UILanguage;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AdminRole {
  id: string;
  name: string;
  description: string;
  permissions: AdminPermission[];
  isSystem: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
  updatedBy?: string;
}

export interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  roleId: string;
  roleName: string;
  permissions: AdminPermission[];
  isActive: boolean;
  requireStepUpAuth: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
  assignedBy?: string;
}

export interface AppSettings {
  siteName?: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  appIconUrl?: string;
  faviconUrl?: string;
  contactEmail?: string;
  supportPhone?: string;
  socialLinks?: {
    instagram?: string;
    twitter?: string;
    facebook?: string;
    tiktok?: string;
    telegram?: string;
    youtube?: string;
  };
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  defaultTheme?: 'light' | 'dark';
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  registrationOpen: boolean;
  requireEmailVerification?: boolean;
  requirePaymentAfterVerify: boolean;
  freeMessageLimit: number;
  translatorEnabled: boolean;
  defaultLanguage: UILanguage;
  supportedLanguages?: UILanguage[];
  defaultCurrency?: CurrencyCode;
  supportedCurrencies?: CurrencyCode[];
  etbPerUsdRate?: number;
  timezone?: string;
  minimumAge?: number;
  emailNotificationsEnabled?: boolean;
  pushNotificationsEnabled?: boolean;
  renewalReminderDays?: number;
  termsContent?: string;
  privacyContent?: string;
  communityGuidelines?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoOgImage?: string;
  seoIndexingEnabled?: boolean;
  googleSearchConsoleToken?: string;
  gtmContainerId?: string;
  robotsCustomRules?: string;
  organizationUrl?: string;
  paypalLink: string;
  paypalHostedButtonId: string;
  inviteMessage?: string;
  updatedAt?: Timestamp | Date | null;
  updatedBy?: string;
}

export interface PricingPlan {
  id: string;
  tierKey: MembershipTier;
  name: string;
  audience: string;
  description: string;
  billingCycle: BillingCycle;
  currency: CurrencyCode;
  price: number;
  etbPrice: number;
  isActive: boolean;
  isFeatured: boolean;
  sortOrder: number;
  freeTrialEnabled: boolean;
  trialDays: number;
  promoLabel?: string;
  promoDiscountPercent?: number;
  promoExpiresAt?: string;
  taxPercent: number;
  serviceFeePercent: number;
  processingFeePercent: number;
  processingFeeFixed: number;
  autoRenewDefault: boolean;
  renewalPolicy: string;
  cancellationPolicy: string;
  refundPolicy: string;
  refundWindowDays: number;
  applyPriceChangesToExisting: 'grandfathered' | 'with_notice_consent';
  features: string[];
  lastEditedBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface CouponCode {
  id: string;
  code: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  currency: CurrencyCode;
  maxUses: number;
  usedCount: number;
  validUntil?: string;
  applicablePlanIds: string[];
  isActive: boolean;
  createdBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface PaymentGatewayConfig {
  id: string;
  provider: PaymentGatewayProvider;
  displayName: string;
  enabled: boolean;
  mode: 'sandbox' | 'live';
  supportedCurrencies: CurrencyCode[];
  merchantId?: string;
  publicKey?: string;
  hostedLink?: string;
  hostedButtonId?: string;
  accountNumber?: string;
  webhookUrl?: string;
  secretEnvKeys: string[];
  supportsRefunds: boolean;
  supportsWebhooks: boolean;
  instructions?: string;
  updatedBy?: string;
  updatedAt?: Timestamp | Date | null;
}

export interface SubscriptionRecord {
  id: string;
  uid: string;
  userEmail: string;
  userName?: string;
  planId: string;
  planName: string;
  tierKey: MembershipTier;
  billingCycle: BillingCycle;
  currency: CurrencyCode;
  lockedPrice: number;
  status: 'active' | 'trialing' | 'past_due' | 'suspended' | 'cancelled' | 'expired';
  autoRenew: boolean;
  priceChangeConsentStatus: 'grandfathered' | 'pending_consent' | 'accepted';
  gateway: PaymentGatewayProvider | 'admin_manual';
  currentPeriodStart?: Timestamp | Date | null;
  currentPeriodEnd?: Timestamp | Date | null;
  trialEndsAt?: Timestamp | Date | null;
  cancelledAt?: Timestamp | Date | null;
  cancelReason?: string;
  lastPaymentId?: string;
  updatedBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface PaymentRecord {
  id: string;
  idempotencyKey: string;
  uid: string;
  userEmail: string;
  userName?: string;
  subscriptionId?: string;
  planId: string;
  planName: string;
  tierKey: MembershipTier;
  gateway: PaymentGatewayProvider | 'admin_manual';
  gatewayTxId: string;
  currency: CurrencyCode;
  baseAmount: number;
  discountAmount: number;
  couponCode?: string;
  taxAmount: number;
  serviceFeeAmount: number;
  processingFeeAmount: number;
  totalAmount: number;
  refundedAmount: number;
  status: 'pending' | 'completed' | 'failed' | 'refunded' | 'partially_refunded';
  verificationMethod: 'server_api' | 'webhook' | 'admin_verified';
  verifiedBy?: string;
  receiptNumber: string;
  notes?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface RefundRecord {
  id: string;
  paymentId: string;
  subscriptionId?: string;
  uid: string;
  userEmail: string;
  gateway: PaymentGatewayProvider | 'admin_manual';
  gatewayRefundId?: string;
  currency: CurrencyCode;
  amount: number;
  reason: string;
  status: 'processed' | 'pending' | 'failed';
  issuedBy: string;
  createdAt?: Timestamp | Date | null;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType:
    | 'pricingPlan'
    | 'coupon'
    | 'platformSettings'
    | 'paymentGateway'
    | 'subscription'
    | 'payment'
    | 'refund'
    | 'adminRole'
    | 'adminUser'
    | 'user'
    | 'report'
    | 'supportTicket'
    | 'adPlacement'
    | 'adCampaign'
    | 'adNetwork'
    | 'emailTemplate'
    | 'emailCampaign'
    | 'seoConfig'
    | 'seoRedirect'
    | 'blogArticle'
    | 'localLandingPage'
    | 'seoAudit'
    | 'appRelease';
  targetId: string;
  summary: string;
  oldValue?: string;
  newValue?: string;
  createdAt?: Timestamp | Date | null;
}

export interface UserNotification {
  id: string;
  targetUid: string;
  title: string;
  body: string;
  type: 'subscription' | 'payment' | 'renewal_reminder' | 'refund' | 'support' | 'system';
  read: boolean;
  actionPage?: AppPage;
  createdAt?: Timestamp | Date | null;
}

export interface SupportTicket {
  id: string;
  uid: string;
  userEmail: string;
  userName?: string;
  subject: string;
  category: 'billing' | 'account' | 'safety' | 'technical' | 'other';
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  message: string;
  adminReply?: string;
  assignedTo?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AdminMessage {
  id: string;
  senderUid: string;
  senderName?: string;
  targetUid: string;
  title: string;
  body: string;
  category: 'announcement' | 'direct' | 'payment';
  createdAt?: Timestamp | Date | null;
}

export interface SwipeAction {
  fromUid: string;
  toUid: string;
  action: 'like' | 'pass' | 'superlike';
  createdAt?: Timestamp | Date | null;
}

export interface MatchRecord {
  id: string;
  userA: string;
  userB: string;
  participants: string[];
  lastMessage?: string;
  lastMessageAt?: Timestamp | Date | null;
  lastMessageSenderId?: string;
  lastMessageIsRead?: boolean;
  lastMessageReadBy?: string[];
  createdAt?: Timestamp | Date | null;
}

export interface ChatMessage {
  id: string;
  matchId: string;
  senderId: string;
  recipientId: string;
  text?: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video' | 'audio' | 'gift';
  giftName?: string;
  isRead: boolean;
  readBy: string[];
  read?: boolean;
  createdAt?: Timestamp | Date | null;
}

export interface CallSession {
  callId: string;
  callerId: string;
  callerName?: string;
  callerPhoto?: string;
  calleeId: string;
  calleeName?: string;
  calleePhoto?: string;
  callType: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'declined';
  offer?: string;
  answer?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorPhoto?: string;
  authorCountry?: string;
  caption: string;
  mediaUrl?: string;
  mediaType: 'text' | 'image' | 'video';
  category: 'story' | 'travel' | 'culture' | 'language' | 'meetup';
  likesCount: number;
  commentsCount: number;
  createdAt?: Timestamp | Date | null;
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt?: Timestamp | Date | null;
}

export interface PaymentSubmission {
  id: string;
  uid: string;
  userEmail: string;
  userName?: string;
  plan: MembershipTier;
  planId?: string;
  planName?: string;
  gateway?: PaymentGatewayProvider;
  currency?: CurrencyCode;
  couponCode?: string;
  amountUsd: number;
  totalAmount?: number;
  paypalTransactionId: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface SafetyReport {
  id: string;
  reporterId: string;
  reportedUid: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export const TRANSLATION_LANGUAGES: Array<{ code: string; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'am', label: 'Amharic', native: 'አማርኛ' },
  { code: 'om', label: 'Afaan Oromo', native: 'Afaan Oromoo' },
  { code: 'ar', label: 'Arabic', native: 'العربية' },
  { code: 'fr', label: 'French', native: 'Français' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'de', label: 'German', native: 'Deutsch' },
  { code: 'it', label: 'Italian', native: 'Italiano' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'zh', label: 'Chinese', native: '中文' },
  { code: 'ja', label: 'Japanese', native: '日本語' },
  { code: 'sw', label: 'Swahili', native: 'Kiswahili' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
];

export const ALL_ADMIN_PERMISSIONS: Array<{
  key: AdminPermission;
  label: string;
  group: 'Analytics & Users' | 'Pricing & Billing' | 'Moderation & Support' | 'Platform & Security';
}> = [
  { key: 'view_analytics', label: 'View Analytics & Reports', group: 'Analytics & Users' },
  { key: 'manage_users', label: 'Manage User Accounts', group: 'Analytics & Users' },
  { key: 'suspend_users', label: 'Suspend / Unsuspend Users', group: 'Analytics & Users' },
  { key: 'manage_pricing', label: 'Manage Pricing Plans', group: 'Pricing & Billing' },
  { key: 'manage_coupons', label: 'Manage Coupons & Offers', group: 'Pricing & Billing' },
  { key: 'manage_payments', label: 'Verify & Manage Payments', group: 'Pricing & Billing' },
  { key: 'issue_refunds', label: 'Issue Refunds', group: 'Pricing & Billing' },
  { key: 'manage_gateways', label: 'Configure Payment Gateways', group: 'Pricing & Billing' },
  { key: 'manage_subscriptions', label: 'Manage Subscriptions', group: 'Pricing & Billing' },
  { key: 'moderate_reports', label: 'Moderate Safety Reports', group: 'Moderation & Support' },
  { key: 'manage_support', label: 'Handle Support Tickets', group: 'Moderation & Support' },
  { key: 'send_broadcasts', label: 'Send Broadcasts & Alerts', group: 'Moderation & Support' },
  { key: 'manage_settings', label: 'Edit Platform Settings', group: 'Platform & Security' },
  { key: 'manage_seo', label: 'Manage SEO, ASO & Redirects', group: 'Platform & Security' },
  { key: 'manage_ads', label: 'Manage Advertising & Revenue', group: 'Pricing & Billing' },
  { key: 'manage_emails', label: 'Manage Emails & Campaigns', group: 'Platform & Security' },
  { key: 'manage_releases', label: 'Manage App Releases & Downloads', group: 'Platform & Security' },
  { key: 'manage_roles', label: 'Manage Admin Roles & Users', group: 'Platform & Security' },
  { key: 'view_audit_logs', label: 'View Audit Logs', group: 'Platform & Security' },
];

/* =================== ADVERTISING MODULE =================== */
export type AdPlacementSlotKey =
  | 'top_header_banner'
  | 'homepage_hero'
  | 'left_sidebar'
  | 'right_sidebar'
  | 'middle_content'
  | 'bottom_footer'
  | 'popup_overlay'
  | 'floating_corner'
  | 'video_banner'
  | 'mobile_top_banner'
  | 'mobile_bottom_banner'
  | 'mobile_in_feed';

export type AdPricingModel = 'daily' | 'weekly' | 'monthly' | 'cpm';

export type AdCampaignStatus =
  | 'draft'
  | 'pending_payment'
  | 'paid'
  | 'pending_approval'
  | 'approved'
  | 'scheduled'
  | 'active'
  | 'paused'
  | 'rejected'
  | 'completed'
  | 'expired'
  | 'cancelled'
  | 'refunded';

export interface AdPlacement {
  id: string;
  slotKey: AdPlacementSlotKey;
  name: string;
  description: string;
  deviceTarget: 'all' | 'desktop' | 'mobile';
  recommendedDimensions: string;
  allowedMediaTypes: Array<'image' | 'gif' | 'video'>;
  maxAdsRotating: number;
  rotationMode: 'equal' | 'weighted';
  imageFit: 'cover' | 'contain';
  enabled: boolean;
  dailyPriceUsd: number;
  weeklyPriceUsd: number;
  monthlyPriceUsd: number;
  cpmPriceUsd: number;
  popupDelaySeconds?: number;
  popupFrequencyHours?: number;
  sortOrder: number;
  updatedBy?: string;
  updatedAt?: Timestamp | Date | null;
}

export interface AdvertiserProfile {
  uid: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone?: string;
  websiteUrl?: string;
  billingCountry?: string;
  taxId?: string;
  isSuspended?: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AdCampaign {
  id: string;
  advertiserUid: string;
  advertiserEmail: string;
  companyName: string;
  placementId: string;
  slotKey: AdPlacementSlotKey;
  placementName: string;
  title: string;
  headline?: string;
  ctaLabel?: string;
  targetUrl: string;
  openInNewTab: boolean;
  mediaUrl: string;
  mediaType: 'image' | 'gif' | 'video';
  deviceVisibility: Array<'desktop' | 'tablet' | 'mobile'>;
  pricingModel: AdPricingModel;
  durationCount: number; // days, weeks, months, or thousands of impressions for cpm
  targetImpressions?: number;
  weight: number;
  currency: CurrencyCode;
  baseAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  couponCode?: string;
  paymentGateway?: PaymentGatewayProvider | 'admin_manual';
  paymentReference?: string;
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'refunded';
  status: AdCampaignStatus;
  rejectionReason?: string;
  startDate: string; // ISO YYYY-MM-DD
  endDate: string; // ISO YYYY-MM-DD
  impressions: number;
  clicks: number;
  invoiceNumber: string;
  approvedBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AdNetworkSettings {
  id: string;
  adsenseEnabled: boolean;
  adsenseClientId: string;
  adsenseApprovalStatus: 'not_configured' | 'pending_review' | 'approved';
  admobEnabled: boolean;
  admobAppId: string;
  admobBannerUnitId: string;
  admobInterstitialUnitId: string;
  adRevenueTaxPercent: number;
  autoApprovePaidAds: boolean;
  bannedKeywords: string[];
  updatedBy?: string;
  updatedAt?: Timestamp | Date | null;
}

/* =================== EMAIL MANAGEMENT MODULE =================== */
export type EmailProviderType =
  | 'smtp'
  | 'gmail_smtp'
  | 'brevo'
  | 'sendgrid'
  | 'mailgun'
  | 'amazon_ses'
  | 'resend';

export type EmailTemplateKey =
  | 'verify_email'
  | 'resend_verification'
  | 'welcome'
  | 'password_reset'
  | 'login_security_alert'
  | 'payment_receipt'
  | 'subscription_activated'
  | 'renewal_reminder'
  | 'ad_booking_received'
  | 'ad_approved'
  | 'ad_rejected'
  | 'ad_expiring'
  | 'newsletter_campaign'
  | 'account_notice';

export interface EmailTemplate {
  id: string;
  key: EmailTemplateKey;
  name: string;
  category: 'transactional' | 'billing' | 'advertising' | 'marketing' | 'system';
  subject: string;
  htmlBody: string;
  textBody: string;
  placeholders: string[];
  isActive: boolean;
  updatedBy?: string;
  updatedAt?: Timestamp | Date | null;
}

export interface EmailSubscriber {
  id: string;
  uid?: string;
  email: string;
  displayName?: string;
  language?: UILanguage;
  status: 'subscribed' | 'unsubscribed' | 'bounced';
  source: 'signup' | 'footer' | 'admin' | 'advertiser';
  marketingConsent: boolean;
  consentTimestamp?: string;
  unsubscribeToken?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface EmailCampaign {
  id: string;
  name: string;
  subject: string;
  htmlBody: string;
  textBody: string;
  audienceSegment: 'all_subscribers' | 'verified_members' | 'premium_members' | 'advertisers';
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed';
  scheduledFor?: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  createdBy: string;
  sentAt?: Timestamp | Date | null;
  createdAt?: Timestamp | Date | null;
}

export interface EmailLog {
  id: string;
  recipientEmail: string;
  templateKey?: EmailTemplateKey | string;
  campaignId?: string;
  subject: string;
  provider: string;
  status: 'sent' | 'failed' | 'queued';
  messageId?: string;
  errorMessage?: string;
  createdAt?: Timestamp | Date | null;
}

/* =================== SEO & ASO MODULE =================== */
export interface SeoRouteConfig {
  id: string;
  routePath: string;
  pageTitle: string;
  metaDescription: string;
  h1Heading?: string;
  focusKeyword?: string;
  secondaryKeywords?: string[];
  keywords: string[];
  canonicalUrl: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  twitterCard: 'summary' | 'summary_large_image';
  robotsDirective: 'index, follow' | 'noindex, nofollow' | 'noindex, follow';
  schemaType: 'WebApplication' | 'WebPage' | 'Organization' | 'FAQPage' | 'BlogPosting' | 'SoftwareApplication';
  faqJson?: Array<{ question: string; answer: string }>;
  lastModified?: string;
  updatedBy?: string;
  updatedAt?: Timestamp | Date | null;
}

export interface SeoRedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  hitsCount: number;
  createdBy?: string;
  createdAt?: Timestamp | Date | null;
}

export interface AsoMetadata {
  id: string;
  appName: string;
  androidShortDesc: string;
  androidFullDesc: string;
  iosSubtitle: string;
  iosPromotionalText: string;
  iosKeywords: string;
  playStoreUrl: string;
  appStoreUrl: string;
  testFlightUrl: string;
  privacyPolicyUrl: string;
  supportUrl: string;
  searchConsoleConnected: boolean;
  searchConsoleProperty?: string;
  googleSearchConsoleToken?: string;
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  sitemapLastSubmittedAt?: string;
  updatedBy?: string;
  updatedAt?: Timestamp | Date | null;
}

export type BlogCategory =
  | 'Online Dating Advice'
  | 'Relationship Advice'
  | 'First-Date Tips'
  | 'Dating Safety'
  | 'Meeting People'
  | 'Healthy Relationships'
  | 'Success Stories';

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  focusKeyword: string;
  secondaryKeywords: string[];
  h1Heading: string;
  category: BlogCategory;
  tags: string[];
  authorName: string;
  publishedAt: string;
  readTimeMinutes: number;
  featuredImage: string;
  featuredImageAlt: string;
  excerpt: string;
  content: string;
  robotsDirective: 'index, follow' | 'noindex, nofollow';
  canonicalUrl?: string;
  ogTitle?: string;
  ogDescription?: string;
  isPublished: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
  updatedBy?: string;
}

export interface LocalLandingPage {
  id: string;
  slug: string;
  locationType: 'country' | 'city';
  city?: string;
  country: string;
  title: string;
  h1Heading: string;
  metaTitle: string;
  metaDescription: string;
  focusKeyword: string;
  secondaryKeywords: string[];
  heroSubtitle: string;
  introBody: string;
  culturalHighlights: string[];
  safetyTips: string[];
  faqJson: Array<{ question: string; answer: string }>;
  featuredImage: string;
  featuredImageAlt: string;
  robotsDirective: 'index, follow' | 'noindex, nofollow';
  isPublished: boolean;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
  updatedBy?: string;
}

export interface SeoAuditIssue {
  id: string;
  routePath: string;
  severity: 'critical' | 'warning' | 'info';
  category:
    | 'title'
    | 'description'
    | 'h1'
    | 'canonical'
    | 'images'
    | 'links'
    | 'schema'
    | 'mobile'
    | 'sitemap'
    | 'robots'
    | 'privacy'
    | 'speed';
  message: string;
  recommendation: string;
}

export interface SeoAuditReport {
  id: string;
  score: number;
  checkedRoutes: number;
  passedChecks: number;
  totalChecks: number;
  issues: SeoAuditIssue[];
  sitemapValid: boolean;
  sitemapUrlCount: number;
  robotsValid: boolean;
  gscTokenPresent: boolean;
  duplicateTitles: string[];
  brokenLinks: Array<{ sourceRoute: string; href: string; status: number }>;
  auditedAt: string;
}

export interface SeoAnalyticsSummary {
  totalPageviews: number;
  organicVisits: number;
  organicSignups: number;
  totalSignups: number;
  conversionRatePct: number;
  searchConsoleConfigured: boolean;
  ga4Configured: boolean;
  gtmConfigured: boolean;
  topSources: Array<{ source: string; visits: number }>;
  topLandingPages: Array<{ path: string; visits: number; organicVisits: number }>;
  dailyTrend: Array<{ date: string; visits: number; organic: number; signups: number }>;
}

/* =================== APP RELEASES & DOWNLOAD MODULE =================== */
export type AppPlatformKey =
  | 'android_apk'
  | 'android_play'
  | 'ios_appstore'
  | 'ios_testflight'
  | 'windows_exe'
  | 'windows_msix'
  | 'macos_dmg_arm'
  | 'macos_dmg_intel'
  | 'linux_appimage'
  | 'linux_deb'
  | 'linux_rpm'
  | 'chromebook_pwa';

export interface AppRelease {
  id: string;
  platform: AppPlatformKey;
  platformLabel: string;
  version: string;
  buildNumber: string;
  channel: 'stable' | 'beta';
  fileName?: string;
  downloadUrl: string;
  storeUrl?: string;
  fileSizeBytes: number;
  sha256Checksum: string;
  minOsRequirement: string;
  releaseNotes: string;
  isLatest: boolean;
  isRecommended: boolean;
  isPublished: boolean;
  downloadsCount: number;
  uploadedBy?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface AppDownloadLog {
  id: string;
  releaseId: string;
  platform: AppPlatformKey;
  version: string;
  detectedOs: string;
  detectedBrowser: string;
  createdAt?: Timestamp | Date | null;
}

export type UserFileCategory =
  | 'profile_photo'
  | 'community_media'
  | 'chat_media'
  | 'voice_note'
  | 'ad_creative'
  | 'platform_asset'
  | 'app_release'
  | 'user_file';

export interface UserFileMetadata {
  id: string;
  uid: string;
  fileName: string;
  originalName: string;
  storagePath: string;
  downloadUrl: string;
  contentType: string;
  mediaType: 'image' | 'video' | 'audio' | 'gif' | 'binary' | 'file';
  size: number;
  category: UserFileCategory;
  sha256Checksum?: string;
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

