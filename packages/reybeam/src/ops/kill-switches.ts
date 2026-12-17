/**
 * ReyBeam infrastructure kill-switch catalog (Wave 5 ops).
 * Engagement is operator/API infrastructure only; agents and models cannot flip these.
 */

export const REYBEAM_KILL_SWITCH_DOMAINS = [
  'REYBEAM_OFFLINE_TRANSFER',
  'REYBEAM_OFFLINE_MESSAGING',
  'REYBEAM_RELAY_MESH',
  'REYBEAM_SETTLEMENT_INGRESS',
] as const;

export type ReyBeamKillSwitchDomain = (typeof REYBEAM_KILL_SWITCH_DOMAINS)[number];

export type ReyBeamKillSwitchReference = Readonly<{
  readonly domain: ReyBeamKillSwitchDomain;
  readonly liveCapabilityId: string | null;
  readonly owner: string;
  readonly scopes: readonly string[];
  readonly globalDestructiveOff: false;
  readonly controlRoomCanEngage: false;
  readonly agentRuntimeCanEngage: false;
}>;

const CATALOG: readonly ReyBeamKillSwitchReference[] = Object.freeze([
  {
    domain: 'REYBEAM_OFFLINE_TRANSFER',
    liveCapabilityId: 'reybeam-offline-transfer',
    owner: 'gateway infrastructure + packages/config live-capability registry',
    scopes: Object.freeze(['CORRIDOR', 'LOCAL_NODE', 'SETTLEMENT_INGRESS']),
    globalDestructiveOff: false,
    controlRoomCanEngage: false,
    agentRuntimeCanEngage: false,
  },
  {
    domain: 'REYBEAM_OFFLINE_MESSAGING',
    liveCapabilityId: 'reybeam-offline-messaging',
    owner: 'gateway infrastructure + packages/reybeam messaging abuse controls',
    scopes: Object.freeze(['IDENTITY_MAILBOX', 'FEDERATION_RELAY', 'NOTIFY']),
    globalDestructiveOff: false,
    controlRoomCanEngage: false,
    agentRuntimeCanEngage: false,
  },
  {
    domain: 'REYBEAM_RELAY_MESH',
    liveCapabilityId: null,
    owner: 'packages/reybeam/src/transport relay policy',
    scopes: Object.freeze(['STORE_AND_FORWARD', 'BORROWED_LINK', 'PARTITION']),
    globalDestructiveOff: false,
    controlRoomCanEngage: false,
    agentRuntimeCanEngage: false,
  },
  {
    domain: 'REYBEAM_SETTLEMENT_INGRESS',
    liveCapabilityId: 'reybeam-offline-transfer',
    owner: 'Compliance Kernel gate before Ledger.postJournal',
    scopes: Object.freeze(['KERNEL_SUBMIT', 'EXECUTION_AUTHORITY_VERIFY']),
    globalDestructiveOff: false,
    controlRoomCanEngage: false,
    agentRuntimeCanEngage: false,
  },
]);

export function reybeamKillSwitchCatalog(): readonly ReyBeamKillSwitchReference[] {
  return CATALOG;
}

export function reybeamKillSwitchFor(domain: ReyBeamKillSwitchDomain): ReyBeamKillSwitchReference {
  const row = CATALOG.find((entry) => entry.domain === domain);
  if (!row) {
    throw new Error(`missing ReyBeam kill switch for ${domain}`);
  }
  return row;
}

export function reybeamKillSwitchCatalogComplete(): boolean {
  return (
    CATALOG.length === REYBEAM_KILL_SWITCH_DOMAINS.length &&
    CATALOG.every(
      (row) =>
        row.globalDestructiveOff === false &&
        row.controlRoomCanEngage === false &&
        row.agentRuntimeCanEngage === false,
    )
  );
}