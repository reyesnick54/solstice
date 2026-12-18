/** Upper bound on transport fragmentation slots per object (reassembly DoS guard). */
export const REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT = 4096 as const;

export function isTransportFragmentCountWithinLimit(count: number): boolean {
  return Number.isInteger(count) && count >= 1 && count <= REYBEAM_MAX_TRANSPORT_FRAGMENT_COUNT;
}