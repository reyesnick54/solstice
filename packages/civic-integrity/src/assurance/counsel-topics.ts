export type CounselPackFileReference = Readonly<{
  readonly path: string;
  readonly line: number;
  readonly note: string;
}>;

export type CounselPackControl = Readonly<{
  readonly controlId: string;
  readonly description: string;
  readonly codeRef: CounselPackFileReference;
  readonly testFiles: readonly string[];
}>;

export type CounselPackParameter = Readonly<{
  readonly parameterId: string;
  readonly description: string;
  readonly legalReviewState: 'RESEARCH_REQUIRED';
  readonly codeRef: CounselPackFileReference;
}>;

export type CounselPackTopic = Readonly<{
  readonly topicId: string;
  readonly title: string;
  readonly adrRefs: readonly string[];
  readonly capabilityIds: readonly string[];
  readonly questionsForCounsel: readonly string[];
  readonly facts: readonly { readonly factId: string; readonly statement: string; readonly refs: readonly CounselPackFileReference[] }[];
  readonly controls: readonly CounselPackControl[];
  readonly parameters: readonly CounselPackParameter[];
}>;

export const COUNSEL_PACK_TOPICS: readonly CounselPackTopic[] = Object.freeze([
  Object.freeze({
    topicId: 'asset-classification-transferability',
    title: 'SkyRey asset classification and transferability',
    adrRefs: Object.freeze(['ADR-0052', 'ADR-0053']),
    capabilityIds: Object.freeze(['skyrey-native-asset-mainnet']),
    questionsForCounsel: Object.freeze([
      'How should SkyRey Coin be classified in target corridors when the public ticker remains NOT_ASSIGNED?',
      'What transferability restrictions apply to work-indexed epoch emission (EMIT_EPOCH) versus generic native issue?',
      'What licensing is required before mainnet SKYREY_COIN customer transfers (ADR-0052 §3)?',
      'How should verifier compensation be treated relative to securities or payment services rules (ADR-0052 unresolved #5)?',
    ]),
    facts: Object.freeze([
      {
        factId: 'registry-row',
        statement:
          'SKYREY_COIN is defined as a third protocol-native fungible asset with precision 6 and NOT_ASSIGNED ticker; generic NATIVE_ASSET_ISSUE for SKYREY is refused by consensus design.',
        refs: Object.freeze([
          {
            path: 'docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md',
            line: 63,
            note: 'Registry field table',
          },
          {
            path: 'packages/sunrey-chain/src/economics/constitution.ts',
            line: 1,
            note: 'Monetary constitution owner (inspect SKYREY policy rows in tree)',
          },
        ]),
      },
      {
        factId: 'live-gate',
        statement:
          'Mainnet issuance capability skyrey-native-asset-mainnet is LICENSE_REQUIRED with no licenceReference in the committed registry; ENVIRONMENT/LIVE_* defaults are not flipped by civic code.',
        refs: Object.freeze([
          {
            path: 'packages/config/src/live-capabilities.ts',
            line: 245,
            note: 'skyrey-native-asset-mainnet row',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'i1-score-firewall',
        description: 'I1 documented: rewards must not reference civic scores or lens outputs.',
        codeRef: {
          path: 'packages/civic-integrity/src/invariants.ts',
          line: 20,
          note: 'I1_NO_SCORE_LINKED_REWARDS',
        },
        testFiles: Object.freeze(['packages/civic-integrity/tests/wave8-score-firewall.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'phi-emission-factor',
        description: 'Epoch emission factor φ and cap schedule Cap_e (ADR-0052 unresolved #1).',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md',
          line: 233,
          note: 'Unresolved questions',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'exchange-listing-testnet-markets',
    title: 'Exchange listing and testnet markets',
    adrRefs: Object.freeze(['ADR-0052', 'ADR-0057']),
    capabilityIds: Object.freeze(['skyrey-exchange-live-trading']),
    questionsForCounsel: Object.freeze([
      'What market-access and listing rules apply to SkyRey testnet instruments versus live trading?',
      'When skyrey-exchange-live-trading is considered, what customer-funds licences must be recorded on the live capability?',
    ]),
    facts: Object.freeze([
      {
        factId: 'exchange-owner',
        statement:
          'Canonical exchange listing governance lives in packages/sunrey-exchange; the exchange does not issue coins and enforces no fixed SunRey/MoonRey/SkyRey ratio.',
        refs: Object.freeze([
          {
            path: 'docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md',
            line: 87,
            note: 'Exchange issuance boundary',
          },
        ]),
      },
      {
        factId: 'testnet-rehearsal',
        statement: 'Wave 3 added testnet exchange markets and rehearsal tests; live trading capability remains LICENSE_REQUIRED.',
        refs: Object.freeze([
          {
            path: 'packages/config/src/live-capabilities.ts',
            line: 256,
            note: 'skyrey-exchange-live-trading',
          },
          {
            path: 'tests/skyrey-wave3-exchange-rehearsal.test.ts',
            line: 1,
            note: 'Testnet rehearsal tests',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'kernel-trading-policy',
        description: 'Kernel policy pack evaluates SkyRey exchange orders with civic facts.',
        codeRef: {
          path: 'packages/kernel/src/policy/skyrey-civic-policy.test.ts',
          line: 63,
          note: 'SkyRey / CIP kernel policy tests',
        },
        testFiles: Object.freeze(['packages/kernel/src/policy/skyrey-civic-policy.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'listing-corridor-matrix',
        description: 'Jurisdiction-specific listing corridors (ADR-0052 unresolved #3).',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md',
          line: 236,
          note: 'Listing corridors open item',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'emission-rewards-blind-vouchers',
    title: 'Emission, rewards, and blind vouchers',
    adrRefs: Object.freeze(['ADR-0052', 'ADR-0055']),
    capabilityIds: Object.freeze(['skyrey-native-asset-mainnet']),
    questionsForCounsel: Object.freeze([
      'How should blind reward vouchers and WISE epoch emission be characterised for tax and payments regulation?',
      'What disclosures are required when participation tokens (RFC 9474) are used without linking ballots to rewards?',
    ]),
    facts: Object.freeze([
      {
        factId: 'wise-emission',
        statement: 'SkyRey enters circulation only via work-indexed EMIT_EPOCH per ADR-0052; civic measures cannot drive amounts (I1).',
        refs: Object.freeze([
          {
            path: 'docs/architecture/adr/ADR-0052-skyrey-third-native-asset.md',
            line: 107,
            note: 'Issuance — work-indexed emission',
          },
          {
            path: 'packages/civic-integrity/src/privacy/README.md',
            line: 1,
            note: 'Privacy plane overview',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'blind-voucher-tests',
        description: 'Blind voucher and redemption paths tested without person–reward linkage.',
        codeRef: {
          path: 'packages/civic-integrity/tests/wave7-blind-vouchers.test.ts',
          line: 1,
          note: 'Wave 7 blind voucher tests',
        },
        testFiles: Object.freeze([
          'packages/civic-integrity/tests/wave7-blind-vouchers.test.ts',
          'packages/civic-integrity/tests/wave7-voucher-redemption.test.ts',
        ]),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'dp-epsilon-limits',
        description: 'DP budget ε limits for published civic aggregates.',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'packages/civic-integrity/src/privacy/params.ts',
          line: 1,
          note: 'SkyRey privacy DP parameter set',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'custody-withdrawal-gates',
    title: 'Custody and withdrawal gates',
    adrRefs: Object.freeze(['ADR-0052', 'ADR-0048']),
    capabilityIds: Object.freeze(['skyrey-custody-live']),
    questionsForCounsel: Object.freeze([
      'What custody and travel-rule obligations attach to live SkyRey custody once skyrey-custody-live is activatable?',
      'How do withdrawal gates interact with Kernel ALLOW/BLOCK for customer funds?',
    ]),
    facts: Object.freeze([
      {
        factId: 'custody-capability',
        statement:
          'skyrey-custody-live is CUSTOMER_FUNDS and LICENSE_REQUIRED with no adapter files declared in the committed registry.',
        refs: Object.freeze([
          {
            path: 'packages/config/src/live-capabilities.ts',
            line: 267,
            note: 'skyrey-custody-live row',
          },
          {
            path: 'packages/custody/package.json',
            line: 1,
            note: 'Custody package owner (simulation adapters under src/provider-candidate)',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'no-blind-resubmit',
        description: 'Custody range invariant NO_BLIND_WITHDRAWAL_RESUBMISSION documented in assurance catalog.',
        codeRef: {
          path: 'docs/assurance/security-invariants.md',
          line: 20,
          note: 'NO_BLIND_WITHDRAWAL_RESUBMISSION',
        },
        testFiles: Object.freeze([]),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'custody-licence-reference',
        description: 'Licence reference required before skyrey-custody-live may appear in SUNREY_LIVE_CAPABILITIES.',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'packages/config/src/live-capabilities.ts',
          line: 332,
          note: 'liveCapabilityBlocker',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'cip-hosting-entity-separation',
    title: 'CIP hosting entity and separation from SunRey regulated entities',
    adrRefs: Object.freeze(['ADR-0053', 'ADR-0057']),
    capabilityIds: Object.freeze(['skyrey-civic-source-connectors', 'skyrey-integrity-api-paid-access']),
    questionsForCounsel: Object.freeze([
      'Which legal entity may operate civic verification APIs and institutional record ingestion?',
      'How should CIP data flows be segregated from SunRey customer banking and ledger systems?',
    ]),
    facts: Object.freeze([
      {
        factId: 'cip-owner',
        statement:
          'Civic domain logic is owned by packages/civic-integrity; it is not a second ledger, Kernel, or Exchange.',
        refs: Object.freeze([
          {
            path: 'packages/civic-integrity/README.md',
            line: 1,
            note: 'Package charter',
          },
          {
            path: 'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md',
            line: 1,
            note: 'CIP ADR',
          },
        ]),
      },
      {
        factId: 'api-surface',
        statement:
          'Consumer HTTP routes are exposed under /v1/integrity and /v1/verification via Platform API orchestration only (canonical HTTP composition root).',
        refs: Object.freeze([
          {
            path: 'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
            line: 1,
            note: 'Wave 9 API platform doc',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'institutional-subjects',
        description: 'Subjects restricted to institutional kinds; person denylist on graph.',
        codeRef: {
          path: 'packages/civic-integrity/src/subjects.ts',
          line: 1,
          note: 'Institutional subject types',
        },
        testFiles: Object.freeze(['packages/civic-integrity/tests/wave9-subject-representatives.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'cip-hosting-entity',
        description: 'Operating entity for CIP production hosting (not assigned in repository).',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'docs/architecture/adr/ADR-0053-civic-integrity-protocol.md',
          line: 310,
          note: 'legalReviewState table',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'verifier-credentials-personhood-issuers',
    title: 'Verifier credentials and personhood issuers',
    adrRefs: Object.freeze(['ADR-0053', 'ADR-0055']),
    capabilityIds: Object.freeze([]),
    questionsForCounsel: Object.freeze([
      'What KYC or personhood standards apply to PoBV verifiers without storing political opinions?',
      'How may verifier credentials be revoked while preserving I3 (no ballot–identity link)?',
    ]),
    facts: Object.freeze([
      {
        factId: 'verifier-identity',
        statement:
          'Proof-of-Bridged-Verification assigns verifiers and records track records without persisting vote content.',
        refs: Object.freeze([
          {
            path: 'packages/civic-integrity/src/verification/identity.ts',
            line: 1,
            note: 'Verifier identity contracts',
          },
          {
            path: 'packages/civic-integrity/tests/wave6-verifier-identity.test.ts',
            line: 1,
            note: 'Verifier identity tests',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'gate-exclusive',
        description: 'Only src/gate may construct GateDecision; branded type enforces I5.',
        codeRef: {
          path: 'packages/civic-integrity/src/gate/decision.ts',
          line: 3,
          note: 'GateDecision brand',
        },
        testFiles: Object.freeze(['packages/civic-integrity/tests/wave6-gate.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'verifier-bond-schedule',
        description: 'Verifier bond and calibration parameters per corridor.',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'packages/civic-integrity/src/verification/params.ts',
          line: 1,
          note: 'Verification parameters',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'public-api-paid-access',
    title: 'Public API paid access',
    adrRefs: Object.freeze(['ADR-0057']),
    capabilityIds: Object.freeze(['skyrey-integrity-api-paid-access']),
    questionsForCounsel: Object.freeze([
      'What consumer-protection and data-licence terms apply to paid /v1/integrity access?',
      'May measure or lens outputs be sold while PUBLICATION_ENABLED is false?',
    ]),
    facts: Object.freeze([
      {
        factId: 'paid-capability',
        statement: 'skyrey-integrity-api-paid-access is CUSTOMER_FUNDS, LICENSE_REQUIRED, with no live adapters in registry.',
        refs: Object.freeze([
          {
            path: 'packages/config/src/live-capabilities.ts',
            line: 290,
            note: 'integrity API capability',
          },
          {
            path: 'packages/civic-integrity/src/api/auth.ts',
            line: 111,
            note: 'Paid access checks live capability',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'api-conformance',
        description: 'Strict civic API conformance harness for integrity and verification routes.',
        codeRef: {
          path: 'tests/conformance/civic-api/run.mjs',
          line: 1,
          note: 'Conformance runner',
        },
        testFiles: Object.freeze(['packages/civic-integrity/tests/wave9-integrity-api.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'api-rate-tiers',
        description: 'Commercial rate tiers for integrity API (not fixed in code).',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
          line: 1,
          note: 'API platform doc',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'dp-releases-data-protection',
    title: 'DP releases and data protection',
    adrRefs: Object.freeze(['ADR-0055']),
    capabilityIds: Object.freeze([]),
    questionsForCounsel: Object.freeze([
      'What lawful basis and DPIA inputs apply to discrete-Laplace DP releases from SkyReyDpBudgetLedger?',
      'How are operator-sealed ML-KEM-768 + X25519 hybrid states handled for cross-border transfers?',
    ]),
    facts: Object.freeze([
      {
        factId: 'dp-budget',
        statement:
          'Lifetime DP budget ledger uses Q32.32 fixed-point epsilon accounting; sampleDiscreteLaplace implements exact discrete Laplace DP.',
        refs: Object.freeze([
          {
            path: 'packages/civic-integrity/src/privacy/dp-budget.ts',
            line: 1,
            note: 'DP budget ledger',
          },
          {
            path: 'packages/civic-integrity/src/privacy/dp.ts',
            line: 1,
            note: 'Discrete Laplace sampler',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'dp-budget-tests',
        description: 'DP budget exhaustion and release gate tests.',
        codeRef: {
          path: 'packages/civic-integrity/tests/wave7-dp-budget.test.ts',
          line: 1,
          note: 'DP budget tests',
        },
        testFiles: Object.freeze(['packages/civic-integrity/tests/wave7-dp-budget.test.ts', 'packages/civic-integrity/tests/wave7-p7-1-release-gate.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'rational-epsilon-cap',
        description: 'Per-dataset RationalEpsilon cap in production DP parameter set.',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'packages/civic-integrity/src/privacy/params.ts',
          line: 1,
          note: 'DP params',
        },
      },
    ]),
  }),
  Object.freeze({
    topicId: 'testimony-vault-partner-custody-retention',
    title: 'Testimony vault: partner intake, cross-border key custody, retention and holds',
    adrRefs: Object.freeze(['ADR-0058']),
    capabilityIds: Object.freeze(['skyrey-testimony-vault']),
    questionsForCounsel: Object.freeze([
      'What cross-border data-transfer mechanisms apply to Shamir custodian shares for testimony envelopes?',
      'What retention and legal-hold processes apply when partners submit hash-only commitments?',
      'Under what conditions may legalReviewState advance beyond RESEARCH_REQUIRED for testimony activation?',
    ]),
    facts: Object.freeze([
      {
        factId: 'vault-disabled',
        statement: 'TESTIMONY_VAULT_ENABLED is false; assertTestimonyVaultUsable gates simulation-only paths.',
        refs: Object.freeze([
          {
            path: 'packages/civic-integrity/src/testimony/flags.ts',
            line: 9,
            note: 'TESTIMONY_VAULT_ENABLED',
          },
          {
            path: 'packages/civic-integrity/src/testimony/capability.ts',
            line: 27,
            note: 'assertTestimonyVaultUsable',
          },
        ]),
      },
      {
        factId: 'threat-model',
        statement: 'STRIDE threat model T1–T10 documents partner compromise and metadata leakage residual risks.',
        refs: Object.freeze([
          {
            path: 'docs/architecture/threat-models/SKYREY_TESTIMONY_VAULT_THREAT_MODEL.md',
            line: 1,
            note: 'Testimony threat model',
          },
        ]),
      },
    ]),
    controls: Object.freeze([
      {
        controlId: 'prohibited-fields',
        description: 'TESTIMONY_PROHIBITED_FIELDS denylist for logs and public artefacts.',
        codeRef: {
          path: 'packages/civic-integrity/src/testimony/prohibited-fields.ts',
          line: 37,
          note: 'TESTIMONY_PROHIBITED_FIELDS',
        },
        testFiles: Object.freeze(['packages/civic-integrity/tests/wave10-foundation.test.ts']),
      },
    ]),
    parameters: Object.freeze([
      {
        parameterId: 'custodian-jurisdiction-matrix',
        description: 'Five custodian jurisdictions and contractual holds (ADR-0058 activation prerequisites).',
        legalReviewState: 'RESEARCH_REQUIRED',
        codeRef: {
          path: 'docs/architecture/adr/ADR-0058-skyrey-threshold-testimony-vault.md',
          line: 86,
          note: 'Activation prerequisites',
        },
      },
    ]),
  }),
]);

export const COUNSEL_PACK_TOPIC_IDS = Object.freeze(COUNSEL_PACK_TOPICS.map((t) => t.topicId));

export function findCounselPackTopic(topicId: string): CounselPackTopic | null {
  return COUNSEL_PACK_TOPICS.find((t) => t.topicId === topicId) ?? null;
}