import { asUtcInstant } from '@solstice/domain';

import { createRelayDelegation } from '../transport/relay-delegation.ts';
import { assessPartitionDelivery } from './partition-handling.ts';
import { reybeamKillSwitchCatalog } from './kill-switches.ts';
import { runReyBeamDisasterRecoveryDrill } from './dr-drill.ts';

export function runReyBeamOps(argv: readonly string[]): unknown {
  const command = argv[0] ?? 'status';
  if (command === 'status') {
    return {
      wave: 5,
      simulationOnly: true,
      liveCapabilitiesInactive: true,
      killSwitchCount: reybeamKillSwitchCatalog().length,
    };
  }
  if (command === 'kill-switches') {
    return reybeamKillSwitchCatalog();
  }
  if (command === 'dr-drill') {
    return runReyBeamDisasterRecoveryDrill();
  }
  if (command === 'partition') {
    const source = argv[1] ?? 'US-WEST';
    const target = argv[2] ?? 'US-EAST';
    const delegation = createRelayDelegation({
      max_hops: 2,
      issued_at: asUtcInstant('2026-12-17T00:00:00.000Z'),
      allowed_partitions: argv[3] === 'open' ? ['US-WEST', 'US-EAST'] : [],
    });
    return assessPartitionDelivery(delegation, source, target);
  }
  throw new Error('reybeam-ops status|kill-switches|dr-drill|partition [source] [target] [open]');
}

export function reybeamOpsUsage(): string {
  return [
    'reybeam-ops status',
    'reybeam-ops kill-switches',
    'reybeam-ops dr-drill',
    'reybeam-ops partition <source> <target> [open]',
  ].join('\n');
}