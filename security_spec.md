# COTTAGE Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Public discovery documents in `/profiles/{uid}` never contain `email`, `phone`, `dateOfBirth`, `role`, `paymentStatus`, `coins`, or `freeMessagesUsed`. Sensitive data lives exclusively in `/accounts/{uid}`, readable only by the owner (`uid == request.auth.uid`) or a verified Admin.
2. **Admin Concealment & Exclusive Single-Session Lock**: Admin accounts must never be listed as discoverable profiles (`isHidden == false` required for non-admin public visibility) and `/admins/{uid}` is strictly restricted to verified bootstrap admin emails (`sevenjoel326@gmail.com`, `luckydraw.com24@gmail.com`). Only one admin session lock (`/admin_session/active`) can be held at any moment.
3. **Anti-Privilege-Escalation**: Users cannot create or update `/accounts/{uid}` with `role == 'admin'`, `paymentStatus == 'paid'`, or `membershipTier != 'free'` without Admin authorization.
4. **Participant-Scoped Conversations & Calls**: Match documents (`/matches/{matchId}`), messages (`/matches/{matchId}/messages/{messageId}`), and WebRTC calls (`/calls/{callId}`) are strictly readable and writable only by the two participants (`userA`/`userB` or `callerId`/`calleeId`) or an Admin.
5. **Server-Time & ID Hygiene**: All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), strings are bounded in `.size()`, and timestamps (`createdAt`, `updatedAt`) enforce `request.time` on creation/mutation.
6. **Terminal Locking**: Approved/rejected `/payment_submissions/{id}` and resolved/dismissed `/reports/{id}` cannot be reopened or altered by non-admin users.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Assigned Admin Role**: Creating `/accounts/{uid}` with `{ "role": "admin" }` as a regular user.
2. **Self-Paid Bypass**: Updating `/accounts/{uid}` with `{ "paymentStatus": "paid", "membershipTier": "vip" }` as a regular user.
3. **Ghost Field Injection (Shadow Update)**: Updating `/profiles/{uid}` with `{ "bio": "Hi", "isVerifiedAdmin": true }`.
4. **Cross-User PII Read**: Authenticated user A reading `/accounts/userB`.
5. **Unverified Email Spoof**: User with `email == 'sevenjoel326@gmail.com'` and `email_verified == false` attempting to create `/admins/{uid}`.
6. **Unrelated Message Eavesdrop**: Authenticated user C reading `/matches/A_B/messages/msg1`.
7. **Sender Spoofing in Chat**: Participant A creating a message with `senderId: "userB"`.
8. **ID Poisoning**: Creating `/profiles/` with a 500-character ID or invalid characters `../../evil`.
9. **Blanket List Query Scraping**: Listing `/accounts` or `/payment_submissions` without ownership or admin privilege.
10. **Non-Admin Settings Tampering**: Regular user updating `/app_settings/general` (`freeMessageLimit: 999`).
11. **Admin Message Forgery**: Regular user creating `/admin_messages/msg1` targeting `"ALL"`.
12. **Terminal Payment Tampering**: Regular user updating a `payment_submissions` document from `pending` to `approved`.
