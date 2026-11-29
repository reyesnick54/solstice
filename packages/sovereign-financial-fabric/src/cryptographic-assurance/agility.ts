import {
  createDefaultCryptoSuiteRegistry,
  cryptoSuiteId,
  evaluateCryptoPolicy,
  INITIAL_CRYPTO_MIGRATION_STATE,
  SUITE_SUNREY_ED25519_V1,
  type KeyPurpose,
} from '@solstice/security';

export type AlgorithmNegotiationInput = {
  readonly clientSuites: readonly string[];
  readonly serverMinimumSuite: string;
  readonly protocolVersion: string;
  readonly keyPurpose: KeyPurpose;
};

export type AlgorithmNegotiationResult =
  | { readonly ok: true; readonly selectedSuite: string }
  | { readonly ok: false; readonly reason: 'DOWNGRADE_REJECTED' | 'NO_INTERSECTION' };

const SUITE_PREFERENCE_ORDER = [
  'sunrey-hybrid-ed25519-mldsa-v1',
  'sunrey-hybrid-ed25519-mldsa-sim-v1',
  'sunrey-ed25519-v1',
  'sunrey-app-hmac-v1',
] as const;

function suiteRank(suiteId: string): number {
  const idx = (SUITE_PREFERENCE_ORDER as readonly string[]).indexOf(suiteId);
  return idx === -1 ? -1 : idx;
}

export function negotiateWithDowngradeProtection(
  input: AlgorithmNegotiationInput,
): AlgorithmNegotiationResult {
  if (input.clientSuites.some((id) => id === 'plaintext' || id === 'none')) {
    return { ok: false, reason: 'DOWNGRADE_REJECTED' };
  }

  const registry = createDefaultCryptoSuiteRegistry();
  const serverSuiteIds = new Set(registry.list().map((suite) => suite.suiteId as string));
  const intersection = input.clientSuites.filter((id) => serverSuiteIds.has(id));
  if (intersection.length === 0) {
    return { ok: false, reason: 'NO_INTERSECTION' };
  }

  const minimumRank = suiteRank(input.serverMinimumSuite);
  const candidates = intersection
    .filter((id) => suiteRank(id) >= minimumRank || input.serverMinimumSuite === SUITE_SUNREY_ED25519_V1)
    .sort((a, b) => suiteRank(b) - suiteRank(a));

  for (const suiteId of candidates) {
    const policy = evaluateCryptoPolicy(registry, {
      protocolVersion: input.protocolVersion,
      networkId: 'sunrey-sim',
      actorType: 'APPLICATION',
      keyPurpose: input.keyPurpose,
      suiteId: cryptoSuiteId(suiteId),
      environment: 'simulation',
      migrationState: INITIAL_CRYPTO_MIGRATION_STATE,
      operation: 'SIGN',
    });
    if (policy.outcome === 'ALLOW' || policy.outcome === 'REQUIRE_HYBRID') {
      if (suiteRank(suiteId) < minimumRank && minimumRank !== -1) {
        return { ok: false, reason: 'DOWNGRADE_REJECTED' };
      }
      return { ok: true, selectedSuite: suiteId };
    }
  }

  return { ok: false, reason: 'NO_INTERSECTION' };
}