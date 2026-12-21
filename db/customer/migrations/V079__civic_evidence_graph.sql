-- V079 Civic Evidence Graph (CIP L1) append-only revisions.
-- Bitemporal node and edge storage. Not a ledger, mint, or Kernel store.

CREATE SCHEMA IF NOT EXISTS civic_integrity;

COMMENT ON SCHEMA civic_integrity IS 'Civic Integrity Protocol durable state. Append-only CEG revisions.';

CREATE TABLE civic_integrity.ceg_node (
  node_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  version BIGINT NOT NULL CHECK (version >= 0),
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  supersedes TEXT,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX ceg_node_recorded_at_idx ON civic_integrity.ceg_node (recorded_at);
CREATE INDEX ceg_node_knowable_at_idx ON civic_integrity.ceg_node (knowable_at);
CREATE INDEX ceg_node_kind_idx ON civic_integrity.ceg_node (kind);

CREATE TABLE civic_integrity.ceg_edge (
  edge_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  version BIGINT NOT NULL CHECK (version >= 0),
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  supersedes TEXT,
  from_node_id TEXT NOT NULL,
  to_node_id TEXT NOT NULL,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX ceg_edge_recorded_at_idx ON civic_integrity.ceg_edge (recorded_at);
CREATE INDEX ceg_edge_knowable_at_idx ON civic_integrity.ceg_edge (knowable_at);
CREATE INDEX ceg_edge_kind_idx ON civic_integrity.ceg_edge (kind);

REVOKE ALL ON TABLE civic_integrity.ceg_node FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.ceg_edge FROM PUBLIC;

GRANT USAGE ON SCHEMA civic_integrity TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.ceg_node TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.ceg_edge TO customer_app;

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.ceg_node FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.ceg_edge FROM customer_app;