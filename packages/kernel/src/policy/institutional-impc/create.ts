import type { UtcInstant } from '../../../../domain/src/time.ts';
import type { PolicyFactInput } from '../facts.ts';
import type { PolicyEngine } from '../engine.ts';
import { institutionalAdminApi } from './admin.ts';
import { composeMandatoryLayers, mapKernelPolicyToLayer } from './compose.ts';
import { evaluateInstitutionalPolicy } from './evaluate.ts';
import type { ReferenceRateLookup } from './fx-limits.ts';
import type { ImpcIntegrationBundle } from './integration.ts';
import { createInstitutionalPolicyStore, type InstitutionalPolicyStore } from './store.ts';
import type { InstitutionalTransactionFacts } from './types.ts';
import { simulateInstitutionalPolicy } from './simulate.ts';

export type InstitutionalPolicyFramework = {
  readonly store: InstitutionalPolicyStore;
  readonly admin: ReturnType<typeof institutionalAdminApi>;
  readonly integration: ImpcIntegrationBundle;
  evaluateActive(input: {
    readonly institutionId: string;
    readonly facts: InstitutionalTransactionFacts;
    readonly at: UtcInstant;
    readonly kernelPolicyEngine?: PolicyEngine;
    readonly rates?: ReferenceRateLookup;
  }): ReturnType<typeof composeMandatoryLayers> | { readonly decision: 'BLOCK'; readonly reasonCodes: readonly ['IMPC_NOT_ACTIVE'] };
  simulate(input: {
    readonly compiled: NonNullable<ReturnType<InstitutionalPolicyStore['getCompiled']>>;
    readonly facts: InstitutionalTransactionFacts;
    readonly at: UtcInstant;
    readonly rates?: ReferenceRateLookup;
  }): ReturnType<typeof simulateInstitutionalPolicy>;
};

export function createInstitutionalPolicyFramework(
  integration: ImpcIntegrationBundle = {},
): InstitutionalPolicyFramework {
  const store = createInstitutionalPolicyStore();
  const admin = institutionalAdminApi(store);

  return Object.freeze({
    store,
    admin,
    integration,
    evaluateActive(input) {
      const active = store.getActive(input.institutionId, input.at);
      if (!active?.compiled) {
        return Object.freeze({ decision: 'BLOCK', reasonCodes: ['IMPC_NOT_ACTIVE'] as const });
      }
      if (active.lifecycle === 'REVOKED') {
        return Object.freeze({
          decision: 'BLOCK',
          reasonCodes: ['IMPC_REVOKED'] as const,
        });
      }
      const institutional = evaluateInstitutionalPolicy({
        compiled: active.compiled,
        facts: input.facts,
        at: input.at,
        simulation: false,
        ...(input.rates !== undefined ? { rates: input.rates } : {}),
      });
      const kernelDecision = input.kernelPolicyEngine
        ? mapKernelPolicyToLayer(
            input.kernelPolicyEngine.evaluateFacts(
              {
                actor: { id: input.facts.agentActorId ?? 'institutional-operator', capabilities: [] },
                actionType: input.facts.actionType,
                ...(input.facts.jurisdiction !== undefined
                  ? { jurisdiction: input.facts.jurisdiction as PolicyFactInput['jurisdiction'] }
                  : {}),
              } as PolicyFactInput,
              input.at,
            ),
          )
        : 'BLOCK';
      return composeMandatoryLayers({
        protocolDecision: 'ALLOW',
        jurisdictionalDecision: kernelDecision,
        platformComplianceDecision: kernelDecision,
        institutionalResult: institutional,
        customerMandateDecision: 'ALLOW',
        transactionRiskDecision: 'ALLOW',
        executionAuthorityGate: institutional.decision === 'ALLOW' ? 'ALLOW' : 'BLOCK',
        institutionalPolicyHash: active.contentHash,
        institutionalPolicyVersion: active.manifest.policyVersion,
      });
    },
    simulate(input) {
      return simulateInstitutionalPolicy({
        compiled: input.compiled,
        facts: input.facts,
        at: input.at,
        ...(input.rates !== undefined ? { rates: input.rates } : {}),
      });
    },
  }) as InstitutionalPolicyFramework;
}