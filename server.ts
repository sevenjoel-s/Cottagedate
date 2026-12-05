import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import dns from 'dns/promises';
import net from 'net';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  isPrivateRoutePath,
  normalizePath,
  SeoEngineService,
} from './src/server/seoEngine';

dotenv.config();

const PORT = 3000;
const app = express();

// Firebase project configuration (Auth + Firestore + Storage)
const firebaseProjectId = process.env.FIREBASE_PROJECT_ID || 'cottagedating';
const firebaseDatabaseId =
  process.env.FIREBASE_DATABASE_ID || 'ai-studio-62136acd-c51b-4bb9-a13b-1efe32f62d5c';
const FIRESTORE_ENABLED = true;

const adminApp =
  firebaseProjectId && firebaseProjectId !== 'remixed-project-id'
    ? getApps().length
      ? getApp()
      : initializeApp({ projectId: firebaseProjectId })
    : null;

const BOOTSTRAP_ADMIN_EMAILS = new Set(['sevenjoel326@gmail.com']);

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

// Ensure uploads, releases, and runtime metrics directories exist
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const RELEASES_DIR = path.resolve(UPLOADS_DIR, 'releases');
const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}
if (!fs.existsSync(RELEASES_DIR)) {
  fs.mkdirSync(RELEASES_DIR, { recursive: true });
}
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const seoEngine = new SeoEngineService(DATA_DIR);

// Security & Dating Privacy X-Robots-Tag + Gzip Compression for Core Web Vitals
app.use((req, res, next) => {
  if (isPrivateRoutePath(req.path)) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});

app.use((req, res, next) => {
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  if (!acceptEnc.includes('gzip') || req.path.startsWith('/api/releases/download')) {
    return next();
  }
  const origSend = res.send.bind(res);
  res.send = ((body?: unknown) => {
    const cType = String(res.getHeader('Content-Type') || '');
    const compressible =
      typeof body === 'string' ||
      (Buffer.isBuffer(body) &&
        /text\/|json|xml|javascript/i.test(cType));
    if (
      compressible &&
      !res.getHeader('Content-Encoding') &&
      res.statusCode >= 200 &&
      res.statusCode < 300
    ) {
      const buf = typeof body === 'string' ? Buffer.from(body, 'utf-8') : (body as Buffer);
      if (buf.length > 1024) {
        const gz = zlib.gzipSync(buf);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.removeHeader('Content-Length');
        return origSend(gz);
      }
    }
    return origSend(body);
  }) as typeof res.send;
  next();
});

app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(UPLOADS_DIR, { maxAge: '7d' })
);

app.use(
  '/assets',
  express.static(path.resolve(process.cwd(), 'public', 'assets'), { maxAge: '7d' })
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
  if (!FIRESTORE_ENABLED || !firebaseProjectId || firebaseProjectId === 'remixed-project-id') return null;
  const cleanPath = docPath.replace(/^\/+/, '');
  const segments = cleanPath.split('/').map((s) => encodeURIComponent(s)).join('/');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseProjectId
  )}/databases/${encodeURIComponent(firebaseDatabaseId)}/documents/${segments}`;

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
    if (planId === 'plan_free') {
      const sigPayload = `plan_free:${normalizedCurrency}:0:`;
      const signature = crypto
        .createHmac('sha256', SERVER_HMAC_SECRET)
        .update(sigPayload)
        .digest('hex');
      return {
        quote: {
          planId: 'plan_free',
          planName: 'Free',
          tierKey: 'free',
          billingCycle: 'monthly',
          currency: normalizedCurrency,
          baseAmount: 0,
          promoDiscountAmount: 0,
          couponDiscountAmount: 0,
          discountAmount: 0,
          couponCode: '',
          taxAmount: 0,
          serviceFeeAmount: 0,
          processingFeeAmount: 0,
          totalAmount: 0,
          freeTrialEnabled: false,
          trialDays: 0,
          signature,
        },
      };
    }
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
    if (quote.tierKey === 'free' || quote.totalAmount <= 0) {
      return res.status(400).json({ error: 'Free plans do not require payment gateway initiation.' });
    }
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
    if (quote.tierKey === 'free' || quote.totalAmount <= 0) {
      return res.status(400).json({ error: 'Free plans do not require paid transaction verification.' });
    }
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
function getPublicOrigin(req: Request): string {
  if (process.env.SEO_DEFAULT_SITE_URL && /^https?:\/\//i.test(process.env.SEO_DEFAULT_SITE_URL)) {
    return process.env.SEO_DEFAULT_SITE_URL.replace(/\/$/, '');
  }
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  return `${req.protocol}://${req.get('host')}`;
}

app.get('/robots.txt', async (req, res) => {
  try {
    const settings = await fetchFirestoreDoc('platformSettings/general');
    if (settings && typeof settings.seoIndexingEnabled === 'boolean') {
      const store = seoEngine.readStore();
      if (store.indexingEnabled !== settings.seoIndexingEnabled) {
        seoEngine.mergeStoreUpdate({ indexingEnabled: settings.seoIndexingEnabled });
      }
    }
  } catch {
    // use local seo-store fallback
  }
  const origin = getPublicOrigin(req);
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.type('text/plain').send(seoEngine.generateRobotsTxt(origin));
});

app.get('/sitemap.xml', (req, res) => {
  const origin = getPublicOrigin(req);
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.type('application/xml').send(seoEngine.generateSitemapXml(origin));
});

/* =================== ADMIN SESSION AUTHORIZATION & OVERVIEW =================== */
app.get('/api/admin/session-check', requireAuth, async (req: AuthedRequest, res) => {
  const info = await isCallerAdmin(req);
  if (!info.isAdmin) {
    return res.status(403).json({ isAdmin: false, error: 'Unauthorized administrator access.' });
  }
  return res.json({
    isAdmin: true,
    uid: req.authUser?.uid,
    email: req.authUser?.email,
    roleId: info.roleId,
    permissions: info.permissions,
  });
});

app.get('/api/admin/overview', requireAuth, requireAdminPermission('view_analytics'), async (_req, res) => {
  try {
    let authUserCount = 0;
    let verifiedAuthCount = 0;
    if (adminApp) {
      try {
        const list = await getAuth(adminApp).listUsers(100);
        authUserCount = list.users.length;
        verifiedAuthCount = list.users.filter((u) => u.emailVerified).length;
      } catch {
        // ADC may not be configured in sandbox preview; fallback to 0
      }
    }
    return res.json({
      authUserCount,
      verifiedAuthCount,
      seoAnalytics: seoEngine.getAnalyticsSummary(),
      releaseDownloads: readReleaseStats(),
      contactInquiriesCount: seoEngine.readContactInquiries().length,
    });
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Admin overview error.' });
  }
});

app.post('/api/contact', async (req, res) => {
  const { name, email, topic, message } = req.body ?? {};
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = typeof email === 'string' ? email.trim() : '';
  const cleanTopic = typeof topic === 'string' ? topic.trim() : 'General Support';
  const cleanMsg = typeof message === 'string' ? message.trim() : '';
  if (cleanName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanMsg.length < 10) {
    return res.status(400).json({ error: 'Please provide your name, a valid email, and a message (min 10 chars).' });
  }
  const saved = seoEngine.saveContactInquiry({
    name: cleanName,
    email: cleanEmail,
    topic: cleanTopic,
    message: cleanMsg,
  });
  return res.json({ ok: true, id: saved.id, createdAt: saved.createdAt });
});

app.get('/api/admin/contact-inquiries', requireAuth, requireAdminPermission('manage_support'), (_req, res) => {
  return res.json({ inquiries: seoEngine.readContactInquiries() });
});

/* =================== ADVERTISING CALCULATION, TRACKING & VERIFICATION =================== */
const AD_METRICS_FILE = path.resolve(DATA_DIR, 'ad-metrics.json');
type AdMetricsStore = Record<string, { impressions: number; clicks: number }>;
const adTrackDedupe = new Map<string, number>();

function readAdMetrics(): AdMetricsStore {
  try {
    if (fs.existsSync(AD_METRICS_FILE)) {
      return JSON.parse(fs.readFileSync(AD_METRICS_FILE, 'utf-8')) as AdMetricsStore;
    }
  } catch {
    // ignore corrupt metrics cache
  }
  return {};
}

function writeAdMetrics(store: AdMetricsStore) {
  try {
    fs.writeFileSync(AD_METRICS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // ignore write error
  }
}

async function computeAuthoritativeAdQuote(params: {
  placementId: string;
  pricingModel: string;
  durationCount: number;
  currency?: string;
  couponCode?: string;
  bearerToken?: string;
}) {
  const { placementId, pricingModel, durationCount, currency = 'USD', couponCode = '', bearerToken } = params;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(placementId)) {
    return { error: 'Invalid ad placement ID.', status: 400 };
  }
  if (!['daily', 'weekly', 'monthly', 'cpm'].includes(pricingModel)) {
    return { error: 'Unsupported ad pricing model.', status: 400 };
  }
  if (!Number.isInteger(durationCount) || durationCount < 1 || durationCount > 1000) {
    return { error: 'Duration / unit count must be between 1 and 1000.', status: 400 };
  }
  const normalizedCurrency = currency.toUpperCase();
  if (!ALLOWED_CURRENCIES.has(normalizedCurrency)) {
    return { error: 'Unsupported currency.', status: 400 };
  }

  const placement = await fetchFirestoreDoc(`adPlacements/${placementId}`, bearerToken);
  if (!placement) {
    return { error: 'Ad placement not found.', status: 404 };
  }
  if (placement.enabled === false) {
    return { error: 'This ad placement is currently disabled by Admin.', status: 400 };
  }

  const settings = await fetchFirestoreDoc('platformSettings/general', bearerToken);
  const netSettings = await fetchFirestoreDoc('adNetworks/global', bearerToken);
  const etbPerUsdRate = Number(settings?.etbPerUsdRate || 125);
  const taxPct = Number(netSettings?.adRevenueTaxPercent || 0);

  let unitPriceUsd = Number(placement.dailyPriceUsd || 2);
  if (pricingModel === 'weekly') unitPriceUsd = Number(placement.weeklyPriceUsd || 10);
  else if (pricingModel === 'monthly') unitPriceUsd = Number(placement.monthlyPriceUsd || 30);
  else if (pricingModel === 'cpm') unitPriceUsd = Number(placement.cpmPriceUsd || 3);

  const unitPrice = normalizedCurrency === 'ETB' ? roundMoney(unitPriceUsd * etbPerUsdRate) : unitPriceUsd;
  const baseAmount = roundMoney(unitPrice * durationCount);

  let discountAmount = 0;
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
    const dType = String(coupon.discountType || 'percent');
    const dVal = Number(coupon.discountValue || 0);
    if (dType === 'percent') {
      discountAmount = roundMoney((baseAmount * Math.min(100, dVal)) / 100);
    } else {
      const couponCurr = String(coupon.currency || 'USD').toUpperCase();
      let fixedAmt = dVal;
      if (couponCurr === 'USD' && normalizedCurrency === 'ETB') fixedAmt = roundMoney(dVal * etbPerUsdRate);
      else if (couponCurr === 'ETB' && normalizedCurrency === 'USD') fixedAmt = roundMoney(dVal / etbPerUsdRate);
      discountAmount = roundMoney(Math.min(baseAmount, fixedAmt));
    }
    appliedCouponCode = cleanCoupon;
  }

  const subtotal = Math.max(0, roundMoney(baseAmount - discountAmount));
  const taxAmount = roundMoney((subtotal * taxPct) / 100);
  const totalAmount = roundMoney(subtotal + taxAmount);

  const sigPayload = `AD:${placementId}:${pricingModel}:${durationCount}:${normalizedCurrency}:${totalAmount}:${appliedCouponCode}`;
  const signature = crypto.createHmac('sha256', SERVER_HMAC_SECRET).update(sigPayload).digest('hex');

  return {
    quote: {
      placementId,
      slotKey: String(placement.slotKey || placementId),
      placementName: String(placement.name || 'Ad Slot'),
      pricingModel,
      durationCount,
      targetImpressions: pricingModel === 'cpm' ? durationCount * 1000 : 0,
      currency: normalizedCurrency,
      baseAmount,
      discountAmount,
      taxAmount,
      totalAmount,
      couponCode: appliedCouponCode,
      signature,
    },
  };
}

app.post('/api/ads/calculate', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { placementId, pricingModel, durationCount, currency, couponCode } = req.body ?? {};
    const result = await computeAuthoritativeAdQuote({
      placementId: String(placementId || ''),
      pricingModel: String(pricingModel || 'daily'),
      durationCount: Number(durationCount || 1),
      currency: typeof currency === 'string' ? currency : 'USD',
      couponCode: typeof couponCode === 'string' ? couponCode : '',
      bearerToken: req.idToken,
    });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result.quote);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Ad pricing error.' });
  }
});

app.post('/api/ads/track', (req, res) => {
  const { campaignId, eventType } = req.body ?? {};
  if (typeof campaignId !== 'string' || !/^[a-zA-Z0-9_-]{3,128}$/.test(campaignId)) {
    return res.status(400).json({ error: 'Invalid campaignId.' });
  }
  if (eventType !== 'impression' && eventType !== 'click') {
    return res.status(400).json({ error: 'Invalid eventType.' });
  }
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (!ua || /bot|crawler|spider|headless|curl|wget|python-requests/i.test(ua)) {
    return res.json({ counted: false, reason: 'bot_filtered' });
  }
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  const dedupeKey = `${ip}:${campaignId}:${eventType}`;
  const now = Date.now();
  const lastHit = adTrackDedupe.get(dedupeKey) || 0;
  if (now - lastHit < 60_000) {
    return res.json({ counted: false, reason: 'deduplicated' });
  }
  if (adTrackDedupe.size > 10000) {
    for (const [k, t] of adTrackDedupe) {
      if (now - t > 120_000) adTrackDedupe.delete(k);
    }
  }
  adTrackDedupe.set(dedupeKey, now);

  const store = readAdMetrics();
  if (!store[campaignId]) store[campaignId] = { impressions: 0, clicks: 0 };
  if (eventType === 'impression') store[campaignId].impressions += 1;
  else store[campaignId].clicks += 1;
  writeAdMetrics(store);
  return res.json({ counted: true, stats: store[campaignId] });
});

app.get('/api/ads/stats', (_req, res) => {
  res.json({ metrics: readAdMetrics() });
});

app.post('/api/payments/ad-verify', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const { gateway, gatewayTxId, placementId, pricingModel, durationCount, currency, couponCode } = req.body ?? {};
    const cleanTx = typeof gatewayTxId === 'string' ? gatewayTxId.trim() : '';
    if (!cleanTx || cleanTx.length < 4 || cleanTx.length > 160) {
      return res.status(400).json({ error: 'Valid payment reference ID is required.' });
    }
    const quoteRes = await computeAuthoritativeAdQuote({
      placementId: String(placementId || ''),
      pricingModel: String(pricingModel || 'daily'),
      durationCount: Number(durationCount || 1),
      currency: typeof currency === 'string' ? currency : 'USD',
      couponCode: typeof couponCode === 'string' ? couponCode : '',
      bearerToken: req.idToken,
    });
    if (quoteRes.error || !quoteRes.quote) {
      return res.status(quoteRes.status || 400).json({ error: quoteRes.error });
    }
    const quote = quoteRes.quote;

    const webhookMatch = verifiedGatewayTransactions.get(`${gateway}:${cleanTx}`);
    if (webhookMatch && webhookMatch.amount >= quote.totalAmount) {
      return res.json({ verified: true, verificationMethod: 'webhook', quote });
    }

    if (gateway === 'paypal') {
      const paypalAuth = await getPayPalAccessToken();
      if (paypalAuth && /^[A-Za-z0-9_-]{10,40}$/.test(cleanTx)) {
        const checkRes = await fetch(`${paypalAuth.baseUrl}/v2/checkout/orders/${cleanTx}`, {
          headers: { Authorization: `Bearer ${paypalAuth.token}` },
        });
        if (checkRes.ok) {
          const orderJson = (await checkRes.json()) as {
            status?: string;
            purchase_units?: Array<{ amount?: { value?: string } }>;
          };
          const paidAmt = Number(orderJson.purchase_units?.[0]?.amount?.value || 0);
          if (orderJson.status === 'COMPLETED' && paidAmt + 0.01 >= quote.totalAmount) {
            return res.json({ verified: true, verificationMethod: 'server_api', quote });
          }
        }
      }
    }

    if (gateway === 'chapa' && process.env.CHAPA_SECRET_KEY) {
      const verifyRes = await fetch(`https://api.chapa.co/v1/transaction/verify/${encodeURIComponent(cleanTx)}`, {
        headers: { Authorization: `Bearer ${process.env.CHAPA_SECRET_KEY}` },
      });
      if (verifyRes.ok) {
        const chapaJson = (await verifyRes.json()) as {
          status?: string;
          data?: { status?: string; amount?: number | string };
        };
        const paidAmt = Number(chapaJson.data?.amount || 0);
        if (chapaJson.status === 'success' && chapaJson.data?.status === 'success' && paidAmt + 0.01 >= quote.totalAmount) {
          return res.json({ verified: true, verificationMethod: 'server_api', quote });
        }
      }
    }

    const adminInfo = await isCallerAdmin(req);
    if (adminInfo.isAdmin && (adminInfo.permissions.includes('*') || adminInfo.permissions.includes('manage_ads'))) {
      return res.json({ verified: true, verificationMethod: 'admin_verified', quote });
    }

    return res.json({
      verified: false,
      verificationMethod: 'pending_review',
      quote,
      message: 'Payment reference recorded. Campaign awaits Admin approval and payment confirmation.',
    });
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Ad payment verification failed.' });
  }
});

/* =================== EMAIL VERIFICATION & SMTP/API DELIVERY SYSTEM =================== */
const EMAIL_TOKEN_SECRET = process.env.EMAIL_TOKEN_SECRET || SERVER_HMAC_SECRET;
const EMAIL_EXPIRY_MINUTES = Math.max(5, Math.min(1440, Number(process.env.EMAIL_VERIFICATION_EXPIRY_MINUTES || 30)));

interface VerificationTokenEntry {
  tokenHash: string;
  uid: string;
  email: string;
  expiresAt: number;
  consumed: boolean;
}
const verificationTokens = new Map<string, VerificationTokenEntry>();
const verificationCooldowns = new Map<string, number>();
const verificationHourlyCount = new Map<string, { count: number; windowStart: number }>();

function getEmailProviderConfig() {
  const provider = (process.env.EMAIL_PROVIDER || 'smtp').toLowerCase();
  const fromEmail = process.env.SMTP_FROM_EMAIL || 'noreply@cottage.app';
  const fromName = process.env.SMTP_FROM_NAME || 'COTTAGE';
  const replyTo = process.env.SMTP_REPLY_TO || 'support@cottage.app';

  const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
  const hasGmail = provider === 'gmail_smtp' && Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  const hasSendGrid = Boolean(process.env.SENDGRID_API_KEY);
  const hasBrevo = Boolean(process.env.BREVO_API_KEY);

  return {
    provider,
    configured: hasSmtp || hasGmail || hasResend || hasSendGrid || hasBrevo,
    hasSmtp,
    hasGmail,
    hasResend,
    hasSendGrid,
    hasBrevo,
    fromEmail,
    fromName,
    replyTo,
  };
}

function wrapBrandedEmailHtml(subject: string, bodyHtml: string, unsubscribeUrl?: string): string {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /><title>${subject.replace(/</g, '&lt;')}</title></head>
<body style="margin:0;padding:24px;background:#FBF8F5;font-family:'DM Sans',Arial,sans-serif;color:#2A1C19;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;border:1px solid #EFE3DA;overflow:hidden;">
    <tr>
      <td style="padding:24px 28px;background:linear-gradient(135deg,#B43E46,#E86F52);color:#ffffff;">
        <div style="font-size:20px;font-weight:800;letter-spacing:0.5px;">COTTAGE</div>
        <div style="font-size:12px;opacity:0.9;margin-top:4px;">International Dating & Social Network</div>
      </td>
    </tr>
    <tr>
      <td style="padding:28px;font-size:15px;line-height:1.65;color:#2A1C19;">
        ${bodyHtml}
      </td>
    </tr>
    <tr>
      <td style="padding:18px 28px;background:#FBF8F5;border-top:1px solid #EFE3DA;font-size:12px;color:#78655E;">
        <div>Need assistance? Contact <a href="mailto:${process.env.SMTP_REPLY_TO || 'support@cottage.app'}" style="color:#B43E46;">${process.env.SMTP_REPLY_TO || 'support@cottage.app'}</a></div>
        ${unsubscribeUrl ? `<div style="margin-top:6px;"><a href="${unsubscribeUrl}" style="color:#78655E;">Unsubscribe from marketing emails</a></div>` : ''}
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl?: string;
}): Promise<{ ok: boolean; provider: string; messageId?: string; error?: string }> {
  const cfg = getEmailProviderConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      provider: cfg.provider,
      error: 'Email service is not configured yet. Add SMTP_* or RESEND_API_KEY / SENDGRID_API_KEY / BREVO_API_KEY in Settings > Secrets.',
    };
  }

  const wrappedHtml = wrapBrandedEmailHtml(params.subject, params.html, params.unsubscribeUrl);
  const fromHeader = `"${cfg.fromName}" <${cfg.fromEmail}>`;

  try {
    if (cfg.hasResend && (cfg.provider === 'resend' || !cfg.hasSmtp)) {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [params.to],
          reply_to: cfg.replyTo,
          subject: params.subject,
          html: wrappedHtml,
          text: params.text,
        }),
      });
      const json = (await resp.json()) as { id?: string; message?: string };
      if (!resp.ok) {
        return { ok: false, provider: 'resend', error: json.message || 'Resend API failed.' };
      }
      return { ok: true, provider: 'resend', messageId: json.id };
    }

    if (cfg.hasSendGrid && cfg.provider === 'sendgrid') {
      const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.SENDGRID_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: params.to }] }],
          from: { email: cfg.fromEmail, name: cfg.fromName },
          reply_to: { email: cfg.replyTo },
          subject: params.subject,
          content: [
            { type: 'text/plain', value: params.text },
            { type: 'text/html', value: wrappedHtml },
          ],
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        return { ok: false, provider: 'sendgrid', error: errText.slice(0, 200) };
      }
      return { ok: true, provider: 'sendgrid', messageId: resp.headers.get('x-message-id') || undefined };
    }

    if (cfg.hasBrevo && cfg.provider === 'brevo') {
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': String(process.env.BREVO_API_KEY),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: cfg.fromName, email: cfg.fromEmail },
          to: [{ email: params.to }],
          replyTo: { email: cfg.replyTo },
          subject: params.subject,
          htmlContent: wrappedHtml,
          textContent: params.text,
        }),
      });
      const json = (await resp.json()) as { messageId?: string; message?: string };
      if (!resp.ok) {
        return { ok: false, provider: 'brevo', error: json.message || 'Brevo API failed.' };
      }
      return { ok: true, provider: 'brevo', messageId: json.messageId };
    }

    const transporter = nodemailer.createTransport(
      cfg.hasGmail
        ? {
            service: 'gmail',
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
          }
        : {
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === 'true',
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
          }
    );
    const info = await transporter.sendMail({
      from: fromHeader,
      to: params.to,
      replyTo: cfg.replyTo,
      subject: params.subject,
      text: params.text,
      html: wrappedHtml,
    });
    return { ok: true, provider: cfg.hasGmail ? 'gmail_smtp' : 'smtp', messageId: info.messageId };
  } catch (err) {
    return {
      ok: false,
      provider: cfg.provider,
      error: err instanceof Error ? err.message : 'SMTP delivery failed.',
    };
  }
}

app.get('/api/admin/email/health', requireAuth, requireAdminPermission('manage_emails'), (_req, res) => {
  const cfg = getEmailProviderConfig();
  res.json({
    ...cfg,
    expiryMinutes: EMAIL_EXPIRY_MINUTES,
    dnsChecklist: [
      { record: 'SPF', value: 'v=spf1 include:_spf.google.com include:sendgrid.net ~all' },
      { record: 'DKIM', value: 'Configure CNAME / TXT selector provided by your SMTP/API provider' },
      { record: 'DMARC', value: `v=DMARC1; p=quarantine; rua=mailto:${cfg.replyTo}` },
    ],
  });
});

app.post('/api/email/verification/send', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const uid = req.authUser?.uid || '';
    const email = req.authUser?.email || '';
    if (!uid || !email) {
      return res.status(400).json({ error: 'Authenticated email is required.' });
    }
    const now = Date.now();
    const lastSent = verificationCooldowns.get(uid) || 0;
    const cooldownLeft = Math.ceil((60_000 - (now - lastSent)) / 1000);
    if (cooldownLeft > 0) {
      return res.status(429).json({ error: `Please wait ${cooldownLeft}s before requesting another link.`, retryAfterSeconds: cooldownLeft });
    }
    const hourly = verificationHourlyCount.get(uid);
    if (hourly && now - hourly.windowStart < 3600_000 && hourly.count >= 5) {
      return res.status(429).json({ error: 'Hourly verification email limit reached. Try again later.' });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const tokenId = crypto.randomBytes(12).toString('hex');
    const expiresAt = now + EMAIL_EXPIRY_MINUTES * 60_000;

    verificationTokens.set(tokenId, {
      tokenHash,
      uid,
      email,
      expiresAt,
      consumed: false,
    });

    const sig = crypto
      .createHmac('sha256', EMAIL_TOKEN_SECRET)
      .update(`${tokenId}.${tokenHash}.${uid}.${expiresAt}`)
      .digest('hex')
      .slice(0, 24);
    const envelope = `${tokenId}.${rawToken}.${expiresAt}.${sig}`;
    const origin = getPublicOrigin(req);
    const verifyUrl = `${origin}/verify-email?token=${encodeURIComponent(envelope)}`;

    const userName = typeof req.body?.displayName === 'string' && req.body.displayName.trim()
      ? req.body.displayName.trim().slice(0, 80)
      : email.split('@')[0];

    const result = await sendTransactionalEmail({
      to: email,
      subject: 'Verify your COTTAGE email address',
      html: `<p>Hello ${userName.replace(/</g, '&lt;')},</p>
        <p>Please confirm your email address within <strong>${EMAIL_EXPIRY_MINUTES} minutes</strong> to activate full COTTAGE messaging, video calling, and discovery access.</p>
        <p style="margin:24px 0;"><a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#B43E46;color:#ffffff;border-radius:12px;text-decoration:none;font-weight:700;">Verify Email Address</a></p>
        <p style="font-size:13px;color:#78655E;">Or paste this link in your browser: ${verifyUrl}</p>`,
      text: `Hello ${userName}, Verify your COTTAGE email within ${EMAIL_EXPIRY_MINUTES} minutes: ${verifyUrl}`,
    });

    if (!result.ok) {
      return res.status(503).json({
        sent: false,
        provider: result.provider,
        error: result.error,
        useFirebaseAuthFallback: true,
      });
    }

    verificationCooldowns.set(uid, now);
    if (!hourly || now - hourly.windowStart >= 3600_000) {
      verificationHourlyCount.set(uid, { count: 1, windowStart: now });
    } else {
      hourly.count += 1;
    }

    return res.json({
      sent: true,
      provider: result.provider,
      messageId: result.messageId,
      expiresInMinutes: EMAIL_EXPIRY_MINUTES,
    });
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Verification send failed.' });
  }
});

app.get('/api/email/verification/confirm', async (req, res) => {
  const tokenParam = String(req.query.token || '').trim();
  const parts = tokenParam.split('.');
  if (parts.length !== 4) {
    return res.status(400).json({ ok: false, status: 'invalid', message: 'Invalid verification token format.' });
  }
  const [tokenId, rawToken, expiresStr] = parts;
  const entry = verificationTokens.get(tokenId);
  const now = Date.now();
  const expiresAt = Number(expiresStr || 0);

  if (!entry || entry.consumed) {
    return res.status(400).json({ ok: false, status: 'used_or_invalid', message: 'Verification link has already been used or is invalid.' });
  }
  if (!Number.isFinite(expiresAt) || now > entry.expiresAt) {
    verificationTokens.delete(tokenId);
    return res.status(410).json({ ok: false, status: 'expired', message: 'Verification link expired. Please request a new link.' });
  }
  const candidateHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const a = Buffer.from(candidateHash);
  const b = Buffer.from(entry.tokenHash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(400).json({ ok: false, status: 'invalid', message: 'Verification signature mismatch.' });
  }

  entry.consumed = true;
  if (adminApp) {
    try {
      await getAuth(adminApp).updateUser(entry.uid, { emailVerified: true });
    } catch {
      // Starter runtime may lack IAM user mutation scope; client Firebase verification & reload remain intact
    }
  }
  return res.json({
    ok: true,
    status: 'verified',
    email: entry.email,
    uid: entry.uid,
    message: 'Your email address has been verified!',
  });
});

app.post('/api/admin/email/test', requireAuth, requireAdminPermission('manage_emails'), async (req: AuthedRequest, res) => {
  const { to, subject, htmlBody, textBody } = req.body ?? {};
  if (typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
    return res.status(400).json({ error: 'Valid recipient email address is required.' });
  }
  const cleanSubject = typeof subject === 'string' && subject.trim() ? subject.trim().slice(0, 200) : 'COTTAGE Email Delivery Test';
  const cleanHtml = typeof htmlBody === 'string' && htmlBody.trim() ? htmlBody : '<p>This is a verified SMTP/API test message from COTTAGE Admin.</p>';
  const cleanText = typeof textBody === 'string' && textBody.trim() ? textBody : 'This is a verified SMTP/API test message from COTTAGE Admin.';

  const result = await sendTransactionalEmail({
    to: to.trim(),
    subject: cleanSubject,
    html: cleanHtml,
    text: cleanText,
  });
  if (!result.ok) {
    return res.status(503).json(result);
  }
  return res.json(result);
});

app.post('/api/admin/email/send-campaign', requireAuth, requireAdminPermission('manage_emails'), async (req: AuthedRequest, res) => {
  try {
    const { recipients, subject, htmlBody, textBody } = req.body ?? {};
    if (!Array.isArray(recipients) || recipients.length === 0 || recipients.length > 200) {
      return res.status(400).json({ error: 'Recipients must contain between 1 and 200 addresses per batch.' });
    }
    if (typeof subject !== 'string' || !subject.trim() || typeof htmlBody !== 'string') {
      return res.status(400).json({ error: 'Campaign subject and htmlBody are required.' });
    }
    const cfg = getEmailProviderConfig();
    if (!cfg.configured) {
      return res.status(503).json({
        error: 'Email service is not configured. Configure SMTP_* or Resend/SendGrid/Brevo secrets before sending campaigns.',
      });
    }

    const origin = getPublicOrigin(req);
    const results: Array<{ email: string; status: 'sent' | 'failed'; messageId?: string; error?: string }> = [];

    for (const r of recipients) {
      const email = String(r?.email || '').trim().toLowerCase();
      const name = String(r?.displayName || email.split('@')[0] || 'Member').replace(/</g, '&lt;');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;

      const unsubSig = crypto.createHmac('sha256', EMAIL_TOKEN_SECRET).update(email).digest('hex').slice(0, 24);
      const unsubUrl = `${origin}/api/email/unsubscribe?email=${encodeURIComponent(email)}&sig=${unsubSig}`;
      const renderedHtml = htmlBody
        .replace(/\{\{brand_name\}\}/g, 'COTTAGE')
        .replace(/\{\{user_name\}\}/g, name)
        .replace(/\{\{app_url\}\}/g, origin)
        .replace(/\{\{unsubscribe_url\}\}/g, unsubUrl);
      const renderedText = String(textBody || subject)
        .replace(/\{\{brand_name\}\}/g, 'COTTAGE')
        .replace(/\{\{user_name\}\}/g, name)
        .replace(/\{\{app_url\}\}/g, origin)
        .replace(/\{\{unsubscribe_url\}\}/g, unsubUrl);

      const sent = await sendTransactionalEmail({
        to: email,
        subject: subject.replace(/\{\{brand_name\}\}/g, 'COTTAGE').replace(/\{\{user_name\}\}/g, name),
        html: renderedHtml,
        text: renderedText,
        unsubscribeUrl: unsubUrl,
      });
      results.push({
        email,
        status: sent.ok ? 'sent' : 'failed',
        messageId: sent.messageId,
        error: sent.error,
      });
    }

    return res.json({
      provider: cfg.provider,
      total: results.length,
      sentCount: results.filter((x) => x.status === 'sent').length,
      failedCount: results.filter((x) => x.status === 'failed').length,
      results,
    });
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'Campaign send error.' });
  }
});

app.get('/api/email/unsubscribe', (req, res) => {
  const email = String(req.query.email || '').trim().toLowerCase();
  const sig = String(req.query.sig || '').trim();
  const expected = crypto.createHmac('sha256', EMAIL_TOKEN_SECRET).update(email).digest('hex').slice(0, 24);
  if (!email || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(400).type('text/html').send('<h2>Invalid unsubscribe link.</h2>');
  }
  return res.type('text/html').send(`<!doctype html><html><body style="font-family:sans-serif;padding:40px;text-align:center;background:#FBF8F5;color:#2A1C19;">
    <h1>Unsubscribed Successfully</h1>
    <p>${email.replace(/</g, '&lt;')} has been opted out from COTTAGE marketing emails.</p>
    <p><a href="/">Return to COTTAGE</a></p>
  </body></html>`);
});

/* =================== SEO & ASO AI + TECHNICAL AUDITOR =================== */
function isPrivateOrLocalIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    return low === '::1' || low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80');
  }
  return true;
}

app.post('/api/seo/generate', requireAuth, requireAdminPermission('manage_seo'), async (req: AuthedRequest, res) => {
  try {
    const { routePath, topic, targetAudience } = req.body ?? {};
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini SEO generator requires GEMINI_API_KEY in Settings > Secrets.',
      });
    }
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate search engine optimization (SEO) and App Store Optimization (ASO) metadata for COTTAGE (international dating & social networking platform). Route: ${String(routePath || '/')}. Focus: ${String(topic || 'Global dating & translated video chat')}. Audience: ${String(targetAudience || 'International singles & multilingual social networkers')}.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pageTitle: { type: Type.STRING },
            metaDescription: { type: Type.STRING },
            keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
            h1Suggestion: { type: Type.STRING },
            h2Suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
            androidShortDesc: { type: Type.STRING },
            iosSubtitle: { type: Type.STRING },
            iosKeywords: { type: Type.STRING },
            faqs: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                },
                required: ['question', 'answer'],
              },
            },
          },
          required: ['pageTitle', 'metaDescription', 'keywords', 'h1Suggestion', 'androidShortDesc', 'iosSubtitle'],
        },
      },
    });
    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json(parsed);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'SEO generation failed.' });
  }
});

app.post('/api/seo/audit-url', requireAuth, requireAdminPermission('manage_seo'), async (req, res) => {
  try {
    const { url } = req.body ?? {};
    if (typeof url !== 'string' || !/^https:\/\/[a-z0-9.-]+/i.test(url.trim())) {
      return res.status(400).json({ error: 'Only public HTTPS URLs can be audited.' });
    }
    const parsed = new URL(url.trim());
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return res.status(400).json({ error: 'Localhost and internal hostnames are blocked.' });
    }
    const resolved = await dns.lookup(hostname, { all: true });
    if (resolved.length === 0 || resolved.some((r) => isPrivateOrLocalIp(r.address))) {
      return res.status(400).json({ error: 'Private or loopback IP destinations are blocked.' });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const resp = await fetch(parsed.toString(), { signal: controller.signal, redirect: 'manual' });
    clearTimeout(timer);
    const html = await resp.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i);
    const h1Count = (html.match(/<h1[\s>]/gi) || []).length;
    return res.json({
      url: parsed.toString(),
      status: resp.status,
      https: true,
      title: titleMatch?.[1]?.trim() || '',
      metaDescription: descMatch?.[1]?.trim() || '',
      canonical: canonicalMatch?.[1]?.trim() || '',
      h1Count,
    });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : 'URL check failed.' });
  }
});

// Public read of published SEO routes, blog articles, local guides, and Google Search Console / GA4 IDs
app.get('/api/seo/store', (_req, res) => {
  const store = seoEngine.readStore();
  return res.json({
    indexingEnabled: store.indexingEnabled,
    siteName: store.siteName,
    googleSearchConsoleToken: store.googleSearchConsoleToken,
    searchConsoleProperty: store.searchConsoleProperty,
    ga4MeasurementId: store.ga4MeasurementId,
    gtmContainerId: store.gtmContainerId,
    robotsCustomRules: store.robotsCustomRules,
    routes: store.routes,
    redirects: store.redirects,
    blogArticles: store.blogArticles,
    localPages: store.localPages,
    aso: store.aso,
    lastAudit: store.lastAudit || null,
  });
});

// Admin save/sync SEO configuration directly to backend SSR & sitemap store
app.post('/api/seo/store', requireAuth, requireAdminPermission('manage_seo'), (req, res) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const updated = seoEngine.mergeStoreUpdate(body);
    return res.json({ ok: true, updatedAt: updated.updatedAt, store: updated });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save SEO store.' });
  }
});

// Track public pageviews, organic search referrers, and organic registration attribution
app.post('/api/seo/track', (req, res) => {
  const { path: visitPath, referrer, utmSource, eventType } = req.body ?? {};
  const cleanType = eventType === 'signup' ? 'signup' : 'pageview';
  const ua = String(req.headers['user-agent'] || '').toLowerCase();
  if (/bot|crawler|spider|headless|curl|wget|python-requests/i.test(ua)) {
    return res.json({ tracked: false, reason: 'bot_filtered' });
  }
  seoEngine.recordAnalyticsEvent({
    path: typeof visitPath === 'string' ? visitPath : '/',
    referrer: typeof referrer === 'string' ? referrer : '',
    utmSource: typeof utmSource === 'string' ? utmSource : '',
    eventType: cleanType,
  });
  return res.json({ tracked: true });
});

app.get('/api/seo/analytics', requireAuth, requireAdminPermission('manage_seo'), (_req, res) => {
  return res.json(seoEngine.getAnalyticsSummary());
});

// Automated internal SEO Audit Engine (checks titles, duplicates, descriptions, H1, canonical, alt text, schema, sitemap, robots, noindex)
app.post('/api/seo/audit-site', requireAuth, requireAdminPermission('manage_seo'), async (req, res) => {
  try {
    const publicOrigin = getPublicOrigin(req);
    const localBase = `http://127.0.0.1:${PORT}`;
    const report = await seoEngine.runFullSiteAudit(localBase, publicOrigin);
    return res.json(report);
  } catch (err) {
    return res.status(500).json({ error: err instanceof Error ? err.message : 'Site SEO audit failed.' });
  }
});

// Live Google Search Console tag + robots + sitemap readiness verification
app.post('/api/seo/search-console/verify', requireAuth, requireAdminPermission('manage_seo'), async (req, res) => {
  try {
    const { propertyUrl, verificationToken, testOrigin } = req.body ?? {};
    const store = seoEngine.readStore();
    if (typeof verificationToken === 'string' || typeof propertyUrl === 'string') {
      seoEngine.mergeStoreUpdate({
        googleSearchConsoleToken:
          typeof verificationToken === 'string' ? verificationToken.trim() : store.googleSearchConsoleToken,
        searchConsoleProperty:
          typeof propertyUrl === 'string' ? propertyUrl.trim() : store.searchConsoleProperty,
        aso: {
          ...store.aso,
          searchConsoleConnected: true,
          searchConsoleProperty:
            typeof propertyUrl === 'string' ? propertyUrl.trim() : store.aso.searchConsoleProperty,
          googleSearchConsoleToken:
            typeof verificationToken === 'string'
              ? verificationToken.trim()
              : store.aso.googleSearchConsoleToken,
          sitemapLastSubmittedAt: new Date().toISOString(),
        },
      });
    }

    const originToCheck =
      typeof testOrigin === 'string' && /^https:\/\/[a-z0-9.-]+/i.test(testOrigin.trim())
        ? testOrigin.trim().replace(/\/$/, '')
        : `http://127.0.0.1:${PORT}`;

    if (originToCheck.startsWith('https://')) {
      const parsed = new URL(originToCheck);
      const hostname = parsed.hostname.toLowerCase();
      if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
        return res.status(400).json({ error: 'Localhost and internal hostnames are blocked for remote inspection.' });
      }
      const resolved = await dns.lookup(hostname, { all: true });
      if (resolved.length === 0 || resolved.some((r) => isPrivateOrLocalIp(r.address))) {
        return res.status(400).json({ error: 'Private or loopback IP destinations are blocked.' });
      }
    }

    const [homeResp, sitemapResp, robotsResp] = await Promise.all([
      fetch(`${originToCheck}/`),
      fetch(`${originToCheck}/sitemap.xml`),
      fetch(`${originToCheck}/robots.txt`),
    ]);

    const homeHtml = await homeResp.text();
    const sitemapXml = await sitemapResp.text();
    const robotsTxt = await robotsResp.text();

    const expectedToken =
      (typeof verificationToken === 'string' && verificationToken.trim()) ||
      seoEngine.readStore().googleSearchConsoleToken;
    const foundMeta = homeHtml.match(/<meta[^>]+name=["']google-site-verification["'][^>]+content=["']([^"']+)["']/i)?.[1] || '';
    const urlCount = (sitemapXml.match(/<loc>/g) || []).length;

    return res.json({
      verified: Boolean(foundMeta && (!expectedToken || foundMeta === expectedToken)),
      foundMetaToken: foundMeta,
      expectedToken,
      sitemapValid: sitemapResp.ok && sitemapXml.includes('<urlset') && urlCount > 0,
      sitemapUrlCount: urlCount,
      robotsValid: robotsResp.ok && robotsTxt.includes('Sitemap:'),
      sitemapEndpoint: `${getPublicOrigin(req)}/sitemap.xml`,
      checkedOrigin: originToCheck,
      checkedAt: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'Search Console check failed.' });
  }
});

// Google PageSpeed Insights v5 integration (SSRF-protected)
app.post('/api/seo/pagespeed', requireAuth, requireAdminPermission('manage_seo'), async (req, res) => {
  try {
    const { url, strategy = 'mobile' } = req.body ?? {};
    const targetUrl = typeof url === 'string' && url.trim() ? url.trim() : getPublicOrigin(req);
    if (!/^https:\/\/[a-z0-9.-]+/i.test(targetUrl)) {
      return res.status(400).json({ error: 'PageSpeed Insights requires a public HTTPS URL (e.g. https://yourdomain.com).' });
    }
    const parsed = new URL(targetUrl);
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
      return res.status(400).json({ error: 'Localhost and internal hostnames are blocked.' });
    }
    const resolved = await dns.lookup(hostname, { all: true });
    if (resolved.length === 0 || resolved.some((r) => isPrivateOrLocalIp(r.address))) {
      return res.status(400).json({ error: 'Private or loopback IP destinations are blocked.' });
    }

    const strat = strategy === 'desktop' ? 'desktop' : 'mobile';
    const apiKey = process.env.PAGESPEED_API_KEY ? `&key=${encodeURIComponent(process.env.PAGESPEED_API_KEY)}` : '';
    const psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      parsed.toString()
    )}&strategy=${strat}&category=performance&category=seo&category=accessibility&category=best-practices${apiKey}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const resp = await fetch(psiUrl, { signal: controller.signal });
    clearTimeout(timer);
    const json = (await resp.json()) as {
      error?: { message?: string };
      lighthouseResult?: {
        categories?: Record<string, { score?: number }>;
        audits?: Record<string, { displayValue?: string; numericValue?: number }>;
      };
    };
    if (!resp.ok || json.error) {
      return res.status(400).json({
        error: json.error?.message || `PageSpeed API returned status ${resp.status}.`,
      });
    }

    const cats = json.lighthouseResult?.categories || {};
    const audits = json.lighthouseResult?.audits || {};
    return res.json({
      url: parsed.toString(),
      strategy: strat,
      scores: {
        performance: Math.round((cats.performance?.score || 0) * 100),
        seo: Math.round((cats.seo?.score || 0) * 100),
        accessibility: Math.round((cats.accessibility?.score || 0) * 100),
        bestPractices: Math.round((cats['best-practices']?.score || 0) * 100),
      },
      vitals: {
        lcp: audits['largest-contentful-paint']?.displayValue || '—',
        cls: audits['cumulative-layout-shift']?.displayValue || '—',
        fcp: audits['first-contentful-paint']?.displayValue || '—',
        tbt: audits['total-blocking-time']?.displayValue || '—',
      },
    });
  } catch (err) {
    return res.status(400).json({ error: err instanceof Error ? err.message : 'PageSpeed check failed.' });
  }
});

/* =================== APP RELEASES, BINARY UPLOAD & QR CODE GENERATOR =================== */
const RELEASE_STATS_FILE = path.resolve(DATA_DIR, 'release-stats.json');
type ReleaseStatsStore = Record<string, number>;

function readReleaseStats(): ReleaseStatsStore {
  try {
    if (fs.existsSync(RELEASE_STATS_FILE)) {
      return JSON.parse(fs.readFileSync(RELEASE_STATS_FILE, 'utf-8')) as ReleaseStatsStore;
    }
  } catch {
    // ignore
  }
  return {};
}

function writeReleaseStats(store: ReleaseStatsStore) {
  try {
    fs.writeFileSync(RELEASE_STATS_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // ignore
  }
}

const ALLOWED_RELEASE_EXTS = new Set(['.apk', '.exe', '.msix', '.dmg', '.pkg', '.appimage', '.deb', '.rpm', '.zip']);

const releaseStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, RELEASES_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 60);
    cb(null, `${base || 'cottage-app'}-${Date.now()}${ext}`);
  },
});

const releaseUpload = multer({
  storage: releaseStorage,
  limits: { fileSize: 250 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_RELEASE_EXTS.has(ext)) {
      cb(new Error('Unsupported release package extension.'));
      return;
    }
    cb(null, true);
  },
});

app.post(
  '/api/admin/releases/upload',
  requireAuth,
  requireAdminPermission('manage_releases'),
  (req, res) => {
    releaseUpload.single('file')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: err.message || 'Release upload failed.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'No package file attached.' });
      }
      const resolved = path.resolve(RELEASES_DIR, req.file.filename);
      if (!resolved.startsWith(RELEASES_DIR + path.sep)) {
        return res.status(400).json({ error: 'Invalid upload path.' });
      }
      const hash = crypto.createHash('sha256').update(fs.readFileSync(resolved)).digest('hex');
      return res.json({
        fileName: req.file.filename,
        downloadUrl: `/api/releases/download/${encodeURIComponent(req.file.filename)}`,
        fileSizeBytes: req.file.size,
        sha256Checksum: hash,
      });
    });
  }
);

app.get('/api/releases/download/:filename', (req, res) => {
  const filename = path.basename(String(req.params.filename || ''));
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return res.status(400).json({ error: 'Invalid filename.' });
  }
  const resolved = path.resolve(RELEASES_DIR, filename);
  if (!resolved.startsWith(RELEASES_DIR + path.sep) || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Release binary not found.' });
  }
  const stats = readReleaseStats();
  stats[filename] = (stats[filename] || 0) + 1;
  writeReleaseStats(stats);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.download(resolved, filename);
});

app.get('/api/releases/stats', (_req, res) => {
  res.json({ stats: readReleaseStats() });
});

app.post('/api/releases/hit/:platform', (req, res) => {
  const platform = String(req.params.platform || '').replace(/[^a-z0-9_]/gi, '').slice(0, 40);
  if (!platform) {
    return res.status(400).json({ error: 'Invalid platform key.' });
  }
  const stats = readReleaseStats();
  stats[platform] = (stats[platform] || 0) + 1;
  writeReleaseStats(stats);
  return res.json({ ok: true, platform, count: stats[platform] });
});

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(
  entries: Array<{ name: string; content: string | Buffer; executable?: boolean }>
): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const dataBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf-8');
    const checksum = crc32(dataBuf);

    const local = Buffer.alloc(30 + nameBuf.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 flag
    local.writeUInt16LE(0, 8); // store
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    nameBuf.copy(local, 30);

    localParts.push(local, dataBuf);

    const mode = entry.executable ? 0o100755 : 0o100644;
    const central = Buffer.alloc(46 + nameBuf.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(((mode & 0xffff) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    nameBuf.copy(central, 46);

    centralParts.push(central);
    offset += local.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

app.get('/api/releases/launcher/:platform', (req, res) => {
  const platform = String(req.params.platform || 'web_app').toLowerCase();
  const origin = getPublicOrigin(req);
  const launchUrl = `${origin}/?source=installed-app`;

  const stats = readReleaseStats();
  stats[platform] = (stats[platform] || 0) + 1;
  writeReleaseStats(stats);

  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (platform === 'windows_exe' || platform === 'windows_msix') {
    const cmdScript = [
      '@echo off',
      'title COTTAGE App Launcher',
      `set "COTTAGE_URL=${launchUrl}"`,
      'echo Launching COTTAGE in standalone app mode...',
      'if exist "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" (',
      '  start "" "%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%COTTAGE_URL%',
      '  exit /b 0',
      ')',
      'if exist "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" (',
      '  start "" "%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe" --app=%COTTAGE_URL%',
      '  exit /b 0',
      ')',
      'if exist "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" (',
      '  start "" "%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe" --app=%COTTAGE_URL%',
      '  exit /b 0',
      ')',
      'if exist "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" (',
      '  start "" "%LocalAppData%\\Google\\Chrome\\Application\\chrome.exe" --app=%COTTAGE_URL%',
      '  exit /b 0',
      ')',
      'start "" "%COTTAGE_URL%"',
      '',
    ].join('\r\n');

    const urlShortcut = [
      '[InternetShortcut]',
      `URL=${launchUrl}`,
      `IconFile=${origin}/favicon-32x32.png`,
      'IconIndex=0',
      '',
    ].join('\r\n');

    const readme = [
      'COTTAGE Desktop App Package (Windows)',
      '====================================',
      '',
      `Official App URL: ${origin}`,
      '',
      'How to launch COTTAGE as a standalone desktop app:',
      '1. Extract this ZIP folder.',
      '2. Double-click "Install-COTTAGE-App.cmd" to open COTTAGE in standalone window mode,',
      '   or copy "COTTAGE.url" to your Desktop.',
      '3. In Microsoft Edge or Google Chrome, click the Install icon in the address bar',
      '   to pin COTTAGE permanently to the Start Menu & Taskbar.',
      '',
    ].join('\r\n');

    const zip = buildZipArchive([
      { name: 'Install-COTTAGE-App.cmd', content: cmdScript, executable: true },
      { name: 'COTTAGE.url', content: urlShortcut },
      { name: 'README.txt', content: readme },
    ]);

    res.type('application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="COTTAGE-Windows-App.zip"');
    return res.send(zip);
  }

  if (platform === 'macos_dmg_arm' || platform === 'macos_dmg_intel') {
    const commandScript = [
      '#!/bin/bash',
      `URL="${launchUrl}"`,
      'if [ -d "/Applications/Google Chrome.app" ]; then',
      '  open -na "Google Chrome" --args --app="$URL"',
      'elif [ -d "/Applications/Microsoft Edge.app" ]; then',
      '  open -na "Microsoft Edge" --args --app="$URL"',
      'else',
      '  open "$URL"',
      'fi',
      '',
    ].join('\n');

    const readme = [
      'COTTAGE Desktop App Package (macOS)',
      '==================================',
      '',
      `Official App URL: ${origin}`,
      '',
      'How to launch COTTAGE as a standalone Mac app:',
      '1. Extract this ZIP archive.',
      '2. Double-click "Open COTTAGE App.command" (if prompted, Right-click -> Open).',
      '3. Or open the URL above in Safari (macOS Sonoma+) and choose File -> Add to Dock.',
      '',
    ].join('\n');

    const zip = buildZipArchive([
      { name: 'Open COTTAGE App.command', content: commandScript, executable: true },
      { name: 'README.txt', content: readme },
    ]);

    res.type('application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="COTTAGE-macOS-App.zip"');
    return res.send(zip);
  }

  if (platform === 'linux_appimage' || platform === 'linux_deb' || platform === 'linux_rpm') {
    const desktopEntry = [
      '[Desktop Entry]',
      'Version=1.0',
      'Type=Application',
      'Name=COTTAGE',
      'Comment=International Dating & Social Network',
      `Exec=xdg-open ${launchUrl}`,
      'Terminal=false',
      'Categories=Network;Chat;',
      '',
    ].join('\n');

    const installSh = [
      '#!/usr/bin/env bash',
      'set -e',
      'mkdir -p "$HOME/.local/share/applications"',
      'cp "$(dirname "$0")/cottage.desktop" "$HOME/.local/share/applications/cottage.desktop"',
      'chmod +x "$HOME/.local/share/applications/cottage.desktop"',
      'echo "COTTAGE installed to your application menu."',
      `if command -v google-chrome >/dev/null 2>&1; then nohup google-chrome --app="${launchUrl}" >/dev/null 2>&1 &`,
      `elif command -v chromium >/dev/null 2>&1; then nohup chromium --app="${launchUrl}" >/dev/null 2>&1 &`,
      `else xdg-open "${launchUrl}"; fi`,
      '',
    ].join('\n');

    const readme = [
      'COTTAGE Desktop App Package (Linux)',
      '===================================',
      `Official App URL: ${origin}`,
      '',
      'Run ./install-cottage.sh after extracting to add COTTAGE to your desktop launcher.',
      '',
    ].join('\n');

    const zip = buildZipArchive([
      { name: 'cottage.desktop', content: desktopEntry, executable: true },
      { name: 'install-cottage.sh', content: installSh, executable: true },
      { name: 'README.txt', content: readme },
    ]);

    res.type('application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="COTTAGE-Linux-App.zip"');
    return res.send(zip);
  }

  // Universal standalone launcher HTML (Android, Chromebook, Web)
  const htmlLauncher = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Launch COTTAGE App</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #FBF8F5; color: #2A1C19; display: flex; min-height: 100vh; align-items: center; justify-content: center; margin: 0; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: #fff; border: 1px solid #e7e5e4; border-radius: 24px; padding: 32px; text-align: center; box-shadow: 0 10px 30px rgba(42,28,25,0.08); }
    h1 { margin: 0 0 8px; font-size: 24px; }
    p { margin: 0 0 24px; color: #57534e; font-size: 14px; line-height: 1.5; }
    a.btn { display: inline-block; width: 100%; box-sizing: border-box; padding: 14px 20px; border-radius: 14px; background: #B43E46; color: #fff; font-weight: 700; text-decoration: none; font-size: 15px; }
  </style>
  <meta http-equiv="refresh" content="1;url=${launchUrl}" />
</head>
<body>
  <div class="card">
    <h1>COTTAGE App</h1>
    <p>Opening COTTAGE in app mode. On mobile or Chrome, tap "Install App" or "Add to Home Screen" once open.</p>
    <a class="btn" href="${launchUrl}">Open COTTAGE Now</a>
  </div>
</body>
</html>`;

  res.type('text/html');
  res.setHeader('Content-Disposition', 'attachment; filename="COTTAGE-App-Launcher.html"');
  return res.send(htmlLauncher);
});

app.get('/api/qr', async (req, res) => {
  try {
    const origin = getPublicOrigin(req);
    const targetPath = String(req.query.path || '/download');
    const safeUrl = targetPath.startsWith('/') ? `${origin}${targetPath}` : `${origin}/download`;
    const format = String(req.query.format || 'png').toLowerCase();
    const isDownload = req.query.download === '1';

    if (format === 'svg') {
      const svg = await QRCode.toString(safeUrl, {
        type: 'svg',
        margin: 2,
        width: 512,
        color: { dark: '#2A1C19', light: '#FFFFFF' },
      });
      res.type('image/svg+xml');
      if (isDownload) {
        res.setHeader('Content-Disposition', 'attachment; filename="cottage-download-qr.svg"');
      }
      return res.send(svg);
    }

    const buf = await QRCode.toBuffer(safeUrl, {
      type: 'png',
      margin: 2,
      width: 512,
      color: { dark: '#2A1C19', light: '#FFFFFF' },
    });
    res.type('image/png');
    if (isDownload) {
      res.setHeader('Content-Disposition', 'attachment; filename="cottage-download-qr.png"');
    }
    return res.send(buf);
  } catch (error) {
    return res.status(500).json({ error: error instanceof Error ? error.message : 'QR generation failed.' });
  }
});

async function startServer() {
  const httpServer = http.createServer(app);
  const isAssetLikePath = (p: string) =>
    p.startsWith('/api/') ||
    p.startsWith('/uploads/') ||
    p.startsWith('/assets/') ||
    p.startsWith('/src/') ||
    p.startsWith('/@') ||
    p.startsWith('/node_modules/') ||
    /\.(js|mjs|ts|tsx|css|map|png|jpg|jpeg|webp|avif|gif|svg|ico|woff2?|ttf|json|xml|txt|webmanifest|apk|exe|dmg|zip)$/i.test(
      p
    );

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
        ws: { server: httpServer },
      },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.method !== 'GET' || isAssetLikePath(req.path)) {
        return next();
      }
      try {
        const cleanPath = normalizePath(req.path);
        const store = seoEngine.readStore();
        const redirectRule = store.redirects.find(
          (r) => r.isActive && normalizePath(r.fromPath) === cleanPath
        );
        if (redirectRule && redirectRule.toPath) {
          return res.redirect(redirectRule.statusCode || 301, redirectRule.toPath);
        }

        const templatePath = path.resolve(process.cwd(), 'index.html');
        const rawTemplate = fs.readFileSync(templatePath, 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        const origin = getPublicOrigin(req);
        const { html, statusCode, isPrivate } = seoEngine.injectSeoIntoHtml(
          transformed,
          req.originalUrl,
          origin
        );

        if (isPrivate) {
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');
          res.setHeader('Cache-Control', 'no-store');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
        }
        return res.status(statusCode).type('text/html').send(html);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        index: false,
        maxAge: '7d',
      })
    );
    app.get('*', (req, res, next) => {
      if (isAssetLikePath(req.path)) return next();
      const cleanPath = normalizePath(req.path);
      const store = seoEngine.readStore();
      const redirectRule = store.redirects.find(
        (r) => r.isActive && normalizePath(r.fromPath) === cleanPath
      );
      if (redirectRule && redirectRule.toPath) {
        return res.redirect(redirectRule.statusCode || 301, redirectRule.toPath);
      }

      const distHtmlPath = path.resolve(distPath, 'index.html');
      const rawHtml = fs.readFileSync(distHtmlPath, 'utf-8');
      const origin = getPublicOrigin(req);
      const { html, statusCode, isPrivate } = seoEngine.injectSeoIntoHtml(
        rawHtml,
        req.originalUrl,
        origin
      );
      if (isPrivate) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
        res.setHeader('Cache-Control', 'no-store');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
      }
      return res.status(statusCode).type('text/html').send(html);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`COTTAGE server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
