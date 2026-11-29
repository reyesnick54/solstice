export type IntegratedE2eReport = {
  readonly ok: boolean;
  readonly demonstrationA: { readonly ok: boolean; readonly steps: number };
  readonly demonstrationB: { readonly ok: boolean; readonly unauthorizedSrIssuance: false };
  readonly demonstrationC: { readonly ok: boolean; readonly liabilityTracked: boolean };
  readonly demonstrationD: { readonly ok: boolean; readonly duplicatePrevented: boolean };
  readonly persistenceRoundTrip: boolean;
  readonly settlementCertificateIssued: boolean;
};