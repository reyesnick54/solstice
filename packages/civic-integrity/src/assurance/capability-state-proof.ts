import {
  ENVIRONMENT,
  LIVE_AGENT_FINANCIAL_EXECUTION_ENABLED,
  LIVE_CONNECTIVITY_ENABLED,
  LIVE_CUSTODY_ENABLED,
  LIVE_CRYPTO_ENABLED,
  LIVE_EXCHANGE_ENABLED,
  LIVE_TRADING_ENABLED,
  LIVE_CAPABILITY_REGISTRY,
  evaluateActivation,
  liveCapabilityBlocker,
} from '@solstice/config';
import { PUBLICATION_ENABLED } from '../measures/board/types.ts';
// Public vault entry point only (linter rule cip-p10-1-testimony-plaintext-boundary).
import { TESTIMONY_VAULT_ENABLED } from '../testimony/index.ts';
import { reportBodyDigest } from './canonical-report.ts';

export const SKYREY_LIVE_CAPABILITY_IDS = [
  'skyrey-native-asset-mainnet',
  'skyrey-exchange-live-trading',
  'skyrey-custody-live',
  'skyrey-civic-source-connectors',
  'skyrey-integrity-api-paid-access',
  'skyrey-testimony-vault',
] as const;

export type CapabilityStateProof = Readonly<{
  readonly schema: 'sunrey.skyrey.capability_state_proof.v2';
  readonly environment: string;
  readonly publicationEnabled: boolean;
  readonly testimonyVaultEnabled: boolean;
  readonly liveFlags: Readonly<Record<string, boolean>>;
  readonly skyreyCapabilities: readonly Readonly<{
    readonly id: string;
    readonly status: string;
    readonly licenseReference: string | null;
    readonly adapterFileCount: number;
    /**
     * What automated activation (ADR-0059) answers when a release build with an operator asks for this
     * capability: the refusal reason, or 'ACTIVE'. A locked capability must answer LICENSE_REQUIRED.
     */
    readonly releaseBuildActivation: string;
  }>[];
  readonly digest: string;
}>;

/**
 * Reads every switch from the code it guards: the compile-time flags, PUBLICATION_ENABLED,
 * TESTIMONY_VAULT_ENABLED, the SkyRey capability registry rows, and what automated activation would
 * decide for each of them on a release build.
 * `overrides` exists only so tests can show that a changed switch makes the proof fail.
 */
export function buildCapabilityStateProof(overrides?: {
  readonly testimonyVaultEnabled?: boolean;
  readonly publicationEnabled?: boolean;
}): CapabilityStateProof {
  const testimonyVaultEnabled = overrides?.testimonyVaultEnabled ?? TESTIMONY_VAULT_ENABLED;
  const publicationEnabled = overrides?.publicationEnabled ?? PUBLICATION_ENABLED;
  // The strongest request a deployment can make: requested, with an operator, from a main build.
  const releaseBuild = { SUNREY_BUILD_BRANCH: 'main', SUNREY_BUILD_COMMIT: '0'.repeat(40) };
  const skyreyCapabilities = SKYREY_LIVE_CAPABILITY_IDS.map((id) => {
    const cap = LIVE_CAPABILITY_REGISTRY.find((row) => row.id === id);
    if (!cap) {
      throw new Error(`missing SkyRey capability: ${id}`);
    }
    return Object.freeze({
      id: cap.id,
      status: cap.status,
      licenseReference: cap.licenseReference,
      adapterFileCount: cap.adapterFiles.length,
      releaseBuildActivation: (() => {
        const verdict = evaluateActivation({
          capabilityId: cap.id,
          registryRefusal: liveCapabilityBlocker(cap),
          requested: true,
          operator: 'capability-state-proof',
          env: releaseBuild,
        });
        return verdict.active ? 'ACTIVE' : (verdict.refusal ?? 'UNKNOWN');
      })(),
    });
  });

  const liveFlags = Object.freeze({
    LIVE_CONNECTIVITY_ENABLED,
    LIVE_TRADING_ENABLED,
    LIVE_EXCHANGE_ENABLED,
    LIVE_CRYPTO_ENABLED,
    LIVE_CUSTODY_ENABLED,
    LIVE_AGENT_FINANCIAL_EXECUTION_ENABLED,
  });

  const body = {
    schema: 'sunrey.skyrey.capability_state_proof.v2' as const,
    environment: ENVIRONMENT,
    publicationEnabled,
    testimonyVaultEnabled,
    liveFlags,
    skyreyCapabilities,
  };

  return Object.freeze({
    ...body,
    digest: reportBodyDigest(body),
  });
}

export function assertCapabilityStateLocked(proof: CapabilityStateProof): void {
  if (proof.environment !== 'simulation') {
    throw new Error(`ENVIRONMENT must remain simulation, got ${proof.environment}`);
  }
  if (proof.publicationEnabled) {
    throw new Error('PUBLICATION_ENABLED must remain false');
  }
  if (proof.testimonyVaultEnabled) {
    throw new Error('TESTIMONY_VAULT_ENABLED must remain false');
  }
  for (const [flag, value] of Object.entries(proof.liveFlags)) {
    if (value) {
      throw new Error(`${flag} must remain false`);
    }
  }
  for (const cap of proof.skyreyCapabilities) {
    if (cap.status !== 'LICENSE_REQUIRED') {
      throw new Error(`SkyRey capability ${cap.id} must stay LICENSE_REQUIRED`);
    }
    if (cap.licenseReference !== null) {
      throw new Error(`SkyRey capability ${cap.id} must not have a licence reference in simulation`);
    }
    if (cap.releaseBuildActivation !== 'LICENSE_REQUIRED') {
      throw new Error(`SkyRey capability ${cap.id} would not be refused as LICENSE_REQUIRED on a release build (got ${cap.releaseBuildActivation})`);
    }
  }
}