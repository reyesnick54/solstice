-- V081 Civic measures (CIP L4) bitemporal read-model backing store (P8.9).
-- Complements V080 digest anchor tables. Not a ledger, mint, or Kernel store.

CREATE TABLE civic_integrity.measure_board_decision (
  decision_id TEXT PRIMARY KEY,
  lens_version TEXT NOT NULL,
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX measure_board_decision_recorded_at_idx ON civic_integrity.measure_board_decision (recorded_at);
CREATE INDEX measure_board_decision_knowable_at_idx ON civic_integrity.measure_board_decision (knowable_at);

CREATE TABLE civic_integrity.measure_lens_version (
  lens_version_key TEXT PRIMARY KEY,
  lens_id TEXT NOT NULL,
  lens_version TEXT NOT NULL,
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX measure_lens_version_recorded_at_idx ON civic_integrity.measure_lens_version (recorded_at);
CREATE INDEX measure_lens_version_knowable_at_idx ON civic_integrity.measure_lens_version (knowable_at);

CREATE TABLE civic_integrity.measure_read_result (
  result_id TEXT PRIMARY KEY,
  subject_node_id TEXT NOT NULL,
  policy_domain_id TEXT NOT NULL,
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX measure_read_result_recorded_at_idx ON civic_integrity.measure_read_result (recorded_at);
CREATE INDEX measure_read_result_knowable_at_idx ON civic_integrity.measure_read_result (knowable_at);
CREATE INDEX measure_read_result_subject_domain_idx ON civic_integrity.measure_read_result (subject_node_id, policy_domain_id);

CREATE TABLE civic_integrity.measure_lens_comparison (
  comparison_id TEXT PRIMARY KEY,
  subject_node_id TEXT NOT NULL,
  policy_domain_id TEXT NOT NULL,
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX measure_lens_comparison_recorded_at_idx ON civic_integrity.measure_lens_comparison (recorded_at);
CREATE INDEX measure_lens_comparison_knowable_at_idx ON civic_integrity.measure_lens_comparison (knowable_at);

CREATE TABLE civic_integrity.measure_read_trace (
  trace_digest TEXT PRIMARY KEY,
  result_digest TEXT NOT NULL,
  subject_node_id TEXT NOT NULL,
  policy_domain_id TEXT NOT NULL,
  valid_time TIMESTAMPTZ NOT NULL,
  knowable_at TIMESTAMPTZ NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  body_canonical TEXT NOT NULL,
  CHECK (recorded_at >= knowable_at)
);

CREATE INDEX measure_read_trace_recorded_at_idx ON civic_integrity.measure_read_trace (recorded_at);
CREATE INDEX measure_read_trace_knowable_at_idx ON civic_integrity.measure_read_trace (knowable_at);
CREATE INDEX measure_read_trace_result_digest_idx ON civic_integrity.measure_read_trace (result_digest);

REVOKE ALL ON TABLE civic_integrity.measure_board_decision FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.measure_lens_version FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.measure_read_result FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.measure_lens_comparison FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.measure_read_trace FROM PUBLIC;

GRANT SELECT, INSERT ON TABLE civic_integrity.measure_board_decision TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.measure_lens_version TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.measure_read_result TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.measure_lens_comparison TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.measure_read_trace TO customer_app;

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_board_decision FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_lens_version FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_read_result FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_lens_comparison FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_read_trace FROM customer_app;