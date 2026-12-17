-- V077 ReyBeam Wave 3 store-and-forward bundle queue (delay-tolerant transport).
-- Queues authenticated envelope material only; NOT ledger settlement.

CREATE TABLE reybeam.bundle_queue (
  local_node_id TEXT NOT NULL,
  bundle_id TEXT NOT NULL,
  origin_identity TEXT NOT NULL,
  object_id TEXT NOT NULL,
  envelope_digest TEXT NOT NULL CHECK (envelope_digest ~ '^[0-9a-f]{64}$'),
  envelope_canonical TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  application_deadline TIMESTAMPTZ NOT NULL,
  transport_lifetime_deadline TIMESTAMPTZ NOT NULL,
  queue_state TEXT NOT NULL CHECK (queue_state IN ('QUEUED', 'FORWARDED', 'EXPIRED_DROPPED')),
  queued_at TIMESTAMPTZ NOT NULL,
  forwarded_at TIMESTAMPTZ,
  PRIMARY KEY (local_node_id, bundle_id)
);

CREATE UNIQUE INDEX reybeam_bundle_queue_active_object
  ON reybeam.bundle_queue (local_node_id, origin_identity, object_id)
  WHERE queue_state = 'QUEUED';

GRANT SELECT, INSERT, UPDATE ON TABLE reybeam.bundle_queue TO customer_app;