import { refuse, type ReyBeamGatewayRefusal } from './refusal.ts';

/** Infrastructure kill switch. Must not be driven by request body or model output. */
export type ReyBeamGatewayKillSwitchPort = {
  isActive(scope: 'reybeam-gateway'): boolean;
};

export class ReyBeamGatewayKillSwitch implements ReyBeamGatewayKillSwitchPort {
  #active = false;

  setActive(active: boolean): void {
    this.#active = active;
  }

  isActive(scope: 'reybeam-gateway'): boolean {
    void scope;
    return this.#active;
  }
}

export function killSwitchRefusal(): ReyBeamGatewayRefusal {
  return refuse('KILL_SWITCH_ACTIVE', 'reybeam gateway kill switch is active');
}