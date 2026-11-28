import { createHash, randomUUID } from 'node:crypto';

import {
  evaluateClosedNativeAdmission,
  externalAssetFingerprint,
  refuseForbiddenNativeExchangeAction,
  type ForbiddenNativeExchangeAction,
} from '@solstice/sunrey-chain/closed-native-economy';

import { classifyMonetaryAsset, toExternalAssetIdentity } from './classify.ts';
import { evaluatePrismProviderSettlement } from './boundary.ts';
import {
  ASSET_ADMISSION_POLICY_VERSION,
  PRISM_SFF3_019_REFERENCE,
  PRISM_SOVEREIGN_FIREWALL_SCHEMA,
  type AssetAdmissionAction,
  type AssetAdmissionDecision,
  type AssetAdmissionRequestedIdentity,
  type AssetAdmissionSubsystem,
} from './firewall-types.ts';
import { recordFirewallBypassSignal } from './monitoring.ts';

export type AssetAdmissionFirewallInput = {
  readonly nowUtc: string;
  readonly subsystem: AssetAdmissionSubsystem;
  readonly action: AssetAdmissionAction;
  readonly identity?: AssetAdmissionRequestedIdentity;
  readonly providerReference?: string;
  readonly wrapped?: boolean;
  readonly bridge?: boolean;
  readonly legacyBypassHeader?: string;
  readonly settlementConfirmationId?: string;
};

const DECISION_TTL_MS = 15 * 60 * 1000;

function decisionExpiry(nowUtc: string): string {
  const base = Date.parse(nowUtc);
  return new Date(base + DECISION_TTL_MS).toISOString();
}

function evidenceRef(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function mapActionToAdmissionAction(action: AssetAdmissionAction): ForbiddenNativeExchangeAction | 'NATIVE_LIST' | 'FIAT_SETTLEMENT' | 'PRISM_SETTLEMENT' {
  switch (action) {
    case 'LIST_EXTERNAL_CRYPTO':
      return 'LIST_EXTERNAL_CRYPTO';
    case 'ADD_EXTERNAL_TRADING_PAIR':
      return 'ADD_EXTERNAL_TRADING_PAIR';
    case 'WRAP_OR_BRIDGE':
      return 'WRAP_EXTERNAL_AS_SYNTHETIC_NATIVE';
    case 'CREDIT_NATIVE_WALLET':
    case 'EXTERNAL_STABLECOIN_FUNDING':
      return 'CREDIT_EXTERNAL_AS_NATIVE_WALLET';
    case 'REGISTER_CHAIN_CURRENCY':
      return 'MINT_EXTERNAL_ON_CHAIN';
    case 'COLLATERALIZE':
      return 'ADD_EXTERNAL_TRADING_PAIR';
    case 'NATIVE_LIST':
      return 'NATIVE_LIST';
    default:
      return 'LIST_EXTERNAL_CRYPTO';
  }
}

function buildDecision(input: {
  readonly nowUtc: string;
  readonly subsystem: AssetAdmissionSubsystem;
  readonly action: AssetAdmissionAction;
  readonly identity?: AssetAdmissionRequestedIdentity;
  readonly providerReference?: string;
  readonly allowed: boolean;
  readonly reasonCodes: readonly string[];
  readonly reason: string;
  readonly escalate?: boolean;
}): AssetAdmissionDecision {
  const identity = input.identity ?? {};
  const classification = classifyMonetaryAsset(identity);
  const fingerprint =
    identity.declaredSymbol || identity.nativeAssetId
      ? toExternalAssetIdentity(identity)
        ? externalAssetFingerprint(toExternalAssetIdentity(identity)!)
        : 'unverified'
      : 'none';

  const authorizationStatus = input.allowed
    ? 'AUTHORIZED'
    : input.escalate
      ? 'ESCALATE_OPERATIONS'
      : 'DENIED';

  const body = Object.freeze({
    subsystem: input.subsystem,
    action: input.action,
    classification,
    reasonCodes: input.reasonCodes,
    fingerprint,
    providerReference: input.providerReference ?? null,
  });
  const decision: AssetAdmissionDecision = Object.freeze({
    schema: PRISM_SOVEREIGN_FIREWALL_SCHEMA,
    reference: PRISM_SFF3_019_REFERENCE,
    decisionId: randomUUID(),
    requestedIdentity: Object.freeze({ ...identity }),
    assetClassification: classification,
    requestedAction: input.action,
    subsystem: input.subsystem,
    providerReference: input.providerReference ?? null,
    policyVersion: ASSET_ADMISSION_POLICY_VERSION,
    authorizationStatus,
    decisionReason: input.reason,
    reasonCodes: Object.freeze([...input.reasonCodes]),
    evidenceRef: evidenceRef(body),
    decisionExpiresAtUtc: decisionExpiry(input.nowUtc),
    kernelCorrelationRequired: input.subsystem === 'LEDGER_POSTING' || input.subsystem === 'EXTERNAL_DEPOSIT',
    executionAuthorityRequired: input.subsystem === 'LEDGER_POSTING',
    mintsNative: false,
    altersNativeSupply: false,
  });

  if (!input.allowed) {
    recordFirewallBypassSignal(
      Object.freeze({
        observedAtUtc: input.nowUtc,
        subsystem: input.subsystem,
        action: input.action,
        reasonCodes: decision.reasonCodes,
        identityFingerprint: fingerprint,
        evidenceRef: decision.evidenceRef,
      }),
    );
  }

  return decision;
}

export function evaluateAssetAdmissionFirewall(input: AssetAdmissionFirewallInput): AssetAdmissionDecision {
  const identity = input.identity;

  if (input.legacyBypassHeader === 'X-SUNREY-SKIP-LISTING-GOVERNANCE') {
    return buildDecision({
      ...input,
      allowed: false,
      reasonCodes: Object.freeze(['LEGACY_BYPASS_FORBIDDEN']),
      reason: 'Legacy configuration bypass is forbidden',
    });
  }

  if (identity?.marketFamily && identity.marketFamily !== 'DIGITAL_ASSET') {
    return buildDecision({
      ...input,
      allowed: true,
      reasonCodes: Object.freeze([]),
      reason: 'Non-monetary economic rights preserved',
    });
  }

  if (input.action === 'WRAP_OR_BRIDGE' || input.wrapped || input.bridge) {
    const decision = refuseForbiddenNativeExchangeAction(
      input.bridge ? 'PERMISSIONLESS_BRIDGE' : 'WRAP_EXTERNAL_AS_SYNTHETIC_NATIVE',
    );
    return buildDecision({
      ...input,
      allowed: decision.allowed,
      reasonCodes: decision.reasonCodes,
      reason: 'Wrapped or bridged external assets remain outside the native plane',
    });
  }

  if (input.subsystem === 'SETTLEMENT_INSTRUMENT' || input.action === 'SELECT_SETTLEMENT_INSTRUMENT') {
    if (
      !identity?.issuerId ||
      !identity.externalNetwork ||
      !input.providerReference ||
      identity.contractIdentifier === undefined
    ) {
      return buildDecision({
        ...input,
        allowed: false,
        reasonCodes: Object.freeze(['NOT_ON_NATIVE_ALLOWLIST']),
        reason: 'Settlement instrument requires issuer, network, contract, and provider verification',
      });
    }
    const prism = evaluatePrismProviderSettlement({
      issuerIdentity: identity.issuerId,
      externalNetwork: identity.externalNetwork,
      contractIdentifier: identity.contractIdentifier,
      providerIdentity: input.providerReference,
      transactionType: 'PAYMENT_CONFIRMATION',
      confirmationId: input.settlementConfirmationId ?? `firewall_${input.nowUtc}`,
    });
    if (!prism.ok) {
      const codes = prism.code === 'PROVIDER_DISABLED' ? ['PROVIDER_DISABLED'] : ['SETTLEMENT_OUTSIDE_PRISM_BOUNDARY'];
      return buildDecision({
        ...input,
        allowed: false,
        reasonCodes: Object.freeze(codes),
        reason: 'Settlement instrument is not authorized within the PRISM perimeter',
        escalate: prism.code === 'REGISTRY_MISS',
      });
    }
    return buildDecision({
      ...input,
      allowed: true,
      reasonCodes: Object.freeze([]),
      reason: 'Authorized external settlement instrument within PRISM boundary',
    });
  }

  const externalIdentity = identity ? toExternalAssetIdentity(identity) : undefined;
  const admissionAction = mapActionToAdmissionAction(input.action);
  const admission = evaluateClosedNativeAdmission({
    action: admissionAction,
    ...(externalIdentity != null ? { identity: externalIdentity } : {}),
    ...(identity?.nativeAssetId != null ? { nativeAssetId: identity.nativeAssetId } : {}),
    ...(identity?.declaredSymbol != null && identity.nativeAssetId == null
      ? { nativeAssetId: identity.declaredSymbol }
      : {}),
    marketFamily: identity?.marketFamily ?? 'DIGITAL_ASSET',
    wrapped: input.wrapped,
    bridge: input.bridge,
  });

  const allowed = admission.allowed && input.action !== 'LEGACY_CONFIG_BYPASS';
  const reason = allowed
  ? 'Asset admission authorized under closed native policy'
    : 'Asset admission denied by sovereign asset firewall';

  return buildDecision({
    ...input,
    allowed,
    reasonCodes: admission.reasonCodes,
    reason,
    escalate:
      admission.reasonCodes.includes('CONTRACT_SPOOF') ||
      admission.reasonCodes.includes('TICKER_IMPERSONATION'),
  });
}

export function prismSovereignAssetFirewallPolicy(): {
  readonly schema: typeof PRISM_SOVEREIGN_FIREWALL_SCHEMA;
  readonly reference: typeof PRISM_SFF3_019_REFERENCE;
  readonly nativeListingsOnly: readonly ['SUNREY_COIN', 'MOONREY_COIN'];
  readonly liveRails: false;
} {
  return Object.freeze({
    schema: PRISM_SOVEREIGN_FIREWALL_SCHEMA,
    reference: PRISM_SFF3_019_REFERENCE,
    nativeListingsOnly: Object.freeze(['SUNREY_COIN', 'MOONREY_COIN'] as const),
    liveRails: false,
  });
}