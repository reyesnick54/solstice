-- V074 SFF3-011 ATLAS Multi-Domain Conditional Settlement Engine
-- Durable coordination state. Does not post journals or issue Execution Authority.

CREATE TABLE IF NOT EXISTS atlas.settlement_instruction (
  settlement_id TEXT PRIMARY KEY CHECK (settlement_id ~ '^aset_'),
  tenant_id TEXT NOT NULL,
  institution_id TEXT NOT NULL,
  original_action_intent_ref TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  correlation_id TEXT NOT NULL,
  lifecycle_state TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  execution_deadline TIMESTAMPTZ NOT NULL,
  dvp_kind TEXT NOT NULL,
  body_canonical JSONB NOT NULL,
  workflow_generation INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT atlas_settlement_no_universal_atomicity CHECK (
    (body_canonical ->> 'claimsUniversalAtomicity') IS NULL
    OR (body_canonical ->> 'claimsUniversalAtomicity') = 'false'
  )
);

CREATE UNIQUE INDEX atlas_settlement_idempotency
  ON atlas.settlement_instruction (tenant_id, idempotency_key);

CREATE TABLE IF NOT EXISTS atlas.settlement_leg (
  leg_id TEXT PRIMARY KEY CHECK (leg_id ~ '^asleg_'),
  settlement_id TEXT NOT NULL REFERENCES atlas.settlement_instruction (settlement_id),
  leg_kind TEXT NOT NULL,
  lifecycle_state TEXT NOT NULL,
  finality_stage TEXT,
  submission_ref TEXT,
  submission_attempt_count INTEGER NOT NULL DEFAULT 0,
  idempotency_key TEXT NOT NULL,
  body_canonical JSONB NOT NULL,
  UNIQUE (settlement_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS atlas.settlement_outbox (
  event_id TEXT PRIMARY KEY,
  settlement_id TEXT NOT NULL REFERENCES atlas.settlement_instruction (settlement_id),
  envelope_json JSONB NOT NULL,
  delivery_state TEXT NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL,
  idempotency_key TEXT NOT NULL,
  UNIQUE (settlement_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS atlas.settlement_reservation_consumption (
  reservation_id TEXT NOT NULL,
  settlement_id TEXT NOT NULL REFERENCES atlas.settlement_instruction (settlement_id),
  account_ref TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  amount_minor BIGINT NOT NULL,
  consumed_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (reservation_id, settlement_id)
);