-- V076 ReyBeam Wave 1 durable offline state (inbox/outbox/dedup/receipts/quarantine).
-- Application messaging and transfer-observation persistence only.
-- NOT a ledger, NOT a mint, and NOT Execution Authority storage.

CREATE SCHEMA IF NOT EXISTS reybeam;

COMMENT ON SCHEMA reybeam IS 'ReyBeam offline durable state. Not a journal, mint, or canonical ledger.';

CREATE TABLE reybeam.inbox (
  local_node_id TEXT NOT NULL,
  ingress_id TEXT NOT NULL,
  origin_identity TEXT NOT NULL,
  object_id TEXT NOT NULL,
  envelope_digest TEXT NOT NULL CHECK (envelope_digest ~ '^[0-9a-f]{64}$'),
  envelope_canonical TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  status TEXT NOT NULL CHECK (status IN ('ACCEPTED', 'PROCESSING', 'COMPLETED', 'QUARANTINED')),
  first_seen_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  last_error_code TEXT,
  last_error_safe TEXT,
  PRIMARY KEY (local_node_id, ingress_id)
);

CREATE TABLE reybeam.outbox (
  local_node_id TEXT NOT NULL,
  egress_id TEXT NOT NULL,
  beam_id_hex TEXT NOT NULL,
  frame_canonical TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  delivery_state TEXT NOT NULL CHECK (delivery_state IN ('PENDING', 'CLAIMED', 'DELIVERED', 'DEAD_LETTER')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  next_attempt_at TIMESTAMPTZ NOT NULL,
  last_attempt_at TIMESTAMPTZ,
  locked_by TEXT,
  locked_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (local_node_id, egress_id),
  UNIQUE (local_node_id, beam_id_hex)
);

CREATE TABLE reybeam.dedup_index (
  local_node_id TEXT NOT NULL,
  origin_identity TEXT NOT NULL,
  object_id TEXT NOT NULL,
  envelope_digest TEXT NOT NULL CHECK (envelope_digest ~ '^[0-9a-f]{64}$'),
  first_accepted_ingress_id TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (local_node_id, origin_identity, object_id)
);

CREATE TABLE reybeam.pending_receipt (
  local_node_id TEXT NOT NULL,
  receipt_id TEXT NOT NULL,
  object_key TEXT NOT NULL,
  envelope_digest TEXT NOT NULL CHECK (envelope_digest ~ '^[0-9a-f]{64}$'),
  receipt_canonical TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  issuer_identity TEXT NOT NULL,
  authorized_scope TEXT NOT NULL,
  observation_time TIMESTAMPTZ NOT NULL,
  pending_since TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (local_node_id, receipt_id)
);

CREATE TABLE reybeam.quarantine (
  local_node_id TEXT NOT NULL,
  quarantine_id TEXT NOT NULL,
  reason_code TEXT NOT NULL CHECK (
    reason_code IN ('ENVELOPE_DIGEST_CONFLICT', 'INTEGRITY_FAILURE', 'SCHEMA_INVALID', 'DUPLICATE_INGRESS')
  ),
  reason_safe TEXT NOT NULL,
  origin_identity TEXT,
  object_id TEXT,
  envelope_digest TEXT,
  ingress_id TEXT,
  payload_hash TEXT,
  quarantined_at TIMESTAMPTZ NOT NULL,
  retryable BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (local_node_id, quarantine_id)
);

REVOKE ALL ON SCHEMA reybeam FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA reybeam FROM PUBLIC;

GRANT USAGE ON SCHEMA reybeam TO customer_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA reybeam TO customer_app;
REVOKE DELETE, TRUNCATE ON ALL TABLES IN SCHEMA reybeam FROM customer_app;
-- Ephemeral transport-receipt staging may be cleared after observation binding; audit tables stay append-only.
GRANT DELETE ON TABLE reybeam.pending_receipt TO customer_app;