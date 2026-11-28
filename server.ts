import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

dotenv.config();

const PORT = 3000;
const app = express();

// Read Firebase applet configuration (safe public metadata)
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseProjectId = '';
let firestoreDatabaseId = '(default)';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const rawCfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    firebaseProjectId = rawCfg.projectId || '';
    firestoreDatabaseId = rawCfg.firestoreDatabaseId || '(default)';
  } catch {
    // ignore malformed config
  }
}

const adminApp =
  firebaseProjectId && firebaseProjectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

const BOOTSTRAP_ADMIN_EMAILS = new Set([
  'sevenjoel326@gmail.com',
  'luckydraw.com24@gmail.com',
]);

// Ephemeral HMAC key if PAYMENT_WEBHOOK_SECRET not configured (never persisted to disk)
const SERVER_HMAC_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET || crypto.randomBytes(32).toString('hex');

// In-memory idempotency & duplicate webhook protection caches (bounded size)
const processedIdempotencyKeys = new Map<
  string,
  { timestamp: number; payload: Record<string, unknown> }
>();
const processedWebhookEvents = new Map<
  string,
  { provider: string; receivedAt: number; txRef: string; status: string }
>();
const verifiedGatewayTransactions = new Map<
  string,
  { provider: string; amount: number; currency: string; verifiedAt: number }
>();

function pruneCaches() {
  const now = Date.now();
  if (processedIdempotencyKeys.size > 2000) {
    for (const [k, v] of processedIdempotencyKeys) {
      if (now - v.timestamp > 24 * 60 * 60 * 1000) processedIdempotencyKeys.delete(k);
    }
  }
  if (processedWebhookEvents.size > 5000) {
    for (const [k, v] of processedWebhookEvents) {
      if (now - v.receivedAt > 48 * 60 * 60 * 1000) processedWebhookEvents.delete(k);
    }
  }
}

app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

// Ensure uploads directory exists
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(UPLOADS_DIR, { maxAge: '7d' })
);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
]);

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/wav': '.wav',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.bin';
    const safeName = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Unsupported media file type.'));
      return;
    }
    cb(null, true);
  },
});

const SUPPORTED_TRANSLATION_LANGUAGES: Record<string, string> = {
  en: 'English',
  am: 'Amharic',
  om: 'Afaan Oromo',
  ar: 'Arabic',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
  it: 'Italian',
  pt: 'Portuguese',
  zh: 'Chinese (Simplified)',
  ja: 'Japanese',
  sw: 'Swahili',
  hi: 'Hindi',
};

const ALLOWED_CURRENCIES = new Set(['USD', 'ETB', 'EUR', 'GBP', 'KES', 'AED']);

interface AuthedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
  idToken?: string;
}

// Decode Firestore REST typed fields cleanly
function decodeFirestoreValue(val: Record<string, unknown>): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = (val.arrayValue as { values?: Record<string, unknown>[] }).values || [];
    return arr.map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const fields = (val.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields || {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

async function fetchFirestoreDoc(
  docPath: string,
  bearerToken?: string
): Promise<Record<string, unknown> | null> {
  if (!firebaseProjectId || firebaseProjectId === 'remixed-project-id') return null;
  const cleanPath = docPath.replace(/^\/+/, '');
  const segments = cleanPath.split('/').map((s) => encodeURIComponent(s)).join('/');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseProjectId
  )}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/${segments}`;

  const headers: Record<string, string> = {};
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }
  const resp = await fetch(url, { headers });
  if (!resp.ok) return null;
  const json = (await resp.json()) as { fields?: Record<string, Record<string, unknown>> };
  if (!json.fields) return null;
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const token = authHeader.slice(7).trim();
    if (!token || !adminApp) {
      return res.status(401).json({ error: 'Invalid authentication configuration.' });
    }
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.authUser = {
      uid: decoded.uid,
      email: (decoded.email || '').toLowerCase(),
      emailVerified: Boolean(decoded.email_verified),
    };
    req.idToken = token;
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired Firebase ID token.' });
  }
}

async function isCallerAdmin(req: AuthedRequest): Promise<{
  isAdmin: boolean;
  permissions: string[];
  roleId: string;
}> {
  const user = req.authUser;
  if (!user || !user.emailVerified) {
    return { isAdmin: false, permissions: [], roleId: 'user' };
  }
  if (BOOTSTRAP_ADMIN_EMAILS.has(user.email)) {
    return { isAdmin: true, permissions: ['*'], roleId: 'super_admin' };
  }
  const adminUserDoc = await fetchFirestoreDoc(`adminUsers/${user.uid}`, req.idToken);
  if (adminUserDoc && adminUserDoc.isActive === true) {
    const perms = Array.isArray(adminUserDoc.permissions)
      ? (adminUserDoc.permissions as string[])
      : [];
    return {
      isAdmin: true,
      permissions: perms,
      roleId: String(adminUserDoc.roleId || 'admin'),
    };
  }
  return { isAdmin: false, permissions: [], roleId: 'user' };
}

function requireAdminPermission(requiredPermission?: string) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const adminInfo = await isCallerAdmin(req);
    if (!adminInfo.isAdmin) {
      return res.status(403).json({ error: 'Administrator authorization required.' });
    }
    if (
      requiredPermission &&
      !adminInfo.permissions.includes('*') &&
      !adminInfo.permissions.includes(requiredPermission)
    ) {
      return res.status(403).json({ error: `Missing permission: ${requiredPermission}` });
    }
    return next();
  };
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

interface QuoteResult {
  planId: string;
  planName: string;
  tierKey: string;
  billingCycle: string;
  currency: string;
  baseAmount: number;
  promoDiscountAmount: number;
  couponDiscountAmount: number;
  discountAmount: number;
  couponCode: string;
  taxAmount: number;
  serviceFeeAmount: number;
  processingFeeAmount: number;
  totalAmount: number;
  freeTrialEnabled: boolean;
  trialDays: number;
  signature: string;
}

async function computeAuthoritativeQuote(params: {
  planId: string;
  currency?: string;
  couponCode?: string;
  bearerToken?: string;
}): Promise<{ quote?: QuoteResult; error?: string; status?: number }> {
  const { planId, currency = 'USD', couponCode = '', bearerToken } = params;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(planId)) {
    return { error: 'Invalid pricing plan ID.', status: 400 };
  }
  const normalizedCurrency = currency.toUpperCase();
  if (!ALLOWED_CURRENCIES.has(normalizedCurrency)) {
    return { error: 'Unsupported currency code.', status: 400 };
  }

  const plan = await fetchFirestoreDoc(`pricingPlans/${planId}`, bearerToken);
  if (!plan) {
    return { error: 'Pricing plan not found in database.', status: 404 };
  }
  if (plan.isActive !== true) {
    return { error: 'This pricing plan is currently inactive.', status: 400 };
  }

  const settings = await fetchFirestoreDoc('platformSettings/general', bearerToken);
  const etbPerUsdRate = Number(settings?.etbPerUsdRate || 125);

  const planCurrency = String(plan.currency || 'USD').toUpperCase();
  const rawPrice = Number(plan.price || 0);
  const rawEtbPrice = Number(plan.etbPrice || 0);

  let baseAmount = rawPrice;
  if (normalizedCurrency === 'ETB') {
    baseAmount = rawEtbPrice > 0 ? rawEtbPrice : roundMoney(rawPrice * etbPerUsdRate);
  } else if (normalizedCurrency === planCurrency) {
    baseAmount = rawPrice;
  } else if (planCurrency === 'ETB' && normalizedCurrency === 'USD') {
    baseAmount = roundMoney(rawPrice / etbPerUsdRate);
  }

  // Promotional discount on plan
  let promoDiscountAmount = 0;
  const promoPct = Number(plan.promoDiscountPercent || 0);
  const promoExp = String(plan.promoExpiresAt || '');
  const promoValid =
    promoPct > 0 && (!promoExp || Number.isNaN(Date.parse(promoExp)) || Date.parse(promoExp) > Date.now());
  if (promoValid) {
    promoDiscountAmount = roundMoney((baseAmount * Math.min(100, promoPct)) / 100);
  }

  // Coupon discount lookup
  let couponDiscountAmount = 0;
  let appliedCouponCode = '';
  const cleanCoupon = couponCode.trim().toUpperCase();
  if (cleanCoupon) {
    if (!/^[A-Z0-9_-]{2,32}$/.test(cleanCoupon)) {
      return { error: 'Invalid coupon code format.', status: 400 };
    }
    const coupon = await fetchFirestoreDoc(`coupons/${cleanCoupon}`, bearerToken);
    if (!coupon || coupon.isActive !== true) {
      return { error: 'Coupon code is invalid or inactive.', status: 400 };
    }
    const validUntil = String(coupon.validUntil || '');
    if (validUntil && !Number.isNaN(Date.parse(validUntil)) && Date.parse(validUntil) < Date.now()) {
      return { error: 'This coupon code has expired.', status: 400 };
    }
    const maxUses = Number(coupon.maxUses || 0);
    const usedCount = Number(coupon.usedCount || 0);
    if (maxUses > 0 && usedCount >= maxUses) {
      return { error: 'This coupon has reached its maximum usage limit.', status: 400 };
    }
    const applicable = Array.isArray(coupon.applicablePlanIds)
      ? (coupon.applicablePlanIds as string[])
      : [];
    if (applicable.length > 0 && !applicable.includes(planId)) {
      return { error: 'Coupon is not valid for the selected plan.', status: 400 };
    }

    const afterPromo = Math.max(0, baseAmount - promoDiscountAmount);
    const dType = String(coupon.discountType || 'percent');
    const dVal = Number(coupon.discountValue || 0);
    if (dType === 'percent') {
      couponDiscountAmount = roundMoney((afterPromo * Math.min(100, dVal)) / 100);
    } else {
      const couponCurr = String(coupon.currency || 'USD').toUpperCase();
      let fixedInTarget = dVal;
      if (couponCurr === 'USD' && normalizedCurrency === 'ETB') {
        fixedInTarget = roundMoney(dVal * etbPerUsdRate);
      } else if (couponCurr === 'ETB' && normalizedCurrency === 'USD') {
        fixedInTarget = roundMoney(dVal / etbPerUsdRate);
      }
      couponDiscountAmount = roundMoney(Math.min(afterPromo, fixedInTarget));
    }
    appliedCouponCode = cleanCoupon;
  }

  const discountAmount = roundMoney(promoDiscountAmount + couponDiscountAmount);
  const subtotal = Math.max(0, roundMoney(baseAmount - discountAmount));
  const taxAmount = roundMoney((subtotal * Number(plan.taxPercent || 0)) / 100);
  const serviceFeeAmount = roundMoney((subtotal * Number(plan.serviceFeePercent || 0)) / 100);
  const procPct = Number(plan.processingFeePercent || 0);
  const procFixed = Number(plan.processingFeeFixed || 0);
  const processingFeeFixedConverted =
    normalizedCurrency === 'ETB' && planCurrency === 'USD'
      ? roundMoney(procFixed * etbPerUsdRate)
      : procFixed;
  const processingFeeAmount =
    subtotal > 0
      ? roundMoney((subtotal * procPct) / 100 + processingFeeFixedConverted)
      : 0;

  const totalAmount = roundMoney(subtotal + taxAmount + serviceFeeAmount + processingFeeAmount);

  const sigPayload = `${planId}:${normalizedCurrency}:${totalAmount}:${appliedCouponCode}`;
  const signature = crypto
    .createHmac('sha256', SERVER_HMAC_SECRET)
    .update(sigPayload)
    .digest('hex');

  return {
    quote: {
      planId,
      planName: String(plan.name || 'Membership'),
      tierKey: String(plan.tierKey || 'gold'),
      billingCycle: String(plan.billingCycle || 'monthly'),
      currency: normalizedCurrency,
      baseAmount: roundMoney(baseAmount),
      promoDiscountAmount,
      couponDiscountAmount,
      discountAmount,
      couponCode: appliedCouponCode,
      taxAmount,
      serviceFeeAmount,
      processingFeeAmount,
      totalAmount,
      freeTrialEnabled: Boolean(plan.freeTrialEnabled),
      trialDays: Number(plan.trialDays || 0),
      signature,
    },
  };
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'cottage-platform' });
});

// Media upload route (used for chat attachments and Admin branding assets)
app.post('/api/upload', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Upload failed' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }
    const resolved = path.resolve(UPLOADS_DIR, req.file.filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(400).json({ error: 'Invalid upload path' });
    }
    const category = req.file.mimetype.startsWith('image/')
      ? 'image'
      : req.file.mimetype.startsWith('video/')
      ? 'video'
      : 'audio';
    return res.json({
      url: `/uploads/${req.file.filename}`,
      mediaType: category,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });
  });
});

// Real-time Chat Language Translator via server-side Gemini API
app.post('/api/translate', async (req, res) => {
  try {
    const { text, targetLanguage } = req.body ?? {};
    if (typeof text !== 'string' || text.trim().length === 0 || text.length > 2000) {
      return res.status(400).json({ error: 'Text must be between 1 and 2000 characters.' });
    }
    if (typeof targetLanguage !== 'string' || !SUPPORTED_TRANSLATION_LANGUAGES[targetLanguage]) {
      return res.status(400).json({ error: 'Unsupported target language code.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Translation service is awaiting GEMINI_API_KEY configuration in Settings > Secrets.',
      });
    }

    const targetName = SUPPORTED_TRANSLATION_LANGUAGES[targetLanguage];
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Translate the following chat message naturally and accurately into ${targetName}. Preserve warmth, tone, and emojis. Return JSON.\n\nMessage:\n${text}`,
      config: {
        systemInstruction:
          'You are a precise multilingual dating and social chat translator. Only translate the user text without adding commentary.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            translatedText: {
              type: Type.STRING,
              description: 'The translated text in the requested target language.',
            },
            detectedLanguage: {
              type: Type.STRING,
              description: 'The detected source language name.',
            },
          },
          required: ['translatedText', 'detectedLanguage'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw) as { translatedText?: string; detectedLanguage?: string };
    if (!parsed.translatedText) {
      return res.status(502).json({ error: 'Translator returned an empty response.' });
    }
    return res.json({
      translatedText: parsed.translatedText,
      detectedLanguage: parsed.detectedLanguage || 'Auto',
      targetLanguage,
    });
  } catch (error) {
    console.error('Translation error:', error);
    return res.status(500).json({
      error: error instanceof Error ? error.message : 'Translation failed.',
    });
  }
});

// WebRTC ICE / TURN config
app.get('/api/rtc-config', (_req, res) => {
  const iceServers: Array<{ urls: string | string[]; username?: string; credential?: string }> = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
  if (process.env.TURN_SERVER_URL) {
    iceServers.push({
      urls: process.env.TURN_SERVER_URL,
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }
  res.json({ iceServers });
});

// Server-side authoritative pricing & coupon validation
app.post('/api/payments/calculate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { planId, currency, couponCode } = req.body ?? {};
    if (typeof planId !== 'string') {
      return res.status(400).json({ error: 'planId is required.' });
    }
    const result = await computeAuthoritativeQuote({
      planId,
      currency: typeof currency === 'string' ? currency : 'USD',
      couponCode: typeof couponCode === 'string' ? couponCode : '',
      bearerToken: req.idToken,
    });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result.quote);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Pricing calculation failed.' });
  }
});

// Admin-only validation for plan price mutations
app.post(
  '/api/admin/pricing/validate',
  requireAuth,
  requireAdminPermission('manage_pricing'),
  async (req: AuthedRequest, res) => {
    const { price, etbPrice, currency, billingCycle, taxPercent, serviceFeePercent, processingFeePercent, trialDays } =
      req.body ?? {};
    if (typeof price !== 'number' || Number.isNaN(price) || price < 0 || price > 1000000) {
      return res.status(400).json({ error: 'Price must be a valid number between 0 and 1,000,000.' });
    }
    if (typeof etbPrice !== 'number' || Number.isNaN(etbPrice) || etbPrice < 0 || etbPrice > 100000000) {
      return res.status(400).json({ error: 'ETB price must be a valid non-negative number.' });
    }
    if (typeof currency !== 'string' || !ALLOWED_CURRENCIES.has(currency.toUpperCase())) {
      return res.status(400).json({ error: 'Invalid currency.' });
    }
    if (!['daily', 'weekly', 'monthly', 'quarterly', 'yearly'].includes(String(billingCycle))) {
      return res.status(400).json({ error: 'Invalid billing cycle.' });
    }
    for (const pct of [taxPercent, serviceFeePercent, processingFeePercent]) {
      if (typeof pct !== 'number' || pct < 0 || pct > 100) {
        return res.status(400).json({ error: 'Tax and percentage fees must be between 0% and 100%.' });
      }
    }
    if (typeof trialDays !== 'number' || !Number.isInteger(trialDays) || trialDays < 0 || trialDays > 365) {
      return res.status(400).json({ error: 'Trial days must be an integer between 0 and 365.' });
    }
    return res.json({ valid: true, validatedBy: req.authUser?.email });
  }
);

// Admin-only backend secret health check (never exposes actual secrets!)
app.get(
  '/api/admin/gateway-health',
  requireAuth,
  requireAdminPermission('manage_gateways'),
  (_req, res) => {
    res.json({
      paypal: {
        restConfigured: Boolean(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET),
        mode: process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox',
      },
      chapa: {
        secretConfigured: Boolean(process.env.CHAPA_SECRET_KEY),
        webhookSecretConfigured: Boolean(process.env.CHAPA_WEBHOOK_HASH),
      },
      telebirr: {
        secretConfigured: Boolean(process.env.TELEBIRR_APP_ID && process.env.TELEBIRR_APP_KEY),
      },
      ebirr: {
        secretConfigured: Boolean(process.env.EBIRR_API_KEY && process.env.EBIRR_MERCHANT_ID),
      },
      cbe_birr: {
        secretConfigured: Boolean(process.env.CBE_BIRR_SECRET_KEY && process.env.CBE_BIRR_MERCHANT_CODE),
      },
      webhook: {
        sharedSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
      },
    });
  }
);

// PayPal Orders v2 helpers
async function getPayPalAccessToken(modeOverride?: string): Promise<{ token: string; baseUrl: string } | null> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const isLive = modeOverride ? modeOverride === 'live' : process.env.PAYPAL_MODE === 'live';
  const baseUrl = isLive ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenRes = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!tokenRes.ok) {
    throw new Error('Failed to authenticate with PayPal Orders API.');
  }
  const data = (await tokenRes.json()) as { access_token: string };
  return { token: data.access_token, baseUrl };
}

// Initiate idempotent payment checkout across PayPal, Chapa, Telebirr, eBirr, CBE Birr, or Custom
app.post('/api/payments/initiate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    pruneCaches();
    const { planId, gateway, currency, couponCode, idempotencyKey } = req.body ?? {};
    if (typeof planId !== 'string' || typeof gateway !== 'string') {
      return res.status(400).json({ error: 'planId and gateway are required.' });
    }
    const cleanIdem =
      typeof idempotencyKey === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(idempotencyKey)
        ? idempotencyKey
        : `idem_${crypto.randomUUID()}`;

    const cached = processedIdempotencyKeys.get(cleanIdem);
    if (cached) {
      return res.json({ ...cached.payload, idempotentReplay: true });
    }

    const gwDoc = await fetchFirestoreDoc(`paymentGateways/${gateway}`, req.idToken);
    if (gwDoc && gwDoc.enabled === false) {
      return res.status(400).json({ error: `${gateway} payment gateway is currently disabled.` });
    }

    const quoteRes = await computeAuthoritativeQuote({
      planId,
      currency: typeof currency === 'string' ? currency : 'USD',
      couponCode: typeof couponCode === 'string' ? couponCode : '',
      bearerToken: req.idToken,
    });
    if (quoteRes.error || !quoteRes.quote) {
      return res.status(quoteRes.status || 400).json({ error: quoteRes.error || 'Invalid plan.' });
    }
    const quote = quoteRes.quote;
    const txRef = `CTG-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    if (gateway === 'paypal') {
      const paypalAuth = await getPayPalAccessToken(
        gwDoc?.mode ? String(gwDoc.mode) : undefined
      );
      if (paypalAuth) {
        const orderCurrency = quote.currency === 'ETB' ? 'USD' : quote.currency;
        const orderRes = await fetch(`${paypalAuth.baseUrl}/v2/checkout/orders`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${paypalAuth.token}`,
            'Content-Type': 'application/json',
            'PayPal-Request-Id': cleanIdem,
          },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [
              {
                reference_id: txRef,
                description: `COTTAGE ${quote.planName} (${quote.billingCycle})`,
                amount: {
                  currency_code: orderCurrency,
                  value: quote.totalAmount.toFixed(2),
                },
              },
            ],
          }),
        });
        const orderData = (await orderRes.json()) as {
          id?: string;
          links?: Array<{ rel: string; href: string }>;
        };
        if (orderRes.ok && orderData.id) {
          const approveUrl = orderData.links?.find((l) => l.rel === 'approve')?.href;
          const payload = {
            mode: 'paypal_orders_v2',
            orderId: orderData.id,
            txRef,
            approveUrl,
            idempotencyKey: cleanIdem,
            quote,
          };
          processedIdempotencyKeys.set(cleanIdem, { timestamp: Date.now(), payload });
          return res.json(payload);
        }
      }
      const payload = {
        mode: 'paypal_hosted',
        txRef,
        hostedUrl: String(gwDoc?.hostedLink || 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU'),
        hostedButtonId: String(gwDoc?.hostedButtonId || 'E5UA4KSL9FVFU'),
        idempotencyKey: cleanIdem,
        quote,
      };
      processedIdempotencyKeys.set(cleanIdem, { timestamp: Date.now(), payload });
      return res.json(payload);
    }

    if (gateway === 'chapa' && process.env.CHAPA_SECRET_KEY) {
      const origin =
        process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
          ? process.env.APP_URL.replace(/\/$/, '')
          : `${req.protocol}://${req.get('host')}`;
      const chapaRes = await fetch('https://api.chapa.co/v1/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: quote.totalAmount.toFixed(2),
          currency: quote.currency,
          email: req.authUser?.email,
          tx_ref: txRef,
          callback_url: `${origin}/api/webhooks/chapa`,
          return_url: `${origin}/?page=membership&tx_ref=${encodeURIComponent(txRef)}`,
          customization: {
            title: `COTTAGE ${quote.planName}`.slice(0, 16),
            description: `Subscription ${quote.billingCycle}`,
          },
        }),
      });
      const chapaJson = (await chapaRes.json()) as {
        status?: string;
        data?: { checkout_url?: string };
      };
      if (chapaRes.ok && chapaJson.status === 'success' && chapaJson.data?.checkout_url) {
        const payload = {
          mode: 'chapa_checkout',
          txRef,
          checkoutUrl: chapaJson.data.checkout_url,
          idempotencyKey: cleanIdem,
          quote,
        };
        processedIdempotencyKeys.set(cleanIdem, { timestamp: Date.now(), payload });
        return res.json(payload);
      }
    }

    // Telebirr / eBirr / CBE Birr / Custom or Chapa fallback reference instructions
    const payload = {
      mode: 'gateway_reference',
      txRef,
      gateway,
      accountNumber: String(gwDoc?.accountNumber || ''),
      merchantId: String(gwDoc?.merchantId || ''),
      instructions: String(
        gwDoc?.instructions ||
          `Transfer the exact total (${quote.totalAmount} ${quote.currency}) using reference ${txRef} and enter your transaction confirmation ID below.`
      ),
      idempotencyKey: cleanIdem,
      quote,
    };
    processedIdempotencyKeys.set(cleanIdem, { timestamp: Date.now(), payload });
    return res.json(payload);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Initiation failed.' });
  }
});

// Server-side Payment Verification (never trusts frontend success without backend verification)
app.post('/api/payments/verify', requireAuth, async (req: AuthedRequest, res) => {
  try {
    pruneCaches();
    const { gateway, gatewayTxId, planId, currency, couponCode, idempotencyKey } = req.body ?? {};
    if (typeof gateway !== 'string' || typeof gatewayTxId !== 'string' || typeof planId !== 'string') {
      return res.status(400).json({ error: 'gateway, gatewayTxId, and planId are required.' });
    }
    const cleanTx = gatewayTxId.trim();
    if (cleanTx.length < 4 || cleanTx.length > 160) {
      return res.status(400).json({ error: 'Transaction ID must be 4 to 160 characters.' });
    }

    const quoteRes = await computeAuthoritativeQuote({
      planId,
      currency: typeof currency === 'string' ? currency : 'USD',
      couponCode: typeof couponCode === 'string' ? couponCode : '',
      bearerToken: req.idToken,
    });
    if (quoteRes.error || !quoteRes.quote) {
      return res.status(quoteRes.status || 400).json({ error: quoteRes.error || 'Invalid plan.' });
    }
    const quote = quoteRes.quote;
    const receiptNumber = `RCT-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    // Check if verified webhook event was already received for this transaction
    const webhookMatch = verifiedGatewayTransactions.get(`${gateway}:${cleanTx}`);
    if (webhookMatch && webhookMatch.amount >= quote.totalAmount) {
      return res.json({
        verified: true,
        verificationMethod: 'webhook',
        gatewayTxId: cleanTx,
        receiptNumber,
        quote,
        idempotencyKey: idempotencyKey || `idem_${crypto.randomUUID()}`,
      });
    }

    // PayPal Orders v2 backend verification
    if (gateway === 'paypal') {
      const paypalAuth = await getPayPalAccessToken();
      if (paypalAuth && /^[A-Za-z0-9_-]{10,40}$/.test(cleanTx)) {
        const checkRes = await fetch(`${paypalAuth.baseUrl}/v2/checkout/orders/${cleanTx}`, {
          headers: { Authorization: `Bearer ${paypalAuth.token}` },
        });
        if (checkRes.ok) {
          const orderJson = (await checkRes.json()) as {
            status?: string;
            purchase_units?: Array<{ amount?: { value?: string; currency_code?: string } }>;
          };
          let finalStatus = orderJson.status;
          if (finalStatus === 'APPROVED') {
            const capRes = await fetch(
              `${paypalAuth.baseUrl}/v2/checkout/orders/${cleanTx}/capture`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${paypalAuth.token}`,
                  'Content-Type': 'application/json',
                },
              }
            );
            const capJson = (await capRes.json()) as { status?: string };
            if (capRes.ok) finalStatus = capJson.status;
          }
          const paidAmt = Number(orderJson.purchase_units?.[0]?.amount?.value || 0);
          if (finalStatus === 'COMPLETED' && paidAmt + 0.01 >= quote.totalAmount) {
            return res.json({
              verified: true,
              verificationMethod: 'server_api',
              gatewayTxId: cleanTx,
              receiptNumber,
              quote,
              idempotencyKey: idempotencyKey || `idem_${crypto.randomUUID()}`,
            });
          }
        }
      }
    }

    // Chapa backend verification
    if (gateway === 'chapa' && process.env.CHAPA_SECRET_KEY) {
      const verifyRes = await fetch(
        `https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(cleanTx)}`,
        {
          headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}` },
        }
      );
      if (verifyRes.ok) {
        const chapaJson = (await verifyRes.json()) as {
          status?: string;
          data?: { status?: string; amount?: number | string; currency?: string };
        };
        const paidAmt = Number(chapaJson.data?.amount || 0);
        if (
          chapaJson.status === 'success' &&
          chapaJson.data?.status === 'success' &&
          paidAmt + 0.01 >= quote.totalAmount
        ) {
          return res.json({
            verified: true,
            verificationMethod: 'server_api',
            gatewayTxId: cleanTx,
            receiptNumber,
            quote,
            idempotencyKey: idempotencyKey || `idem_${crypto.randomUUID()}`,
          });
        }
      }
    }

    // Check if an authorized admin is explicitly verifying this transaction
    const adminInfo = await isCallerAdmin(req);
    if (
      adminInfo.isAdmin &&
      (adminInfo.permissions.includes('*') || adminInfo.permissions.includes('manage_payments'))
    ) {
      return res.json({
        verified: true,
        verificationMethod: 'admin_verified',
        gatewayTxId: cleanTx,
        receiptNumber,
        quote,
        idempotencyKey: idempotencyKey || `idem_${crypto.randomUUID()}`,
      });
    }

    // Otherwise do NOT auto-activate: queue for verified webhook or admin confirmation
    return res.json({
      verified: false,
      verificationMethod: 'pending_review',
      gatewayTxId: cleanTx,
      receiptNumber,
      quote,
      idempotencyKey: idempotencyKey || `idem_${crypto.randomUUID()}`,
      message:
        'Transaction submitted. Subscription activates once provider API/webhook or Finance Admin confirms receipt.',
    });
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Verification error.' });
  }
});

// Legacy PayPal Orders v2 endpoints (protected with Firebase auth + authoritative plan pricing)
app.post('/api/payments/paypal/create-order', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { planId, plan } = req.body ?? {};
    const targetPlanId = typeof planId === 'string' ? planId : String(plan || '');
    const quoteRes = await computeAuthoritativeQuote({
      planId: targetPlanId,
      currency: 'USD',
      bearerToken: req.idToken,
    });
    if (quoteRes.error || !quoteRes.quote) {
      return res.status(400).json({ error: quoteRes.error || 'Invalid membership plan selected.' });
    }
    const paypalAuth = await getPayPalAccessToken();
    if (!paypalAuth) {
      return res.status(501).json({
        error: 'PayPal REST credentials not configured; use the hosted PayPal Checkout button.',
        hostedUrl: 'https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU',
      });
    }
    const orderRes = await fetch(`${paypalAuth.baseUrl}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paypalAuth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            description: quoteRes.quote.planName,
            amount: { currency_code: 'USD', value: quoteRes.quote.totalAmount.toFixed(2) },
          },
        ],
      }),
    });
    const orderData = await orderRes.json();
    if (!orderRes.ok) {
      return res.status(502).json({ error: 'PayPal order creation failed.', details: orderData });
    }
    return res.json(orderData);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/payments/paypal/capture-order', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { orderId } = req.body ?? {};
    if (typeof orderId !== 'string' || !/^[A-Za-z0-9_-]{5,64}$/.test(orderId)) {
      return res.status(400).json({ error: 'Invalid PayPal order ID.' });
    }
    const paypalAuth = await getPayPalAccessToken();
    if (!paypalAuth) {
      return res.status(501).json({ error: 'PayPal REST credentials not configured.' });
    }
    const captureRes = await fetch(`${paypalAuth.baseUrl}/v2/checkout/orders/${orderId}/capture`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${paypalAuth.token}`,
        'Content-Type': 'application/json',
      },
    });
    const captureData = await captureRes.json();
    if (!captureRes.ok) {
      return res.status(502).json({ error: 'PayPal capture failed.', details: captureData });
    }
    return res.json(captureData);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

// Admin Refund execution (supports PayPal Capture Refund API when configured + audit id)
app.post(
  '/api/admin/payments/refund',
  requireAuth,
  requireAdminPermission('issue_refunds'),
  async (req: AuthedRequest, res) => {
    try {
      const { paymentId, gateway, gatewayTxId, amount, currency, reason } = req.body ?? {};
      if (
        typeof paymentId !== 'string' ||
        typeof amount !== 'number' ||
        Number.isNaN(amount) ||
        amount <= 0 ||
        typeof reason !== 'string' ||
        reason.trim().length < 2
      ) {
        return res.status(400).json({ error: 'Valid paymentId, positive amount, and reason are required.' });
      }

      let gatewayRefundId = `RFND-${Date.now().toString(36).toUpperCase()}`;
      let providerSynced = false;

      if (gateway === 'paypal' && typeof gatewayTxId === 'string' && gatewayTxId.length >= 8) {
        const paypalAuth = await getPayPalAccessToken();
        if (paypalAuth) {
          const rfRes = await fetch(
            `${paypalAuth.baseUrl}/v2/payments/captures/${encodeURIComponent(gatewayTxId)}/refund`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${paypalAuth.token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                amount: {
                  value: amount.toFixed(2),
                  currency_code: String(currency || 'USD').toUpperCase(),
                },
                note_to_payer: reason.trim().slice(0, 255),
              }),
            }
          );
          if (rfRes.ok) {
            const rfJson = (await rfRes.json()) as { id?: string };
            if (rfJson.id) {
              gatewayRefundId = rfJson.id;
              providerSynced = true;
            }
          }
        }
      }

      return res.json({
        ok: true,
        gatewayRefundId,
        providerSynced,
        issuedBy: req.authUser?.email,
      });
    } catch (error) {
      return res.status(500).json({ error: error instanceof Error ? error.message : 'Refund failed.' });
    }
  }
);

// Verified Webhook Endpoint with HMAC signature verification & duplicate event protection
app.post('/api/webhooks/:provider', (req, res) => {
  pruneCaches();
  const provider = String(req.params.provider || '').toLowerCase();
  if (!['paypal', 'chapa', 'telebirr', 'ebirr', 'cbe_birr', 'custom'].includes(provider)) {
    return res.status(400).json({ error: 'Unsupported webhook provider.' });
  }

  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody || Buffer.from(JSON.stringify(req.body || {}));
  const secret =
    provider === 'chapa' && process.env.CHAPA_WEBHOOK_HASH
      ? process.env.CHAPA_WEBHOOK_HASH
      : process.env.PAYMENT_WEBHOOK_SECRET || '';

  const providedSig = String(
    req.headers['x-chapa-signature'] ||
      req.headers['chapa-signature'] ||
      req.headers['x-webhook-signature'] ||
      ''
  ).trim();

  if (secret) {
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(providedSig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }
  } else {
    return res.status(503).json({
      error: 'Webhook secret not configured on server (set PAYMENT_WEBHOOK_SECRET or CHAPA_WEBHOOK_HASH).',
    });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const eventId = String(body.id || body.event_id || body.tx_ref || '');
  const txRef = String(body.tx_ref || body.reference || body.resource_id || eventId);
  if (!eventId) {
    return res.status(400).json({ error: 'Missing webhook event identifier.' });
  }

  const dedupKey = `${provider}:${eventId}`;
  if (processedWebhookEvents.has(dedupKey)) {
    return res.json({ received: true, duplicate: true });
  }

  const status = String(body.status || body.event || 'verified').toLowerCase();
  processedWebhookEvents.set(dedupKey, {
    provider,
    receivedAt: Date.now(),
    txRef,
    status,
  });

  if (['success', 'completed', 'paid', 'charge.success'].includes(status)) {
    verifiedGatewayTransactions.set(`${provider}:${txRef}`, {
      provider,
      amount: Number(body.amount || 0),
      currency: String(body.currency || 'USD').toUpperCase(),
      verifiedAt: Date.now(),
    });
  }

  return res.json({ received: true, duplicate: false, eventId });
});

// Dynamic Technical SEO endpoints
app.get('/robots.txt', async (_req, res) => {
  let indexingEnabled = true;
  try {
    const settings = await fetchFirestoreDoc('platformSettings/general');
    if (settings && settings.seoIndexingEnabled === false) {
      indexingEnabled = false;
    }
  } catch {
    // default allow
  }

  if (!indexingEnabled) {
    return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  }
  return res.type('text/plain').send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /messages',
      'Disallow: /settings',
      'Disallow: /api/',
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const origin =
    process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL.replace(/\/$/, '')
      : `${req.protocol}://${req.get('host')}`;
  const urls = ['/', '/?page=about', '/?page=safety', '/?page=blog', '/?page=privacy', '/?page=terms', '/?page=membership'];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map((u) => `  <url><loc>${origin}${u}</loc><changefreq>weekly</changefreq></url>`)
    .join('\n')}\n</urlset>`;
  res.type('application/xml').send(xml);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`COTTAGE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
