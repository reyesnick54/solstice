import type { HeliosCompanyTreasuryMandateLimits } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';
import { sha256Hex } from '@solstice/security';

import type { CompanyTreasuryMandateVersion, MandateApproverSignature } from './types.ts';

function canonicalLimitsPayload(limits: HeliosCompanyTreasuryMandateLimits): string {
  return JSON.stringify({
    totalCapitalCapMinor: limits.totalCapitalCapMinor.toString(),
    perInstrumentCapMinor: limits.perInstrumentCapMinor.toString(),
    perAssetClassCapMinor: limits.perAssetClassCapMinor.toString(),
    perStrategyCapMinor: limits.perStrategyCapMinor.toString(),
    maxOpenOrders: limits.maxOpenOrders,
    maxDailyLossMinor: limits.maxDailyLossMinor.toString(),
    maxDrawdownFromPeakBps: limits.maxDrawdownFromPeakBps,
    maxCryptoShareBps: limits.maxCryptoShareBps,
    allowedUniverseGroups: [...limits.allowedUniverseGroups].sort(),
    allowedOrderTypes: [...limits.allowedOrderTypes].sort(),
    tradingHours: limits.tradingHours,
    currency: limits.currency,
  });
}

export function hashCompanyTreasuryMandateLimits(limits: HeliosCompanyTreasuryMandateLimits): string {
  return sha256Hex(canonicalLimitsPayload(limits));
}

export function createCompanyTreasuryMandateVersion(input: {
  readonly mandateId: string;
  readonly version: number;
  readonly limits: HeliosCompanyTreasuryMandateLimits;
}): CompanyTreasuryMandateVersion {
  return Object.freeze({
    mandateId: input.mandateId,
    version: input.version,
    limits: input.limits,
    limitsHash: hashCompanyTreasuryMandateLimits(input.limits),
    mandateSignatures: Object.freeze([]),
    liveSignatures: Object.freeze([]),
  });
}

function distinctApproverNames(signatures: readonly MandateApproverSignature[]): string[] {
  return [...new Set(signatures.map((s) => s.approverName))];
}

export function hasTwoMandateApprovers(version: CompanyTreasuryMandateVersion): boolean {
  return distinctApproverNames(version.mandateSignatures).length >= 2;
}

export function hasLiveMandateApproval(version: CompanyTreasuryMandateVersion): boolean {
  return distinctApproverNames(version.liveSignatures).length >= 2;
}

export function signCompanyTreasuryMandateLimits(
  version: CompanyTreasuryMandateVersion,
  approverName: string,
  signedAt: UtcInstant,
): { readonly ok: true; readonly version: CompanyTreasuryMandateVersion } | { readonly ok: false; readonly reason: string } {
  const trimmed = approverName.trim();
  if (!trimmed) return { ok: false, reason: 'approver name required' };
  if (version.mandateSignatures.some((s) => s.approverName === trimmed)) {
    return { ok: false, reason: 'one person cannot sign the mandate twice' };
  }
  const next: MandateApproverSignature = Object.freeze({ approverName: trimmed, signedAt });
  return {
    ok: true,
    version: Object.freeze({
      ...version,
      mandateSignatures: Object.freeze([...version.mandateSignatures, next]),
    }),
  };
}

export function approveCompanyTreasuryMandateLive(
  version: CompanyTreasuryMandateVersion,
  approverName: string,
  signedAt: UtcInstant,
): { readonly ok: true; readonly version: CompanyTreasuryMandateVersion } | { readonly ok: false; readonly reason: string } {
  if (!hasTwoMandateApprovers(version)) {
    return { ok: false, reason: 'mandate limits require two approvers before live approval' };
  }
  const trimmed = approverName.trim();
  if (!trimmed) return { ok: false, reason: 'approver name required' };
  if (version.liveSignatures.some((s) => s.approverName === trimmed)) {
    return { ok: false, reason: 'one person cannot approve live twice' };
  }
  const next: MandateApproverSignature = Object.freeze({ approverName: trimmed, signedAt });
  return {
    ok: true,
    version: Object.freeze({
      ...version,
      liveSignatures: Object.freeze([...version.liveSignatures, next]),
    }),
  };
}