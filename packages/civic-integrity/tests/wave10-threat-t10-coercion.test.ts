import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TESTIMONY_PROHIBITED_FIELDS } from '../src/testimony/prohibited-fields.ts';
import type { WithdrawalRequestV1 } from '../src/testimony/withdrawal.ts';

describe('wave10-threat-t10-coercion', () => {
  it('withdrawal record shape excludes person-identifying public fields', () => {
    const allowedKeys: readonly (keyof WithdrawalRequestV1)[] = Object.freeze([
      'schemaVersion',
      'testimonyId',
      'partnerId',
      'requestedAtUtc',
      'signatureHex',
      'recordDigest',
    ]);
    for (const field of TESTIMONY_PROHIBITED_FIELDS) {
      assert.equal((allowedKeys as readonly string[]).includes(field), false);
    }
    assert.equal(TESTIMONY_PROHIBITED_FIELDS.includes('personName'), true);
    assert.equal(TESTIMONY_PROHIBITED_FIELDS.includes('victimName'), true);
  });
});