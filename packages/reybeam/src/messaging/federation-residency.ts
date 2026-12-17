import type { ReyBeamSovereignCellId } from './sovereign-cell.ts';

export type ReyBeamMessagingResidencyPlane = 'sovereign_cell_store' | 'global_control_plane';

export type ReyBeamMessagingResidencyContext = Readonly<{
  readonly recipient_home_cell: ReyBeamSovereignCellId;
  readonly processing_cell: ReyBeamSovereignCellId;
  readonly destination_plane: ReyBeamMessagingResidencyPlane;
}>;

export const REYBEAM_RESIDENCY_VIOLATION = 'FEDERATION_RESIDENCY_BREACH' as const;

export type ReyBeamFederationResidencyOutcome =
  | Readonly<{ readonly disposition: 'allow' }>
  | Readonly<{ readonly disposition: 'reject'; readonly reason: typeof REYBEAM_RESIDENCY_VIOLATION }>;

/**
 * Message persistence and processing must remain inside the recipient's Sovereign Cell.
 * The global control plane may hold routing metadata only (enforced separately).
 */
export function evaluateFederationResidency(
  context: ReyBeamMessagingResidencyContext,
): ReyBeamFederationResidencyOutcome {
  if (context.destination_plane === 'global_control_plane') {
    return Object.freeze({ disposition: 'allow' });
  }
  if (context.processing_cell !== context.recipient_home_cell) {
    return Object.freeze({ disposition: 'reject', reason: REYBEAM_RESIDENCY_VIOLATION });
  }
  return Object.freeze({ disposition: 'allow' });
}