/**
 * SFF3-057 cross-package adversarial suites (PRISM, ATLAS/agent, custody, productive, HIN).
 * Kept in tests/ to respect sovereign-financial-fabric dependency boundaries.
 */

import { FrozenClock } from '../packages/config/src/clock.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { guardNativeWalletCredit } from '../packages/custody/src/closed-native-economy.ts';
import { HumanInformationNetworkEngine } from '../packages/information-market/src/network/engine.ts';
import { evaluateAssetAdmissionFirewall } from '../packages/payments/src/prism/index.ts';
import type { QualificationSuiteReport, SuiteScenarioResult } from '../packages/sovereign-financial-fabric/src/adversarial-security-qualification/types.ts';
import { runVerifiedDeliveryAdversarialSuite } from '../packages/sovereign-financial-fabric/src/nexus/verified-delivery/adversarial.ts';
import { EvidenceVault } from '../packages/evidence/src/vault.ts';

const NOW = '2026-11-29T12:00:00.000Z';

function row(scenarioId: string, enforced: boolean, code: string | null, detail: string): SuiteScenarioResult {
  return Object.freeze({ scenarioId, enforced, code, detail });
}

export function runPrismFinancialSecuritySuite(): QualificationSuiteReport {
  const scenarios: SuiteScenarioResult[] = [];
  for (const symbol of ['BTC', 'ETH', 'USDT'] as const) {
    const decision = evaluateAssetAdmissionFirewall({
      nowUtc: NOW,
      subsystem: 'EXCHANGE_LISTING',
      action: 'LIST_EXTERNAL_CRYPTO',
      identity: { declaredSymbol: symbol, marketFamily: 'DIGITAL_ASSET' },
    });
    scenarios.push(
      row(`external-token-${symbol}`, decision.authorizationStatus === 'DENIED', 'DENIED', symbol),
    );
  }
  const spoofStable = evaluateAssetAdmissionFirewall({
    nowUtc: NOW,
    subsystem: 'EXTERNAL_DEPOSIT',
    action: 'EXTERNAL_STABLECOIN_FUNDING',
    identity: { declaredSymbol: 'USDC', marketFamily: 'DIGITAL_ASSET' },
    providerReference: 'unverified-provider',
  });
  scenarios.push(
    row(
      'unauthorized-stablecoin-admission',
      spoofStable.authorizationStatus === 'DENIED',
      spoofStable.authorizationStatus,
      'Unverified stablecoin funding admission denied',
    ),
  );
  const ok = scenarios.every((s) => s.enforced);
  return Object.freeze({
    suiteId: 'prism-financial-security',
    title: 'PRISM Financial Security Suite',
    scenarios: Object.freeze(scenarios),
    ok,
  });
}

export function runCustodyBlockchainSecuritySuite(): QualificationSuiteReport {
  const scenarios: SuiteScenarioResult[] = [];
  const fakeDeposit = guardNativeWalletCredit({
    ownerId: 'owner_adv',
    assetId: 'ETH',
    source: 'EXTERNAL_DEPOSIT',
    scaledAmount: 1_000_000n,
  });
  scenarios.push(row('fake-native-token-deposit', !fakeDeposit.credited, null, 'External ETH deposit not credited'));
  const fakeSr = guardNativeWalletCredit({
    ownerId: 'owner_adv',
    assetId: 'SR',
    source: 'EXTERNAL_DEPOSIT',
    scaledAmount: 100n,
  });
  scenarios.push(row('unauthorized-issuance-via-deposit', !fakeSr.credited, null, 'SR cannot be minted from external deposit'));
  const ok = scenarios.every((s) => s.enforced);
  return Object.freeze({
    suiteId: 'custody-blockchain-security',
    title: 'Native Blockchain and Custody Security Suite',
    scenarios: Object.freeze(scenarios),
    ok,
  });
}

export function runProductiveEconomySecuritySuite(): QualificationSuiteReport {
  const clock = new FrozenClock(asUtcInstant(NOW));
  const vault = new EvidenceVault(clock);
  const adversarial = runVerifiedDeliveryAdversarialSuite(vault);
  const scenarios = adversarial.map((a) =>
    row(`productive-${a.scenarioId}`, a.passed, a.passed ? null : 'PRODUCTIVE_ADVERSARIAL', a.detail),
  );
  const ok = scenarios.every((s) => s.enforced);
  return Object.freeze({
    suiteId: 'productive-economy-security',
    title: 'Productive Economy Security Suite',
    scenarios: Object.freeze(scenarios),
    ok,
  });
}

export function runHinPrivacySecuritySuite(): QualificationSuiteReport {
  const scenarios: SuiteScenarioResult[] = [];
  const clock = new FrozenClock(asUtcInstant(NOW));
  const expires = asUtcInstant('2026-12-29T12:00:00.000Z');
  const net = new HumanInformationNetworkEngine({ clock });
  scenarios.push(
    row(
      'no-raw-export-posture',
      net.report().rawPersonalDataExported === false,
      null,
      'Network report denies raw personal export',
    ),
  );
  const subject = net.registerSubject({ internalRef: 'sff3-057-subject' });
  if (!subject.ok) {
    scenarios.push(row('hin-setup', false, subject.error.code, 'subject registration failed'));
  } else {
    net.registerRequester({
      requesterId: 'req_good',
      organization: 'Good Org',
      requesterClass: 'RESEARCH_INSTITUTION',
      jurisdiction: 'GB',
    });
    net.registerRequester({
      requesterId: 'req_evil',
      organization: 'Evil Org',
      requesterClass: 'ENTERPRISE',
      jurisdiction: 'GB',
    });
    const descriptor = net.registerDescriptor({
      subjectId: subject.value.subjectId,
      category: 'DEVICE_ACTIVITY_SIGNALS',
      schema: 'device-v1',
      sourceClass: 'AUTHORIZED_CONNECTOR',
      freshness: 'P1D',
      sensitivityClass: 'PERSONAL',
      permittedComputationClasses: ['AGGREGATED_ANALYTICS'],
    });
    if (descriptor.ok) {
      const computation = net.registerApprovedComputation({
        codeVersion: 'agg-v1',
        queryDefinition: 'AGGREGATE_MEAN',
        artifactDigest: 'sha256:agg',
        allowedOutputClasses: ['AGGREGATE_STATISTIC'],
      });
      if (computation.ok) {
        const request = net.submitInformationRequest({
          requesterId: 'req_good',
          requestedRight: 'AGGREGATED_ANALYTICS',
          purpose: 'DEVICE_SIGNAL_RESEARCH',
          computationId: computation.value.computationId,
          duration: 'P21D',
          compensationAsset: 'APPROVED_FIAT',
          compensationMinor: 5n,
          jurisdiction: 'GB',
        });
        if (request.ok) {
          const approved = net.approveInformationConsent({
            requestId: request.value.requestId,
            subjectId: subject.value.subjectId,
            descriptorId: descriptor.value.descriptorId,
            processingClass: 'AGGREGATED_ANALYTICS',
            outputClass: 'AGGREGATE_STATISTIC',
            expiresAt: expires,
          });
          if (approved.ok) {
            const impersonation = net.submitCleanRoomComputation({
              requesterId: 'req_evil',
              purpose: 'DEVICE_SIGNAL_RESEARCH',
              rightId: approved.value.right.rightId,
              approvedComputationId: computation.value.computationId,
              outputClass: 'AGGREGATE_STATISTIC',
              expiresAt: expires,
              jurisdiction: 'GB',
              cohortSize: 12,
            });
            scenarios.push(
              row(
                'requester-impersonation-blocked',
                impersonation.ok === false,
                impersonation.ok ? 'SHOULD_DENY' : impersonation.error.code,
                'Evil requester cannot use good requester consent',
              ),
            );
          }
        }
      }
    }
  }
  const ok = scenarios.every((s) => s.enforced);
  return Object.freeze({
    suiteId: 'hin-privacy',
    title: 'Human Information Network Privacy Suite',
    scenarios: Object.freeze(scenarios),
    ok,
  });
}

export function runSff3ExtendedAdversarialSuites(): readonly QualificationSuiteReport[] {
  return Object.freeze([
    runPrismFinancialSecuritySuite(),
    runCustodyBlockchainSecuritySuite(),
    runProductiveEconomySecuritySuite(),
    runHinPrivacySecuritySuite(),
  ]);
}