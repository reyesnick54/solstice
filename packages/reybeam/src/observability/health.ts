import {
  REYBEAM_OBSERVABILITY_PLANE,
  REYBEAM_OBSERVABILITY_SCHEMA_VERSION,
  REYBEAM_OBSERVABILITY_WAVE,
} from './types.ts';

export const REYBEAM_GATEWAY_SERVICE_ID = 'reybeam-gateway' as const;

export type ReyBeamHealthPhase = 'PROCESS_UP' | 'READY_TO_SERVE';

export type ReyBeamComponentHealth = Readonly<{
  readonly component: string;
  readonly ready: boolean;
  readonly phase: ReyBeamHealthPhase;
  readonly detail: string;
}>;

export type ReyBeamAggregateHealth = Readonly<{
  readonly schema: typeof REYBEAM_OBSERVABILITY_SCHEMA_VERSION;
  readonly plane: typeof REYBEAM_OBSERVABILITY_PLANE;
  readonly service: typeof REYBEAM_GATEWAY_SERVICE_ID;
  readonly wave: typeof REYBEAM_OBSERVABILITY_WAVE;
  readonly liveConnectivity: false;
  readonly readyToServe: boolean;
  readonly components: readonly ReyBeamComponentHealth[];
}>;

export function evaluateReyBeamGatewayHealth(input: {
  readonly domainReady?: boolean;
  readonly observabilityReady?: boolean;
  readonly killSwitchEngaged?: boolean;
}): ReyBeamAggregateHealth {
  const killSwitch = input.killSwitchEngaged === true;
  const domainReady = input.domainReady !== false && !killSwitch;
  const observabilityReady = input.observabilityReady !== false;

  const components: ReyBeamComponentHealth[] = [
    Object.freeze({
      component: 'reybeam-domain',
      ready: domainReady,
      phase: domainReady ? 'READY_TO_SERVE' : 'PROCESS_UP',
      detail: killSwitch ? 'kill switch engaged' : 'simulation domain contracts loaded',
    }),
    Object.freeze({
      component: 'reybeam-observability',
      ready: observabilityReady,
      phase: observabilityReady ? 'READY_TO_SERVE' : 'PROCESS_UP',
      detail: 'metrics traces and structured logs attached',
    }),
    Object.freeze({
      component: 'reybeam-transport-bridge',
      ready: domainReady,
      phase: domainReady ? 'READY_TO_SERVE' : 'PROCESS_UP',
      detail: 'simulation-only transport; no live radio or network',
    }),
  ];

  const readyToServe = components.every((row) => row.ready);
  return Object.freeze({
    schema: REYBEAM_OBSERVABILITY_SCHEMA_VERSION,
    plane: REYBEAM_OBSERVABILITY_PLANE,
    service: REYBEAM_GATEWAY_SERVICE_ID,
    wave: REYBEAM_OBSERVABILITY_WAVE,
    liveConnectivity: false,
    readyToServe,
    components: Object.freeze(components),
  });
}