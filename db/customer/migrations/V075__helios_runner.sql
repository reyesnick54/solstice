-- V075 HELIOS runner durable cycle persistence (company treasury engine).

CREATE TABLE growth.helios_runner_lease (
  runner_id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL,
  fencing_token BIGINT NOT NULL CHECK (fencing_token >= 1),
  acquired_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  CONSTRAINT helios_runner_id_prefix CHECK (runner_id LIKE 'runner_%')
);

CREATE TABLE growth.helios_runner_cycle (
  cycle_id TEXT PRIMARY KEY,
  runner_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  schedule_kind TEXT NOT NULL,
  body_canonical TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  CONSTRAINT helios_runner_cycle_id_prefix CHECK (cycle_id LIKE 'hrun_%'),
  UNIQUE (runner_id, idempotency_key)
);

CREATE TABLE growth.helios_runner_checkpoint (
  runner_id TEXT PRIMARY KEY REFERENCES growth.helios_runner_lease (runner_id),
  last_cycle_id TEXT,
  fencing_token BIGINT NOT NULL,
  trading_paused BOOLEAN NOT NULL DEFAULT FALSE,
  pause_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE growth.helios_runner_cycle_operation (
  runner_id TEXT NOT NULL,
  cycle_id TEXT NOT NULL REFERENCES growth.helios_runner_cycle (cycle_id),
  external_operation_id TEXT NOT NULL,
  PRIMARY KEY (cycle_id, external_operation_id)
);