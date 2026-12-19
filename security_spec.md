# Harmonic Studio — Firestore Security Specification

## Data Invariants

1. **Tenant Isolation & Ownership**:
   - Every user owns a single workspace document at `/users/{userId}` where `userId == request.auth.uid` and `ownerId == userId`.
   - Subcollections `/users/{userId}/sets/{setId}` and `/users/{userId}/libraries/{libraryId}` are strictly private to `userId`. Cross-user reads, lists, or writes are denied.
   - Root `/users` collection listing is permanently disabled (`allow list: if false`).
2. **Verified Email Requirement on Mutations**:
   - All write operations (`create`, `update`, `delete`) require `request.auth.token.email_verified == true`.
3. **Master Gate Integrity**:
   - Creating, updating, or deleting documents in `/users/{userId}/sets/{setId}` or `/users/{userId}/libraries/{libraryId}` requires that the parent `/users/{userId}` document already exists and has `ownerId == userId`.
4. **Immutable Ownership, Kind & Timestamps**:
   - `ownerId` and `createdAt` are immutable after creation.
   - `SavedSet.kind` (`"active"` vs `"version"`) is immutable after creation.
   - `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on both create and update.
5. **Bounded Collections & Strict Schema**:
   - Unknown or injected fields are rejected via `hasOnly` and `hasAll` on both create and update.
   - `SavedSet.items` is bounded to `<= 120` elements and must match `trackCount`.
   - `CloudLibraryPack.tracks` is bounded to `<= 250` elements and must match `trackCount`.
   - Subcollection `list` queries require `request.query.limit != null && request.query.limit <= 50`.
   - Path IDs (`userId`, `setId`, `libraryId`) must match `^[a-zA-Z0-9_\-]+$` and be 1..128 characters.

## Adversarial Payloads ("Dirty Dozen")

1. **Unauthenticated read of a user workspace** (`/users/uid_alice`) -> `PERMISSION_DENIED`.
2. **Cross-user read of another DJ's saved set** (Bob reading `/users/uid_alice/sets/active`) -> `PERMISSION_DENIED`.
3. **Cross-user write to another DJ's library pack** (Bob writing `/users/uid_alice/libraries/pack1`) -> `PERMISSION_DENIED`.
4. **User directory enumeration** (Alice listing `/users`) -> `PERMISSION_DENIED`.
5. **Unverified email write** (authenticated Alice with `email_verified: false` creating `/users/uid_alice`) -> `PERMISSION_DENIED`.
6. **Subcollection write without Master Gate parent workspace** (verified Alice creating `/users/uid_alice/sets/active` before `/users/uid_alice` exists) -> `PERMISSION_DENIED`.
7. **Timestamp spoofing on create** (verified Alice setting `createdAt` to a client-chosen past timestamp instead of `request.time`) -> `PERMISSION_DENIED`.
8. **Immutable field tampering on update** (verified Alice attempting to mutate `ownerId` or `createdAt` on `/users/uid_alice/sets/active`) -> `PERMISSION_DENIED`.
9. **Unknown/privilege field injection** (verified Alice adding `isAdmin: true` or `role: "admin"` to `/users/uid_alice`) -> `PERMISSION_DENIED`.
10. **Invalid enum / out-of-range numeric payload** (verified Alice setting `notation: "invalid"` or `targetBpm: 999` or `selectedKey: "99z"`) -> `PERMISSION_DENIED`.
11. **Unbounded array / count mismatch DoS payload** (verified Alice uploading 121 items in `SavedSet.items` or mismatched `trackCount`) -> `PERMISSION_DENIED`.
12. **Unbounded list query without limit** (Alice querying `/users/uid_alice/sets` with `limit > 50` or no limit) -> `PERMISSION_DENIED`.
