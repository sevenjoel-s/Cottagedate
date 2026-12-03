# COTTAGE — International Dating & Social Networking Platform

COTTAGE is a full-stack international dating and social networking application powered by React 19, Vite, Express, Firebase Authentication, Cloud Firestore, WebRTC calling, real-time Gemini chat translation, PWA installability, multi-device download management, advertising & revenue bookings, transactional/campaign email delivery, and a private role-based Admin Control Center.

---

## 1. Private Admin Control Center (`/admin`)

- **Private Access Only**: Normal member navigation and UI contain zero links or buttons to the Admin Dashboard.
- **Route**: Navigate directly to `/admin`. Unauthenticated visitors and non-admin accounts are stopped at `AdminLoginGate` (`GET /api/admin/session-check`). Public admin signup is disabled.
- **Security Controls**: Single-admin exclusive session lock (`admin_session/active`), automatic 15-minute idle session auto-expiry, granular RBAC permissions (`adminRoles`, `adminUsers`), and full audit logging (`auditLogs`).

---

## 2. Environment Variables (`.env`)

Copy `.env.example` to `.env` or configure these secrets securely in your hosting environment:

### Core & AI
- `GEMINI_API_KEY`: Server-side API key for chat translation (`/api/translate`) and SEO/ASO AI copy generation (`/api/seo/generate`).
- `APP_URL`: Canonical origin URL for QR codes, verification links, sitemap URLs, and OAuth callbacks.

### Email Verification & Campaigns
- `EMAIL_PROVIDER`: `smtp` | `gmail` | `resend` | `sendgrid` | `brevo` | `mailgun`
- `SMTP_HOST`, `SMTP_PORT` (`587` or `465`), `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` (or `RESEND_API_KEY`, `SENDGRID_API_KEY`, `BREVO_API_KEY`, `MAILGUN_API_KEY`)
- `EMAIL_FROM`, `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO`
- `EMAIL_TOKEN_SECRET`: Secret used to sign verification and unsubscribe tokens.
- `EMAIL_VERIFICATION_EXPIRY_MINUTES`: Default `30`.

### DNS Deliverability Checklist
- **SPF**: `v=spf1 include:_spf.google.com ~all` (adjust to your active provider)
- **DKIM**: Configure the TXT selector key provided by your SMTP/ESP dashboard (`default._domainkey.yourdomain.com`)
- **DMARC**: `v=DMARC1; p=quarantine; rua=mailto:dmarc@yourdomain.com`

### Advertising & Monetization
- PayPal Single Buy Now button: `E5UA4KSL9FVFU` (`https://www.paypal.com/ncp/payment/E5UA4KSL9FVFU`)
- `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_API_BASE` (optional Orders v2 REST verification)
- `CHAPA_SECRET_KEY`, `TELEBIRR_APP_ID`, `CBE_MERCHANT_ID` (server-side Ethiopia local payment validation)
- `GOOGLE_ADSENSE_CLIENT`, `GOOGLE_ADMOB_APP_ID` (only rendered when enabled in Admin Ads Settings)

---

## 3. Native Mobile & Desktop Packaging Guide (`/download`)

Administrators upload signed native installers and manage release metadata under **Admin → App & Downloads** (`POST /api/admin/releases/upload`), which automatically computes SHA-256 checksums, updates file sizes, and publishes them to `/download` (`GET /api/releases/download/:filename`). Unuploaded platforms automatically display `"Coming Soon"`.

### Android APK / Google Play AAB (Capacitor + Android Studio)
1. Build web assets: `npm run build`
2. Initialize Capacitor: `npx cap init COTTAGE app.cottage.dating --web-dir dist`
3. Add Android platform: `npx cap add android && npx cap sync android`
4. Open Android Studio (`npx cap open android`), configure signing keystore, build signed `.apk` / `.aab`, and upload the `.apk` in **Admin → App & Downloads** or publish on Google Play.

### iOS & iPadOS (Capacitor + Xcode / App Store / TestFlight)
1. Never distribute Android `.apk` binaries to iOS users; `/download` guides iPhone/iPad Safari visitors to **Share → Add to Home Screen** until an App Store / TestFlight URL is published.
2. On macOS with Xcode installed: `npx cap add ios && npx cap sync ios && npx cap open ios`
3. Archive and upload to App Store Connect / TestFlight, then paste the live App Store / TestFlight link into **Admin → App & Downloads**.

### Desktop Installers (Windows, macOS, Linux via Electron or Tauri)
1. Wrap the production web URL or `dist/` bundle using Electron Forge / Electron Builder or Tauri (`npx tauri init`).
2. Build signed `.exe` / `.msix` (Windows), `.dmg` / `.pkg` (macOS), and `.AppImage` / `.deb` / `.rpm` (Linux).
3. Upload installers directly in **Admin → App & Downloads** (up to 250 MB per binary; SHA-256 verified automatically).

---

## 4. Verification & Responsive Testing Checklist

- **Build & Lint**: `npm run build` and `npm run lint`
- **Firestore Security Rules**: `npx eslint firestore.rules DRAFT_firestore.rules`
- **Responsive Breakpoints**: Verified across `320px`, `375px`, `768px`, `1024px`, `1440px` (`overflow-x: clip`, `44px` `.touch-target` buttons, mobile chat list <-> thread Back toggle in `/messages`, collapsible Admin drawer on `<lg`, and `prefers-reduced-motion`).
