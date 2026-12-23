/** Wave 9 verifier API timing and padding parameters (simulation / testnet). */

export const CIVIC_VERIFIER_API_MIN_LATENCY_MS = 25;

/**
 * Residual network-level timing correlation risk (ADR-0057): fixed server-side latency blunts
 * application timing but cannot remove TLS/TCP inter-packet timing observable off-path.
 */
export const CIVIC_VERIFIER_API_RESIDUAL_TIMING_RISK_ADR = 'ADR-0057' as const;