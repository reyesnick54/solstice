import type { CipModelControlState } from './taxonomy.ts';

export type CipModelControlRecord = Readonly<{
  readonly modelReleaseId: string;
  readonly state: CipModelControlState;
}>;

/**
 * Kill switch for Claim Engine model releases. Fails closed: a release that
 * was never registered is treated as SUSPENDED, and a KILL_SWITCH state is
 * terminal (it cannot be re-registered as ACTIVE in the same process).
 */
export class CipModelKillSwitch {
  private readonly controls = new Map<string, CipModelControlState>();

  register(modelReleaseId: string, state: CipModelControlState = 'ACTIVE'): void {
    if (this.controls.get(modelReleaseId) === 'KILL_SWITCH' && state !== 'KILL_SWITCH') {
      throw new Error(`model release ${modelReleaseId} is killed; publish a new release instead`);
    }
    this.controls.set(modelReleaseId, state);
  }

  suspend(modelReleaseId: string): void {
    if (this.controls.get(modelReleaseId) === 'KILL_SWITCH') {
      return;
    }
    this.controls.set(modelReleaseId, 'SUSPENDED');
  }

  kill(modelReleaseId: string): void {
    this.controls.set(modelReleaseId, 'KILL_SWITCH');
  }

  stateOf(modelReleaseId: string): CipModelControlState {
    return this.controls.get(modelReleaseId) ?? 'SUSPENDED';
  }

  isRegistered(modelReleaseId: string): boolean {
    return this.controls.has(modelReleaseId);
  }

  mayEmit(modelReleaseId: string): boolean {
    return this.stateOf(modelReleaseId) === 'ACTIVE';
  }

  list(): readonly CipModelControlRecord[] {
    return Object.freeze(
      [...this.controls.entries()]
        .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
        .map(([modelReleaseId, state]) => Object.freeze({ modelReleaseId, state })),
    );
  }
}
