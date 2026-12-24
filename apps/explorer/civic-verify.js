// Browser-side CIP verifiers (P9.9 "verify" button). A third independent implementation of the
// inclusion and envelope checks, using only WebCrypto. It is tested against the same shared vectors
// as the TypeScript and Rust verifiers (api/sunrey-civic-verifier-vectors-v1.json).

const INTERNAL_DOMAIN = 'sunrey/civic/evidence_batch_internal/v1';
const ROOT_DOMAIN = 'sunrey/civic/evidence_batch_root/v1';
const ENVELOPE_DOMAIN = 'sunrey/civic/api_envelope/v1';
const ENVELOPE_SCHEMA = 'cip.api_envelope.v1';
const encoder = new TextEncoder();

function encodeString(value) {
  const bytes = encoder.encode(value);
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, bytes.length, false);
  out.set(bytes, 4);
  return out;
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function sha256Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const domainDigest = (domain, payload) => sha256Hex(concat([encodeString(domain), payload]));
const byCodeUnits = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function sortKeys(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(sortKeys);
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = sortKeys(value[key]);
  return out;
}

export function canonicalJson(value) {
  return JSON.stringify(sortKeys(value));
}

export async function verifyInclusion(proof, root, anchoredRoots) {
  const { leafDigest, leafIndex, leafCount, siblings } = proof;
  if (!Number.isInteger(leafIndex) || !Number.isInteger(leafCount) || leafIndex < 0 || leafIndex >= leafCount) {
    return { ok: false, reason: 'leaf index out of range' };
  }
  let hash = leafDigest;
  let index = leafIndex;
  let width = leafCount;
  let cursor = 0;
  while (width > 1) {
    const isCarry = index === width - 1 && width % 2 === 1;
    if (!isCarry) {
      const sibling = siblings[cursor];
      if (typeof sibling !== 'string' || !/^[0-9a-f]{64}$/.test(sibling)) {
        return { ok: false, reason: 'missing or malformed sibling' };
      }
      const pair = index % 2 === 0 ? [hash, sibling] : [sibling, hash];
      hash = await domainDigest(INTERNAL_DOMAIN, concat(pair.map(encodeString)));
      cursor += 1;
    }
    index = Math.floor(index / 2);
    width = Math.ceil(width / 2);
  }
  if (cursor !== siblings.length) return { ok: false, reason: 'unused siblings in proof' };
  if ((await domainDigest(ROOT_DOMAIN, encodeString(hash))) !== root) {
    return { ok: false, reason: 'computed root does not match' };
  }
  if (anchoredRoots && !anchoredRoots.includes(root)) {
    return { ok: false, reason: 'root is not in any EvidenceAnchor transaction' };
  }
  return { ok: true, reason: 'leaf is included in the anchored batch' };
}

function stringList(values) {
  const sorted = [...values].sort(byCodeUnits);
  return [encodeString(String(sorted.length)), ...sorted.map(encodeString)];
}

export async function verifyEnvelope(body) {
  if (!body || typeof body !== 'object' || body.schema !== ENVELOPE_SCHEMA) {
    return { ok: false, reason: 'not a cip.api_envelope.v1 envelope' };
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.asOf ?? '')) {
    return { ok: false, reason: 'asOf is not canonical UTC with .mmmZ precision' };
  }
  const provenance = body.provenance ?? {};
  const refs = [...(provenance.anchorRefs ?? [])].sort((a, b) => byCodeUnits(a.txId, b.txId));
  const dataCommit = await sha256Hex(encoder.encode(canonicalJson(body.data)));
  const wire = concat([
    encodeString(ENVELOPE_SCHEMA),
    encodeString(String(dataCommit.length)),
    encoder.encode(dataCommit),
    encodeString(body.dataState),
    encodeString(body.networkState),
    encodeString(body.asOf),
    encodeString(body.mode),
    encodeString(provenance.graphSnapshotDigest ?? ''),
    encodeString(String(refs.length)),
    ...refs.flatMap((r) => [encodeString(r.txId), encodeString(r.batchRoot ?? '')]),
    ...stringList(provenance.parameterSetVersions ?? []),
    encodeString(provenance.lensVersionDigest ?? ''),
    encodeString(body.legalReviewState),
    ...stringList(body.labels ?? []),
    encodeString(body.page?.nextCursor ?? ''),
  ]);
  return (await domainDigest(ENVELOPE_DOMAIN, wire)) === body.envelopeDigest
    ? { ok: true, reason: 'envelopeDigest matches' }
    : { ok: false, reason: 'envelopeDigest does not match' };
}
