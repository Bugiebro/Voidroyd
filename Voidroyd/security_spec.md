# Security Specification — Skyforge Brawl Firestore Rules

## 1. Data Invariants
1. Every document in `/leaderboard/{userId}` MUST have `userId == request.auth.uid` on create and update.
2. `uid` inside the document MUST match `request.auth.uid` and remain immutable after creation.
3. All numeric counters (`matchesWon`, `matchesPlayed`, `roundsWon`, `kills`, `deaths`) MUST be non-negative integers (`is int && >= 0 && <= 1000000`), and `matchesWon <= matchesPlayed`.
4. `displayName` MUST be a string between 1 and 32 characters; `favoriteClass` MUST be one of `['cleric', 'knight', 'merchant', 'scout']`.
5. `updatedAt` MUST equal `request.time` on both create and update.
6. Updates MUST be monotonic (counters cannot decrease) and `affectedKeys()` MUST only touch the allowed mutable stat keys.
7. Clients cannot delete leaderboard records or inject shadow/admin fields.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated create to `/leaderboard/user1` -> PERMISSION_DENIED
2. Unverified email create (`email_verified == false`) -> PERMISSION_DENIED
3. Identity spoofing: user A creates `/leaderboard/userB` -> PERMISSION_DENIED
4. UID mismatch: user A creates `/leaderboard/userA` with `uid: "userB"` -> PERMISSION_DENIED
5. Shadow field injection: adding `isAdmin: true` -> PERMISSION_DENIED
6. Oversized displayName (`> 32 chars`) -> PERMISSION_DENIED
7. Oversized path ID (`> 128 chars` or invalid chars) -> PERMISSION_DENIED
8. Invalid class enum (`favoriteClass: "hacker"`) -> PERMISSION_DENIED
9. Negative or inflated match stats (`matchesWon: 10, matchesPlayed: 2`) -> PERMISSION_DENIED
10. Client-forged timestamp (`updatedAt != request.time`) -> PERMISSION_DENIED
11. Counter rollback on update (`kills < resource.data.kills`) -> PERMISSION_DENIED
12. Delete attempt on `/leaderboard/{userId}` -> PERMISSION_DENIED
