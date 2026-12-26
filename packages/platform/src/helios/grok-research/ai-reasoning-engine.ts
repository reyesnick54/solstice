import { randomUUID } from 'node:crypto';
import type { CapabilityActivationStore, Clock } from '@solstice/config';
import { isLiveCapabilityActive } from '@solstice/config';
import type { UtcInstant } from '@solstice/domain';
import {
  AnthropicAiProvider,
  CANONICAL_GROK_MODEL_ID,
  CANONICAL_GROK_MODEL_VERSION,
  CANONICAL_S3M_MODEL_ID,
  CANONICAL_S3M_MODEL_VERSION,
  EnvVarSecretProvider,
  HeliosAiDailyBudgetLedger,
  parseHeliosResearchMemo,
  parseHeliosResearchScreening,
  requestIdFor,
  researchMemoPromptInstruction,
  researchScreeningPromptInstruction,
  resolveHeliosAiDailyBudgetCapMicros,
  resolveHeliosInferenceRoute,
  S3mAiProvider,
  XaiGrokAiProvider,
  type AiInferenceProvider,
  type AiProviderKind,
  type HttpsInferenceTransport,
} from '@solstice/ai-runtime';
import { asHeliosProgramId } from '../ids.ts';
import { heliosInferenceSpendBridge } from '../s3m-serving/usage-bridge.ts';
import type { SanitizedResearchContext } from './context-sanitizer.ts';
import {
  SimulationResearchReasoningEngine,
  type ResearchReasoningEngine,
  type ReasoningEngineInput,
  type ReasoningEngineOutput,
} from './reasoning.ts';
import type { HeliosResearchTaskInput, ResearchToolRequest } from './types.ts';
import { createToolRequest } from './tool-loop.ts';

export type AiResearchReasoningEnginePorts = {
  readonly clock: Clock;
  readonly env?: NodeJS.ProcessEnv;
  readonly activationStore?: CapabilityActivationStore;
  readonly s3m?: AiInferenceProvider;
  readonly anthropic?: AiInferenceProvider;
  readonly xai?: AiInferenceProvider;
  readonly transports?: Partial<Record<AiProviderKind, HttpsInferenceTransport>>;
  readonly dailyBudget?: HeliosAiDailyBudgetLedger;
};

function heliosAiConfigured(
  env: NodeJS.ProcessEnv,
  activationStore?: CapabilityActivationStore,
): boolean {
  if ((env.S3M_BASE_URL ?? '').trim().length > 0) {
    return true;
  }
  const capOpts = activationStore === undefined ? undefined : { activationStore };
  return (
    isLiveCapabilityActive('ai.provider.internal_testing', env, capOpts) &&
    Boolean(env.SUNREY_ANTHROPIC_API_KEY?.trim() || env.SUNREY_XAI_API_KEY?.trim())
  );
}

export function createResearchReasoningEngineFromEnv(ports: AiResearchReasoningEnginePorts): ResearchReasoningEngine {
  const env = ports.env ?? process.env;
  if (!heliosAiConfigured(env, ports.activationStore)) {
    return new SimulationResearchReasoningEngine();
  }
  return new AiRuntimeResearchReasoningEngine(ports);
}

export class AiRuntimeResearchReasoningEngine implements ResearchReasoningEngine {
  readonly providerId = 'HELIOS_AI_RUNTIME';
  private readonly env: NodeJS.ProcessEnv;
  private readonly s3m: AiInferenceProvider;
  private readonly anthropic: AiInferenceProvider;
  private readonly xai: AiInferenceProvider;
  private readonly dailyBudget: HeliosAiDailyBudgetLedger;
  private readonly activationStore?: CapabilityActivationStore;

  constructor(ports: AiResearchReasoningEnginePorts) {
    this.env = ports.env ?? process.env;
    this.activationStore = ports.activationStore;
    const secrets = new EnvVarSecretProvider(this.env);
    this.s3m = ports.s3m ?? new S3mAiProvider({ clock: ports.clock, config: { env: this.env } });
    this.anthropic = ports.anthropic ?? new AnthropicAiProvider({
      clock: ports.clock,
      secrets,
      available: true,
      config: { env: this.env },
      ...(ports.transports?.ANTHROPIC ? { transport: ports.transports.ANTHROPIC } : {}),
    });
    this.xai = ports.xai ?? new XaiGrokAiProvider({
      clock: ports.clock,
      secrets,
      available: true,
      config: { env: this.env },
      ...(ports.transports?.XAI_GROK ? { transport: ports.transports.XAI_GROK } : {}),
    });
    this.dailyBudget = ports.dailyBudget ?? new HeliosAiDailyBudgetLedger(resolveHeliosAiDailyBudgetCapMicros(this.env));
  }

  private healthMap() {
    return Object.freeze({
      S3M: this.s3m.health(),
      XAI_GROK: this.xai.health(),
      ANTHROPIC: this.anthropic.health(),
    });
  }

  private providerFor(kind: AiProviderKind): AiInferenceProvider {
    if (kind === 'S3M') return this.s3m;
    if (kind === 'XAI_GROK') return this.xai;
    return this.anthropic;
  }

  isAvailable(): boolean {
    return resolveHeliosInferenceRoute({
      env: this.env,
      health: this.healthMap(),
      ...(this.activationStore ? { activationStore: this.activationStore } : {}),
    }).ok;
  }

  async reason(input: ReasoningEngineInput): Promise<ReasoningEngineOutput> {
    const route = resolveHeliosInferenceRoute({
      env: this.env,
      health: this.healthMap(),
      ...(this.activationStore ? { activationStore: this.activationStore } : {}),
    });
    if (!route.ok) {
      throw new Error('PROVIDER_UNAVAILABLE');
    }
    const provider = this.providerFor(route.value.providerKind);
    const tier: 'SCREEN' | 'DECIDE' = input.stepIndex >= 1 ? 'DECIDE' : 'SCREEN';
    const modelRef =
      route.value.providerKind === 'S3M'
        ? Object.freeze({ modelId: CANONICAL_S3M_MODEL_ID, version: CANONICAL_S3M_MODEL_VERSION })
        : Object.freeze({ modelId: CANONICAL_GROK_MODEL_ID, version: CANONICAL_GROK_MODEL_VERSION });

    const requestId = requestIdFor(`helios:${input.task.taskId}:${input.stepIndex}`);
    const inferred = provider.infer({
      requestId,
      taskClass: 'MARKET_OPPORTUNITY_RESEARCH',
      modelRef,
      promptHash: `helios-research:${input.context.question}`,
      releasedContext: Object.freeze([
        Object.freeze({
          objectId: 'helios-public-context',
          dataClass: 'PUBLIC' as const,
          authorizedProviders: Object.freeze([route.value.providerKind]),
          userApproved: false,
          payload: Object.freeze({ ...input.context.publicContext }),
        }),
      ]),
      purpose: 'MARKET_OPPORTUNITY_RESEARCH',
      systemPolicy: tier === 'DECIDE' ? researchMemoPromptInstruction() : researchScreeningPromptInstruction(),
      messages: Object.freeze([
        Object.freeze({
          role: 'user' as const,
          content: JSON.stringify({
            question: input.context.question,
            constraints: input.context.abstractConstraints,
            permittedTools: input.task.permittedTools,
            priorTools: input.priorToolResults.map((record) => record.request.toolId),
          }),
        }),
      ]),
      responseSchema: 'MARKET_OPPORTUNITY_RESEARCH',
      repairAttempt: tier === 'DECIDE' ? 2 : 0,
      correlationId: `helios-cache:${input.task.workOrderId}`,
    });

    if (!inferred.ok) {
      throw new Error(inferred.error.detail);
    }

    const usage = inferred.value.usage;
    const costMicros = BigInt(usage.estimatedCostMicros ?? '1000');
    if (this.dailyBudget.wouldExceed(costMicros)) {
      throw new Error('DAILY_BUDGET_EXHAUSTED');
    }
    const recorded = this.dailyBudget.recordSpend(costMicros);
    if (!recorded.ok) {
      throw new Error('DAILY_BUDGET_EXHAUSTED');
    }

    void heliosInferenceSpendBridge.toResearchSpendRecord({
      attribution: {
        inferenceRequestId: requestId,
        workOrderRef: input.task.workOrderId,
        taskRef: input.task.taskId,
        providerId: inferred.value.providerKind,
        modelId: modelLabel(this.env, tier, route.value.providerKind),
        inputTokens: usage.promptTokens ?? 0,
        outputTokens: usage.completionTokens ?? 0,
        computeUnits: null,
        gpuDurationMs: null,
        estimatedCostMicros: String(costMicros),
        latencyMs: usage.latencyMs ?? 0,
        costStatus: 'ESTIMATED',
        recordedAt: input.now,
        postedToCustomerLedger: false,
      },
      workOrderId: input.task.workOrderId,
      taskId: input.task.taskId,
      customerId: input.task.customerId,
      programId: asHeliosProgramId('hpg_helios_research'),
      reservedAmount: String(costMicros),
      attemptNumber: input.stepIndex + 1,
      retryCausedAdditionalCost: false,
      succeeded: true,
      now: input.now,
    });

    const modelCallId = `mcall_${randomUUID()}`;
    if (tier === 'SCREEN') {
      const screening = parseHeliosResearchScreening(parseJsonFromInference(inferred.value.text));
      const toolIds = screening.ok ? screening.value.toolIds : [];
      const toolRequests = buildToolRequests(input.task, input.context, toolIds, input.now);
      return {
        step: Object.freeze({
          stepIndex: input.stepIndex,
          modelCallId,
          toolRequests: Object.freeze(toolRequests),
          synthesis: null,
          isFinal: false,
          inputTokens: usage.promptTokens ?? 0,
          outputTokens: usage.completionTokens ?? 0,
        }),
        provider: inferred.value.providerKind,
        model: modelLabel(this.env, tier, route.value.providerKind),
        modelVersion: '1.0.0',
      };
    }

    const memo = parseHeliosResearchMemo(parseJsonFromInference(inferred.value.text));
    if (!memo.ok) {
      console.error('[helios-research] invalid research memo discarded');
      throw new Error('INVALID_RESEARCH_MEMO');
    }
    return {
      step: Object.freeze({
        stepIndex: input.stepIndex,
        modelCallId,
        toolRequests: Object.freeze([]),
        synthesis: JSON.stringify(memo.value),
        isFinal: true,
        inputTokens: usage.promptTokens ?? 0,
        outputTokens: usage.completionTokens ?? 0,
      }),
      provider: inferred.value.providerKind,
      model: modelLabel(this.env, tier, route.value.providerKind),
      modelVersion: '1.0.0',
    };
  }
}

function parseJsonFromInference(text: string | null): unknown {
  if (!text) {
    return null;
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return null;
  }
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}

function buildToolRequests(
  task: HeliosResearchTaskInput,
  context: SanitizedResearchContext,
  toolIds: readonly string[],
  now: UtcInstant,
): ResearchToolRequest[] {
  const allowed = new Set(task.permittedTools);
  const requests: ResearchToolRequest[] = [];
  for (const toolId of toolIds) {
    if (allowed.has(toolId)) {
      requests.push(createToolRequest(task, toolId, 'default', { query: context.question }, now));
    }
  }
  if (requests.length > 0) {
    return requests;
  }
  if (allowed.has('tool_economic_data_search')) {
    requests.push(createToolRequest(task, 'tool_economic_data_search', 'search', { query: context.question }, now));
  }
  if (allowed.has('tool_market_observation')) {
    requests.push(createToolRequest(task, 'tool_market_observation', 'lookup_quote', { symbol: 'USD' }, now));
  }
  return requests;
}

function modelLabel(env: NodeJS.ProcessEnv, tier: 'SCREEN' | 'DECIDE', kind: AiProviderKind): string {
  if (kind === 'S3M') {
    return env.S3M_MODEL_ID ?? 's3m';
  }
  const chosen = tier === 'DECIDE' ? env.SUNREY_AI_DECIDE_MODEL : env.SUNREY_AI_SCREEN_MODEL;
  return chosen ?? (kind === 'ANTHROPIC' ? 'anthropic' : 'grok');
}