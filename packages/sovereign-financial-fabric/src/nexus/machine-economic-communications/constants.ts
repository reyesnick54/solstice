export const M2M_CAPABILITY_ID = 'sunrey-nexus-machine-economic-communications' as const;

export const M2M_SCHEMA_VERSION = 'sunrey.sff3.nexus-m2m.v1' as const;

export const M2M_PROTOCOL_VERSION = '1.0.0' as const;

export const M2M_SIGNATURE_DOMAIN = 'SFF_NEXUS_MACHINE_ECONOMIC_MESSAGE_V1' as const;

export const M2M_PAYLOAD_COMMITMENT_DOMAIN = 'SFF_NEXUS_MACHINE_PAYLOAD_V1' as const;

export const M2M_SIMULATION_POSTURE = Object.freeze({
  environment: 'simulation' as const,
  liveConnectivity: false,
  mayIssueExecutionAuthority: false,
  mayPostJournal: false,
  mayMintNativeAsset: false,
  mayControlPhysicalEquipment: false,
});

export const M2M_COMMUNICATION_PLANES = [
  'PHYSICAL_MACHINE_CONTROL',
  'OPERATIONAL_TELEMETRY',
  'ECONOMIC_COMMUNICATION',
  'COMMERCIAL_AUTHORIZATION',
  'FINANCIAL_SETTLEMENT',
  'MOONREY_ECONOMIC_OBSERVATION',
] as const;

export type M2mCommunicationPlane = (typeof M2M_COMMUNICATION_PLANES)[number];

export const M2M_FORBIDDEN_MESSAGE_EFFECTS = [
  'CONTROL_MACHINERY',
  'OVERRIDE_SAFETY_INTERLOCK',
  'MODIFY_OPERATIONAL_SETTINGS',
  'AUTHORIZE_PAYMENT',
  'MINT_NATIVE_ASSET',
  'ISSUE_EXECUTION_AUTHORITY',
] as const;

export type M2mForbiddenMessageEffect = (typeof M2M_FORBIDDEN_MESSAGE_EFFECTS)[number];