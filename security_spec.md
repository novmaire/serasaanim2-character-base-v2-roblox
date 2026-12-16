# Security Specification — Roblox Animation Studio (Serasaanim2 Foundation)

## 1. Data Invariants
1. **Zero PII Storage**: `/users/{userId}` stores only `ownerId`, `createdAt`, and `updatedAt`. Email, display name, and avatar stay strictly inside Firebase Auth tokens (`currentUser`).
2. **Strict Ownership & Verified Accounts**: Every read, list, create, update, and delete requires `request.auth != null`, `request.auth.token.email_verified == true`, and exact match between path `{userId}`, `request.auth.uid`, and `ownerId`.
3. **Parent Document Master Gate**: Every subcollection document creation under `/users/{userId}/(libraryItems|assetChunks|appState)` checks `exists(/databases/$(database)/documents/users/$(userId))` so orphaned records cannot be written without a valid parent user doc.
4. **Lock Integrity on Library Items**: Updating or deleting a `LibraryItem` whose `locked == true` is strictly forbidden unless executing the dedicated `LockToggle` action (`affectedKeys().hasOnly(['locked', 'updatedAt'])`). Locked items cannot have their `name`, `payload`, `assetIds`, or `thumbnailDataUrl` modified, nor can they be deleted.
5. **Immutable Identity & Temporal Fields**: `id`, `ownerId`, `category`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal server `request.time`.
6. **Strict Bounds & Native Maps**: All strings enforce explicit `.size()` bounds; IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars); arrays enforce `.size() <= 32`; `payload` is a bounded native Map (`<= 40` keys), never serialized JSON strings.
7. **Query Enforcement**: `allow list` explicitly evaluates `userId == request.auth.uid && resource.data.ownerId == request.auth.uid` on the rule side.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Cross-User Identity Spoof (`create` under another user's `{userId}`)**
2. **Owner Field Spoof (`ownerId` set to victim UID inside own path)**
3. **Unverified Email Bypass (`token.email_verified == false`)**
4. **Shadow Ghost Field Injection (`isAdmin: true` added on `libraryItems` create)**
5. **Oversized ID Poisoning (`itemId` length > 128 chars or containing `/..`)**
6. **Locked Item Overwrite (`update` changing `name`/`payload` while `existing().locked == true`)**
7. **Locked Item Deletion (`delete` attempted while `existing().locked == true`)**
8. **Immutable Field Mutation (`update` altering `category` or `ownerId` or `createdAt`)**
9. **Client-Spoofed Timestamp (`createdAt` / `updatedAt` != `request.time`)**
10. **Payload Type / Size Poisoning (`dataB64.size() > 600000` or `assetIds.size() > 32`)**
11. **Unbounded Blanket List Query (`list` on `/users` or missing `ownerId == uid` filter)**
12. **Orphan Subcollection Write (creating `libraryItems` before `/users/{userId}` parent document exists)**
