/**
 * Helios consumer product surface (advisory only).
 */

import { AGENT_AUTHORIZATION_POLICY } from './agent-authorization.ts';
import type { BffPrincipal } from './ports.ts';

export type HeliosProductBffSurface = {
  readonly intelligence: (principal: BffPrincipal, requestId: string) => Record<string, unknown>;
  readonly mandatesSummary: (principal: BffPrincipal, requestId: string) => Record<string, unknown>;
};

export function createHeliosProductBffSurface(): HeliosProductBffSurface {
  return Object.freeze({
    intelligence(principal, requestId) {
      return Object.freeze({
        schema: 'sunrey.helios.intelligence.v1',
        requestId,
        customerId: principal.customerId,
        advisoryOnly: true,
        executionSeparated: true,
        authorizationPolicy: AGENT_AUTHORIZATION_POLICY,
        items: Object.freeze([
          Object.freeze({
            kind: 'ECONOMIC_RECOMMENDATION',
            status: 'SIMULATION_ONLY',
            summary: 'Review reserved balance before authorizing native asset sale.',
          }),
        ]),
      });
    },
    mandatesSummary(principal, requestId) {
      return Object.freeze({
        schema: 'sunrey.helios.mandates-summary.v1',
        requestId,
        customerId: principal.customerId,
        pendingApprovals: 0,
        revocable: true,
        simulationOnly: true,
      });
    },
  });
}