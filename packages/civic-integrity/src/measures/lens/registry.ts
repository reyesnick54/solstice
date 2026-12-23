import type { UtcInstant } from '@solstice/domain';

import { compareCodeUnits } from '../fixed-public.ts';
import type { CipBoardDecisionV1 } from '../board/types.ts';
import { CIP_BOARD_MIN_APPROVERS } from '../board/registry.ts';
import { currentMethodDigest, loadPinnedMethodDigest } from './method-digest.ts';
import type { AnchoredLensVersionRow } from './anchor.ts';
import { lensSpecDigest, type LensSpecV1 } from './spec.ts';
import { publishableLensesFor, type PublishableLensesResult } from './plurality.ts';

export type LensVersionStatus = 'APPROVED' | 'RETIRED';

export type LensVersion = Readonly<{
  readonly spec: LensSpecV1;
  readonly specDigest: string;
  readonly methodDigest: string;
  readonly approvedBy: string;
  readonly approvedAtUtc: string;
  readonly status: LensVersionStatus;
}>;

export type LensRegistryRefusal =
  | Readonly<{ readonly code: 'INSUFFICIENT_QUORUM'; readonly message: string }>
  | Readonly<{ readonly code: 'METHOD_DIGEST_MISMATCH'; readonly message: string }>
  | Readonly<{ readonly code: 'TEST_ONLY_PARAMETERS'; readonly message: string }>
  | Readonly<{ readonly code: 'SPEC_DIGEST_MISMATCH'; readonly message: string }>
  | Readonly<{ readonly code: 'LENS_RETIRED'; readonly message: string }>
  | Readonly<{ readonly code: 'UNKNOWN_LENS'; readonly message: string }>
  | Readonly<{ readonly code: 'SPEC_NOT_STAGED'; readonly message: string }>
  | Readonly<{ readonly code: 'APPROVAL_PAYLOAD_MISMATCH'; readonly message: string }>;

export class LensRegistry {
  private readonly versions = new Map<string, LensVersion>();
  private readonly staged = new Map<string, LensSpecV1>();
  private pinnedMethodDigest: string | null = null;

  private slot(lensId: string, version: string): string {
    return `${lensId}\0${version}`;
  }

  expectPinnedMethodDigest(): string {
    if (this.pinnedMethodDigest === null) {
      this.pinnedMethodDigest = loadPinnedMethodDigest();
    }
    return this.pinnedMethodDigest;
  }

  stageSpec(spec: LensSpecV1): LensRegistryRefusal | null {
    if (spec.parameters.marking === 'TEST_ONLY') {
      return Object.freeze({
        code: 'TEST_ONLY_PARAMETERS',
        message: 'TEST_ONLY lens parameters cannot be approved or anchored',
      });
    }
    if (spec.domainIds.length === 0) {
      throw new TypeError('domainIds required');
    }
    this.staged.set(this.slot(spec.lensId, spec.version), spec);
    return null;
  }

  approveFromBoardDecision(decision: CipBoardDecisionV1): LensRegistryRefusal | null {
    if (decision.kind !== 'APPROVE_LENS_VERSION' || decision.payload.kind !== 'APPROVE_LENS_VERSION') {
      return Object.freeze({
        code: 'APPROVAL_PAYLOAD_MISMATCH',
        message: 'decision is not APPROVE_LENS_VERSION',
      });
    }
    if (decision.approvers.length < CIP_BOARD_MIN_APPROVERS) {
      return Object.freeze({
        code: 'INSUFFICIENT_QUORUM',
        message: `board decisions require at least ${CIP_BOARD_MIN_APPROVERS} approvers`,
      });
    }
    const payload = decision.payload;
    const spec = this.staged.get(this.slot(payload.lensId, payload.lensVersion));
    if (!spec) {
      return Object.freeze({
        code: 'SPEC_NOT_STAGED',
        message: 'lens spec must be staged before board approval',
      });
    }
    const digest = lensSpecDigest(spec);
    if (digest !== payload.parameterDigest) {
      return Object.freeze({
        code: 'SPEC_DIGEST_MISMATCH',
        message: 'parameterDigest does not match canonical lens spec digest',
      });
    }
    const pinned = this.expectPinnedMethodDigest();
    const live = currentMethodDigest();
    const methodDigest = live;
    if (methodDigest !== pinned) {
      return Object.freeze({
        code: 'METHOD_DIGEST_MISMATCH',
        message: 'lens methodDigest does not match pinned estimator sources',
      });
    }
    const lv: LensVersion = Object.freeze({
      spec,
      specDigest: digest,
      methodDigest,
      approvedBy: decision.decisionId,
      approvedAtUtc: decision.effectiveAt,
      status: 'APPROVED',
    });
    this.versions.set(this.slot(payload.lensId, payload.lensVersion), lv);
    this.staged.delete(this.slot(payload.lensId, payload.lensVersion));
    return null;
  }

  retireFromBoardDecision(decision: CipBoardDecisionV1): LensRegistryRefusal | null {
    if (decision.kind !== 'RETIRE_LENS_VERSION' || decision.payload.kind !== 'RETIRE_LENS_VERSION') {
      return Object.freeze({
        code: 'APPROVAL_PAYLOAD_MISMATCH',
        message: 'decision is not RETIRE_LENS_VERSION',
      });
    }
    if (decision.approvers.length < CIP_BOARD_MIN_APPROVERS) {
      return Object.freeze({
        code: 'INSUFFICIENT_QUORUM',
        message: `board decisions require at least ${CIP_BOARD_MIN_APPROVERS} approvers`,
      });
    }
    const slot = this.slot(decision.payload.lensId, decision.payload.lensVersion);
    const current = this.versions.get(slot);
    if (!current) {
      return Object.freeze({
        code: 'UNKNOWN_LENS',
        message: 'lens version not registered',
      });
    }
    this.versions.set(
      slot,
      Object.freeze({
        ...current,
        status: 'RETIRED',
      }),
    );
    return null;
  }

  listVersions(): readonly LensVersion[] {
    return Object.freeze(
      [...this.versions.values()].sort((a, b) => compareCodeUnits(a.spec.lensId, b.spec.lensId)),
    );
  }

  resolveRunnableVersion(lensId: string, version: string): LensVersion | null {
    const row = this.versions.get(this.slot(lensId, version));
    if (!row || row.status === 'RETIRED') {
      return null;
    }
    const pinned = this.expectPinnedMethodDigest();
    if (row.methodDigest !== pinned || row.methodDigest !== currentMethodDigest()) {
      return null;
    }
    return row;
  }

  getVersion(lensId: string, version: string): LensVersion | undefined {
    return this.versions.get(this.slot(lensId, version));
  }

  runLens(input: {
    readonly lensId: string;
    readonly version: string;
  }): LensVersion | LensRegistryRefusal {
    const stored = this.versions.get(this.slot(input.lensId, input.version));
    if (stored?.status === 'RETIRED') {
      return Object.freeze({
        code: 'LENS_RETIRED',
        message: 'retired lens versions cannot start new runs',
      });
    }
    const row = this.resolveRunnableVersion(input.lensId, input.version);
    if (!row) {
      return Object.freeze({
        code: 'METHOD_DIGEST_MISMATCH',
        message: 'method digest mismatch — pin a new lens version',
      });
    }
    return row;
  }

  publishableLensesFor(domainId: string, asOf: UtcInstant): PublishableLensesResult {
    return publishableLensesFor({
      lenses: this.listVersions(),
      domainId,
      asOf,
    });
  }

  rowsForAnchor(): readonly AnchoredLensVersionRow[] {
    return Object.freeze(
      this.listVersions()
        .filter((lv) => lv.spec.parameters.marking !== 'TEST_ONLY')
        .map((lv) =>
          Object.freeze({
            lensId: lv.spec.lensId,
            version: lv.spec.version,
            specDigest: lv.specDigest,
            methodDigest: lv.methodDigest,
            approvedBy: lv.approvedBy,
            status: lv.status,
          }),
        ),
    );
  }
}