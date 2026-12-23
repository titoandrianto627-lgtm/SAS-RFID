# Security Specification — Absensi RFID SMAN 1 Majalaya Kab. Karawang

## 1. Data Invariants
1. **Default-Deny Gate**: All paths not explicitly matched under `/databases/{database}/documents` are denied.
2. **Verified Email Mandate**: No authenticated operation succeeds unless `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict Email Allowlist & RBAC Segregation**:
   - `admin`: Bootstrapped admin (`titoandrianto627@gmail.com` verified) or email explicitly registered in `/registeredEmails/{sha256(email)}` with `active == true` and `role == 'admin'` (or legacy `/admins/{uid}` whose email is active in `/registeredEmails`). Full CRUD on `students`, `settings`, `holidays`, `attendanceLogs`, `waliRekap`, `users`, `admins`, and `registeredEmails`.
   - `operator`: Email explicitly registered in `/registeredEmails/{sha256(email)}` with `active == true` and `role == 'operator'`. Read-only access to `settings`, `holidays`, `students`, and `attendanceLogs` plus `create`-only access on `attendanceLogs` (for Dashboard, Live Report, and Scanner RFID). Denied modifying/deleting attendance logs, mutating school/student/waliRekap records, and listing `registeredEmails`.
   - Unregistered Google emails are denied access to `users`, `settings`, `holidays`, `students`, `attendanceLogs`, `waliRekap`, `admins`, and cannot enumerate `registeredEmails`.
4. **No Self-Role Escalation**: A user creating their own `/users/{uid}` profile must already be in `/registeredEmails` (or bootstrapped admin), may only set `role == 'operator'` unless `isAdmin()`, and cannot escalate their own `role`.
5. **Single Scan Per Day Invariant**: `attendanceLogs/{logId}` requires deterministic ID `{date}_{studentId}` or valid ID matching `^[a-zA-Z0-9_\-]+$` and existing referenced `students/{studentId}` on create.
6. **Temporal & Boundary Integrity**: All `createdAt`/`updatedAt` timestamps must equal `request.time`. All string fields enforce `.size()` upper bounds matching `firebase-blueprint.json`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unregistered Email Self-Signup**: Any verified Google email not listed in `/registeredEmails` attempts to create `/users/{uid}` or read `/students`. -> Expected: `PERMISSION_DENIED`.
2. **Self-Role Update**: Operator updates `/users/{uid}` changing `role` from `'operator'` to `'admin'`. -> Expected: `PERMISSION_DENIED`.
3. **Unverified Email Spoofing**: Token with `email: 'titoandrianto627@gmail.com'` and `email_verified: false` attempts write on `/settings/school`. -> Expected: `PERMISSION_DENIED`.
4. **Operator Mutating Student**: Operator attempts `create` or `delete` on `/students/2026001`. -> Expected: `PERMISSION_DENIED`.
5. **Operator Deleting Attendance Log**: Operator attempts `delete` on `/attendanceLogs/2026-12-15_2026001`. -> Expected: `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Admin creates `/students/2026001` with extra ghost field `isBypassed: true`. -> Expected: `PERMISSION_DENIED`.
7. **Orphan Attendance Log**: Admin attempts to create `/attendanceLogs/2026-12-15_nonexistent` referencing missing student. -> Expected: `PERMISSION_DENIED`.
8. **Invalid ID Poisoning**: Request uses path ID longer than 128 chars or containing `$` / `.` characters. -> Expected: `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Create payload passes `createdAt: new Date('2020-01-01')` instead of serverTimestamp (`request.time`). -> Expected: `PERMISSION_DENIED`.
10. **PII Cross-User Read & Allowlist Enumeration**: Operator or unregistered user attempts `get` on `/users/other_uid` or `list` on `/registeredEmails`. -> Expected: `PERMISSION_DENIED`.
11. **Oversized String DoS**: Admin attempts to save `name` with 500 characters (> maxLength 120) on `/students/2026001`. -> Expected: `PERMISSION_DENIED`.
12. **Immutable Field Tampering**: Update on `/attendanceLogs/{id}` attempts to alter `createdAt` or `recordedBy`. -> Expected: `PERMISSION_DENIED`.
