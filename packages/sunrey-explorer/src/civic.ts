/**
 * P9.9 civic explorer section. Read-only pages over the Integrity API surface:
 *
 *   /v1/civic/capabilities            what this build shows (production builds hide board/lens pages)
 *   /v1/civic/subjects                institution directory, alphabetical, no measure fields (I4)
 *   /v1/civic/claims/:id              claim dossier
 *   /v1/civic/claims/:id/gate         gate decision
 *   /v1/civic/claims/:id/rebuttals    right-of-reply record (I7)
 *   /v1/civic/evidence-batches/:root  batch leaves and, with ?leaf=, an inclusion proof
 *   /v1/civic/anchors                 batch roots seen in EvidenceAnchor transactions
 *   /v1/civic/epochs                  verification epoch events
 *   /v1/civic/lenses, /board-decisions   lens specs and board decisions (non-production only)
 *
 * Measure results (subject-domain figures, coverage, traces) are never routed here: the explorer has
 * no measure pages in any build. Envelopes are passed through unchanged so the browser can verify them.
 */

const compareCodeUnits = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
import {
  buildSimulationCivicEventLog,
  handleIntegrityClaimById,
  handleIntegrityEvidenceBatch,
  handleIntegrityGateDecision,
  handleIntegrityMeasureBoardDecisions,
  handleIntegrityMeasureLenses,
  handleIntegrityRebuttals,
  handleIntegritySubjects,
  loadIntegrityFixtureCatalog,
  type IntegrityHandlerRequest,
} from '@solstice/civic-integrity/integrity-read';

export type CivicExplorerResponse = Readonly<{ readonly status: number; readonly body: unknown }>;

/** Port to the Integrity API. Production wiring calls the platform API; tests use the fixture reader. */
export type CivicExplorerReader = Readonly<{
  readonly subjects: () => Promise<unknown>;
  readonly claim: (id: string) => Promise<unknown>;
  readonly gateDecision: (claimId: string) => Promise<unknown>;
  readonly rebuttals: (claimId: string) => Promise<unknown>;
  readonly evidenceBatch: (root: string, leaf: string | undefined) => Promise<unknown>;
  readonly anchoredRoots: () => Promise<readonly string[]>;
  readonly epochEvents: () => Promise<readonly unknown[]>;
  readonly lenses: () => Promise<unknown>;
  readonly boardDecisions: () => Promise<unknown>;
  readonly defaultClaimId: () => Promise<string>;
}>;

export type CivicExplorerOptions = Readonly<{
  /** True for production builds: board/lens pages are not served. */
  readonly production: boolean;
}>;

/** Keys that would make a directory or page a ranking surface (CIP I4). */
const MEASURE_KEY = /score|rank|percentile|c2g|gap|measure|grade|rating/i;

export function findMeasureKeys(value: unknown, path = '$'): readonly string[] {
  if (value === null || typeof value !== 'object') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => findMeasureKeys(item, `${path}[${i}]`));
  }
  return Object.entries(value).flatMap(([key, nested]) => [
    ...(MEASURE_KEY.test(key) ? [`${path}.${key}`] : []),
    ...findMeasureKeys(nested, `${path}.${key}`),
  ]);
}

function errorStatus(body: unknown): number {
  const code = (body as { error?: { code?: string } })?.error?.code;
  if (!code) return 200;
  return code === 'NOT_FOUND' ? 404 : code === 'INVALID_REQUEST' ? 400 : 409;
}

const notFound = (): CivicExplorerResponse =>
  Object.freeze({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'not a civic explorer page', retryable: false } } });

function decode(segment: string): string | undefined {
  try {
    const value = decodeURIComponent(segment);
    return value.length > 0 && value.length <= 256 ? value : undefined;
  } catch {
    return undefined;
  }
}

export async function handleCivicExplorerRequest(
  req: Readonly<{ method: string; path: string; query: Readonly<Record<string, string>> }>,
  reader: CivicExplorerReader,
  options: CivicExplorerOptions,
): Promise<CivicExplorerResponse> {
  if (req.method !== 'GET') {
    return Object.freeze({ status: 405, body: { error: { code: 'INVALID_REQUEST', message: 'read-only', retryable: false } } });
  }
  const parts = req.path.split('/').filter(Boolean); // ['v1','civic',...]
  if (parts[0] !== 'v1' || parts[1] !== 'civic') {
    return notFound();
  }
  const rest = parts.slice(2);
  const [page, a, b] = rest;
  /** Exact segment counts per page, so nothing deeper (e.g. /subjects/x/measures) falls through. */
  const allowed: Readonly<Record<string, readonly number[]>> = {
    capabilities: [1], subjects: [1], claims: [2, 3], 'evidence-batches': [2], anchors: [1], epochs: [1], lenses: [1], 'board-decisions': [1],
  };
  if (page === undefined || !(allowed[page] ?? []).includes(rest.length)) {
    return notFound();
  }
  const pass = (body: unknown): CivicExplorerResponse => Object.freeze({ status: errorStatus(body), body });

  switch (page) {
    case 'capabilities':
      return pass({
        production: options.production,
        pages: ['subjects', 'claim', 'inclusion', 'epochs', ...(options.production ? [] : ['board'])],
        measurePages: false,
        defaultClaimId: await reader.defaultClaimId(),
        notice: 'Alphabetical directory. Not a ranking. Measures are not published.',
      });
    case 'subjects': {
      const body = await reader.subjects();
      const leaks = findMeasureKeys((body as { data?: unknown }).data);
      if (leaks.length > 0) {
        return Object.freeze({ status: 500, body: { error: { code: 'CONFLICT', message: `I4: directory carries measure fields ${leaks.join(', ')}`, retryable: false } } });
      }
      return pass(body);
    }
    case 'claims': {
      const id = a === undefined ? undefined : decode(a);
      if (!id) return notFound();
      if (b === undefined) return pass(await reader.claim(id));
      if (b === 'gate') return pass(await reader.gateDecision(id));
      if (b === 'rebuttals') return pass(await reader.rebuttals(id));
      return notFound();
    }
    case 'evidence-batches': {
      const root = a === undefined ? undefined : decode(a);
      if (!root || !/^[0-9a-f]{64}$/.test(root)) return notFound();
      const leaf = req.query.leaf;
      if (leaf !== undefined && !/^[0-9a-f]{64}$/.test(leaf)) {
        return Object.freeze({ status: 400, body: { error: { code: 'INVALID_REQUEST', message: 'leaf must be a 64-hex digest', retryable: false } } });
      }
      return pass(await reader.evidenceBatch(root, leaf));
    }
    case 'anchors':
      return pass({ anchoredRoots: [...(await reader.anchoredRoots())].sort(compareCodeUnits) });
    case 'epochs':
      return pass({ events: await reader.epochEvents() });
    case 'lenses':
      return options.production ? notFound() : pass(await reader.lenses());
    case 'board-decisions':
      return options.production ? notFound() : pass(await reader.boardDecisions());
    default:
      return notFound();
  }
}

/** Simulation reader over the civic-integrity fixture catalog (no network). */
export function createFixtureCivicReader(): CivicExplorerReader {
  const base = (params: Record<string, string> = {}, query: Record<string, string> = {}): IntegrityHandlerRequest => ({
    requestId: 'explorer',
    platformEnvironment: 'SIMULATION',
    networkState: 'simulation',
    params,
    query,
  });
  return Object.freeze({
    subjects: () => handleIntegritySubjects(base()),
    claim: (id) => handleIntegrityClaimById(base({ id })),
    gateDecision: (claimId) => handleIntegrityGateDecision(base({ claimId })),
    rebuttals: (claimId) => handleIntegrityRebuttals(base({}, { claimId })),
    evidenceBatch: (root, leaf) => handleIntegrityEvidenceBatch(base({ root }, leaf ? { leaf } : {})),
    anchoredRoots: async () => (await loadIntegrityFixtureCatalog()).claimPipeline.evidence.anchoredBatches.map((batch) => batch.batchRoot),
    epochEvents: async () =>
      (await buildSimulationCivicEventLog()).replay({
        channels: ['verificationEpochOpened', 'verificationEpochClosed', 'verificationEpochRootAnchored'],
      }),
    lenses: () => handleIntegrityMeasureLenses(base()),
    boardDecisions: () => handleIntegrityMeasureBoardDecisions(base()),
    defaultClaimId: async () => (await loadIntegrityFixtureCatalog()).wireGateClaimId,
  });
}
