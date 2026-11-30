export type InventionDisclosureDraft = {
  readonly id: string;
  readonly title: string;
  readonly technicalProblem: string;
  readonly proposedSolution: string;
  readonly implementedMechanism: string;
  readonly engineeringEvidence: readonly string[];
  readonly differentiation: string;
  readonly relatedTechnologies: string;
  readonly remainingResearch: string;
  readonly patentClaim: 'NOT_QUALIFIED_WITHOUT_COUNSEL';
};

export const SFF3_INVENTION_DISCLOSURES: readonly InventionDisclosureDraft[] = Object.freeze([
  disclosure(
    'cryptographic-ledger-twin',
    'Cryptographic Ledger Twin',
    'Institutions need verifiable read models without a second balance authority.',
    'Merkle-anchored ledger twin snapshots bound to Evidence Vault',
    'packages/sunrey-chain/src/atlas (ATLAS CLT simulator)',
    ['tests/sff3-008-atlas-institutional-state.test.ts', 'docs/payments/atlas-iso20022-sff3-006.md'],
    'Twin verifies against canonical ledger; cannot authorize spend alone',
    'Read replicas, event sourcing projections',
    'Production HSM-backed anchoring',
  ),
  disclosure(
    'evidence-gated-spendability',
    'Evidence-Gated Spendability',
    'Treasury movement requires evidence proofs before spendability',
    'EGSE ports consume Evidence Vault seals',
    'packages/treasury/src/atlas (SFF3-009)',
    ['tests/sff3-009-atlas-egse.test.ts'],
    'Combines with Kernel ALLOW before Execution Authority',
    'Policy engines, SOC reporting',
    'Live bank statement reconciliation',
  ),
  disclosure(
    'multi-domain-settlement-certificates',
    'Multi-Domain Settlement Certificates',
    'Cross-rail settlement needs portable verification artifacts',
    'ATLAS ASC with domain-scoped certificate slots',
    'packages/sunrey-chain/src/atlas (SFF3-011/012)',
    ['tests/sff3-011-atlas-mdcs.test.ts', 'tests/sff3-012-atlas-asc.test.ts'],
    'Certificates bind evidence without posting from certificate issuer',
    'ISO 20022 status chains',
    'Legal recognition per jurisdiction',
  ),
  disclosure(
    'sovereign-asset-firewall',
    'Sovereign Asset Firewall',
    'External crypto must not enter native exchange state',
    'PRISM admission and native listing guard',
    'packages/payments/src/prism (SFF3-019)',
    ['tests/sff3-019-prism-sovereign-asset-firewall.test.ts'],
    'Only SR/MR native listings; stablecoins remain external legs',
    'Asset tokenization platforms',
    'Cross-chain proof standards',
  ),
  disclosure(
    'economic-settlement-capsules',
    'Economic Settlement Capsules',
    'Composable conditional settlement across rails',
    'ESC commitment schema with ATLAS conditional binding',
    'packages/payments/src/prism-economic-settlement-capsule',
    ['tests/sff3-022-prism-esc.test.ts'],
    'Capsule is not a second ledger posting path',
    'SWIFT gpi, smart contracts',
    'Live rail finality profiles',
  ),
  disclosure(
    'proof-of-economic-intent',
    'Proof of Economic Intent',
    'Messaging layer must not move money without verified intent',
    'PEI commitments and ActionIntent translation at ProposalGate',
    'packages/sovereign-financial-fabric/src/nexus/proof-of-economic-intent',
    ['tests/sff3-040-nexus-pei.test.ts'],
    'NEXUS never issues Execution Authority',
    'Signed invoices, EDI',
    'W3C verifiable credentials alignment',
  ),
  disclosure(
    'verified-delivery-conditional-settlement',
    'Verified Delivery and Conditional Settlement',
    'Machine and service commerce requires delivery predicates before payment release',
    'Verified delivery engine + PRISM ESC predicates',
    'packages/sovereign-financial-fabric/src/nexus/verified-delivery',
    ['tests/sff3-047-nexus-verified-delivery.test.ts'],
    'Delivery verification is not industrial control',
    'IoT oracles, trade finance',
    'Live meter certification',
  ),
  disclosure(
    'communication-to-settlement',
    'Integrated Economic Communication-to-Settlement Architecture',
    'End-to-end encrypted commerce through canonical financial authorization',
    'NEXUS EMP + PEI + PRISM ESC + ATLAS reconciliation',
    'packages/sovereign-financial-fabric/src/nexus/economic-messaging-payment-integration',
    ['tests/sff3-050-nexus-prism-economic-messaging-payment.test.ts'],
    'Decentralized messaging cannot independently settle',
    'Email invoicing + payment links',
    'Decentralized identity interop',
  ),
]);

function disclosure(
  id: string,
  title: string,
  technicalProblem: string,
  proposedSolution: string,
  implementedMechanism: string,
  engineeringEvidence: readonly string[],
  differentiation: string,
  relatedTechnologies: string,
  remainingResearch: string,
): InventionDisclosureDraft {
  return Object.freeze({
    id,
    title,
    technicalProblem,
    proposedSolution,
    implementedMechanism,
    engineeringEvidence: Object.freeze(engineeringEvidence),
    differentiation,
    relatedTechnologies,
    remainingResearch,
    patentClaim: 'NOT_QUALIFIED_WITHOUT_COUNSEL',
  });
}