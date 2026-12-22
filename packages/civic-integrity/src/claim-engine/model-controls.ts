import type { CipModelControlState } from './taxonomy.ts';

export type CipModelControlRecord = Readonly<{
  readonly modelReleaseId: string;
  readonly state: CipModelControlState;
}>;

export class CipModelKillSwitch {
  private readonly controls = new Map<string, CipModelControlState>();

  register(modelReleaseId: string, state: CipModelControlState = 'ACTIVE'): void {
    this.controls.set(modelReleaseId, state);
  }

  suspend(modelReleaseId: string): void {
    this.controls.set(modelReleaseId, 'SUSPENDED');
  }

  kill(modelReleaseId: string): void {
    this.controls.set(modelReleaseId, 'KILL_SWITCH');
  }

  stateOf(modelReleaseId: string): CipModelControlState {
    return this.controls.get(modelReleaseId) ?? 'ACTIVE';
  }

  mayEmit(modelReleaseId: string): boolean {
    return this.stateOf(modelReleaseId) === 'ACTIVE';
  }
}