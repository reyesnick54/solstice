import { refuse, type ReyBeamGatewayRefusal } from './refusal.ts';

export type ReyBeamGatewaySessionBinding = {
  readonly identityId: string;
  readonly sessionDeviceId: string | null;
  readonly presentedDeviceId: string | null;
};

export function verifyReyBeamDeviceBinding(
  binding: ReyBeamGatewaySessionBinding,
): { readonly ok: true; readonly boundDeviceId: string } | { readonly ok: false; readonly refusal: ReyBeamGatewayRefusal } {
  if (!binding.sessionDeviceId) {
    return {
      ok: false,
      refusal: refuse('DEVICE_BINDING_REQUIRED', 'session is not device-bound; ReyBeam gateway requires device binding'),
    };
  }
  if (!binding.presentedDeviceId) {
    return {
      ok: false,
      refusal: refuse('DEVICE_BINDING_REQUIRED', 'x-solstice-device-id header is required'),
    };
  }
  if (binding.presentedDeviceId !== binding.sessionDeviceId) {
    return {
      ok: false,
      refusal: refuse('DEVICE_BINDING_MISMATCH', 'presented device does not match session device binding'),
    };
  }
  return { ok: true, boundDeviceId: binding.sessionDeviceId };
}