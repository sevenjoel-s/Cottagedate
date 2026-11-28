import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '2mb' }));

// Ensure uploads directory exists
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Serve uploaded media safely
app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  },
  express.static(UPLOADS_DIR, { maxAge: '7d' })
);

// Allowed media MIME types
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
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = MIME_TO_EXT[file.mimetype] || '.bin';
    const safeName = `${Date.now()}_${crypto.randomBytes(12).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB max
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Unsupported media file type.'));
      return;
    }
    cb(null, true);
  },
});

// Authoritative membership tier pricing (USD)
const MEMBERSHIP_PACKAGES: Record<string, { name: string; price: string; amount: number }> = {
  gold: { name: 'COTTAGE Gold Membership', price: '19.99', amount: 19.99 },
  platinum: { name: 'COTTAGE Platinum Membership', price: '39.99', amount: 39.99 },
  vip: { name: 'COTTAGE VIP Ambassador', price: '79.99', amount: 79.99 },
};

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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'cottage-platform' });
});

// Media upload route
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

// Optional PayPal Orders v2 API helpers
async function getPayPalAccessToken(): Promise<{ token: string; baseUrl: string } | null> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const baseUrl =
    process.env.PAYPAL_MODE === 'live'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com';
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

app.post('/api/payments/paypal/create-order', async (req, res) => {
  try {
    const { plan } = req.body ?? {};
    if (typeof plan !== 'string' || !MEMBERSHIP_PACKAGES[plan]) {
      return res.status(400).json({ error: 'Invalid membership plan selected.' });
    }
    const pkg = MEMBERSHIP_PACKAGES[plan];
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
            description: pkg.name,
            amount: { currency_code: 'USD', value: pkg.price },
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

app.post('/api/payments/paypal/capture-order', async (req, res) => {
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

// Technical SEO endpoints
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain').send(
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
  const origin = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
    ? process.env.APP_URL.replace(/\/$/, '')
    : `${req.protocol}://${req.get('host')}`;
  const urls = ['/', '/?page=about', '/?page=safety', '/?page=blog', '/?page=privacy', '/?page=terms'];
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
