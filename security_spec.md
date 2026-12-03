# Doctor Dubang Firestore Security Specification

## 1. Data Invariants
1. **Default-Deny Baseline**: Every path not explicitly matched defaults to `allow read, write: if false`.
2. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Three-Tier RBAC Hierarchy (`owner` > `admin` > `user`)**:
   - **Owner**: Verified bootstrapped owner (`ajayparmar9801@gmail.com`) or UID present in `/owners/{uid}`. Only Owners may grant/revoke `/admins/{uid}`, update user roles in `/users/{uid}`, or delete `/hospitals/{hospitalId}` and `/emergencyDispatches/{dispatchId}`.
   - **Admin**: Verified Owner or UID present in `/admins/{uid}`. Admins may create/update `/hospitals/{hospitalId}` and advance `/emergencyDispatches/{dispatchId}` statuses.
   - **User**: Standard verified signed-in user; restricted to creating their own `/users/{uid}` with `role == 'user'` and managing their own non-resolved dispatches.
4. **Zero Privilege Escalation**: Users creating their own `/users/{userId}` document must set `role == 'user'` (unless bootstrapped owner) and cannot alter `role` or write to `/owners/{userId}` or `/admins/{userId}`.
5. **Admin & Hospital Directory Integrity**: Only verified Owners may manage `/admins/{userId}`, and only verified Admins/Owners may create or update `/hospitals/{hospitalId}` records.
6. **Dispatch Ownership & Terminal Lock**: A verified user may create an `/emergencyDispatches/{dispatchId}` only with `userId == request.auth.uid` and `status == 'sent'`. Only Admins/Owners can advance or resolve dispatch statuses, and once `status == 'resolved'`, non-admins cannot modify it.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/hospitals/hosp1`
2. Unverified email (`email_verified: false`) owner spoofing attempt with `email: "ajayparmar9801@gmail.com"`
3. Non-owner user attempting to create `/owners/{uid}`
4. Non-admin user attempting to set `role: "owner"` or `role: "admin"` in `/users/{uid}` on create
5. Non-owner user (including a delegated admin) attempting to update `role` field on `/users/{uid}`
6. Non-owner user (including a delegated admin) attempting to write or delete `/admins/{uid}`
7. Non-admin user creating a `/hospitals/hosp1` document with `verified: true`
8. Admin creating `/hospitals/hosp1` with an extra shadow field `isSponsored: true`
9. Admin attempting to delete `/hospitals/hosp1` without Owner privileges
10. User creating `/emergencyDispatches/disp1` with `userId` set to another user's UID or `status: "resolved"`
11. User reading another user's `/emergencyDispatches/dispOther` document
12. User attempting to modify `createdAt` or `aiDispatchBrief` on an existing dispatch
