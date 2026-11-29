import type { SecurityFinding } from './types.ts';

/**
 * Material findings discovered during SFF3-057 qualification runs are recorded here.
 * Empty registry means no material defects were found in the exercised attack surface.
 */
const REGISTRY: SecurityFinding[] = [
  Object.freeze({
    findingId: 'SFF3-057-F001',
    affectedSubsystem: 'packages/custody',
    severity: 'HIGH',
    preconditions: 'Attacker supplies EXTERNAL_DEPOSIT for allowlisted native ticker (SR/MR alias)',
    financialOrPrivacyImpact: 'Unauthorized native wallet credit without PRISM settlement boundary',
    reproductionEvidence: 'guardNativeWalletCredit({ assetId: "SR", source: "EXTERNAL_DEPOSIT" }) credited before SFF3-057',
    rootCause: 'Allowlisted assets skipped EXTERNAL_DEPOSIT admission; CREDIT_EXTERNAL_AS_NATIVE_WALLET allowed when native resolved',
    requiredRemediation:
      'Fail closed on raw EXTERNAL_DEPOSIT wallet credit; deny CREDIT_EXTERNAL_AS_NATIVE_WALLET in admission; custody credits use CHAIN after provider finality',
    status: 'REMEDIATED',
    verificationResults:
      'packages/sunrey-chain/src/closed-native-economy/closed-native-economy.test.ts + tests/sff3-057-cross-package-suites.ts',
  }),
];

export function listSecurityFindings(): readonly SecurityFinding[] {
  return Object.freeze([...REGISTRY]);
}

export function registerSecurityFinding(finding: SecurityFinding): void {
  const idx = REGISTRY.findIndex((row) => row.findingId === finding.findingId);
  if (idx >= 0) {
    REGISTRY[idx] = finding;
    return;
  }
  REGISTRY.push(finding);
}

export function openMaterialFindings(): readonly SecurityFinding[] {
  return Object.freeze(
    REGISTRY.filter(
      (row) =>
        row.status === 'OPEN' &&
        (row.severity === 'CRITICAL' || row.severity === 'HIGH'),
    ),
  );
}