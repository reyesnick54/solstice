/** Prefix for ReyBeam durable events sealed in the canonical Evidence Vault. */
export const EVIDENCE_KIND_REYBEAM = 'reybeam' as const;

export const REYBEAM_DURABLE_EVENT_KINDS = Object.freeze({
  OBJECT_ACCEPTED: `${EVIDENCE_KIND_REYBEAM}:object.accepted`,
  OBJECT_QUARANTINED: `${EVIDENCE_KIND_REYBEAM}:object.quarantined`,
  OBJECT_EXPIRED: `${EVIDENCE_KIND_REYBEAM}:object.expired`,
  RECEIPT_ISSUED: `${EVIDENCE_KIND_REYBEAM}:receipt.issued`,
  MESSAGING_DELIVERY_ADVANCED: `${EVIDENCE_KIND_REYBEAM}:messaging.delivery.advanced`,
  MESSAGING_ABUSE_REPORTED: `${EVIDENCE_KIND_REYBEAM}:messaging.abuse_reported`,
} as const);

export type ReyBeamDurableEventKind =
  (typeof REYBEAM_DURABLE_EVENT_KINDS)[keyof typeof REYBEAM_DURABLE_EVENT_KINDS];