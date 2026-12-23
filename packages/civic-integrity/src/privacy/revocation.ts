/**
 * Credential revocation ledger (Wave 7). Published events carry revocation handles only —
 * never pseudonyms, record pseudonyms, ballot fields, or credential digests (I3).
 */

import { createHash } from 'node:crypto';

import type { UtcInstant } from '@solstice/domain';
import { encodeString } from '@solstice/sunrey-chain/blocks';

import { civicDomainDigest, civicRecordDigest } from '../codec/hash.ts';
import { requireCanonicalCegUtcInstant } from '../graph/canonical-instant.ts';
import type { SkyReyRevocationReasonCode } from './params.ts';
import { SKYREY_REVOCATION_PARAMS_TESTNET_V1 } from './params.ts';

const FORBIDDEN_EVENT_KEYS = new Set([
  'pseudonym',
  'epochPseudonym',
  'recordPseudonym',
  'credentialDigest',
  'ballot',
  'rating',
  'nullifier',
  'account',
  'email',
  'phone',
  'wallet',
  'address',
  'name',
  'kyc',
]);

/** Blind revocation handle derived from a 32-byte holder/issuer-shared secret. */
export function revocationHandle(issuerId: string, revocationSecret: Uint8Array): string {
  if (issuerId.length === 0) {
    throw new TypeError('issuerId is required');
  }
  if (revocationSecret.length !== 32) {
    throw new TypeError('revocationSecret must be exactly 32 bytes');
  }
  const payload = Buffer.concat([encodeString(issuerId), revocationSecret]);
  return civicDomainDigest('sunrey/civic/revocation_handle/v1', payload);
}

export type CredentialRevocationEvent = Readonly<{
  readonly sequence: number;
  readonly issuerId: string;
  readonly revocationHandle: string;
  readonly reasonCode: SkyReyRevocationReasonCode;
  readonly effectiveAtUtc: UtcInstant;
  readonly prevEventDigest: string;
  readonly eventDigest: string;
}>;

function assertReasonCode(reasonCode: string): asserts reasonCode is SkyReyRevocationReasonCode {
  if (!(SKYREY_REVOCATION_PARAMS_TESTNET_V1.reasonCodes as readonly string[]).includes(reasonCode)) {
    throw new TypeError(`unknown revocation reason ${reasonCode}`);
  }
}

function assertPublicPayloadHasNoIdentityFields(payload: Record<string, unknown>): void {
  for (const key of Object.keys(payload)) {
    if (FORBIDDEN_EVENT_KEYS.has(key)) {
      throw new Error(`revocation publication must not include forbidden field ${key}`);
    }
  }
}

/** Append-only, hash-chained revocation status list (handles only). */
export class CredentialRevocationLedger {
  private readonly log: CredentialRevocationEvent[] = [];
  private readonly revoked = new Set<string>();

  append(input: {
    readonly issuerId: string;
    readonly revocationHandle: string;
    readonly reasonCode: SkyReyRevocationReasonCode;
    readonly effectiveAtUtc: UtcInstant;
  }): CredentialRevocationEvent {
    assertReasonCode(input.reasonCode);
    if (input.issuerId.length === 0 || input.revocationHandle.length === 0) {
      throw new TypeError('issuerId and revocationHandle are required');
    }
    const publication = {
      issuerId: input.issuerId,
      revocationHandle: input.revocationHandle,
      reasonCode: input.reasonCode,
      effectiveAtUtc: requireCanonicalCegUtcInstant(input.effectiveAtUtc),
    };
    assertPublicPayloadHasNoIdentityFields(publication);

    const handleKey = `${input.issuerId}\0${input.revocationHandle}`;
    if (this.revoked.has(handleKey)) {
      throw new Error('revocation handle already listed');
    }

    const sequence = this.log.length;
    const prevEventDigest = sequence === 0 ? '0'.repeat(64) : this.log[sequence - 1]!.eventDigest;
    const eventDigest = civicRecordDigest('sunrey/civic/credential_revocation_event/v1', {
      sequence,
      issuerId: input.issuerId,
      revocationHandle: input.revocationHandle,
      reasonCode: input.reasonCode,
      effectiveAtUtc: publication.effectiveAtUtc,
      prevEventDigest,
    });
    const event = Object.freeze({
      sequence,
      issuerId: input.issuerId,
      revocationHandle: input.revocationHandle,
      reasonCode: input.reasonCode,
      effectiveAtUtc: publication.effectiveAtUtc,
      prevEventDigest,
      eventDigest,
    });
    this.log.push(event);
    this.revoked.add(handleKey);
    return event;
  }

  isRevoked(issuerId: string, handle: string): boolean {
    return this.revoked.has(`${issuerId}\0${handle}`);
  }

  events(): readonly CredentialRevocationEvent[] {
    return Object.freeze([...this.log]);
  }

  headDigest(): string {
    if (this.log.length === 0) {
      return civicRecordDigest('sunrey/civic/credential_revocation_event/v1', {
        kind: 'EMPTY_HEAD',
      });
    }
    return this.log[this.log.length - 1]!.eventDigest;
  }

  replayDigest(): string {
    return civicRecordDigest('sunrey/civic/credential_revocation_event/v1', {
      kind: 'REPLAY_HEAD',
      eventCount: this.log.length,
      tailDigest: this.headDigest(),
    });
  }
}

/** Fixture-only 32-byte revocation secret (deterministic, not for production holders). */
export function fixtureRevocationSecret(label: string): Uint8Array {
  return createHash('sha256').update(`sunrey/civic/fixture-revocation-secret/v1\0${label}`, 'utf8').digest();
}
