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
  | 'send_broadcasts';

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
  | 'safety'
  | 'blog'
  | 'privacy'
  | 'terms';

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
    | 'supportTicket';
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
  { key: 'manage_seo', label: 'Manage SEO & Metadata', group: 'Platform & Security' },
  { key: 'manage_roles', label: 'Manage Admin Roles & Users', group: 'Platform & Security' },
  { key: 'view_audit_logs', label: 'View Audit Logs', group: 'Platform & Security' },
];
