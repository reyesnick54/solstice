import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant, type UtcInstant } from '@solstice/domain';
import { Money } from '@solstice/money';

import { createImmutableApplicationObject } from '../src/application/application-object.ts';
import {
  createInMemoryReyBeamDedupStore,
  dedupIdentityFromApplication,
  evaluateObjectDelivery,
  tombstoneObjectKey,
  withIdempotentObjectDelivery,
  type ReyBeamDedupIdentity,
  type ReyBeamDedupStore,
} from '../src/durable/dedup.ts';
import {
  asReyBeamEnvelopeDigest,
  asReyBeamObjectId,
  asReyBeamObjectKey,
} from '../src/ids.ts';
import { planDoubleSpendRecovery } from '../src/ops/reconciliation-double-spend.ts';
import {
  reybeamLedgerConservationHolds,
  type ReyBeamLedgerFixtureJournal,
} from '../src/ops/ledger-fixture-invariants.ts';
import type { ReceiptIssuerKind } from '../src/receipt/scope.ts';
import {
  emptyScopedReceiptAggregate,
  ingestScopedReceipt,
  type ScopedReceipt,
  type ScopedReceiptAggregate,
} from '../src/receipt/scoped-receipt.ts';
import { validateWave2SettlementAttempt } from '../src/settlement/wave2-path.ts';
import { createSeededRng } from '../src/testing/fault-sim.ts';
import {
  doubleSpendBlocked,
  ledgerConservationHolds,
} from '../src/wave5/monetary-safety.ts';
import {
  reconcileScopedReceiptBacklog,
  settlementOutcomesEqual,
} from '../src/transport/reconcile-receipts.ts';

const NOW = asUtcInstant('2026-12-18T08:00:00.000Z');
const DEADLINE = asUtcInstant('2026-12-31T23:59:59.000Z');

const DIGEST_HEX = /^[0-9a-f]{64}$/;

function digestForSeed(seed: number, index: number): string {
  const raw = `${seed.toString(16).padStart(8, '0')}${index.toString(16).padStart(8, '0')}`;
  return raw.padEnd(64, 'a').slice(0, 64);
}

function transferObject(seed: number, chainIndex: number) {
  const digest = digestForSeed(seed, chainIndex);
  assert.match(digest, DIGEST_HEX);
  return createImmutableApplicationObject({
    object_id: asReyBeamObjectId(`obj-fuzz-${seed}-${chainIndex}`),
    object_key: asReyBeamObjectKey(`payment:fuzz-${seed}|link:${chainIndex}`),
    envelope_digest: asReyBeamEnvelopeDigest(digest),
    economic_terms: Object.freeze({
      transfer: Money.fromMinorUnits(BigInt(100 + ((seed + chainIndex) % 50)), 'USD'),
      memo: `fuzz-${seed}-${chainIndex}`,
    }),
    recipient_authority: Object.freeze({
      recipient_ref: `recipient-${chainIndex}`,
      authority_digest: `auth-${seed}-${chainIndex}`,
    }),
    lifetime_deadline: DEADLINE,
  });
}

function classifyReceiptIssuer(receipt: ScopedReceipt): ReceiptIssuerKind {
  if (receipt.authorized_scope === 'SETTLED' || receipt.authorized_scope === 'PAYMENT_ACCEPTED') {
    return 'FINANCIAL';
  }
  if (receipt.authorized_scope === 'READ_OR_HUMAN_ACK' || receipt.authorized_scope === 'RECIPIENT_STORED') {
    return 'RECIPIENT';
  }
  return 'TRANSPORT';
}

function buildReceiptChain(objectKey: string, digest: string, financialSeq: string): ScopedReceipt[] {
  const scopes: ScopedReceipt['authorized_scope'][] = [
    'LOCAL_QUEUED',
    'RELAY_STORED',
    'PAYMENT_ACCEPTED',
    'SETTLED',
    'READ_OR_HUMAN_ACK',
  ];
  return scopes.map((scope, index) =>
    Object.freeze({
      receipt_id: `rcpt-${objectKey}-${scope}`,
      object_key: objectKey,
      envelope_digest: digest,
      issuer_identity:
        scope === 'PAYMENT_ACCEPTED' || scope === 'SETTLED' ? 'issuer:financial' : `issuer:transport-${index}`,
      authorized_scope: scope,
      issuer_sequence: scope === 'SETTLED' || scope === 'PAYMENT_ACCEPTED' ? financialSeq : String(index + 1),
      observation_time: NOW,
      time_quality: 'NTP_SYNCED' as const,
      retention_terms: { policy_id: 'reybeam/wave2-fuzz', min_retention_until: null },
      result_or_evidence_reference: { kind: 'none' as const },
      authentication: {
        scheme: 'sim-ed25519',
        public_key_id: 'key:fuzz',
        signature: `sig:${scope}`,
      },
    }),
  );
}

type FuzzLedgerState = {
  fixtureJournals: ReyBeamLedgerFixtureJournal[];
  readonly settledObjectKeys: Set<string>;
  readonly attributedDoubleSpends: Set<string>;
  readonly journalIdempotencyKeys: Set<string>;
};

function emptyLedgerState(): FuzzLedgerState {
  return {
    fixtureJournals: [],
    settledObjectKeys: new Set(),
    attributedDoubleSpends: new Set(),
    journalIdempotencyKeys: new Set(),
  };
}

function recordBalancedJournal(
  ledger: FuzzLedgerState,
  journalId: string,
  idempotencyKey: string,
  minorUnits: bigint,
): boolean {
  if (ledger.journalIdempotencyKeys.has(idempotencyKey)) {
    return false;
  }
  ledger.journalIdempotencyKeys.add(idempotencyKey);
  ledger.fixtureJournals = [
    ...ledger.fixtureJournals,
    Object.freeze({
      journalId,
      idempotencyKey,
      postings: Object.freeze([
        Object.freeze({ direction: 'DEBIT' as const, minorUnits }),
        Object.freeze({ direction: 'CREDIT' as const, minorUnits }),
      ]),
    }),
  ];
  return true;
}

function simulateDeliver(
  store: ReyBeamDedupStore,
  identity: ReyBeamDedupIdentity,
  at: UtcInstant,
): 'processed' | 'duplicate' | 'ignored_tombstone' | 'digest_conflict' {
  try {
    const outcome = withIdempotentObjectDelivery(store, identity, at, () => undefined);
    if (outcome.disposition === 'processed') {
      return 'processed';
    }
    if (outcome.disposition === 'duplicate') {
      return 'duplicate';
    }
    return 'ignored_tombstone';
  } catch {
    return 'digest_conflict';
  }
}

function simulateSettle(
  store: ReyBeamDedupStore,
  ledger: FuzzLedgerState,
  identity: ReyBeamDedupIdentity,
  minorUnits: bigint,
  idempotencyKey: string,
  at: UtcInstant,
): 'posted' | 'blocked_double_spend' | 'blocked_not_delivered' | 'blocked_digest_conflict' {
  const admission = evaluateObjectDelivery(store, identity);
  if (admission.outcome === 'tombstoned' && admission.reason === 'spent') {
    ledger.attributedDoubleSpends.add(String(identity.object_key));
    const plan = planDoubleSpendRecovery(store, {
      object_key: identity.object_key,
      envelope_digest: String(identity.envelope_digest),
      suspected_at: at,
      idempotency_key: idempotencyKey,
    });
    assert.ok(plan.actions.includes('FREEZE_OBJECT_KEY'));
    assert.equal(plan.auto_journal, false);
    return 'blocked_double_spend';
  }
  if (admission.outcome === 'digest_conflict') {
    ledger.attributedDoubleSpends.add(String(identity.object_key));
    return 'blocked_digest_conflict';
  }
  if (admission.outcome === 'admit') {
    return 'blocked_not_delivered';
  }

  const key = String(identity.object_key);
  if (ledger.settledObjectKeys.has(key)) {
    assert.equal(
      doubleSpendBlocked({ store, identity, now: at }),
      true,
      `replay settle must be blocked for ${key}`,
    );
    ledger.attributedDoubleSpends.add(key);
    return 'blocked_double_spend';
  }

  tombstoneObjectKey(store, {
    object_key: identity.object_key,
    envelope_digest: identity.envelope_digest,
    reason: 'spent',
    tombstoned_at: at,
  });

  const posted = recordBalancedJournal(ledger, `journal-${key}`, idempotencyKey, minorUnits);
  assert.equal(posted, true);
  ledger.settledObjectKeys.add(key);

  const attempt = Object.freeze({
    path_id: 'reybeam/wave2/kernel-ledger',
    intent_materialized: true,
    kernel_submitted: true,
    kernel_decision: 'ALLOW' as const,
    execution_authority_verified: true,
    journal_posted: true,
    evidence_sealed: true,
  });
  assert.equal(validateWave2SettlementAttempt(attempt), null);

  assert.equal(
    doubleSpendBlocked({ store, identity, now: at }),
    true,
    `post-settle replay must be tombstoned for ${key}`,
  );

  return 'posted';
}

function shuffle<T>(rng: () => number, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = rng() % (i + 1);
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

function randomIngestOrder(rng: () => number, length: number): number[] {
  const order = shuffle(
    rng,
    Array.from({ length }, (_, index) => index),
  );
  const dropMask = rng();
  return order.filter((_, position) => ((dropMask >> (position % 16)) & 1) === 0);
}

function adversarialIngestOrder(
  rng: () => number,
  length: number,
  mode: 'permute' | 'partial' | 'duplicate' | 'rolled_back',
): number[] {
  const base = Array.from({ length }, (_, index) => index);
  if (mode === 'permute') {
    return shuffle(rng, base);
  }
  if (mode === 'partial') {
    return randomIngestOrder(rng, length);
  }
  if (mode === 'duplicate') {
    const order = shuffle(rng, base);
    if (order.length > 0) {
      const dupIndex = rng() % order.length;
      order.splice(dupIndex, 0, order[dupIndex]!);
    }
    return order;
  }
  const order = shuffle(rng, base);
  if (order.length >= 2) {
    const high = order[order.length - 1]!;
    const low = order[0]!;
    return [high, low, ...order.slice(1, -1)];
  }
  return order;
}

function receiptSubsetKey(order: readonly number[]): string {
  const unique = [...new Set(order)].sort((left, right) => left - right);
  return unique.join(',');
}

type FuzzOp =
  | { readonly kind: 'DELIVER' }
  | { readonly kind: 'DELIVER_CONFLICT' }
  | { readonly kind: 'SETTLE' }
  | { readonly kind: 'SETTLE_REPLAY' }
  | { readonly kind: 'RECONCILE'; readonly mode: 'permute' | 'partial' | 'duplicate' | 'rolled_back' };

function buildOps(rng: () => number, chainLength: number): FuzzOp[] {
  const ops: FuzzOp[] = [];
  for (let link = 0; link < chainLength; link += 1) {
    const opCount = 3 + (rng() % 5);
    for (let step = 0; step < opCount; step += 1) {
      const roll = rng() % 10;
      if (roll < 3) {
        ops.push({ kind: 'DELIVER' });
      } else if (roll < 4) {
        ops.push({ kind: 'DELIVER_CONFLICT' });
      } else if (roll < 7) {
        ops.push({ kind: 'SETTLE' });
      } else if (roll < 9) {
        ops.push({ kind: 'SETTLE_REPLAY' });
      } else {
        const modes = ['permute', 'partial', 'duplicate', 'rolled_back'] as const;
        ops.push({ kind: 'RECONCILE', mode: modes[rng() % modes.length]! });
      }
    }
    if (link > 0 && (rng() & 1) === 0) {
      ops.push({ kind: 'RECONCILE', mode: 'permute' });
    }
  }
  return shuffle(rng, ops);
}

function runWave2FuzzScenario(seed: number, chainLength = 4): void {
  const rng = createSeededRng(seed);
  const store = createInMemoryReyBeamDedupStore();
  const ledger = emptyLedgerState();
  const chain = Array.from({ length: chainLength }, (_, index) => transferObject(seed, index));

  let linkCursor = 0;
  const resolveObject = () => {
    const object = chain[linkCursor % chain.length]!;
    linkCursor += 1;
    return object;
  };

  const reconcileCanon = new Map<string, ScopedReceiptAggregate>();

  for (const op of buildOps(rng, chainLength)) {
    const object = resolveObject();
    const identity = dedupIdentityFromApplication(object);
    const minor = object.economic_terms.transfer.minorUnits;
    const idempotencyKey = `idempotency-${String(object.object_key)}`;

    if (op.kind === 'DELIVER') {
      simulateDeliver(store, identity, NOW);
      continue;
    }

    if (op.kind === 'DELIVER_CONFLICT') {
      const sibling = createImmutableApplicationObject({
        object_id: asReyBeamObjectId(`${String(object.object_id)}-alt`),
        object_key: object.object_key,
        envelope_digest: asReyBeamEnvelopeDigest(digestForSeed(seed, 999 + linkCursor)),
        economic_terms: object.economic_terms,
        recipient_authority: object.recipient_authority,
        lifetime_deadline: object.lifetime_deadline,
      });
      const conflictIdentity = dedupIdentityFromApplication(sibling);
      const outcome = simulateDeliver(store, conflictIdentity, NOW);
      if (outcome === 'digest_conflict') {
        ledger.attributedDoubleSpends.add(String(object.object_key));
      }
      continue;
    }

    if (op.kind === 'SETTLE' || op.kind === 'SETTLE_REPLAY') {
      simulateSettle(store, ledger, identity, minor, idempotencyKey, NOW);
      continue;
    }

    const receipts = buildReceiptChain(String(object.object_key), String(object.envelope_digest), '2');
    const order = adversarialIngestOrder(rng, receipts.length, op.mode);

    if (op.mode === 'rolled_back') {
      const rolled = [...receipts];
      const stale = { ...rolled[2]!, issuer_sequence: '1' };
      rolled[2] = stale;
      let aggregate = emptyScopedReceiptAggregate(String(object.object_key));
      let sawStale = false;
      for (const index of order) {
        const receipt = rolled[index];
        if (receipt === undefined) {
          continue;
        }
        const ingested = ingestScopedReceipt(aggregate, receipt, classifyReceiptIssuer(receipt));
        if (!ingested.ok && ingested.error.code === 'STALE_ISSUER_SEQUENCE') {
          sawStale = true;
          break;
        }
        if (ingested.ok) {
          aggregate = ingested.value;
        }
      }
      if (sawStale) {
        continue;
      }
    }

    const reconciled = reconcileScopedReceiptBacklog(
      String(object.object_key),
      receipts,
      classifyReceiptIssuer,
      order,
    );

    if (op.mode === 'duplicate') {
      if (!reconciled.ok) {
        assert.equal(reconciled.error.code, 'DUPLICATE_RECEIPT_ID');
      }
      continue;
    }

    if (!reconciled.ok) {
      continue;
    }

    const canonKey = `${String(object.object_key)}|${receiptSubsetKey(order)}`;
    const prior = reconcileCanon.get(canonKey);
    if (prior === undefined) {
      reconcileCanon.set(canonKey, reconciled.value);
    } else {
      assert.equal(
        settlementOutcomesEqual(reconciled.value, prior),
        true,
        `order-independent financial outcome seed=${seed} subset=${canonKey}`,
      );
    }

    const permutedOrder = shuffle(rng, order);
    if (receiptSubsetKey(permutedOrder) !== receiptSubsetKey(order)) {
      continue;
    }
    const permuted = reconcileScopedReceiptBacklog(
      String(object.object_key),
      receipts,
      classifyReceiptIssuer,
      permutedOrder,
    );
    if (permuted.ok) {
      assert.equal(settlementOutcomesEqual(permuted.value, reconciled.value), true);
    }
  }

  let totalDebited = 0n;
  let totalCredited = 0n;
  for (const journal of ledger.fixtureJournals) {
    for (const posting of journal.postings) {
      if (posting.direction === 'DEBIT') {
        totalDebited += posting.minorUnits;
      } else {
        totalCredited += posting.minorUnits;
      }
    }
  }

  assert.equal(ledgerConservationHolds({ total_debited_minor: totalDebited, total_credited_minor: totalCredited }), true);
  if (ledger.fixtureJournals.length > 0) {
    assert.equal(reybeamLedgerConservationHolds(ledger.fixtureJournals), true);
  }
  assert.equal(ledger.settledObjectKeys.size, ledger.fixtureJournals.length);

  for (const object of chain) {
    const identity = dedupIdentityFromApplication(object);
    if (ledger.settledObjectKeys.has(String(object.object_key))) {
      assert.equal(doubleSpendBlocked({ store, identity, now: NOW }), true);
    }
  }
}

const CI_WAVE2_FUZZ_SEEDS = [
  1, 7, 13, 42, 99, 256, 512, 1024, 2048, 4096, 8191, 16381, 32749, 65521, 131071, 262139,
] as const;

describe('ReyBeam Wave 2 double-spend and reconciliation fuzz', () => {
  it('golden path: deliver, settle, and reconcile with permuted reconnect order', () => {
    runWave2FuzzScenario(0xface, 2);
  });

  for (const seed of CI_WAVE2_FUZZ_SEEDS) {
    it(`preserves conservation and double-spend attribution (seed=${seed})`, () => {
      const chainLength = 2 + (seed % 4);
      runWave2FuzzScenario(seed, chainLength);
    });
  }

  it('regression: at most one journal per object_key even under deliver/settle replay storm', () => {
    const store = createInMemoryReyBeamDedupStore();
    const ledger = emptyLedgerState();
    const object = transferObject(4242, 0);
    const identity = dedupIdentityFromApplication(object);
    const minor = object.economic_terms.transfer.minorUnits;
    const key = `idempotency-${String(object.object_key)}`;

    assert.equal(simulateDeliver(store, identity, NOW), 'processed');
    for (let attempt = 0; attempt < 32; attempt += 1) {
      simulateDeliver(store, identity, NOW);
      const outcome = simulateSettle(store, ledger, identity, minor, key, NOW);
      if (attempt === 0) {
        assert.equal(outcome, 'posted');
      } else {
        assert.equal(outcome, 'blocked_double_spend');
      }
    }
    assert.equal(ledger.fixtureJournals.length, 1);
    assert.equal(doubleSpendBlocked({ store, identity, now: NOW }), true);
  });
});