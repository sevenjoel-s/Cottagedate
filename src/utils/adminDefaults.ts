import { collection, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  AdminRole,
  AppSettings,
  AuditLog,
  BillingCycle,
  CurrencyCode,
  PaymentGatewayConfig,
  PricingPlan,
} from '../types';

export const DEFAULT_PLATFORM_SETTINGS: AppSettings = {
  siteName: 'COTTAGE',
  tagline: 'Meet People. Build Connections. Find Your Story.',
  description:
    'International dating and social networking platform with live translated chat, voice & video calling, and verified global members.',
  logoUrl: '/assets/aistudio/Cottage_Dating_logo-removebg-preview_d931e52e.png',
  appIconUrl: '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png',
  faviconUrl: '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png',
  contactEmail: 'support@cottage.app',
  supportPhone: '+251 900 000 000',
  socialLinks: {
    instagram: '',
    twitter: '',
    facebook: '',
    tiktok: '',
    telegram: '',
    youtube: '',
  },
  primaryColor: '#5B3CC4',
  secondaryColor: '#F36B8F',
  accentColor: '#FFB45C',
  defaultTheme: 'light',
  maintenanceMode: false,
  maintenanceMessage: 'We are performing scheduled platform updates. Please check back shortly.',
  registrationOpen: true,
  requireEmailVerification: true,
  requirePaymentAfterVerify: true,
  freeMessageLimit: 3,
  translatorEnabled: true,
  defaultLanguage: 'en',
  supportedLanguages: ['en', 'am', 'om', 'ar', 'fr', 'es'],
  defaultCurrency: 'USD',
  supportedCurrencies: ['USD', 'ETB', 'EUR', 'GBP'],
  etbPerUsdRate: 125,
  timezone: 'Africa/Addis_Ababa',
  minimumAge: 18,
  emailNotificationsEnabled: true,
  pushNotificationsEnabled: true,
  renewalReminderDays: 3,
  termsContent:
    'You must be at least 18 years old to register and participate on COTTAGE. Respectful conduct, authentic representation, and compliance with community safety standards are required at all times. Subscription price changes apply only to new purchases or renewals after advance notice and consent.',
  privacyContent:
    'COTTAGE isolates personally identifiable account information (email address, phone, payment verification records) from public discovery profiles. Only authenticated members can view discovery profiles, and private chat messages and WebRTC call signals are accessible strictly to conversation participants.',
  communityGuidelines:
    'Treat every member with respect across cultures and languages. Harassment, impersonation, financial solicitation, or spam will result in immediate account suspension.',
  seoTitle: 'COTTAGE — Meet People. Build Connections. Find Your Story.',
  seoDescription:
    'COTTAGE is an international dating and social networking platform with real-time translated chat, live voice & video calling, community stories, and verified global members.',
  seoOgImage: '/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png',
  seoIndexingEnabled: true,
  paypalLink: 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU',
  paypalHostedButtonId: 'E5UA4KSL9FVFU',
  inviteMessage:
    'Join me on COTTAGE — an international dating & social network with live chat translation and video calls!',
};

export const STARTER_PRICING_PLANS: Array<Omit<PricingPlan, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'plan_gold_monthly',
    tierKey: 'gold',
    name: 'Gold',
    audience: 'For active global daters',
    description: 'Unlimited real-time messaging, live translation, and HD voice & video calls.',
    billingCycle: 'monthly',
    currency: 'USD',
    price: 9.99,
    etbPrice: 1249,
    isActive: true,
    isFeatured: false,
    sortOrder: 1,
    freeTrialEnabled: false,
    trialDays: 0,
    promoLabel: '',
    promoDiscountPercent: 0,
    promoExpiresAt: '',
    taxPercent: 0,
    serviceFeePercent: 0,
    processingFeePercent: 0,
    processingFeeFixed: 0,
    autoRenewDefault: true,
    renewalPolicy: 'Renews automatically at the locked rate unless cancelled prior to renewal date.',
    cancellationPolicy: 'Cancel any time; access continues until the end of the billing cycle.',
    refundPolicy: 'Eligible for full refund within 7 days if no premium features were abused.',
    refundWindowDays: 7,
    applyPriceChangesToExisting: 'grandfathered',
    features: [
      'Unlimited real-time messaging',
      'Live AI chat translation across 12+ languages',
      'HD Voice & Video calls with matches',
      'Verified Member badge eligibility',
    ],
  },
  {
    id: 'plan_premium_monthly',
    tierKey: 'platinum',
    name: 'Premium',
    audience: 'For frequent travelers & multilingual explorers',
    description: 'Everything in Gold plus priority Discover placement and auto-translation.',
    billingCycle: 'monthly',
    currency: 'USD',
    price: 14.99,
    etbPrice: 1875,
    isActive: true,
    isFeatured: true,
    sortOrder: 2,
    freeTrialEnabled: true,
    trialDays: 3,
    promoLabel: 'Most Popular',
    promoDiscountPercent: 0,
    promoExpiresAt: '',
    taxPercent: 0,
    serviceFeePercent: 0,
    processingFeePercent: 0,
    processingFeeFixed: 0,
    autoRenewDefault: true,
    renewalPolicy: 'Converts to selected plan after free trial unless cancelled 24 hours prior.',
    cancellationPolicy: 'Cancel any time in Profile & Billing settings.',
    refundPolicy: '7-day satisfaction refund policy.',
    refundWindowDays: 7,
    applyPriceChangesToExisting: 'grandfathered',
    features: [
      'Everything in Gold',
      'Priority placement in Discover feeds',
      'Auto-translate incoming messages & drafts',
      'See everyone who liked your profile',
    ],
  },
  {
    id: 'plan_platinum_monthly',
    tierKey: 'vip',
    name: 'Platinum',
    audience: 'For global networking & concierge support',
    description: 'Full VIP ambassador visibility, monthly gift coins, and dedicated support.',
    billingCycle: 'monthly',
    currency: 'USD',
    price: 19.99,
    etbPrice: 2499,
    isActive: true,
    isFeatured: false,
    sortOrder: 3,
    freeTrialEnabled: false,
    trialDays: 0,
    promoLabel: 'All-Access VIP',
    promoDiscountPercent: 0,
    promoExpiresAt: '',
    taxPercent: 0,
    serviceFeePercent: 0,
    processingFeePercent: 0,
    processingFeeFixed: 0,
    autoRenewDefault: true,
    renewalPolicy: 'Locked introductory price protected for active subscribers.',
    cancellationPolicy: 'Instant self-service or concierge cancellation.',
    refundPolicy: '14-day VIP guarantee.',
    refundWindowDays: 14,
    applyPriceChangesToExisting: 'grandfathered',
    features: [
      'Everything in Premium',
      'Dedicated verification & priority concierge',
      '100 monthly digital gift coins included',
      'Featured Cultural Community spotlight',
    ],
  },
];

export const DEFAULT_ADMIN_ROLES: Array<Omit<AdminRole, 'createdAt' | 'updatedAt'>> = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description: 'Full platform control including RBAC roles, pricing, gateways, and audit oversight.',
    isSystem: true,
    permissions: [
      'view_analytics',
      'manage_users',
      'suspend_users',
      'manage_pricing',
      'manage_coupons',
      'manage_payments',
      'issue_refunds',
      'manage_gateways',
      'manage_subscriptions',
      'moderate_reports',
      'manage_support',
      'manage_settings',
      'manage_seo',
      'manage_roles',
      'view_audit_logs',
      'send_broadcasts',
    ],
  },
  {
    id: 'admin',
    name: 'Admin',
    description: 'Manage members, moderation, broadcasts, and approved platform settings.',
    isSystem: true,
    permissions: [
      'view_analytics',
      'manage_users',
      'suspend_users',
      'moderate_reports',
      'manage_support',
      'manage_settings',
      'send_broadcasts',
      'view_audit_logs',
    ],
  },
  {
    id: 'finance_admin',
    name: 'Finance Admin',
    description: 'Manage pricing plans, coupons, payment verification, subscriptions, and refunds.',
    isSystem: true,
    permissions: [
      'view_analytics',
      'manage_pricing',
      'manage_coupons',
      'manage_payments',
      'issue_refunds',
      'manage_gateways',
      'manage_subscriptions',
      'view_audit_logs',
    ],
  },
  {
    id: 'moderator',
    name: 'Moderator',
    description: 'Review safety reports, suspend violating accounts, and moderate community content.',
    isSystem: true,
    permissions: ['view_analytics', 'suspend_users', 'moderate_reports', 'send_broadcasts'],
  },
  {
    id: 'support_admin',
    name: 'Support Admin',
    description: 'Handle member support tickets, billing inquiries, and direct user notices.',
    isSystem: true,
    permissions: ['view_analytics', 'manage_support', 'send_broadcasts', 'manage_subscriptions'],
  },
  {
    id: 'seo_manager',
    name: 'SEO Manager',
    description: 'Manage public SEO titles, descriptions, OG images, and search engine indexing.',
    isSystem: true,
    permissions: ['view_analytics', 'manage_seo'],
  },
];

export const DEFAULT_PAYMENT_GATEWAYS: Array<Omit<PaymentGatewayConfig, 'updatedAt'>> = [
  {
    id: 'paypal',
    provider: 'paypal',
    displayName: 'PayPal Global Checkout',
    enabled: true,
    mode: 'sandbox',
    supportedCurrencies: ['USD', 'EUR', 'GBP'],
    merchantId: '',
    publicKey: 'BAA2uG10j-2BaS_3xjXz8_rLua7auC0gdmfkpyUdSTgoOIbD5wUKZksPULdUqEpxz_GulunAj37U8wmxdU',
    hostedLink: 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU',
    hostedButtonId: 'E5UA4KSL9FVFU',
    accountNumber: '',
    webhookUrl: '/api/webhooks/paypal',
    secretEnvKeys: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYMENT_WEBHOOK_SECRET'],
    supportsRefunds: true,
    supportsWebhooks: true,
    instructions: 'Complete checkout via PayPal Hosted Buttons or Orders v2 and verify receipt.',
  },
  {
    id: 'chapa',
    provider: 'chapa',
    displayName: 'Chapa Ethiopia & International',
    enabled: true,
    mode: 'sandbox',
    supportedCurrencies: ['ETB', 'USD'],
    merchantId: '',
    publicKey: '',
    hostedLink: '',
    hostedButtonId: '',
    accountNumber: '',
    webhookUrl: '/api/webhooks/chapa',
    secretEnvKeys: ['CHAPA_SECRET_KEY', 'CHAPA_WEBHOOK_HASH'],
    supportsRefunds: true,
    supportsWebhooks: true,
    instructions: 'Pay securely via Chapa (Telebirr, CBE, cards) in ETB or USD.',
  },
  {
    id: 'telebirr',
    provider: 'telebirr',
    displayName: 'Telebirr Mobile Money',
    enabled: true,
    mode: 'sandbox',
    supportedCurrencies: ['ETB'],
    merchantId: '',
    publicKey: '',
    hostedLink: '',
    hostedButtonId: '',
    accountNumber: 'COTTAGE Merchant ShortCode',
    webhookUrl: '/api/webhooks/telebirr',
    secretEnvKeys: ['TELEBIRR_APP_ID', 'TELEBIRR_APP_KEY', 'PAYMENT_WEBHOOK_SECRET'],
    supportsRefunds: false,
    supportsWebhooks: true,
    instructions: 'Send the exact ETB total via Telebirr and submit the Telebirr receipt number.',
  },
  {
    id: 'ebirr',
    provider: 'ebirr',
    displayName: 'eBirr Wallet',
    enabled: true,
    mode: 'sandbox',
    supportedCurrencies: ['ETB'],
    merchantId: '',
    publicKey: '',
    hostedLink: '',
    hostedButtonId: '',
    accountNumber: 'COTTAGE eBirr Merchant',
    webhookUrl: '/api/webhooks/ebirr',
    secretEnvKeys: ['EBIRR_API_KEY', 'EBIRR_MERCHANT_ID', 'PAYMENT_WEBHOOK_SECRET'],
    supportsRefunds: false,
    supportsWebhooks: true,
    instructions: 'Pay with eBirr mobile wallet and submit your confirmation transaction ID.',
  },
  {
    id: 'cbe_birr',
    provider: 'cbe_birr',
    displayName: 'CBE Birr (Commercial Bank of Ethiopia)',
    enabled: true,
    mode: 'sandbox',
    supportedCurrencies: ['ETB'],
    merchantId: '',
    publicKey: '',
    hostedLink: '',
    hostedButtonId: '',
    accountNumber: '1000-COTTAGE-CBE',
    webhookUrl: '/api/webhooks/cbe_birr',
    secretEnvKeys: ['CBE_BIRR_SECRET_KEY', 'CBE_BIRR_MERCHANT_CODE', 'PAYMENT_WEBHOOK_SECRET'],
    supportsRefunds: false,
    supportsWebhooks: true,
    instructions: 'Complete transfer using CBE Birr and enter the FT / transaction reference.',
  },
];

export function formatMoney(amount: number, currency: CurrencyCode | string = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency || 'USD',
      minimumFractionDigits: currency === 'ETB' ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export function computeNextPeriodEnd(cycle: BillingCycle, start = new Date()): Date {
  const d = new Date(start.getTime());
  switch (cycle) {
    case 'daily':
      d.setDate(d.getDate() + 1);
      break;
    case 'weekly':
      d.setDate(d.getDate() + 7);
      break;
    case 'monthly':
      d.setMonth(d.getMonth() + 1);
      break;
    case 'quarterly':
      d.setMonth(d.getMonth() + 3);
      break;
    case 'yearly':
      d.setFullYear(d.getFullYear() + 1);
      break;
  }
  return d;
}

export function toDateObj(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate();
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export async function recordAuditLog(params: {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: AuditLog['targetType'];
  targetId: string;
  summary: string;
  oldValue?: unknown;
  newValue?: unknown;
}): Promise<void> {
  const ref = doc(collection(db, 'auditLogs'));
  const serialize = (v: unknown) => {
    if (v === undefined) return '';
    try {
      const str = typeof v === 'string' ? v : JSON.stringify(v);
      return str.slice(0, 1950);
    } catch {
      return String(v).slice(0, 1950);
    }
  };
  await setDoc(ref, {
    id: ref.id,
    actorUid: params.actorUid,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    action: params.action.slice(0, 120),
    targetType: params.targetType,
    targetId: params.targetId.slice(0, 128),
    summary: params.summary.slice(0, 400),
    oldValue: serialize(params.oldValue),
    newValue: serialize(params.newValue),
    createdAt: serverTimestamp(),
  });
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): void {
  const escape = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
