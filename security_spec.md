# BuRo3 by NepeX Firestore Security Specification

## 1. Data Invariants
1. **User Isolation**: Every profile, chat session, message, and learned memory resides under `/users/{userId}` and is accessible only to an authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Integrity**: A `ChatMessage` under `/users/{userId}/chats/{chatId}/messages/{messageId}` can only be created, read individually, updated, or deleted if the parent `ChatSession` exists and belongs to `userId`.
3. **Immutable Ownership & Timestamps**: `uid`, `userId`, `id`, and `createdAt` are immutable after document creation. All `createdAt` and `updatedAt` fields must equal `request.time` (`serverTimestamp()`).
4. **Strict Payload Boundaries**: Every write validates exact required and allowed keys (`hasAll` / `hasOnly`), field types, enum values, regex-constrained IDs (`^[a-zA-Z0-9_\-]+$`), strict string length limits, and numeric wallet bounds (`tokenBalance` 0–1,000,000, daily round counters 0–10,000, `quotaDate` `YYYY-MM-DD`) matching `firebase-blueprint.json`.
5. **351-Token Welcome Integrity**: Profile creation enforces `tokenBalance == 351`, `welcomeBonusClaimed == true`, and zero initial spend/usage; updates enforce `welcomeBonusClaimed` monotonicity and prevent unbacked balance inflation.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-User Profile Read**: Authenticated user B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **User Directory Enumeration**: Authenticated user attempts `list /users`. Expected: `PERMISSION_DENIED`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts `create /users/userA/chats/c1`. Expected: `PERMISSION_DENIED`.
4. **Shadow Field Injection (Profile)**: User A creates profile with extra `isAdmin: true` field. Expected: `PERMISSION_DENIED`.
5. **UID Spoofing (Chat)**: User A creates `/users/userA/chats/c1` with `userId: "userB"`. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: User A attempts `create /users/userA/chats/bad..id!` with illegal characters or >128 chars. Expected: `PERMISSION_DENIED`.
7. **Orphaned Message Creation**: User A attempts to create a message under a non-existent `chatId`. Expected: `PERMISSION_DENIED`.
8. **Backdated Timestamp**: User A creates a memory with client-forged `createdAt` instead of `request.time`. Expected: `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: User A updates a chat session and changes `createdAt` or `userId`. Expected: `PERMISSION_DENIED`.
10. **Oversized Content (Denial of Wallet)**: User A writes a `LearnedMemory` with `content.size() > 2000` or `ChatMessage` with `content.size() > 60000`. Expected: `PERMISSION_DENIED`.
11. **Invalid Enum Injection**: User A creates a `LearnedMemory` with `category: "arbitrary"` or `ChatMessage` with `role: "system"`. Expected: `PERMISSION_DENIED`.
12. **Shadow Update on Memory**: User A updates a memory and injects an unexpected key `verifiedByAdmin: true`. Expected: `PERMISSION_DENIED`.
