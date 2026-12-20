/**
 * sunrey-economics supply/policy auditors.
 */

import {
  monetaryPolicyRegistry,
  nativeAssetConstitution,
  policyFor,
  registeredMonetaryAssetIds,
  requireKnownAsset,
} from './constitution.ts';
import { verifyGenesisAllocationManifest } from './genesis.ts';
import { emptyAllocationManifest } from '../mainnet/allocation.ts';
import { emissionOnlySupplyReconciles, snapshotOf, supplyModelForAsset, supplyReconciles, type AssetSupplyBook } from './supply.ts';
import {
  buildSkyReyEpochSupplyReports,
  sumSkyReyBurnCategories,
  type SkyReyEpochAggregate,
  type SkyReyEpochIssuance,
  type SkyReyEpochSupplyReport,
} from './skyrey-epoch-supply.ts';
import {
  MONETARY_CONSTITUTION_SCHEMA_VERSION,
  NATIVE_ASSET_IDS,
  PRODUCTION_PARAMETER_UNCONFIGURED,
  TICKER_STATUS_NOT_ASSIGNED,
  type MonetaryPolicyAuditReport,
  type NativeMonetaryAssetId,
  type NativeSupplyAuditReport,
} from './types.ts';

export function auditSupply(
  books: readonly AssetSupplyBook[],
  policyVersion = 'sunrey.monetary.constitution.v1',
): NativeSupplyAuditReport {
  const registered = registeredMonetaryAssetIds();
  const byId = new Map(books.map((book) => [book.assetId, book]));
  const assets = registered.map((assetId) => {
    const book = byId.get(assetId);
    if (!book) {
      return Object.freeze({
        assetId,
        policyVersion,
        genesisAllocated: 0n,
        issuedPostGenesis: 0n,
        burned: 0n,
        circulating: 0n,
        locked: 0n,
        escrowed: 0n,
        feeReserved: 0n,
        expectedTotal: 0n,
        observedTotal: 0n,
        reconciliation: 'MISMATCH' as const,
        notes: `missing supply book for registered asset ${assetId}`,
      });
    }
    const snap = snapshotOf(book);
    const modelOk =
      supplyModelForAsset(book.assetId) === 'EMISSION_ONLY'
        ? emissionOnlySupplyReconciles(book)
        : true;
    const ok = supplyReconciles(book) && snap.expectedTotal === snap.observedTotal && modelOk;
    return Object.freeze({
      ...snap,
      reconciliation: ok ? ('EXACT' as const) : ('MISMATCH' as const),
      notes: ok ? 'no hidden supply; no reconciliation plugs' : 'supply identity failed',
    });
  });
  return Object.freeze({
    schemaVersion: MONETARY_CONSTITUTION_SCHEMA_VERSION,
    classification: 'ENGINEERING_SIMULATION',
    policyVersion,
    assets: Object.freeze(assets),
    ok: assets.every((row) => row.reconciliation === 'EXACT'),
  });
}

export function showSupply(books: readonly AssetSupplyBook[]) {
  return auditSupply(books).assets.map((row) =>
    Object.freeze({
      assetId: row.assetId,
      genesisQuantity: row.genesisAllocated.toString(),
      postGenesisIssuance: row.issuedPostGenesis.toString(),
      burnQuantity: row.burned.toString(),
      circulating: row.circulating.toString(),
      locked: row.locked.toString(),
      escrowed: row.escrowed.toString(),
      reserved: row.feeReserved.toString(),
      expectedTotal: row.expectedTotal.toString(),
      observedTotal: row.observedTotal.toString(),
      reconciliation: row.reconciliation,
      policyVersion: row.policyVersion,
    }),
  );
}

export function verifyPolicy(options?: {
  readonly assetId?: string;
  readonly versionId?: string;
  readonly state?: 'DEVELOPMENT_ACTIVE' | 'TESTNET_ACTIVE' | 'PRODUCTION_CANDIDATE';
}): MonetaryPolicyAuditReport {
  const checks: { id: string; ok: boolean; detail: string }[] = [];
  const push = (id: string, ok: boolean, detail: string) => {
    checks.push({ id, ok, detail });
  };
  const registry = monetaryPolicyRegistry(options?.state ?? 'DEVELOPMENT_ACTIVE');
  const constitution = registry.constitution;
  push('constitution-id', constitution.constitutionId === 'sunrey.native-asset-constitution.v1', constitution.constitutionId);
  push('ticker', constitution.tickerStatus === TICKER_STATUS_NOT_ASSIGNED, constitution.tickerStatus);
  push('mainnet-unavailable', constitution.productionMainnetUnavailable, 'production mainnet unavailable');
  push('economic-activation-unavailable', constitution.productionEconomicActivationUnavailable, 'production economic activation unavailable');
  push(
    'registry-assets',
    constitution.assets.length === NATIVE_ASSET_IDS.length,
    `${constitution.assets.length} registered assets`,
  );
  push(
    'asset-separation',
    new Set(constitution.assets.map((row) => row.assetId)).size === constitution.assets.length,
    'unique asset ids',
  );

  if (options?.assetId) {
    try {
      const asset = policyFor(constitution, requireKnownAsset(options.assetId));
      push('asset', true, asset.assetId);
      push('version', asset.policyVersion.versionId === (options.versionId ?? registry.activeVersionId), asset.policyVersion.versionId);
      push('governance-reference', asset.policyVersion.governanceReference.length > 0, asset.policyVersion.governanceReference);
      push(
        'activation-height',
        asset.policyActivationHeight === 0n || asset.policyActivationHeight === PRODUCTION_PARAMETER_UNCONFIGURED,
        String(asset.policyActivationHeight),
      );
      push(
        'supply-configuration',
        asset.supplyConstraints.maximumSupply === PRODUCTION_PARAMETER_UNCONFIGURED,
        'maximum supply UNCONFIGURED',
      );
      push('issuance-authority', asset.issuancePolicy.unrestrictedMintForbidden, 'no unrestricted mint');
      push('ai-cannot-authorize', asset.issuancePolicy.aiAuthorizationForbidden, 'AI cannot authorize');
      push('burn-policy', asset.burnPolicy.validatorMisconductCannotBurnCustomerAssets, asset.burnPolicy.policyVersion);
      if (asset.assetId === 'SUNREY_COIN') {
        push('sunrey-purpose', asset.assetPurpose === 'HUMAN_ECONOMIC_LAYER', asset.assetPurpose);
        push('sunrey-fee', asset.feeEligibility === 'ELIGIBLE', asset.feeEligibility);
      } else if (asset.assetId === 'MOONREY_COIN') {
        push('moonrey-purpose', asset.assetPurpose === 'AUTONOMOUS_PRODUCTIVE_ECONOMY', asset.assetPurpose);
        push('moonrey-issuance', asset.permittedIssuanceClasses.includes('VERIFIED_PRODUCTIVE_CONTRIBUTION'), 'productive only');
      } else {
        push('skyrey-purpose', asset.assetPurpose === 'CIVIC_INTEGRITY_REWARD', asset.assetPurpose);
        push('skyrey-emit-only', asset.permittedIssuanceClasses.join(',') === 'EMIT_EPOCH', asset.permittedIssuanceClasses.join(','));
        push('skyrey-score-blind', asset.scoreBlindIssuance === true, 'I1 score-blind issuance');
        push('skyrey-zero-genesis', asset.supplyConstraints.genesisSupply === 0n, String(asset.supplyConstraints.genesisSupply));
        push('skyrey-legal-review', asset.legalReviewState === 'RESEARCH_REQUIRED', asset.legalReviewState ?? 'missing');
        push('skyrey-emission-model', asset.supplyModel === 'EMISSION_ONLY', asset.supplyModel);
        push(
          'skyrey-burn-classes',
          asset.permittedBurnClasses.join(',') === 'HOLDER_BURN,REVERSAL,PROTOCOL_SINK',
          asset.permittedBurnClasses.join(','),
        );
      }
    } catch (error) {
      push('asset', false, error instanceof Error ? error.message : 'invented asset');
    }
  } else {
    for (const asset of constitution.assets) {
      push(`${asset.assetId}-version`, asset.policyVersion.versionId === registry.activeVersionId, asset.policyVersion.versionId);
      push(`${asset.assetId}-governance`, asset.governanceAuthority === 'SUNREY_PROTOCOL_GOVERNANCE', asset.governanceAuthority);
    }
  }

  const genesis = verifyGenesisAllocationManifest(emptyAllocationManifest());
  push('zero-production-genesis', genesis.ok, 'zero allocation candidate');
  return Object.freeze({
    schemaVersion: MONETARY_CONSTITUTION_SCHEMA_VERSION,
    ok: checks.every((row) => row.ok),
    checks: Object.freeze(checks),
  });
}

export function auditSkyReyEpochSupply(input: {
  readonly issuances: readonly SkyReyEpochIssuance[];
  readonly aggregates: ReadonlyMap<bigint, SkyReyEpochAggregate>;
  readonly ledgerBurned: bigint;
}): { readonly ok: boolean; readonly epochs: readonly SkyReyEpochSupplyReport[] } {
  const epochs = buildSkyReyEpochSupplyReports(input);
  const sums = sumSkyReyBurnCategories(epochs);
  const categoryTotal = sums.holder + sums.reversal + sums.protocolSink;
  return Object.freeze({
    ok: categoryTotal === input.ledgerBurned,
    epochs,
  });
}

export function showPolicy(assetId?: NativeMonetaryAssetId) {
  const constitution = nativeAssetConstitution('DEVELOPMENT_ACTIVE');
  const assets = assetId ? [policyFor(constitution, assetId)] : constitution.assets;
  return Object.freeze({
    constitutionId: constitution.constitutionId,
    tickerStatus: constitution.tickerStatus,
    productionMainnetUnavailable: true,
    assets: assets.map((asset) =>
      Object.freeze({
        assetId: asset.assetId,
        assetPurpose: asset.assetPurpose,
        precision: asset.precision,
        policyVersion: asset.policyVersion.versionId,
        policyState: asset.policyState,
        feeEligibility: asset.feeEligibility,
        governanceAuthority: asset.governanceAuthority,
        maximumSupply: asset.supplyConstraints.maximumSupply,
        genesisSupply: asset.supplyConstraints.genesisSupply === PRODUCTION_PARAMETER_UNCONFIGURED
          ? PRODUCTION_PARAMETER_UNCONFIGURED
          : asset.supplyConstraints.genesisSupply.toString(),
        permittedIssuanceClasses: asset.permittedIssuanceClasses,
        permittedBurnClasses: asset.permittedBurnClasses,
        supplyModel: asset.supplyModel,
        legalReviewState: asset.legalReviewState ?? null,
        activationHeight: String(asset.policyActivationHeight),
        historicalPolicyReference: asset.historicalPolicyReference,
      }),
    ),
  });
}