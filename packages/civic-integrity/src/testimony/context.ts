import type { LiveCapabilityEnv } from '@solstice/config';

import type { TestimonyDeploymentEnvironment } from './environment.ts';
import type { TestimonySimulationFixtureCaller } from './fixture-caller.ts';
import { TESTIMONY_VAULT_ENABLED } from './params.ts';
import type { RandomBytesPort } from './random-port.ts';
import type { TestimonyVaultPorts } from './ports.ts';

export type TestimonyVaultCaller = TestimonySimulationFixtureCaller;

export type TestimonyVaultContext = Readonly<{
  readonly deploymentEnvironment: TestimonyDeploymentEnvironment;
  readonly caller: TestimonyVaultCaller;
  readonly ports: TestimonyVaultPorts;
  readonly liveCapabilityEnv: LiveCapabilityEnv;
  /** Test-only override; repository code never sets this true. */
  readonly testimonyVaultEnabledFlag?: boolean;
  readonly randomBytesPort: RandomBytesPort;
}>;

export function readTestimonyVaultEnabled(ctx: TestimonyVaultContext): boolean {
  if (TESTIMONY_VAULT_ENABLED) {
    return true;
  }
  return ctx.testimonyVaultEnabledFlag === true;
}