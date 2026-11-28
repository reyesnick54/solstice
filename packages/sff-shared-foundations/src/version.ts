/**
 * SFF 3.0 shared economic protocol version identifiers.
 * Simulation-only foundations for ATLAS, PRISM, and NEXUS — not a financial authority.
 */

export const SFF_PROTOCOL_VERSION = '3.0.0' as const;

export const SFF_SIMULATION_NETWORK_ID = 'sunrey-simulation' as const;

export const SFF_SIMULATION_CORRIDOR_ID = 'sff-shared-foundations' as const;

export const SFF_PROTOCOL_SCHEMA_VERSION = 3_000_000 as const;

export const SFF_OBJECT_SCHEMA_PREFIX = 'sunrey.sff3' as const;

export function sffObjectSchema(objectName: string, revision = 1): string {
  return `${SFF_OBJECT_SCHEMA_PREFIX}.${objectName}.v${revision}`;
}