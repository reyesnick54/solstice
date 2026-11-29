import { buildOperatorDashboard } from './dashboard.ts';
import { createProductiveClaimLedger } from './deduplication.ts';
import { applyEconomicMessageToState, initialMachineEconomicState } from './economic-state.ts';
import { createReplayTracker } from './replay.ts';
import { validateMachineEconomicMessage } from './validation.ts';
import type { MachineEconomicCommunicationProfile } from './types.ts';
import type { MachineEconomicMessageEnvelope } from './types.ts';
import type { OperatorCommercialMandate } from './types.ts';
import type { NormalizedMachineTelemetry } from './types.ts';

export type MachineEconomicCommunicationService = {
  readonly ingestMessage: (
    envelope: MachineEconomicMessageEnvelope,
    nowUtc: string,
  ) => ReturnType<typeof validateMachineEconomicMessage>;
  readonly snapshotDashboard: () => ReturnType<typeof buildOperatorDashboard>;
  readonly getState: () => ReturnType<typeof initialMachineEconomicState>;
};

export function createMachineEconomicCommunicationService(input: {
  readonly profile: MachineEconomicCommunicationProfile;
  readonly mandate: OperatorCommercialMandate | null;
  readonly initialPhysicalState?: string;
}): MachineEconomicCommunicationService {
  const replay = createReplayTracker();
  const claimLedger = createProductiveClaimLedger();
  let state = initialMachineEconomicState(input.initialPhysicalState ?? 'UNKNOWN');
  const telemetry: NormalizedMachineTelemetry[] = [];
  let duplicateClaimsBlocked = 0;

  return Object.freeze({
    ingestMessage(envelope, nowUtc) {
      const result = validateMachineEconomicMessage(envelope, {
        nowUtc,
        profile: input.profile,
        mandate: input.mandate,
        replay,
        claimLedger,
      });
      if (result.ok) {
        state = applyEconomicMessageToState(state, envelope);
      } else if (result.code === 'DUPLICATE_PRODUCTIVE_CLAIM' || result.code === 'REPLAY_DETECTED') {
        duplicateClaimsBlocked += 1;
      }
      return result;
    },
    snapshotDashboard() {
      return buildOperatorDashboard({
        profile: input.profile,
        state,
        telemetry: Object.freeze([...telemetry]),
        duplicateClaimsBlocked,
      });
    },
    getState() {
      return state;
    },
  });
}