import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  capabilityActivationStoreWithActive,
  runWithLiveCapabilityResolutionOptions,
} from '../packages/config/src/live-capability-resolution-context.ts';
import { FrozenClock } from '../packages/config/src/clock.ts';
import { asCustomerId } from '../packages/domain/src/customer.ts';
import { asUtcInstant } from '../packages/domain/src/time.ts';
import { InMemorySecretProvider } from '../packages/security/src/secrets.ts';
import { httpsOk, type HttpsInferenceTransport, type HttpsTransportRequest, type HttpsTransportResult } from '../packages/ai-runtime/src/transport.ts';

class RotatingHttpsFixtureTransport implements HttpsInferenceTransport {
  readonly kind = 'HTTPS_INFERENCE_TRANSPORT' as const;
  readonly liveConnectivity = false as const;
  readonly observed: HttpsTransportRequest[] = [];
  private index = 0;
  private readonly results: readonly HttpsTransportResult[];

  constructor(results: readonly HttpsTransportResult[]) {
    this.results = results;
  }

  exchange(request: HttpsTransportRequest): HttpsTransportResult {
    this.observed.push(request);
    const result = this.results[Math.min(this.index, this.results.length - 1)];
    this.index += 1;
    return result ?? httpsOk({ content: [{ type: 'text', text: '{}' }] });
  }
}
import { ANTHROPIC_LIVE_CAPABILITY } from '../packages/ai-runtime/src/providers/anthropic/live-transport.ts';
import { AnthropicAiProvider } from '../packages/ai-runtime/src/providers/anthropic/provider.ts';
import { liveGateFor } from './helpers/live-capability-gate.ts';
import { HeliosAiDailyBudgetLedger, resolveHeliosAiDailyBudgetCapMicros } from '../packages/ai-runtime/src/helios/daily-budget.ts';
import { parseHeliosResearchMemo } from '../packages/ai-runtime/src/helios/research-memo.ts';
import { XaiGrokAiProvider } from '../packages/ai-runtime/src/providers/xai-grok.ts';
import { buildPublicResearchContext } from '../packages/platform/src/helios/grok-research/context-sanitizer.ts';
import {
  AiRuntimeResearchReasoningEngine,
  SimulationResearchReasoningEngine,
  createResearchReasoningEngineFromEnv,
} from '../packages/platform/src/helios/grok-research/index.ts';
import { asEconomicWorkOrderId, asHeliosTaskId } from '../packages/platform/src/helios/ids.ts';

const NOW = asUtcInstant('2026-12-14T14:00:00.000Z');
const CUSTOMER = asCustomerId('cust_helios_ai');
const WORK_ORDER = asEconomicWorkOrderId('ewo_helios_ai');
const TASK_ID = asHeliosTaskId('htk_helios_ai');

function baseTask() {
  return Object.freeze({
    taskId: TASK_ID,
    workOrderId: WORK_ORDER,
    customerId: CUSTOMER,
    question: 'Screen public filings for USD liquidity pressure.',
    permittedTools: Object.freeze(['tool_economic_data_search', 'tool_market_observation']),
    permittedModelClass: 'HOSTED',
    timeHorizonDays: 14,
    deadline: null,
    budgetCeiling: '5000',
    budgetUnitKind: 'MONETARY_MINOR' as const,
    budgetCurrency: 'USD',
    outputSchema: 'sunrey.helios.grok-research.v1',
    privacyClass: 'PUBLIC' as const,
    existingEvidenceRefs: Object.freeze([]),
    candidateOpportunityKey: null,
    publicContext: Object.freeze({ region: 'GLOBAL', instrument: 'USD' }),
    privateContext: Object.freeze({
      customerId: 'must-strip',
      ledgerBalance: '$1,234.56',
      email: 'user@example.com',
    }),
  });
}

const AI_LIVE_GATE = liveGateFor([ANTHROPIC_LIVE_CAPABILITY]);

const LIVE_ENV = Object.freeze({
  SUNREY_LIVE_CAPABILITIES: 'ai.provider.internal_testing',
  SUNREY_LIVE_AUTHORIZED_BY: 'Nick, 2026-12-14',
  SUNREY_AI_PROVIDER: 'anthropic',
  SUNREY_AI_SCREEN_MODEL: 'claude-3-5-haiku-latest',
  SUNREY_AI_DECIDE_MODEL: 'claude-sonnet-4-20250514',
  SUNREY_ANTHROPIC_API_KEY: 'anthropic-test',
  SUNREY_AI_DAILY_BUDGET_MICROS: '50000',
});

describe('HELIOS hosted AI research', () => {
  it('sanitizer strips customer fields from private context', () => {
    const sanitized = buildPublicResearchContext(baseTask());
    assert.equal(sanitized.ok, true);
    if (sanitized.ok) {
      assert.ok(sanitized.value.strippedPrivateKeys.includes('customerId'));
      assert.ok(sanitized.value.strippedPrivateKeys.includes('ledgerBalance'));
      assert.ok(sanitized.value.strippedPrivateKeys.includes('email'));
      assert.equal('customerId' in sanitized.value.publicContext, false);
    }
  });

  it('defaults to simulation reasoning when AI env is absent', () => {
    const engine = createResearchReasoningEngineFromEnv({ clock: new FrozenClock(NOW), env: {} });
    assert.ok(engine instanceof SimulationResearchReasoningEngine);
    assert.equal(engine.isAvailable(), true);
  });

  it('rejects invalid research memo schema', () => {
    const parsed = parseHeliosResearchMemo({ schemaVersion: 'sunrey.helios.research-memo.v1', thesis: '' });
    assert.equal(parsed.ok, false);
  });

  it('daily budget cap fails closed', () => {
    const ledger = new HeliosAiDailyBudgetLedger(resolveHeliosAiDailyBudgetCapMicros({ SUNREY_AI_DAILY_BUDGET_MICROS: '1000' }));
    assert.equal(ledger.wouldExceed(900n), false);
    assert.equal(ledger.recordSpend(900n).ok, true);
    assert.equal(ledger.wouldExceed(200n), true);
    assert.equal(ledger.recordSpend(200n).ok, false);
  });

  it('produces a validated memo through the hosted reasoning adapter', async () => {
    await runWithLiveCapabilityResolutionOptions(
      { activationStore: capabilityActivationStoreWithActive(['ai.provider.internal_testing']) },
      async () => {
    const clock = new FrozenClock(NOW);
    const screenBody = httpsOk({
      content: [{
        type: 'text',
        text: '{"schemaVersion":"sunrey.helios.research-screen.v1","toolIds":["tool_market_observation"]}',
      }],
      usage: { input_tokens: 12, output_tokens: 8 },
    });
    const memo = {
      schemaVersion: 'sunrey.helios.research-memo.v1',
      thesis: 'USD liquidity remains adequate near term.',
      evidenceRefs: ['ev_sim_1'],
      risks: ['surprise rate hike'],
      horizon: '14d',
      confidenceClass: 'MEDIUM',
    };
    const decideBody = httpsOk({
      content: [{ type: 'text', text: JSON.stringify(memo) }],
      usage: { input_tokens: 40, output_tokens: 20 },
    });
    const transport = new RotatingHttpsFixtureTransport([screenBody, decideBody]);
    const secrets = new InMemorySecretProvider('env-var', { SUNREY_ANTHROPIC_API_KEY: 'anthropic-test' });
    const anthropic = new AnthropicAiProvider({
      clock,
      secrets,
      available: true,
      transport,
      config: { env: LIVE_ENV as NodeJS.ProcessEnv },
    });
    const engine = new AiRuntimeResearchReasoningEngine({
      clock,
      env: LIVE_ENV as NodeJS.ProcessEnv,
      liveGate: AI_LIVE_GATE,
      anthropic,
      dailyBudget: new HeliosAiDailyBudgetLedger(resolveHeliosAiDailyBudgetCapMicros(LIVE_ENV as NodeJS.ProcessEnv)),
    });
    assert.equal(engine.isAvailable(), true);
    const context = buildPublicResearchContext(baseTask());
    assert.ok(context.ok);
    const step0 = await engine.reason({
      task: baseTask(),
      context: context.value,
      stepIndex: 0,
      priorToolResults: Object.freeze([]),
      now: NOW,
    });
    assert.equal(step0.provider, 'ANTHROPIC');
    assert.ok(step0.step.toolRequests.length > 0);

    const step1 = await engine.reason({
      task: baseTask(),
      context: context.value,
      stepIndex: 1,
      priorToolResults: Object.freeze([]),
      now: NOW,
    });
    assert.ok(step1.step.synthesis);
    const parsed = parseHeliosResearchMemo(JSON.parse(step1.step.synthesis!));
    assert.equal(parsed.ok, true);
    assert.equal(transport.observed.length, 2);
    const headers = transport.observed[0]?.headers as Record<string, string>;
    assert.match(headers['anthropic-beta'] ?? '', /prompt-caching/);
      },
    );
  });

  it('budget cap stops hosted calls mid-loop', async () => {
    await runWithLiveCapabilityResolutionOptions(
      { activationStore: capabilityActivationStoreWithActive(['ai.provider.internal_testing']) },
      async () => {
    const clock = new FrozenClock(NOW);
    const transport = new RotatingHttpsFixtureTransport([
      httpsOk({
        content: [{ type: 'text', text: '{"schemaVersion":"sunrey.helios.research-screen.v1","toolIds":[]}' }],
        usage: { input_tokens: 10_000, output_tokens: 10_000 },
      }),
    ]);
    const secrets = new InMemorySecretProvider('env-var', { SUNREY_ANTHROPIC_API_KEY: 'anthropic-test' });
    const anthropic = new AnthropicAiProvider({
      clock,
      secrets,
      available: true,
      transport,
      config: { env: LIVE_ENV as NodeJS.ProcessEnv },
    });
    const ledger = new HeliosAiDailyBudgetLedger({ capMicros: 10n });
    const engine = new AiRuntimeResearchReasoningEngine({
      clock,
      env: LIVE_ENV as NodeJS.ProcessEnv,
      liveGate: AI_LIVE_GATE,
      anthropic,
      dailyBudget: ledger,
    });
    const context = buildPublicResearchContext(baseTask());
    assert.ok(context.ok);
    await assert.rejects(
      () => engine.reason({
        task: baseTask(),
        context: context.value,
        stepIndex: 0,
        priorToolResults: Object.freeze([]),
        now: NOW,
      }),
      /DAILY_BUDGET_EXHAUSTED/,
    );
      },
    );
  });

  it('xAI provider maps Responses API via fixture transport', () => {
    const clock = new FrozenClock(NOW);
    const transport = new RotatingHttpsFixtureTransport([
      httpsOk({ output_text: '{"schemaVersion":"sunrey.helios.research-screen.v1","toolIds":[]}' }),
    ]);
    const secrets = new InMemorySecretProvider('env-var', { SUNREY_XAI_API_KEY: 'xai-test' });
    const provider = new XaiGrokAiProvider({
      clock,
      secrets,
      available: true,
      transport,
      config: {
        env: {
          ...LIVE_ENV,
          SUNREY_AI_PROVIDER: 'xai',
          SUNREY_XAI_API_KEY: 'xai-test',
        } as NodeJS.ProcessEnv,
        credentialRef: 'secret://env-var/SUNREY_XAI_API_KEY',
      },
    });
    assert.equal(provider.health().healthy, true);
  });
});