# Security Specification — Criterio Quant (Firestore Rules)

## 1. Data Invariants
1. A `UserProfile` at `/users/{userId}` can only be read, created, or updated by the authenticated user matching `userId`.
2. Private PII (`email`) is isolated in `/users/{userId}/private/info` and is never readable or writable by other users.
3. Every `MemoryNode` under `/users/{userId}/memories/{memoryId}` must contain `ownerId == request.auth.uid == userId`, bounded string lengths, bounded arrays (`sourceUrls <= 6`, `relatedIds <= 8`), and server timestamps.
4. `LearningCalibration` under `/users/{userId}/learning_stats/{statId}` must enforce `ownerId == request.auth.uid == userId`, non-negative numeric counters, and server timestamps.
5. `email_verified` note: users registering via Email/Password may not be verified immediately upon signup, so owner-scoped paths require `isSignedIn() && request.auth.uid == userId` with strict schema validation and zero cross-user access.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/alice/memories/m1`.
2. **Cross-user read** by `bob` on `/users/alice/private/info`.
3. **Identity spoofing on create**: `bob` creating `/users/bob/memories/m1` with `ownerId: "alice"`.
4. **Shadow field injection**: creating a `UserProfile` with extra field `isAdmin: true`.
5. **Owner hijack on update**: changing `ownerId` from `alice` to `bob` in `/users/alice/memories/m1`.
6. **ID poisoning**: creating `/users/alice/memories/bad$id!@#` failing `isValidId()`.
7. **Oversized string DoS**: creating a memory node with a 10,000-character `summary` (> 1500).
8. **Unbounded array injection**: creating a memory node with 20 `sourceUrls` (> 6).
9. **Client timestamp forgery**: creating a memory node with a backdated `createdAt` not matching `request.time`.
10. **Invalid enum injection**: setting `outcome: "hacked"` instead of `pendiente | acierto | fallo`.
11. **Value poisoning on update**: updating `confidence` to a string `"high"` instead of a number in `[0, 100]`.
12. **Blanket list scraping**: `bob` executing a `list` query on `/users/alice/memories`.
