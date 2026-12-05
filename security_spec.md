# COTTAGE Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Public discovery documents in `/profiles/{uid}` never contain `email`, `phone`, `dateOfBirth`, `role`, `paymentStatus`, `coins`, or `freeMessagesUsed`. Sensitive data lives exclusively in `/accounts/{uid}`, readable only by the owner (`uid == request.auth.uid`) or a verified Admin.
2. **Admin Concealment & Exclusive Single-Session Lock**: Admin accounts must never be listed as discoverable profiles (`isHidden == false` required for non-admin public visibility) and `/admins/{uid}`, `isBootstrapAdmin()`, `isSuperAdmin()`, `isAdmin()`, and `hasPermission()` are strictly restricted to the sole verified administrator email (`sevenjoel326@gmail.com`). Only one admin session lock (`/admin_session/active`) can be held at any moment.
3. **Anti-Privilege-Escalation**: Users cannot create or update `/accounts/{uid}` with `role == 'admin'`, `paymentStatus == 'paid'`, or `membershipTier != 'free'` without Admin authorization.
4. **Participant-Scoped Conversations & Calls**: Match documents (`/matches/{matchId}`), messages (`/matches/{matchId}/messages/{messageId}`), and WebRTC calls (`/calls/{callId}`) are strictly readable and writable only by the two participants (`userA`/`userB` or `callerId`/`calleeId`) or an Admin.
5. **Server-Time & ID Hygiene**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), strings are bounded in `.size()`, and timestamps (`createdAt`, `updatedAt`) enforce `request.time` on creation/mutation.
6. **Terminal Locking & Ledger Immutability**: Approved/rejected `/payment_submissions/{id}` and resolved/dismissed `/reports/{id}` cannot be reopened by non-admin users. `/refunds/{id}` and `/auditLogs/{id}` are strictly append-only (no client update or delete permitted).
7. **Dynamic Pricing & Payment Server Integrity**: `/pricingPlans/{id}`, `/coupons/{id}`, and `/paymentGateways/{id}` can only be mutated by the sole verified administrator. Backend `/api/payments/calculate` and `/api/payments/verify` recompute all discounts, taxes, and fees from Firestore—client-supplied prices are never trusted.
8. **Subscription & Payment Anti-Fraud**: Users can only read their own `/subscriptions/{id}` and `/payments/{id}`, and can only create `/payments/{id}` in `status == 'pending'` with `refundedAmount == 0`. Activation, completion, and refunds require verified server webhooks or sole administrator authorization.
9. **Sole Administrator Policy & RBAC Audit**: Delegated admin privilege escalation is disabled across rules and backend; all administrative actions in `/blogArticles`, `/localLandingPages`, `/seoConfigs`, `/seoAudits`, `/adminRoles`, and `/platformSettings` require verified `sevenjoel326@gmail.com`.
10. **Secrets Isolation**: Gateway secret keys (`PAYPAL_CLIENT_SECRET`, `CHAPA_SECRET_KEY`, `TELEBIRR_APP_KEY`, `EBIRR_API_KEY`, `CBE_BIRR_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET`) exist solely in server-side `process.env` and are never written to Firestore or frontend bundles.
11. **User File Storage & Metadata Isolation**: Uploaded binary objects are stored exclusively in Firebase Storage under `/user-upload/{uid}/{fileName}` where `request.auth.uid == uid` and `email_verified == true`. Corresponding file metadata in `/users/{uid}/files/{fileId}` can only be listed, created, or deleted by the owning verified user (or sole verified administrator for moderation) and must enforce `storagePath` prefix matching `^user-upload/{uid}/.*`.
12. **Dating Privacy & SEO Isolation**: Public SEO endpoints (`/sitemap.xml`, `/robots.txt`, `/blog/*`, `/dating/*`, Schema.org JSON-LD) never expose private dating profiles, photos, chats, emails, or PII. Private routes enforce `noindex, nofollow` and `X-Robots-Tag: noindex, nofollow`. Profile indexing opt-in (`allowPublicIndexing`) defaults strictly to `false`.

## 2. The Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role**: Creating `/accounts/{uid}` with `{ "role": "admin" }` as a regular user.
2. **Self-Paid Bypass**: Updating `/accounts/{uid}` with `{ "paymentStatus": "paid", "membershipTier": "vip" }` as a regular user.
3. **Ghost Field Injection (Shadow Update)**: Updating `/profiles/{uid}` with `{ "bio": "Hi", "isVerifiedAdmin": true }`.
4. **Cross-User PII Read**: Authenticated user A reading `/accounts/userB`.
5. **Unverified Email Spoof**: User with `email == 'sevenjoel326@gmail.com'` and `email_verified == false` attempting to create `/admins/{uid}`.
6. **Unrelated Message Eavesdrop**: Authenticated user C reading `/matches/A_B/messages/msg1`.
7. **Sender Spoofing in Chat**: Participant A creating a message with `senderId: "userB"`.
8. **ID Poisoning**: Creating `/profiles/` with a 500-character ID or invalid characters `../../evil`.
9. **Blanket List Query Scraping**: Listing `/accounts` or `/payment_submissions` without ownership or admin privilege.
10. **Non-Admin Settings Tampering**: Regular user updating `/app_settings/general` or `/platformSettings/general`.
11. **Admin Message Forgery**: Regular user creating `/admin_messages/msg1` targeting `"ALL"`.
12. **Terminal Payment Tampering**: Regular user updating a `payment_submissions` document from `pending` to `approved`.
13. **Pricing Plan Manipulation**: Non-admin user creating or altering `/pricingPlans/plan_gold_monthly` with `price: 0.01`.
14. **Self-Completed Payment Forgery**: Regular user creating `/payments/pay1` with `status: "completed"`.
15. **Self-Granted Subscription**: Regular user creating `/subscriptions/sub1` with `status: "active"`.
16. **Unauthorized Refund Issuance**: Regular user or non-Finance admin creating `/refunds/rf1`.
17. **Audit Log Deletion / Tampering**: Even a Super Admin attempting to update or delete an immutable `/auditLogs/{id}` entry.
18. **RBAC Privilege Escalation**: Non-Super Admin user assigning themselves `manage_roles` in `/adminUsers/{uid}`.
19. **Cross-User File Metadata Injection**: Authenticated user A attempting to create or delete `/users/userB/files/file1`.
20. **Storage Path Spoofing in File Metadata**: Authenticated user A creating `/users/userA/files/file1` with `storagePath: "user-upload/userB/secret.png"`.

