import type { ComplianceFabric } from '../../../kernel/src/compliance/fabric.ts';
import { openCaseFromFinding } from '../../../kernel/src/compliance/production-candidate/cases.ts';
import { createFinding } from '../../../kernel/src/compliance/production-candidate/findings.ts';
import type { SurveillanceAlert } from '../types.ts';

export function openSkyReySurveillanceCaseFromAlert(
  fabric: ComplianceFabric,
  alert: SurveillanceAlert,
  jurisdiction: string,
) {
  const finding = createFinding({
    kind: 'AML',
    subjectKind: 'ACCOUNT',
    subjectRef: alert.subjectRefs[0] ?? alert.marketId,
    providerId: 'sunrey.market-surveillance.skyrey',
    matchState: 'REQUIRES_REVIEW',
    severity: alert.kind === 'SETTLEMENT_WINDOW_TRADING_CANDIDATE' ? 'HIGH' : 'MEDIUM',
    reasonCodes: [alert.kind],
    recommendedAction: 'REVIEW',
    evidenceRefs: alert.evidenceRefs,
    now: alert.createdAt,
  });
  return openCaseFromFinding(fabric, finding, jurisdiction);
}