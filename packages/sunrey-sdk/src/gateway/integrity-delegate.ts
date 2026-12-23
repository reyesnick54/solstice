export type IntegrityGatewayDispatchInput = Readonly<{
  readonly method: string;
  readonly path: string;
  readonly query: Record<string, string>;
  readonly body: unknown;
  /** Raw POST body bytes as UTF-8; required for HMAC-bound civic filing on the gateway path. */
  readonly bodyUtf8?: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
}>;

export type IntegrityGatewayDispatchResult = Readonly<{
  readonly kind: 'json';
  readonly status: number;
  readonly body: unknown;
}>;

export type IntegrityGatewayDelegate = Readonly<{
  readonly dispatch: (input: IntegrityGatewayDispatchInput) => IntegrityGatewayDispatchResult | null;
}>;

export function unmountedIntegrityDelegate(): IntegrityGatewayDelegate {
  return Object.freeze({
    dispatch(input) {
      if (!input.path.startsWith('/v1/integrity/')) {
        return null;
      }
      return Object.freeze({
        kind: 'json',
        status: 503,
        body: Object.freeze({
          error: 'INTEGRITY_API_NOT_MOUNTED',
          message: 'mount a Civic Integrity delegate via GatewayOptions.integrityDelegate',
        }),
      });
    },
  });
}