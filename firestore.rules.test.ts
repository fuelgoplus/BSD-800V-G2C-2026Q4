/**
 * Phase 0 Payload-First Security Test Specification (`firestore.rules.test.ts`)
 * Verifies all 12 "Dirty Dozen" adversarial payloads return PERMISSION_DENIED
 * against `firestore.rules`.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Vault Credential Read Attempt',
    operation: 'get',
    path: 'admin_vault/credentials',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Write Proof Read Attempt',
    operation: 'get',
    path: 'admin_vault/write_proof',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unauthorized Email Vault Setup',
    operation: 'create',
    path: 'admin_vault/credentials',
    payload: {
      tokenHash: 'a'.repeat(64),
      setupByEmail: 'hacker@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Wrong Passcode Write Proof',
    operation: 'create',
    path: 'admin_vault/write_proof',
    payload: {
      actorEmail: 'philiponchang@gmail.com',
      adminToken: '0'.repeat(64),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified Policy Write (Missing Atomic Proof)',
    operation: 'update',
    path: 'access_config/policy',
    payload: { mode: 'public' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow Field Injection on Policy',
    operation: 'update',
    path: 'access_config/policy',
    payload: { mode: 'restricted', isRoot: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Policy Value Poisoning / Oversized String',
    operation: 'update',
    path: 'access_config/policy',
    payload: { mode: 'open', noticeMessage: 'x'.repeat(600) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Visitor Self-Grant Without Admin Proof',
    operation: 'create',
    path: 'access_grants/' + 'b'.repeat(64),
    payload: { role: 'viewer', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Grant Role Escalation',
    operation: 'create',
    path: 'access_grants/' + 'c'.repeat(64),
    payload: { role: 'admin', status: 'active' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Grant Collection Scraping (List)',
    operation: 'list',
    path: 'access_grants',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Admin Directory PII Theft',
    operation: 'get',
    path: 'admin_directory/' + 'f'.repeat(64),
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Directory Array Overflow (> 200 Entries)',
    operation: 'update',
    path: 'admin_directory/' + 'd'.repeat(64),
    payload: { entries: new Array(201).fill({}) },
    expected: 'PERMISSION_DENIED',
  },
];
