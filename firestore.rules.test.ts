// Security Rules Test Runner Specification for Dirty Dozen Payloads
// Run with Firebase Rules Unit Testing when emulator is active.
export const dirtyDozenCases = [
  { name: '1. Unregistered Email Self-Signup', path: 'users/unreg1', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '2. Self-Role Update', path: 'users/op1', op: 'update', expect: 'PERMISSION_DENIED' },
  { name: '3. Unverified Email Spoofing', path: 'settings/school', op: 'update', expect: 'PERMISSION_DENIED' },
  { name: '4. Operator Mutating Student', path: 'students/2026001', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '5. Operator Deleting Attendance Log', path: 'attendanceLogs/2026-12-15_2026001', op: 'delete', expect: 'PERMISSION_DENIED' },
  { name: '6. Shadow Field Injection', path: 'students/2026001', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '7. Orphan Attendance Log', path: 'attendanceLogs/2026-12-15_nonexistent', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '8. Invalid ID Poisoning', path: 'students/bad.id$', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '9. Client Timestamp Forgery', path: 'students/2026001', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '10. PII Cross-User Read & Allowlist Enumeration', path: 'registeredEmails', op: 'list', expect: 'PERMISSION_DENIED' },
  { name: '11. Oversized String DoS', path: 'students/2026001', op: 'create', expect: 'PERMISSION_DENIED' },
  { name: '12. Immutable Field Tampering', path: 'attendanceLogs/2026-12-15_2026001', op: 'update', expect: 'PERMISSION_DENIED' },
];
