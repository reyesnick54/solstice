/**
 * Protocol-level prohibition against unauthorized external cryptocurrency trading requests via NEXUS.
 */

const FORBIDDEN_EXTERNAL_ASSETS = new Set(['BTC', 'ETH', 'SOL', 'USDT', 'USDC']);

export type EmpAssetFirewallInput = {
  readonly messageType: string;
  readonly declaredAssetOrCurrency: string | null;
  readonly naturalLanguageBody: string | null;
};

export type EmpAssetFirewallDecision = {
  readonly allowed: boolean;
  readonly code: string;
  readonly reason: string;
};

export function evaluateEmpSovereignAssetFirewall(input: EmpAssetFirewallInput): EmpAssetFirewallDecision {
  const sym = input.declaredAssetOrCurrency?.toUpperCase() ?? '';
  if (FORBIDDEN_EXTERNAL_ASSETS.has(sym)) {
    return {
      allowed: false,
      code: 'PRISM_SOVEREIGN_ASSET_FIREWALL',
      reason: `External asset ${sym} cannot be requested through NEXUS economic messages`,
    };
  }
  const body = input.naturalLanguageBody?.toLowerCase() ?? '';
  if (body.includes('buy btc') || body.includes('purchase bitcoin') || body.includes('sunrey exchange') && body.includes('btc')) {
    return {
      allowed: false,
      code: 'UNAUTHORIZED_EXCHANGE_BYPASS',
      reason: 'NEXUS must not bypass the PRISM Sovereign Asset Firewall for external crypto trading',
    };
  }
  return { allowed: true, code: 'ALLOWED', reason: 'no prohibited asset signal' };
}