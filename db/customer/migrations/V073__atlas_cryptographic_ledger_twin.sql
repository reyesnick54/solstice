-- V073 SFF3-007 ATLAS Cryptographic Ledger Twin
-- Evidence-bound read projection of institutional account state.
-- Not a second ledger. Observations do not create deposits or authorize payments.

CREATE SCHEMA IF NOT EXISTS atlas;

CREATE TABLE atlas.institutional_observation (
  observation_id TEXT PRIMARY KEY CHECK (observation_id ~ '^cltobs_'),
  institution_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  pseudonymous_account_ref TEXT NOT NULL,
  currency CHAR(3) NOT NULL,
  reported_ledger_minor BIGINT NOT NULL,
  reported_available_minor BIGINT NOT NULL,
  reserved_minor BIGINT,
  restricted_minor BIGINT,
  source_event_sequence BIGINT,
  source_timestamp TIMESTAMPTZ NOT NULL,
  ingested_at TIMESTAMPTZ NOT NULL,
  source_evidence_ref TEXT NOT NULL,
  attestation_status TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  sequence_assurance TEXT NOT NULL,
  body_canonical JSONB NOT NULL,
  CONSTRAINT atlas_observation_not_executable CHECK (
    (body_canonical ->> 'grantsExecutionAuthority') IS NULL
    OR (body_canonical ->> 'grantsExecutionAuthority') = 'false'
  ),
  CONSTRAINT atlas_observation_not_financial_mutation CHECK (
    (body_canonical ->> 'grantsFinancialEffect') IS NULL
    OR (body_canonical ->> 'grantsFinancialEffect') = 'false'
  )
);

CREATE UNIQUE INDEX atlas_observation_idempotency
  ON atlas.institutional_observation (tenant_id, institution_id, idempotency_key);

CREATE TABLE atlas.account_state_projection (
  state_version_id TEXT PRIMARY KEY CHECK (state_version_id ~ '^asv_'),
  observation_id TEXT NOT NULL REFERENCES atlas.institutional_observation (observation_id),
  institution_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  pseudonymous_account_ref TEXT NOT NULL,
  state_version INTEGER NOT NULL,
  classification TEXT NOT NULL,
  policy_version TEXT NOT NULL,
  state_commitment TEXT NOT NULL,
  body_canonical JSONB NOT NULL,
  projected_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX atlas_account_state_current_lookup
  ON atlas.account_state_projection (tenant_id, institution_id, pseudonymous_account_ref, state_version DESC);

CREATE TABLE atlas.sequence_anomaly (
  anomaly_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  observation_id TEXT NOT NULL REFERENCES atlas.institutional_observation (observation_id),
  kind TEXT NOT NULL,
  details TEXT NOT NULL,
  detected_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE atlas.ledger_twin_snapshot (
  snapshot_id TEXT PRIMARY KEY CHECK (snapshot_id ~ '^cltsnap_'),
  institution_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL,
  state_version INTEGER NOT NULL,
  policy_version TEXT NOT NULL,
  verification_status TEXT NOT NULL,
  state_commitment TEXT NOT NULL,
  merkle_root_placeholder TEXT,
  body_canonical JSONB NOT NULL
);

CREATE TABLE atlas.sequence_cursor (
  institution_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  pseudonymous_account_ref TEXT NOT NULL,
  last_accepted_sequence BIGINT,
  sequence_assurance TEXT NOT NULL,
  last_observation_id TEXT,
  PRIMARY KEY (institution_id, tenant_id, pseudonymous_account_ref)
);