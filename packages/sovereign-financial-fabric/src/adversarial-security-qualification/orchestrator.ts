import { runAiInterpretationBoundarySuite } from './ai-interpretation-boundary.ts';
import { runFinancialAuthorizationBypassSuite } from './financial-authorization-suite.ts';
import { runNexusSecurityQualificationSuite } from './nexus-qualification-suite.ts';
import { buildSff3AdversarialQualificationReport } from './qualification-report.ts';
import { evaluateReleaseBlockingPolicy } from './release-blocking-policy.ts';
import { runSupplyChainIntegrityEvidence } from './supply-chain-evidence.ts';
import type { QualificationSuiteReport } from './types.ts';
import type { Sff3AdversarialQualificationReport } from './qualification-report.ts';

export function runSff3InternalAdversarialSuites(repoRoot: string): readonly QualificationSuiteReport[] {
  return Object.freeze([
    runFinancialAuthorizationBypassSuite(),
    runNexusSecurityQualificationSuite(),
    runAiInterpretationBoundarySuite(),
    runSupplyChainIntegrityEvidence(repoRoot),
  ]);
}

export function runSff3AdversarialSecurityQualification(
  repoRoot: string,
): Sff3AdversarialQualificationReport {
  const suites = runSff3InternalAdversarialSuites(repoRoot);
  const releaseBlock = evaluateReleaseBlockingPolicy(suites);
  return buildSff3AdversarialQualificationReport({ repoRoot, suites, releaseBlock });
}

export {
  buildSff3AdversarialQualificationReport,
  resolveRepositoryReleaseSha,
  type Sff3AdversarialQualificationReport,
} from './qualification-report.ts';