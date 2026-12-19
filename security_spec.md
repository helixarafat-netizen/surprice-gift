# Security Specification (Phase 0 TDD)

## Data Invariants
1. **No Secrets in Firestore**: `/appState/shared` never stores PINs, admin passwords, emails, or push subscription secrets.
2. **Admin-Only Writes**: Only verified admins (`request.auth.token.email_verified == true` and email `helixarafat@gmail.com`, or an existing `/admins/{uid}` document) may create or update `/appState/shared`.
3. **No Enumeration or Deletion**: `allow list` on `/appState` and `/admins`, and `allow delete` on `/appState/shared` and `/admins/{uid}`, are strictly denied.
4. **Single Document Target**: `/appState/{docId}` only permits `docId == 'shared'`; arbitrary document IDs are denied.
5. **Strict Schema & Bounds**: Every string field is type-checked and bounded (`size() <= MAX`), every array is bounded (`gifts <= 50`, `questions <= 50`, `anniversaryWishes <= 50`, `loveLetters <= 100`, `diaryPages <= 200`), and `updatedAt` MUST equal `request.time`.
6. **Health Check Isolation**: `/test/connection` allows read-only `get` for startup connectivity validation and denies all writes and list queries.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated write to `/appState/shared` → `PERMISSION_DENIED`
2. Non-admin authenticated write to `/appState/shared` → `PERMISSION_DENIED`
3. Spoofed admin email with `email_verified: false` → `PERMISSION_DENIED`
4. Shadow/ghost field `{ "version": 2, "updatedAt": request.time, "isAdmin": true }` → `PERMISSION_DENIED`
5. Invalid document ID `/appState/../../evil` or `/appState/other` → `PERMISSION_DENIED`
6. Fake client timestamp `updatedAt: "2099-01-01T00:00:00Z"` → `PERMISSION_DENIED`
7. Non-integer or negative `version: 0` or `version: "2"` → `PERMISSION_DENIED`
8. Oversized `homeConfig.heading` (> 160 chars) → `PERMISSION_DENIED`
9. Oversized `questions` array (> 50 items) → `PERMISSION_DENIED`
10. Invalid `specialDaysSettings.notificationTime: "99:99"` → `PERMISSION_DENIED`
11. Self-escalation write to `/admins/{uid}` by signed-in user → `PERMISSION_DENIED`
12. List/scrape query on `/appState` or `/admins` → `PERMISSION_DENIED`
