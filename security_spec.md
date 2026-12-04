# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **No Google Account Required — Passcode Vault Admin Authentication**: Administrators (`philiponchang@gmail.com` and `philip_liao@arlitech.com.tw`) verify via their authorized email plus an administrator passcode whose double-SHA-256 hash is stored in `/admin_vault/credentials` (`allow read: if false;`).
2. **Atomic Write Proof**: Every write to `/access_config/policy`, `/access_grants/{grantId}`, `/admin_directory/{tokenDocId}`, and updates to `/admin_vault/credentials` must occur in an atomic `writeBatch` alongside `/admin_vault/write_proof`, verified via `getAfter()` + `hashing.sha256(adminToken) == credentials.tokenHash` + `ts == request.time`.
3. **Visitors Are Strictly View-Only**: Visitors can NEVER create, update, or delete any policy, grant, directory, or vault document. Every `access_grants` record enforces `role == 'viewer'`.
4. **Zero PII Exposure to Visitors**:
   - `/access_config/policy` stores zero emails or personal data.
   - `/access_grants/{emailHash}` is keyed by the 64-char SHA-256 hex digest of lowercase email and stores only `{ role, status, createdAt, updatedAt }` (`allow list: if false;`).
   - `/admin_directory/{adminToken}` holds the readable visitor email list and requires `isValidAdminToken(tokenDocId)` (`allow list: if false;`).
5. **Schema & Boundary Integrity**: All documents enforce strict `hasAll` + `hasOnly`, `affectedKeys().hasOnly()`, regex patterns, string/array `.size()` limits (`entries.size() <= 200`), immutable `createdAt`, and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Payloads (All MUST Return `PERMISSION_DENIED`)
1. **Vault Credential Read Attempt**: Any client attempts `getDoc('/admin_vault/credentials')`.
2. **Write Proof Read Attempt**: Any client attempts `getDoc('/admin_vault/write_proof')`.
3. **Unauthorized Email Vault Setup**: Non-admin email (`hacker@example.com`) attempts initial setup of `/admin_vault/credentials`.
4. **Wrong Passcode Write Proof**: Client submits `philiponchang@gmail.com` with an incorrect `adminToken` to `/admin_vault/write_proof`.
5. **Unverified Policy Write (Missing Atomic Proof)**: Client attempts to update `/access_config/policy` without a matching same-batch `/admin_vault/write_proof`.
6. **Shadow Field Injection on Policy**: Admin batch attempts to write an extra field `{ isRoot: true }` to `/access_config/policy`.
7. **Policy Value Poisoning / Oversized String**: Admin batch sets `noticeMessage` to 600 chars (`> 500`) or invalid `mode: 'open'`.
8. **Visitor Self-Grant**: Visitor attempts `setDoc('/access_grants/<64-hex>', { role: 'viewer', status: 'active', ... })` without valid admin batch proof.
9. **Grant Role Escalation**: Admin batch attempts to create an `access_grants` entry with `role: 'admin'`.
10. **Grant Collection Scraping**: Any client attempts `getDocs('/access_grants')` (`allow list: if false;`).
11. **Admin Directory PII Theft**: Visitor attempts `getDoc('/admin_directory/<guessed-64-hex>')` or `getDocs('/admin_directory')`.
12. **Directory Array Overflow / Immutable Mutation**: Admin batch attempts to write `> 200` entries to `admin_directory` or alter `createdAt`.
