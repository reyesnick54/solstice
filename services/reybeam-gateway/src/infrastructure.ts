/**
 * Infrastructure gates independent of any agent runtime. Kill switches and capability
 * checks cannot be flipped or widened by model/agent code paths.
 */
export type ReyBeamGatewayInfrastructureState = Readonly<{
  readonly moneyCommandsEnabled: boolean;
  readonly messagingCommandsEnabled: boolean;
  readonly actorCapabilities: ReadonlySet<string>;
}>;

export type ReyBeamInfrastructureDecision =
  | Readonly<{ readonly ok: true }>
  | Readonly<{ readonly ok: false; readonly httpStatus: number; readonly code: string; readonly message: string }>;

export function evaluateReyBeamInfrastructure(
  state: ReyBeamGatewayInfrastructureState,
  input: {
    readonly command: string;
    readonly moneyMoving: boolean;
    readonly actorId: string;
    readonly requiredCapability?: string;
  },
): ReyBeamInfrastructureDecision {
  if (input.moneyMoving && !state.moneyCommandsEnabled) {
    return Object.freeze({
      ok: false,
      httpStatus: 503,
      code: 'REYBEAM_MONEY_COMMANDS_DISABLED',
      message: 'ReyBeam money commands are disabled by infrastructure kill switch',
    });
  }
  if (!input.moneyMoving && !state.messagingCommandsEnabled) {
    return Object.freeze({
      ok: false,
      httpStatus: 503,
      code: 'REYBEAM_MESSAGING_COMMANDS_DISABLED',
      message: 'ReyBeam messaging commands are disabled by infrastructure kill switch',
    });
  }
  if (input.requiredCapability && !state.actorCapabilities.has(input.requiredCapability)) {
    return Object.freeze({
      ok: false,
      httpStatus: 403,
      code: 'CAPABILITY_DENIED',
      message: 'actor lacks required capability for ReyBeam command',
    });
  }
  return Object.freeze({ ok: true });
}