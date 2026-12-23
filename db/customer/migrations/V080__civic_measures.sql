-- V080 civic measures append-only store (Wave 8).

CREATE TABLE civic_integrity.board_decision (
  decision_id TEXT PRIMARY KEY,
  decision_digest TEXT NOT NULL,
  body_canonical TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE civic_integrity.lens_version (
  lens_id TEXT NOT NULL,
  version TEXT NOT NULL,
  spec_digest TEXT NOT NULL,
  method_digest TEXT NOT NULL,
  body_canonical TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (lens_id, version)
);

CREATE TABLE civic_integrity.measure_result (
  result_digest TEXT PRIMARY KEY,
  body_canonical TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE civic_integrity.lens_comparison (
  comparison_digest TEXT PRIMARY KEY,
  body_canonical TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE civic_integrity.measure_trace (
  trace_digest TEXT PRIMARY KEY,
  body_canonical TEXT NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL
);

REVOKE ALL ON TABLE civic_integrity.board_decision FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.lens_version FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.measure_result FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.lens_comparison FROM PUBLIC;
REVOKE ALL ON TABLE civic_integrity.measure_trace FROM PUBLIC;

GRANT USAGE ON SCHEMA civic_integrity TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.board_decision TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.lens_version TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.measure_result TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.lens_comparison TO customer_app;
GRANT SELECT, INSERT ON TABLE civic_integrity.measure_trace TO customer_app;

REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.board_decision FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.lens_version FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_result FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.lens_comparison FROM customer_app;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE civic_integrity.measure_trace FROM customer_app;