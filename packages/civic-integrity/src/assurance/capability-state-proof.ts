import {
  ENVIRONMENT,
  LIVE_AGENT_FINANCIAL_EXECUTION_ENABLED,
  LIVE_CONNECTIVITY_ENABLED,
  LIVE_CUSTODY_ENABLED,
  LIVE_CRYPTO_ENABLED,
  LIVE_EXCHANGE_ENABLED,
  LIVE_TRADING_ENABLED,
  LIVE_CAPABILITY_REGISTRY,
} from '@solstice/config';
import { PUBLICATION_ENABLED } from '../measures/board/types.ts';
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
  readonly schema: 'sunrey.skyrey.capability_state_proof.v1';
  readonly environment: string;
  readonly publicationEnabled: boolean;
  readonly testimonyVaultEnabled: boolean;
  readonly liveFlags: Readonly<Record<string, boolean>>;
  readonly skyreyCapabilities: readonly Readonly<{
    readonly id: string;
    readonly status: string;
    readonly licenseReference: string | null;
    readonly adapterFileCount: number;
  }>[];
  readonly digest: string;
}>;

export function buildCapabilityStateProof(input?: {
  readonly testimonyVaultEnabled?: boolean;
}): CapabilityStateProof {
  const testimonyVaultEnabled = input?.testimonyVaultEnabled ?? false;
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
    schema: 'sunrey.skyrey.capability_state_proof.v1' as const,
    environment: ENVIRONMENT,
    publicationEnabled: PUBLICATION_ENABLED,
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
  }
}