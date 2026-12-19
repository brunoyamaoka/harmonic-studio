/**
 * Adversarial security test specification for Harmonic Studio Firestore Rules.
 * Covers all 12 scenarios defined in security_spec.md.
 * Run against the Firebase Firestore Emulator with @firebase/rules-unit-testing.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  actor: 'anonymous' | 'alice_unverified' | 'alice_verified' | 'bob_verified';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  queryLimit?: number | null;
  requiresParentWorkspace?: boolean;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of user workspace',
    actor: 'anonymous',
    operation: 'get',
    path: '/users/uid_alice',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user read of another DJ saved set',
    actor: 'bob_verified',
    operation: 'get',
    path: '/users/uid_alice/sets/active',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user write to another DJ library pack',
    actor: 'bob_verified',
    operation: 'create',
    path: '/users/uid_alice/libraries/pack_1',
    payload: {
      ownerId: 'uid_alice',
      name: 'Hijacked Pack',
      sourceType: 'nml',
      trackCount: 0,
      tracks: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'User collection enumeration attempt',
    actor: 'alice_verified',
    operation: 'list',
    path: '/users',
    queryLimit: 10,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Unverified email workspace creation',
    actor: 'alice_unverified',
    operation: 'create',
    path: '/users/uid_alice',
    payload: {
      ownerId: 'uid_alice',
      djName: 'DJ Alice',
      setTitle: 'Opening Set',
      notation: 'openkey',
      selectedKey: '1m',
      targetBpm: 124,
      keyLock: true,
      traktorTint: true,
      sound: true,
      showJourney: true,
      sourceName: 'Demo',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Subcollection write bypassing Master Gate parent workspace',
    actor: 'alice_verified',
    operation: 'create',
    path: '/users/uid_alice/sets/active',
    requiresParentWorkspace: false,
    payload: {
      ownerId: 'uid_alice',
      name: 'Active Set',
      kind: 'active',
      fluency: 92,
      trackCount: 0,
      targetBpm: 124,
      items: [],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp spoofing on workspace create',
    actor: 'alice_verified',
    operation: 'create',
    path: '/users/uid_alice',
    payload: {
      ownerId: 'uid_alice',
      djName: 'DJ Alice',
      setTitle: 'Warmup',
      notation: 'openkey',
      selectedKey: '1m',
      targetBpm: 124,
      keyLock: true,
      traktorTint: true,
      sound: true,
      showJourney: true,
      sourceName: 'Demo',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerId and kind mutation on SavedSet update',
    actor: 'alice_verified',
    operation: 'update',
    path: '/users/uid_alice/sets/active',
    requiresParentWorkspace: true,
    payload: {
      ownerId: 'uid_bob',
      kind: 'version',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Privilege/extra field injection on UserWorkspace',
    actor: 'alice_verified',
    operation: 'create',
    path: '/users/uid_alice',
    payload: {
      ownerId: 'uid_alice',
      djName: 'DJ Alice',
      setTitle: 'Set',
      notation: 'openkey',
      selectedKey: '1m',
      targetBpm: 124,
      keyLock: true,
      traktorTint: true,
      sound: true,
      showJourney: true,
      sourceName: 'Demo',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Out-of-range BPM and invalid notation enum',
    actor: 'alice_verified',
    operation: 'update',
    path: '/users/uid_alice',
    payload: {
      notation: 'invalid_system',
      targetBpm: 999,
      selectedKey: '99z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized SavedSet items array (>120) or mismatched trackCount',
    actor: 'alice_verified',
    operation: 'create',
    path: '/users/uid_alice/sets/v_overflow',
    requiresParentWorkspace: true,
    payload: {
      ownerId: 'uid_alice',
      name: 'Overflow Set',
      kind: 'version',
      fluency: 100,
      trackCount: 121,
      targetBpm: 128,
      items: Array.from({ length: 121 }, (_, idx) => ({ id: `t_${idx}` })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unbounded list query exceeding 50 document cap',
    actor: 'alice_verified',
    operation: 'list',
    path: '/users/uid_alice/sets',
    queryLimit: 100,
    expected: 'PERMISSION_DENIED',
  },
];
