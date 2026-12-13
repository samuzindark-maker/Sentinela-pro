# Security Specification — SENTINELA PRO

## Data Invariants
1. User profiles (`/users/{userId}`) contain PII (`email`) and are readable only by `isOwner(userId)` or `isAdmin()`.
2. A student cannot self-assign `role: 'admin'` on creation or update.
3. A student cannot self-upgrade `planId` on `/users/{userId}` directly via Firestore client rules unless `planId == 'free'` on creation; paid plan status is authoritatively verified by the backend payment ledger.
4. Public ranking (`/leaderboard/{userId}`) contains zero PII (`email` forbidden) and strictly enforces `uid == request.auth.uid`.
5. Questions (`/questions`), subjects (`/subjects`), plan configurations (`/planConfigs`), announcements (`/announcements`), and challenges (`/challenges`) can only be mutated by verified admins (`isAdmin()`).
6. All subcollections under `/users/{userId}` (`attempts`, `errorBook`, `favorites`, `simulados`, `studyPlans`) enforce `isOwner(userId)` and verify `incoming().uid == userId` and `isValidId(...)`.
7. Completed simulados reach terminal status `'completed'` and cannot be altered by non-admins once finalized.
8. Admin recognition via email strictly requires `request.auth.token.email_verified == true`.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`.
2. Student `u1` creating `/users/u1` with `role: 'admin'`.
3. Student `u1` creating `/users/u1` with `planId: 'premium'`.
4. Student `u1` updating `/users/u1` with `role: 'admin'` or ghost field `isSuperUser: true`.
5. Student `u1` reading `/users/u2` (PII leak attempt).
6. Student `u1` creating `/leaderboard/u2` (UID spoofing).
7. Student `u1` writing `/leaderboard/u1` with extra PII field `email: 'x@y.com'`.
8. Unverified email spoofing admin email (`email_verified: false`) writing `/questions/q1`.
9. Non-admin student creating or deleting `/questions/q1`.
10. Non-admin student modifying `/planConfigs/pro` price to `0`.
11. Student `u1` modifying a finalized `/users/u1/simulados/s1` where `status == 'completed'`.
12. Path ID poisoning with >128 char or special-character document ID `/users/u1/attempts/bad$id`.
