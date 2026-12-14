import type { ReyBeamRejectionCode } from './constants.ts';
import { encodeCanonicalUnsignedFrame } from './encode.ts';
import { beamIdHexFromCanonicalBytes, beamIdHexFromUnsignedFrame } from './hash.ts';
import type { ReyBeamUnsignedWireFrame, ReyBeamWireFrame } from './types.ts';

export type ReyBeamValidationResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly code: ReyBeamRejectionCode };

export type ReyBeamSeenIdRegistry = {
  remember(frame: ReyBeamWireFrame): ReyBeamValidationResult;
};

export function createSeenIdRegistry(): ReyBeamSeenIdRegistry {
  const byId = new Map<string, string>();

  return {
    remember(frame: ReyBeamWireFrame): ReyBeamValidationResult {
      const canonicalHex = Buffer.from(encodeCanonicalUnsignedFrame(stripBeamId(frame))).toString('hex');
      const prior = byId.get(frame.beamIdHex);
      if (prior !== undefined && prior !== canonicalHex) {
        return { ok: false, code: 'CONFLICTING_BEAM_ID' };
      }
      const binding = validateBeamIdBinding(frame);
      if (!binding.ok) {
        return binding;
      }
      byId.set(frame.beamIdHex, canonicalHex);
      return { ok: true };
    },
  };
}

export function stripBeamId(frame: ReyBeamWireFrame): ReyBeamUnsignedWireFrame {
  const { beamIdHex: _beamIdHex, ...unsigned } = frame;
  return unsigned;
}

export function validateBeamIdBinding(frame: ReyBeamWireFrame): ReyBeamValidationResult {
  const unsigned = stripBeamId(frame);
  const expected = beamIdHexFromUnsignedFrame(unsigned);
  if (expected !== frame.beamIdHex) {
    return { ok: false, code: 'BEAM_ID_MISMATCH' };
  }
  const roundTrip = beamIdHexFromCanonicalBytes(
    frame.deploymentScope,
    encodeCanonicalUnsignedFrame(unsigned),
  );
  if (roundTrip !== frame.beamIdHex) {
    return { ok: false, code: 'BEAM_ID_MISMATCH' };
  }
  return { ok: true };
}

/** Effective expiry is the minimum of the frame and an optional parent deadline. */
export function effectiveExpiryUnixSeconds(
  frame: Pick<ReyBeamWireFrame, 'expiresAtUnixSeconds'>,
  parent: Pick<ReyBeamWireFrame, 'expiresAtUnixSeconds'> | null,
): bigint {
  if (parent === null) {
    return frame.expiresAtUnixSeconds;
  }
  return frame.expiresAtUnixSeconds < parent.expiresAtUnixSeconds
    ? frame.expiresAtUnixSeconds
    : parent.expiresAtUnixSeconds;
}

export function validateParentExpiry(
  child: ReyBeamWireFrame,
  parent: ReyBeamWireFrame,
): ReyBeamValidationResult {
  if (child.parentBeamIdHex !== parent.beamIdHex) {
    return { ok: false, code: 'UNKNOWN_PARENT_BEAM_ID' };
  }
  if (child.expiresAtUnixSeconds > parent.expiresAtUnixSeconds) {
    return { ok: false, code: 'CHILD_EXPIRES_AFTER_PARENT' };
  }
  return { ok: true };
}

export function propagateExpiryFromParent(
  child: ReyBeamUnsignedWireFrame,
  parent: ReyBeamWireFrame,
): ReyBeamUnsignedWireFrame {
  const capped = effectiveExpiryUnixSeconds(child, parent);
  if (capped === child.expiresAtUnixSeconds) {
    return child;
  }
  return Object.freeze({ ...child, expiresAtUnixSeconds: capped });
}