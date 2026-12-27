# PAANIPULSE Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. Every document inside `/users/{userId}`, `/users/{userId}/reports/{reportId}`, and `/users/{userId}/tanks/{tankId}` belongs strictly to `userId` (`ownerId == userId == request.auth.uid`), with verified-email enforcement (`request.auth.token.email_verified == true`).
2. `ownerId` and `createdAt` are immutable on update.
3. Timestamps (`createdAt` on create, `updatedAt` on create/update) must equal server `request.time`.
4. All document IDs (`userId`, `reportId`, `tankId`) match `^[a-zA-Z0-9_\-]+$` and are bounded to `<= 128` characters.
5. Every string, number, and array field is strictly type- and size-bounded; unexpected shadow fields are rejected by `hasOnly(...)`.
6. Terminal State Locking: once a report reaches `status == 'Resolved'`, non-admin users cannot overwrite or reopen it.
7. Admin writes to `/admins/{adminId}` are denied to all client SDKs.

## 2. The "Dirty Dozen" Rejected Payloads
1. Unauthenticated read or write on `/users/{uid}/reports`.
2. Verified user attempting to read another user's `/users/{otherUid}/reports`.
3. Create report with spoofed `ownerId` differing from `request.auth.uid`.
4. Create report with shadow field `isConfirmedLeak: true` (rejected by `hasOnly`).
5. Create report with spoofed admin email where `email_verified == false`.
6. Create report with document ID containing path/junk characters (`bad/../id`).
7. Create report with 5,000-character `title` exceeding `maxLength: 200`.
8. Create report with client-forged `createdAt` not equal to `request.time`.
9. Update report attempting to mutate immutable `ownerId` or `createdAt`.
10. Update report already in terminal state `'Resolved'` by non-admin.
11. Update tank with `levelPct: 250` or invalid `valveMode: 'ForceOpen'`.
12. Client attempt to create or modify `/admins/{uid}` to self-escalate privileges.
