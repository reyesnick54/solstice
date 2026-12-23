import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  civicBbsDerivePresentation,
  civicBbsSignMessages,
  civicBbsVerifyPresentation,
  civicBbsVerifySignedCredential,
  generateCivicBbsIssuerKeyPair,
} from './civic-bbs.ts';

describe('civic BBS (ADR-0054)', () => {
  it('signs, selectively discloses, and verifies a presentation', async () => {
    const issuer = await generateCivicBbsIssuerKeyPair({
      seed: Uint8Array.from({ length: 32 }, (_, i) => i + 1),
    });
    const header = new TextEncoder().encode('sunrey/civic/bbs_credential_header/v1');
    const messages = [
      new TextEncoder().encode('hidden_pseudonym_digest:aa'.repeat(16)),
      new TextEncoder().encode('issuer:issuer.fixture'),
      new TextEncoder().encode('tier:BASIC'),
    ];
    const signed = await civicBbsSignMessages({ issuer, header, messages });
    assert.equal(await civicBbsVerifySignedCredential(signed), true);
    const presentationHeader = new TextEncoder().encode('sunrey/civic/bbs_presentation/v1:epoch:2026-W33');
    const presentation = await civicBbsDerivePresentation({
      credential: signed,
      presentationHeader,
      disclosedMessageIndexes: [1, 2],
    });
    assert.equal(await civicBbsVerifyPresentation(presentation), true);
  });
});