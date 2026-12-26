/**
 * Automated capability activation (ADR-0059). Replaces the P11.7 multi-approval ceremony.
 *
 * Switching a declared capability on needs no human approval and no time lock. The deployment asks
 * for it (SUNREY_LIVE_CAPABILITIES plus the operator marker), and this module verifies, from the
 * deployment environment alone, that the request comes from a release build and that no kill switch
 * covers it. The registry checks (declared, ACTIVATABLE, licence reference for customer money) stay
 * in live-capabilities.ts and run first.
 *
 * Trust root: whoever can deploy a build of the release branch. Pull-request previews, branch deploys
 * and builds with no provenance can never activate anything.
 *
 * There is no injectable store, override or test hook: the environment is the only input, so tests
 * activate a capability by giving it a release-build environment, exactly as production does.
 */

import { createHash } from 'node:crypto';

export const AUTOMATED_ACTIVATION_POLICY_ID = 'sunrey-automated-activation/1' as const;

/** The only branch whose builds may activate a live capability. Not configurable at runtime. */
export const RELEASE_BRANCH = 'main' as const;

/** Explicit provenance variables; Render's own variables are the fallback. */
export const BUILD_COMMIT_ENV = 'SUNREY_BUILD_COMMIT' as const;
export const BUILD_BRANCH_ENV = 'SUNREY_BUILD_BRANCH' as const;
export const RENDER_GIT_COMMIT_ENV = 'RENDER_GIT_COMMIT' as const;
export const RENDER_GIT_BRANCH_ENV = 'RENDER_GIT_BRANCH' as const;
/** Render sets this to "true" on pull-request preview services. */
export const PULL_REQUEST_PREVIEW_ENV = 'IS_PULL_REQUEST' as const;

/** Comma-separated capability ids, or ALL, that must stay off whatever else is configured. */
export const LIVE_KILL_SWITCH_ENV = 'SUNREY_LIVE_KILL_SWITCH' as const;

export type ActivationEnv = Readonly<Record<string, string | undefined>>;

export type BuildProvenance = Readonly<{
  readonly commit: string | null;
  readonly branch: string | null;
  readonly source: 'SUNREY_BUILD' | 'RENDER' | 'NONE';
  readonly pullRequestPreview: boolean;
}>;

export type BuildProvenanceFailure =
  | 'NO_PROVENANCE'
  | 'COMMIT_MALFORMED'
  | 'NOT_RELEASE_BRANCH'
  | 'PULL_REQUEST_PREVIEW';

const FULL_COMMIT = /^[0-9a-f]{40}$/;

function clean(value: string | undefined): string | null {
  const trimmed = (value ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function readBuildProvenance(env: ActivationEnv): BuildProvenance {
  const pullRequestPreview = clean(env[PULL_REQUEST_PREVIEW_ENV])?.toLowerCase() === 'true';
  const explicitCommit = clean(env[BUILD_COMMIT_ENV]);
  const explicitBranch = clean(env[BUILD_BRANCH_ENV]);
  if (explicitCommit !== null || explicitBranch !== null) {
    return Object.freeze({ commit: explicitCommit, branch: explicitBranch, source: 'SUNREY_BUILD', pullRequestPreview });
  }
  const renderCommit = clean(env[RENDER_GIT_COMMIT_ENV]);
  const renderBranch = clean(env[RENDER_GIT_BRANCH_ENV]);
  if (renderCommit !== null || renderBranch !== null) {
    return Object.freeze({ commit: renderCommit, branch: renderBranch, source: 'RENDER', pullRequestPreview });
  }
  return Object.freeze({ commit: null, branch: null, source: 'NONE', pullRequestPreview });
}

/** Why this build may not activate live capabilities, or null when it may. */
export function buildProvenanceFailure(provenance: BuildProvenance): BuildProvenanceFailure | null {
  if (provenance.pullRequestPreview) return 'PULL_REQUEST_PREVIEW';
  if (provenance.source === 'NONE' || provenance.commit === null || provenance.branch === null) return 'NO_PROVENANCE';
  if (!FULL_COMMIT.test(provenance.commit)) return 'COMMIT_MALFORMED';
  if (provenance.branch !== RELEASE_BRANCH) return 'NOT_RELEASE_BRANCH';
  return null;
}

export function killSwitchCovers(capabilityId: string, env: ActivationEnv): boolean {
  const entries = (env[LIVE_KILL_SWITCH_ENV] ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  return entries.some((entry) => entry.toUpperCase() === 'ALL' || entry === capabilityId);
}

export type ActivationVerdictInput = Readonly<{
  readonly capabilityId: string;
  /** Null when the registry allows it; otherwise the registry refusal (UNREGISTERED, LICENSE_REQUIRED). */
  readonly registryRefusal: string | null;
  readonly requested: boolean;
  readonly operator: string | null;
  readonly env: ActivationEnv;
}>;

export type ActivationVerdict = Readonly<{
  readonly policy: typeof AUTOMATED_ACTIVATION_POLICY_ID;
  readonly capabilityId: string;
  readonly active: boolean;
  /** First failing check, in evaluation order; null when active. */
  readonly refusal: string | null;
  readonly operator: string | null;
  readonly buildCommit: string | null;
  readonly buildBranch: string | null;
  readonly provenanceSource: BuildProvenance['source'];
  /** sha256 over the canonical verdict, for sealing in the Evidence Vault by the caller. */
  readonly verdictDigest: string;
}>;

/**
 * Evaluates every check in a fixed order and returns the first refusal. Pure: the same input always
 * gives the same verdict and digest.
 */
export function evaluateActivation(input: ActivationVerdictInput): ActivationVerdict {
  const provenance = readBuildProvenance(input.env);
  let refusal: string | null = null;
  if (input.registryRefusal !== null) refusal = input.registryRefusal;
  else if (!input.requested) refusal = 'NOT_REQUESTED';
  else if (input.operator === null) refusal = 'AUTHORIZATION_MARKER_MISSING';
  else if (killSwitchCovers(input.capabilityId, input.env)) refusal = 'KILL_SWITCH_ENGAGED';
  else {
    const failure = buildProvenanceFailure(provenance);
    if (failure !== null) refusal = `BUILD_PROVENANCE_${failure}`;
  }
  const body = {
    policy: AUTOMATED_ACTIVATION_POLICY_ID,
    capabilityId: input.capabilityId,
    active: refusal === null,
    refusal,
    operator: input.operator,
    buildCommit: provenance.commit,
    buildBranch: provenance.branch,
    provenanceSource: provenance.source,
  };
  const keys = Object.keys(body).sort();
  const canonical = JSON.stringify(body, keys);
  return Object.freeze({ ...body, verdictDigest: createHash('sha256').update(canonical, 'utf8').digest('hex') });
}
