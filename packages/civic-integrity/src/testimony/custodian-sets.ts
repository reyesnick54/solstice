import { encodeString, encodeU32, encodeBytes } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';

export const CUSTODIAN_SET_SCHEMA = 'cip.testimony.custodian_set.v1' as const;

export type CustodianOperatorKind = 'SUNREY' | 'INDEPENDENT';

export type CustodianRecordV1 = Readonly<{
  readonly custodianId: string;
  readonly organisation: string;
  readonly jurisdiction: string;
  readonly operatorKind: CustodianOperatorKind;
  readonly kemPublicKey: Uint8Array;
  readonly signingPublicKey: Uint8Array;
  readonly x: number;
}>;

export type CustodianSetV1 = Readonly<{
  readonly schema: typeof CUSTODIAN_SET_SCHEMA;
  readonly custodianSetId: string;
  readonly version: number;
  readonly threshold: 3;
  readonly custodians: readonly [
    CustodianRecordV1,
    CustodianRecordV1,
    CustodianRecordV1,
    CustodianRecordV1,
    CustodianRecordV1,
  ];
  readonly activatedAt: string;
  readonly retiredAt?: string;
}>;

export function validateCustodianSet(set: CustodianSetV1): void {
  if (set.threshold !== 3 || set.custodians.length !== 5) {
    throw new Error('custodian set must be threshold 3 with exactly five custodians');
  }
  const jurisdictions = new Map<string, number>();
  let sunreyCount = 0;
  const xs = new Set<number>();
  const kemKeys = new Set<string>();
  const signKeys = new Set<string>();
  const ids = new Set<string>();
  for (const custodian of set.custodians) {
    if (ids.has(custodian.custodianId)) {
      throw new Error('duplicate custodianId');
    }
    ids.add(custodian.custodianId);
    if (custodian.x < 1 || custodian.x > 255 || xs.has(custodian.x)) {
      throw new Error('custodian x must be unique in 1..255');
    }
    xs.add(custodian.x);
    if (custodian.jurisdiction.length !== 2) {
      throw new Error('jurisdiction must be ISO 3166-1 alpha-2');
    }
    jurisdictions.set(custodian.jurisdiction, (jurisdictions.get(custodian.jurisdiction) ?? 0) + 1);
    if (custodian.operatorKind === 'SUNREY') {
      sunreyCount += 1;
    }
    const kemHex = Buffer.from(custodian.kemPublicKey).toString('hex');
    const signHex = Buffer.from(custodian.signingPublicKey).toString('hex');
    if (kemKeys.has(kemHex) || signKeys.has(signHex)) {
      throw new Error('custodian keys must be distinct');
    }
    kemKeys.add(kemHex);
    signKeys.add(signHex);
  }
  if (jurisdictions.size < 3) {
    throw new Error('custodian set requires at least three distinct jurisdictions');
  }
  if (sunreyCount > 1) {
    throw new Error('at most one SUNREY custodian');
  }
  for (const count of jurisdictions.values()) {
    if (count >= 3) {
      throw new Error('no jurisdiction may host three or more custodians');
    }
  }
}

export function custodianSetDigest(set: CustodianSetV1): string {
  const canonical = {
    schema: set.schema,
    custodianSetId: set.custodianSetId,
    version: set.version,
    threshold: set.threshold,
    custodians: set.custodians.map((c) => ({
      custodianId: c.custodianId,
      organisation: c.organisation,
      jurisdiction: c.jurisdiction,
      operatorKind: c.operatorKind,
      kemPublicKeyBase64: Buffer.from(c.kemPublicKey).toString('base64'),
      signingPublicKeyBase64: Buffer.from(c.signingPublicKey).toString('base64'),
      x: c.x,
    })),
    activatedAt: set.activatedAt,
    retiredAt: set.retiredAt,
  };
  return civicRecordDigest('sunrey/civic/testimony_custodian_set/v1', canonical);
}

export function custodianSetAnchorPurpose(set: CustodianSetV1): string {
  return `cip.testimony.custodian_set:${set.custodianSetId}:${set.version}`;
}

export function custodianSetEvidenceAnchorMetadata(set: CustodianSetV1): Readonly<{
  readonly vault_record_hash: string;
  readonly schema_id: string;
  readonly purpose: string;
}> {
  return Object.freeze({
    vault_record_hash: custodianSetDigest(set),
    schema_id: CUSTODIAN_SET_SCHEMA,
    purpose: custodianSetAnchorPurpose(set),
  });
}