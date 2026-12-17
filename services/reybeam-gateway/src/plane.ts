import {
  createReyBeamObservabilityBundle,
  evaluateReyBeamGatewayHealth,
  type ReyBeamAggregateHealth,
  type ReyBeamObservabilityBundle,
} from '@solstice/reybeam';

export type ReyBeamGatewayPlane = Readonly<{
  readonly observability: ReyBeamObservabilityBundle;
  readonly killSwitchEngaged: boolean;
}>;

export function createReyBeamGatewayPlane(killSwitchEngaged = false): ReyBeamGatewayPlane {
  return Object.freeze({
    observability: createReyBeamObservabilityBundle(),
    killSwitchEngaged,
  });
}

export function reybeamGatewayHealth(plane: ReyBeamGatewayPlane): ReyBeamAggregateHealth {
  return evaluateReyBeamGatewayHealth({
    domainReady: !plane.killSwitchEngaged,
    observabilityReady: true,
    killSwitchEngaged: plane.killSwitchEngaged,
  });
}