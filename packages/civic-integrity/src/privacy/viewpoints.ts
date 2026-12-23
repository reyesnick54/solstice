/**
 * Viewpoints exist only in volatile memory for the verification epoch (Wave 7).
 * Nothing here is written to graph stores, events, or chain anchors.
 */

export type EphemeralViewpointCell = Readonly<{
  readonly cellId: string;
  readonly claimId: string;
  readonly stanceDigest: string;
  readonly expiresAtMs: number;
}>;

const EPHEMERAL_MAX_CELLS = 32_768;

let cells: EphemeralViewpointCell[] = [];

export function resetEphemeralViewpoints(): void {
  cells = [];
}

export function stageEphemeralViewpoint(input: EphemeralViewpointCell): void {
  if (cells.length >= EPHEMERAL_MAX_CELLS) {
    throw new Error('ephemeral viewpoint buffer full');
  }
  cells.push(Object.freeze({ ...input }));
}

export function drainEphemeralViewpoints(nowMs: number): readonly EphemeralViewpointCell[] {
  const live = cells.filter((c) => c.expiresAtMs > nowMs);
  const drained = cells.filter((c) => c.expiresAtMs <= nowMs);
  cells = live;
  return Object.freeze(drained);
}

export function ephemeralViewpointCount(): number {
  return cells.length;
}