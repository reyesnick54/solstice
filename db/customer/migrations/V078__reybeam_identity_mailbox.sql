-- V078 ReyBeam Wave 4 per-identity messaging mailbox (inbound/outbound objects).
-- Application messaging persistence only. NOT a ledger, mint, or Execution Authority store.

CREATE TABLE reybeam.identity_mailbox_dedup (
  identity_ref TEXT NOT NULL,
  object_key TEXT NOT NULL,
  envelope_digest TEXT NOT NULL,
  tombstone_reason TEXT CHECK (tombstone_reason IN ('spent', 'expired')),
  processed_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (identity_ref, object_key)
);

CREATE TABLE reybeam.identity_mailbox_message (
  identity_ref TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('INBOUND', 'OUTBOUND')),
  object_key TEXT NOT NULL,
  envelope_digest TEXT NOT NULL,
  object_id TEXT NOT NULL,
  object_canonical TEXT NOT NULL,
  content_hash TEXT NOT NULL CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  stored_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (identity_ref, direction, object_key)
);

REVOKE ALL ON TABLE reybeam.identity_mailbox_dedup FROM PUBLIC;
REVOKE ALL ON TABLE reybeam.identity_mailbox_message FROM PUBLIC;

GRANT SELECT, INSERT, UPDATE ON TABLE reybeam.identity_mailbox_dedup TO customer_app;
GRANT SELECT, INSERT ON TABLE reybeam.identity_mailbox_message TO customer_app;