import {
  ENVIRONMENT,
  LIVE_AGENT_FINANCIAL_EXECUTION_ENABLED,
  LIVE_BANKING_RAILS,
  LIVE_CUSTODY_ENABLED,
  LIVE_CRYPTO_ENABLED,
  LIVE_DATA_MARKET_ENABLED,
  LIVE_EXCHANGE_ENABLED,
  LIVE_EXTERNAL_BANK_CONNECTION,
  LIVE_EXTERNAL_KYC,
  LIVE_INTEROP_ENABLED,
  LIVE_MONEY_ENABLED,
  LIVE_PAYMENTS_ENABLED,
  LIVE_TRADING_ENABLED,
  LIVE_CAPABILITY_REGISTRY,
  isLiveCapabilityActive,
  type LiveCapabilityStatus,
} from '@solstice/config';

export type ReyBeamSimulationPostureInput = Readonly<{
  readonly environment: string;
  readonly compile_time_live_flags_enabled: boolean;
  readonly reybeam_offline_transfer_live: boolean;
  readonly reybeam_offline_messaging_live: boolean;
  readonly reybeam_transfer_registry_status: LiveCapabilityStatus;
  readonly reybeam_messaging_registry_status: LiveCapabilityStatus;
}>;

const COMPILE_TIME_LIVE_FLAGS: readonly boolean[] = Object.freeze([
  LIVE_MONEY_ENABLED,
  LIVE_PAYMENTS_ENABLED,
  LIVE_BANKING_RAILS,
  LIVE_EXTERNAL_KYC,
  LIVE_EXTERNAL_BANK_CONNECTION,
  LIVE_TRADING_ENABLED,
  LIVE_CRYPTO_ENABLED,
  LIVE_EXCHANGE_ENABLED,
  LIVE_DATA_MARKET_ENABLED,
  LIVE_CUSTODY_ENABLED,
  LIVE_AGENT_FINANCIAL_EXECUTION_ENABLED,
  LIVE_INTEROP_ENABLED,
]);

function registryStatus(capabilityId: string): LiveCapabilityStatus {
  const row = LIVE_CAPABILITY_REGISTRY.find((entry) => entry.id === capabilityId);
  return row?.status ?? 'LICENSE_REQUIRED';
}

export function captureReyBeamSimulationPosture(
  env: NodeJS.ProcessEnv = process.env,
): ReyBeamSimulationPostureInput {
  return Object.freeze({
    environment: ENVIRONMENT,
    compile_time_live_flags_enabled: COMPILE_TIME_LIVE_FLAGS.some((flag) => flag === true),
    reybeam_offline_transfer_live: isLiveCapabilityActive('reybeam-offline-transfer', env),
    reybeam_offline_messaging_live: isLiveCapabilityActive('reybeam-offline-messaging', env),
    reybeam_transfer_registry_status: registryStatus('reybeam-offline-transfer'),
    reybeam_messaging_registry_status: registryStatus('reybeam-offline-messaging'),
  });
}

export function simulationPosturePassesRelease(posture: ReyBeamSimulationPostureInput): boolean {
  if (posture.environment !== 'simulation') {
    return false;
  }
  if (posture.compile_time_live_flags_enabled) {
    return false;
  }
  if (posture.reybeam_offline_transfer_live || posture.reybeam_offline_messaging_live) {
    return false;
  }
  if (
    posture.reybeam_transfer_registry_status !== 'LICENSE_REQUIRED' ||
    posture.reybeam_messaging_registry_status !== 'LICENSE_REQUIRED'
  ) {
    return false;
  }
  return true;
}