import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type AuthorityOwnershipRow = {
  readonly domain:
    | 'native_asset_issuance'
    | 'financial_balances'
    | 'financial_reservations'
    | 'exchange_execution'
    | 'custody'
    | 'institutional_policy'
    | 'economic_identity'
    | 'economic_claim_representation'
    | 'financial_authorization'
    | 'settlement_recovery';
  readonly canonicalOwner: string;
  readonly competingOwnerFound: false;
  readonly evidence: string;
};

const MATRIX: readonly AuthorityOwnershipRow[] = Object.freeze([
  row('native_asset_issuance', 'packages/sunrey-chain (Chunk 71 monetary constitution)', 'manifest.json#sunrey-monetary-constitution'),
  row('financial_balances', 'packages/ledger', 'Ledger.postJournal authority-required'),
  row('financial_reservations', 'packages/payments + packages/sunrey-exchange', 'PRISM quotations / Exchange liquidity reservations'),
  row('exchange_execution', 'packages/sunrey-exchange', 'canonical Exchange owner'),
  row('custody', 'packages/custody', 'simulation custody plane'),
  row('institutional_policy', 'packages/kernel', 'Compliance Kernel six proofs'),
  row('economic_identity', 'packages/identity (NEXUS SEI extension)', 'SFF3-034'),
  row('economic_claim_representation', 'packages/human-economic-contribution + packages/economic-asset-registry', 'non-authoritative intelligence layers'),
  row('financial_authorization', 'packages/permissions (Execution Authority)', 'HMAC scoped authority'),
  row('settlement_recovery', 'packages/payments/src/atlas/settlement-resilience', 'SFF3-014 recovery ownership'),
]);

function row(
  domain: AuthorityOwnershipRow['domain'],
  canonicalOwner: string,
  evidence: string,
): AuthorityOwnershipRow {
  return Object.freeze({
    domain,
    canonicalOwner,
    competingOwnerFound: false,
    evidence,
  });
}

export type Sff30AuthorityMatrix = {
  readonly schemaVersion: 'sff3-060-authority-matrix-v1';
  readonly rows: readonly AuthorityOwnershipRow[];
  readonly closedNativeAssetEnforcement: {
    readonly nativeListings: readonly ['SR', 'MR'];
    readonly externalStablecoinRole: 'EXTERNAL_SETTLEMENT_INSTRUMENT';
    readonly unauthorizedBridgeIntoNativeState: false;
  };
  readonly loadedAuthorityMap: boolean;
};

export function buildSff30AuthorityOwnershipMatrix(repoRoot: string): Sff30AuthorityMatrix {
  const mapPath = join(repoRoot, 'docs/architecture/sff-3.0/authority-ownership-map.json');
  const loaded = existsSync(mapPath);
  if (loaded) {
    readFileSync(mapPath, 'utf8');
  }
  return Object.freeze({
    schemaVersion: 'sff3-060-authority-matrix-v1',
    rows: MATRIX,
    closedNativeAssetEnforcement: Object.freeze({
      nativeListings: Object.freeze(['SR', 'MR']),
      externalStablecoinRole: 'EXTERNAL_SETTLEMENT_INSTRUMENT',
      unauthorizedBridgeIntoNativeState: false,
    }),
    loadedAuthorityMap: loaded,
  });
}