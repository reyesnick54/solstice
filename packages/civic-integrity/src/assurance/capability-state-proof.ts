import {
  ENVIRONMENT,
  LIVE_AGENT_FINANCIAL_EXECUTION_ENABLED,
  LIVE_CONNECTIVITY_ENABLED,
  LIVE_CUSTODY_ENABLED,
  LIVE_CRYPTO_ENABLED,
  LIVE_EXCHANGE_ENABLED,
  LIVE_TRADING_ENABLED,
  LIVE_CAPABILITY_REGISTRY,
  getCapabilityActivationRecord,
  PRODUCTION_APPROVER_DIRECTORY,
  PRODUCTION_CAPABILITY_EVIDENCE_BINDING,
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
    /** State in the P11.7 activation state machine (production store). */
    readonly activationState: string;
  }>[];
  /** Whether the committed production evidence binding could ever accept EVIDENCE_ASSEMBLED. */
  readonly productionEvidenceBindingOpen: boolean;
  readonly productionApproverCount: number;
  readonly digest: string;
}>;

/**
 * Reads every switch from the code it guards: the compile-time flags, PUBLICATION_ENABLED,
 * TESTIMONY_VAULT_ENABLED, the SkyRey capability registry rows and their P11.7 activation states.
 * `overrides` exists only so tests can show that a changed switch makes the proof fail.
 */
export function buildCapabilityStateProof(overrides?: {
  readonly testimonyVaultEnabled?: boolean;
  readonly publicationEnabled?: boolean;
}): CapabilityStateProof {
  const testimonyVaultEnabled = overrides?.testimonyVaultEnabled ?? TESTIMONY_VAULT_ENABLED;
  const publicationEnabled = overrides?.publicationEnabled ?? PUBLICATION_ENABLED;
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
      activationState: getCapabilityActivationRecord(cap.id).state,
    });
  });
  const binding = PRODUCTION_CAPABILITY_EVIDENCE_BINDING;
  const productionEvidenceBindingOpen =
    binding.goReportDecision === 'GO' &&
    binding.goReportDigest !== '' &&
    binding.counselPackDigest !== '' &&
    binding.auditPackageDigest !== '' &&
    binding.licenseReferenceDigest !== null;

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
    publicationEnabled,
    testimonyVaultEnabled,
    liveFlags,
    skyreyCapabilities,
    productionEvidenceBindingOpen,
    productionApproverCount: PRODUCTION_APPROVER_DIRECTORY.length,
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
    if (cap.activationState !== 'LICENSE_REQUIRED') {
      throw new Error(`SkyRey capability ${cap.id} has advanced to ${cap.activationState} in the activation state machine`);
    }
  }
  if (proof.productionEvidenceBindingOpen) {
    throw new Error('the production evidence binding accepts evidence; no capability may advance past LICENSE_REQUIRED');
  }
}