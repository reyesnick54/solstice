/**
 * HELIOS H1 — Alpaca paper options adapter, mandate gate, and OPTION_INCOME strategy.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { interpretMandateLanguage } from '../packages/agent/src/interpretation.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { systemClock } from '../packages/config/src/clock.ts';
import { LIVE_CAPABILITY_REGISTRY } from '../packages/config/src/live-capabilities.ts';
import { asMandateVersion } from '../packages/platform/src/ids.ts';
import { compileEconomicMandate, mandateDraftFromInterpretation } from '../packages/platform/src/mandate/compiler.ts';
import type { CompiledEconomicMandate } from '../packages/platform/src/mandate/types.ts';
import {
  ALPACA_PAPER_LIVE_CAPABILITY,
} from '../packages/platform/src/helios/investment-engine/h1-1-alpaca/live-transport.ts';
import {
  createAlpacaPaperAdapter,
  alpacaOptionOrderRequest,
  reconcileAlpacaOptionLifecycle,
  seedSpyCallChain,
  seedBroadEtfPut,
  validateCoveredOptionOrder,
  evaluateHeliosH1OptionIncomeQualification,
  HELIOS_H1_OPTION_INCOME_QUALIFIED,
  HeliosInvestmentCollateralLedger,
  evaluateOptionsMandateGate,
  HELIOS_H1_DEFAULT_INVESTMENT_MANDATE,
  investmentMandateWithOptionsApproved,
  requireApprovedOptionsMandateVersion,
  runOptionIncomeCycle,
} from '../packages/platform/src/helios/investment-engine/index.ts';
import {
  observeH1OptionIncomeCapsuleQualification,
  HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_ID,
} from '../packages/strategy-lab/src/h1-option-income-capsule-bridge.ts';

const NOW = asUtcInstant('2026-12-14T12:00:00.000Z');
const EXPIRY = '2027-01-25';
const TODAY = '2026-12-14';

function activeMandate(subjectId: string, version = 1): CompiledEconomicMandate {
  const interpretation = interpretMandateLanguage({
    subjectId,
    sourceText: 'Keep at least $8,000 liquid. Ask me before any movement over $1,000.',
    now: NOW,
  });
  if (!interpretation.ok) throw new Error('interpretation');
  const draft = mandateDraftFromInterpretation(interpretation.value, NOW);
  const compiled = compileEconomicMandate({ draft, now: NOW, version });
  if (!compiled.ok) throw new Error(compiled.error.issues.map((i) => i.message).join('; '));
  return Object.freeze({ ...compiled.value, version: asMandateVersion(version), state: 'ACTIVE' });
}

describe('HELIOS H1 option income', () => {
  it('qualification marker when engineering artifacts exist', () => {
    const result = evaluateHeliosH1OptionIncomeQualification(process.cwd());
    assert.equal(result.marker, HELIOS_H1_OPTION_INCOME_QUALIFIED, result.blockers.join('; '));
  });

  it('registers frozen OPTION_INCOME strategy capsule', () => {
    const obs = observeH1OptionIncomeCapsuleQualification({ observedAt: NOW });
    assert.equal(obs.strategyId, HELIOS_H1_OPTION_INCOME_STRATEGY_CAPSULE_ID);
    assert.equal(obs.frozen, true);
    assert.equal(obs.paperEligible, true);
    assert.equal(obs.liveEligible, false);
  });

  it('blocks OPTION_INCOME when options are off by default in the mandate', () => {
    const economic = activeMandate('subj_h1_off');
    const gate = evaluateOptionsMandateGate({
      economicMandate: economic,
      investmentMandate: HELIOS_H1_DEFAULT_INVESTMENT_MANDATE,
      strategyId: 'OPTION_INCOME',
    });
    assert.equal(gate.permitted, false);
  });

  it('permits OPTION_INCOME only with explicit approved mandate version', () => {
    const economic = activeMandate('subj_h1_on', 2);
    const approved = investmentMandateWithOptionsApproved({
      base: HELIOS_H1_DEFAULT_INVESTMENT_MANDATE,
      mandateVersion: asMandateVersion(2),
      includeOptionIncome: true,
    });
    const gate = evaluateOptionsMandateGate({
      economicMandate: economic,
      investmentMandate: approved,
      strategyId: 'OPTION_INCOME',
    });
    assert.equal(gate.permitted, true);

    const wrongVersion = evaluateOptionsMandateGate({
      economicMandate: activeMandate('subj_h1_mismatch', 3),
      investmentMandate: approved,
      strategyId: 'OPTION_INCOME',
    });
    assert.equal(wrongVersion.permitted, false);
  });

  it('enforces covered-only: rejects naked call and insufficient CSP cash', async () => {
    const clock = systemClock;
    const broker = seedSpyCallChain({
      clock,
      expiryDate: EXPIRY,
      strikesMinor: ['45000'],
      deltaMilli: 250,
    });
    const contract = (await broker.listOptionContracts({
      underlying: 'SPY',
      expiryFrom: EXPIRY,
      expiryTo: EXPIRY,
    }))[0]!;

    const naked = validateCoveredOptionOrder({
      request: alpacaOptionOrderRequest({
        clientOrderId: 'naked_1',
        contractId: contract.contractId,
        side: 'sell_to_open',
        contracts: '1',
        limitPriceMinorUnits: '150',
        submittedAt: NOW,
      }),
      contract,
      positions: broker.positionView(0n, {}),
    });
    assert.equal(naked.ok, false);
    if (!naked.ok) {
      assert.equal(naked.violation.code, 'INSUFFICIENT_SHARES_FOR_COVERED_CALL');
    }

    const putBroker = seedBroadEtfPut({
      clock,
      symbol: 'SPY',
      expiryDate: EXPIRY,
      strikeMinor: '40000',
      deltaMilli: 200,
    });
    putBroker.setCashMinorUnits(1000n);
    const put = (await putBroker.listOptionContracts({
      underlying: 'SPY',
      expiryFrom: EXPIRY,
      expiryTo: EXPIRY,
      optionType: 'PUT',
    }))[0]!;
    const csp = validateCoveredOptionOrder({
      request: alpacaOptionOrderRequest({
        clientOrderId: 'csp_fail',
        contractId: put.contractId,
        side: 'sell_to_open',
        contracts: '1',
        limitPriceMinorUnits: '150',
        submittedAt: NOW,
      }),
      contract: put,
      positions: putBroker.positionView(0n, {}),
      cspAllowedUnderlyings: ['SPY'],
    });
    assert.equal(csp.ok, false);
  });

  it('locks collateral in the mandate ledger before adapter submit', async () => {
    const clock = systemClock;
    const broker = seedSpyCallChain({
      clock,
      expiryDate: EXPIRY,
      strikesMinor: ['45000'],
      deltaMilli: 250,
    });
    broker.seedEquity('SPY', 200n);
    const adapter = createAlpacaPaperAdapter(broker);
    const ledger = new HeliosInvestmentCollateralLedger();
    const contract = (await broker.listOptionContracts({
      underlying: 'SPY',
      expiryFrom: EXPIRY,
      expiryTo: EXPIRY,
    }))[0]!;

    assert.equal(ledger.activeLocks().lockedShares['SPY'] ?? 0n, 0n);
    await adapter.submitCoveredOptionOrder({
      request: alpacaOptionOrderRequest({
        clientOrderId: 'cc_ok',
        contractId: contract.contractId,
        side: 'sell_to_open',
        contracts: '1',
        limitPriceMinorUnits: '150',
        submittedAt: NOW,
      }),
      collateralLedger: ledger,
      reservationId: 'res_cc_1',
    });
    assert.equal(ledger.activeLocks().lockedShares['SPY'], 100n);
  });

  it('runs OPTION_INCOME in paper when mandate approves options', async () => {
    const clock = systemClock;
    const broker = seedSpyCallChain({
      clock,
      expiryDate: EXPIRY,
      strikesMinor: ['45000', '46000'],
      deltaMilli: 250,
    });
    broker.seedEquity('SPY', 500n);
    const vtiPut = (await seedBroadEtfPut({
      clock,
      symbol: 'VTI',
      expiryDate: EXPIRY,
      strikeMinor: '15000',
      deltaMilli: 180,
    }).listOptionContracts({ underlying: 'VTI', expiryFrom: EXPIRY, expiryTo: EXPIRY, optionType: 'PUT' }))[0]!;
    broker.seedContract({ ...vtiPut, deltaMilli: 180 });
    broker.setCashMinorUnits(1_000_000_00n);

    const adapter = createAlpacaPaperAdapter(broker);
    const ledger = new HeliosInvestmentCollateralLedger();
    const economic = activeMandate('subj_h1_run', 5);
    const investment = requireApprovedOptionsMandateVersion(asMandateVersion(5));

    const result = await runOptionIncomeCycle({
      now: NOW,
      today: TODAY,
      expiryDate: EXPIRY,
      economicMandate: economic,
      investmentMandate: investment,
      adapter,
      collateralLedger: ledger,
      trendHoldings: Object.freeze([{ symbol: 'SPY', shares: 500n }]),
      cashSweepReserves: Object.freeze([{ symbol: 'VTI', reservedCashMinor: 50_000_00n }]),
      execute: true,
    });
    assert.equal(result.blockedReason, null);
    assert.ok(result.proposals.length >= 1);
    assert.ok(result.executedOrderIds.length >= 1);
  });

  it('reconciles assignment and expiry lifecycle on the simulator', async () => {
    const clock = systemClock;
    const broker = seedSpyCallChain({
      clock,
      expiryDate: EXPIRY,
      strikesMinor: ['45000'],
      deltaMilli: 250,
    });
    broker.seedEquity('SPY', 200n);
    const adapter = createAlpacaPaperAdapter(broker);
    const ledger = new HeliosInvestmentCollateralLedger();
    const contract = (await broker.listOptionContracts({
      underlying: 'SPY',
      expiryFrom: EXPIRY,
      expiryTo: EXPIRY,
    }))[0]!;
    await adapter.submitCoveredOptionOrder({
      request: alpacaOptionOrderRequest({
        clientOrderId: 'cc_assign',
        contractId: contract.contractId,
        side: 'sell_to_open',
        contracts: '1',
        limitPriceMinorUnits: '150',
        submittedAt: NOW,
      }),
      collateralLedger: ledger,
      reservationId: 'res_assign',
    });
    broker.expireAndAssignAt({
      contractId: contract.contractId,
      spotMinorUnits: 46000n,
      occurredAt: asUtcInstant('2027-01-25T21:00:00.000Z'),
    });
    const reconciled = await reconcileAlpacaOptionLifecycle({
      transport: broker,
      since: asUtcInstant('2027-01-01T00:00:00.000Z'),
      now: asUtcInstant('2027-01-26T00:00:00.000Z'),
    });
    assert.equal(reconciled.appliedEvents.length, 1);
    assert.equal(reconciled.appliedEvents[0]!.kind, 'ASSIGNED');
    assert.equal(reconciled.shortOptionContracts[contract.contractId] ?? '0', '0');
  });

  it('declares Alpaca paper live capability with adapter file gate', () => {
    const cap = LIVE_CAPABILITY_REGISTRY.find((c) => c.id === ALPACA_PAPER_LIVE_CAPABILITY);
    assert.ok(cap);
    assert.deepEqual(cap!.adapterFiles, [
      'packages/platform/src/helios/investment-engine/h1-1-alpaca/live-transport.ts',
    ]);
  });
});