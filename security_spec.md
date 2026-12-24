# GradePoint Security Specification

## 1. Data Invariants
- All reads and writes require Firebase Authentication with `request.auth.token.email_verified == true`.
- School Admin privileges require either the bootstrapped verified owner email (`deesatorrecampo0518@gmail.com`) or a trusted document at `/admins/{request.auth.uid}`.
- Faculty access requires an Admin-registered email record in `/teacherEmails/{normalizedEmail}`.
- Clients cannot self-assign admin status, modify immutable creator/owner IDs, inject unknown fields, or send oversized IDs/strings.
- All timestamps on create/update must equal `request.time`.
- All `list` queries explicitly enforce RBAC (`isAdmin()` or `isFaculty()`).

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/schoolData/meta`.
2. Unverified email spoof with `email: "deesatorrecampo0518@gmail.com"` and `email_verified: false`.
3. Non-admin user creating `/admins/{uid}` to escalate privileges.
4. Non-admin user writing `/teacherEmails/{emailKey}` to invite themselves.
5. Authenticated non-faculty user reading `/schoolData/directory` (PII protection).
6. Oversized document ID (>128 chars) or invalid characters in `{sliceKey}` / `{uid}`.
7. Shadow/ghost field injection (`isAdmin: true`) inside `/schoolData/{sliceKey}`.
8. Wrong field type inside `/schoolData/{sliceKey}` (`payload: "string"` instead of `map`).
9. Forged `updatedBy` UID not matching `request.auth.uid`.
10. Spoofed client timestamp (`updatedAt != request.time`).
11. Unauthenticated `list` scraping of `/teacherEmails`.
12. Non-admin deletion of `/schoolData/{sliceKey}` or `/admins/{uid}`.
