import type { Clock } from '../../../config/src/clock.ts';
import type { EvidenceVault } from '../../../evidence/src/vault.ts';
import { sha256Hex } from '../../../security/src/hash.ts';

import { freezeInstitutionalFinancialMessage, type InstitutionalFinancialMessage } from './canonical-message.ts';
import { ATLAS_POSTURE } from './flags.ts';
import { getIso20022Adapter } from './iso20022/adapters/factory.ts';
import type { Iso20022MessageFamily } from './iso20022/families.ts';
import { familyFromSchemaVersion, isSupportedIso20022Version } from './iso20022/versions.ts';
import type { Iso20022SchemaVersion } from './iso20022/versions.ts';
import { InMemoryMessageLineageStore, sealLineageRecord } from './lineage.ts';
import type { LineageStore } from './lineage.ts';
import { sealAtlasInboundEvidence } from './integration/evidence-bridge.ts';
import type { InstitutionMessageProfile } from './profiles/institution-profile.ts';
import type { AtlasProviderRuntimeBinding } from './integration/provider-bridge.ts';
import { observeAtlasPaymentStatus } from './integration/provider-bridge.ts';
import { StatementIngestionEngine } from './statement-ingestion.ts';
import { validationFailure } from './validation/rejection.ts';
import type { AtlasValidationFailure } from './validation/rejection.ts';
import { validateInstitutionalFinancialMessage } from './validation/validator.ts';
import { parseSafeXml } from './xml/safe-xml.ts';

export type AtlasInboundResult =
  | {
      readonly ok: true;
      readonly message: InstitutionalFinancialMessage;
      readonly evidenceId: string;
      readonly paymentStatus: string | null;
      readonly isoFamily: Iso20022MessageFamily;
    }
  | { readonly ok: false; readonly failures: readonly AtlasValidationFailure[] };

export type AtlasOutboundResult =
  | { readonly ok: true; readonly xml: string; readonly version: Iso20022SchemaVersion }
  | { readonly ok: false; readonly failures: readonly AtlasValidationFailure[] };

export type AtlasInstitutionalIntegrationGatewayOptions = {
  readonly clock: Clock;
  readonly evidence: EvidenceVault;
  readonly lineage?: LineageStore;
  readonly allowedParticipantIds: ReadonlySet<string>;
  readonly statementEngine?: StatementIngestionEngine;
  readonly providerBinding?: AtlasProviderRuntimeBinding | null;
};

/**
 * ATLAS — normalized institutional financial messaging gateway (simulation).
 */
export class AtlasInstitutionalIntegrationGateway {
  private readonly clock: Clock;
  private readonly evidence: EvidenceVault;
  private readonly lineage: LineageStore;
  private readonly seenMessageIds = new Set<string>();
  private readonly allowedParticipantIds: ReadonlySet<string>;
  private readonly statementEngine: StatementIngestionEngine | null;
  private readonly providerBinding: AtlasProviderRuntimeBinding | null;

  constructor(options: AtlasInstitutionalIntegrationGatewayOptions) {
    this.clock = options.clock;
    this.evidence = options.evidence;
    this.lineage = options.lineage ?? new InMemoryMessageLineageStore();
    this.allowedParticipantIds = options.allowedParticipantIds;
    this.statementEngine = options.statementEngine ?? null;
    this.providerBinding = options.providerBinding ?? null;
  }

  get posture(): typeof ATLAS_POSTURE {
    return ATLAS_POSTURE;
  }

  ingestInboundXml(
    xml: string,
    profile: InstitutionMessageProfile,
    declaredVersion: Iso20022SchemaVersion,
    parentMessageId?: string | null,
  ): AtlasInboundResult {
    const parsedXml = parseSafeXml(xml);
    if (!parsedXml.ok) {
      return { ok: false, failures: [validationFailure('INVALID_XML', parsedXml.error.message, null)] };
    }

    const family = familyFromSchemaVersion(declaredVersion);
    if (!family) {
      return { ok: false, failures: [validationFailure('UNSUPPORTED_VERSION', declaredVersion, 'isoVersion')] };
    }
    if (!isSupportedIso20022Version(family, declaredVersion)) {
      return { ok: false, failures: [validationFailure('UNSUPPORTED_VERSION', declaredVersion, 'isoVersion')] };
    }

    const adapter = getIso20022Adapter(family);
    const payloadSha = sha256Hex(xml);
    const now = this.clock.now();
    const parsed = adapter.parseInbound(parsedXml.document, declaredVersion, profile, now, payloadSha);
    if (!parsed.ok) {
      return { ok: false, failures: parsed.failures };
    }

    const message = parentMessageId
      ? freezeInstitutionalFinancialMessage({ ...parsed.message, lineageParentMessageId: parentMessageId })
      : parsed.message;

    const validationFailures = validateInstitutionalFinancialMessage(message, {
      profile,
      seenMessageIds: this.seenMessageIds,
      allowedParticipantIds: this.allowedParticipantIds,
      statementMessage: family.startsWith('camt.'),
    });
    if (validationFailures.length > 0) {
      return { ok: false, failures: validationFailures };
    }

    const lineage = sealLineageRecord({
      message,
      originalPayload: xml,
      evidenceRef: null,
      ingestedAt: now,
    });
    try {
      this.lineage.append(lineage);
    } catch {
      return { ok: false, failures: [validationFailure('DUPLICATE_MESSAGE_ID', message.messageId, 'messageId')] };
    }
    this.seenMessageIds.add(message.messageId);

    const evidenceId = sealAtlasInboundEvidence(this.evidence, this.clock, {
      message,
      lineage,
      rawPayloadSha256: payloadSha,
    });

    if (this.statementEngine && family.startsWith('camt.')) {
      const accountId = message.creditorReference ?? '';
      const sequence =
        message.settlementReferences.find((ref) => ref.startsWith('seq:'))?.slice(4) ?? null;
      const ingest = this.statementEngine.ingest({
        message,
        profile,
        isoFamily: family,
        accountId,
        sequence,
        sourceTimestamp: message.createdAt,
        ingestedAt: this.clock.now(),
        evidenceRef: evidenceId,
      });
      if (!ingest.ok) {
        return { ok: false, failures: ingest.failures };
      }
    }

    if (parsed.paymentStatus && this.providerBinding) {
      observeAtlasPaymentStatus(message, parsed.paymentStatus, this.clock.now());
    }

    return {
      ok: true,
      message,
      evidenceId,
      paymentStatus: parsed.paymentStatus,
      isoFamily: family,
    };
  }

  buildOutboundXml(
    message: InstitutionalFinancialMessage,
    profile: InstitutionMessageProfile,
    family: Iso20022MessageFamily,
    version?: Iso20022SchemaVersion,
    extra?: Readonly<Record<string, string>>,
  ): AtlasOutboundResult {
    const resolvedVersion = version ?? profile.preferredVersions[family];
    if (!resolvedVersion) {
      return { ok: false, failures: [validationFailure('UNSUPPORTED_VERSION', 'missing preferred version', 'isoVersion')] };
    }
    const failures = validateInstitutionalFinancialMessage(message, {
      profile,
      seenMessageIds: this.seenMessageIds,
      allowedParticipantIds: this.allowedParticipantIds,
    });
    if (failures.length > 0) {
      return { ok: false, failures };
    }
    return getIso20022Adapter(family).buildOutbound(message, profile, resolvedVersion, extra);
  }

  reconstructLineage(messageId: string): readonly ReturnType<LineageStore['reconstructChain']> {
    return this.lineage.reconstructChain(messageId);
  }
}