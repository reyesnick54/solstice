#!/usr/bin/env node
/**
 * SFF 3.0 baseline audit artifact generator.
 * Evidence-only: reads manifest, package.json workspaces, and test file counts.
 * Does not mutate application code or enable production.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs/architecture/sff-3.0");

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function auditedCommit() {
  return execSync("git rev-parse HEAD", { cwd: ROOT, encoding: "utf8" }).trim();
}

function listTestFiles() {
  const tests = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (/\.test\.(ts|mjs|js)$/.test(ent.name)) tests.push(path.relative(ROOT, p));
    }
  }
  walk(path.join(ROOT, "tests"));
  for (const pkg of fs.readdirSync(path.join(ROOT, "packages"), { withFileTypes: true })) {
    if (!pkg.isDirectory()) continue;
    const src = path.join(ROOT, "packages", pkg.name, "src");
    if (!fs.existsSync(src)) continue;
    walk(src);
  }
  return tests;
}

/** @type {Record<string, { capabilityIds: string[], familyRelevance: { ATLAS: string, PRISM: string, NEXUS: string } }>} */
const AUDIT_SYSTEMS = {
  "sunrey-blockchain-consensus": {
    capabilityIds: [
      "sunrey-chain",
      "sunrey-blockchain-architecture",
      "blockchain-consensus",
      "blockchain-protocol",
      "sunrey-local-node",
      "sunrey-p2p",
      "sunrey-validators",
      "blockchain-runtime",
    ],
    familyRelevance: {
      ATLAS: "Primary — trusted ledger anchoring and finality",
      PRISM: "Settlement finality binding for rail reconciliation",
      NEXUS: "Cross-network signaling and attestation transport",
    },
  },
  "native-sunrey-moonrey-coins": {
    capabilityIds: [
      "sunrey-coin",
      "sunrey-native-assets",
      "moonrey-issuance-engine",
      "sunrey-monetary-constitution",
    ],
    familyRelevance: {
      ATLAS: "Supply book and issuance parameter integrity",
      PRISM: "Native-asset settlement legs",
      NEXUS: "Exchange and capacity-market asset signaling",
    },
  },
  "monetary-policy-economic-constitution": {
    capabilityIds: [
      "sunrey-monetary-constitution",
      "sunrey-dual-economy-simulator",
      "sunrey-economic-stress-lab",
      "sunrey-production-economic-parameters",
    ],
    familyRelevance: {
      ATLAS: "Constitutional invariants for ledger posting",
      PRISM: "Corridor and issuance policy filters",
      NEXUS: "Market and oracle policy signaling",
    },
  },
  "universal-ledger-accounting": {
    capabilityIds: ["ledger", "money", "domain", "banking-core", "accounts-service"],
    familyRelevance: {
      ATLAS: "Core authoritative journal",
      PRISM: "Fiat leg posting for payments",
      NEXUS: "Read models must not supersede ledger",
    },
  },
  "banking-money-fabric": {
    capabilityIds: ["banking-core", "accounts-service", "treasury", "cards"],
    familyRelevance: {
      ATLAS: "Double-entry customer positions",
      PRISM: "Account orchestration for rails",
      NEXUS: "BFF account projections",
    },
  },
  "payment-orchestration-fx": {
    capabilityIds: [
      "payments",
      "fx",
      "rail-adapters",
      "sunrey-banking-payment-provider-candidates",
    ],
    familyRelevance: {
      ATLAS: "Kernel-gated settlement posting",
      PRISM: "Primary owner family",
      NEXUS: "Payment status events",
    },
  },
  "provider-runtime-adapters": {
    capabilityIds: [
      "sunrey-provider-runtime",
      "sunrey-production-provider-binding",
      "sunrey-provider-certification",
      "sunrey-production-provider-credential-plane",
    ],
    familyRelevance: {
      ATLAS: "Credential envelope without raw secrets",
      PRISM: "Rail and FX adapter hosting",
      NEXUS: "Provider health signaling",
    },
  },
  "exchange-custody-wallet": {
    capabilityIds: [
      "sunrey-exchange",
      "custody",
      "sunrey-sovereign-wallets",
      "sunrey-wallet-security",
      "sunrey-mobile-wallet-sync",
      "sunrey-exchange-native-settlement",
      "sunrey-institutional-custody",
    ],
    familyRelevance: {
      ATLAS: "Atomic DVP target; partial today",
      PRISM: "Custody withdrawal rails",
      NEXUS: "Market data and order signaling",
    },
  },
  "compliance-kernel": {
    capabilityIds: ["kernel", "policy-engine", "compliance-screening", "regulatory-digital-twin"],
    familyRelevance: {
      ATLAS: "Pre-posting proof gate",
      PRISM: "Corridor and AML filters",
      NEXUS: "Decision events to subscribers",
    },
  },
  "execution-authority": {
    capabilityIds: ["permissions", "kernel"],
    familyRelevance: {
      ATLAS: "Required for every journal mutation",
      PRISM: "Required for payment mutation",
      NEXUS: "Agents never receive EA",
    },
  },
  "identity-permissions-capabilities": {
    capabilityIds: ["identity", "permissions", "consent", "purpose-firewall"],
    familyRelevance: {
      ATLAS: "Actor context on intents",
      PRISM: "Beneficiary and corridor authority",
      NEXUS: "API capability tokens",
    },
  },
  "helios-financial-agents": {
    capabilityIds: [
      "growth-orchestrator",
      "personal-economy-agent",
      "sunrey-user-agent-mandates",
      "sunrey-ai-runtime",
    ],
    familyRelevance: {
      ATLAS: "Proposal-only; no ledger path",
      PRISM: "Helios execution-connectivity under platform/custody",
      NEXUS: "Routing and TCA signaling",
    },
  },
  "hin-and-vault": {
    capabilityIds: [
      "sunrey-human-information-network",
      "personal-data-vault",
      "information-market",
      "sunrey-hin-contribution-integration",
    ],
    familyRelevance: {
      ATLAS: "Off-ledger sensitive payloads",
      PRISM: "Consent-gated data for KYC",
      NEXUS: "Information rights marketplace events",
    },
  },
  "economic-awareness-fabric": {
    capabilityIds: [
      "sunrey-economic-data-connector-runtime",
    ],
    packageEvidence: [
      "packages/economic-awareness-fabric/src/index.ts",
      "packages/sunrey-chain/src/economic-awareness-fabric",
    ],
    familyRelevance: {
      ATLAS: "Non-authoritative observations",
      PRISM: "FX/oracle reference inputs",
      NEXUS: "Primary — federated economic signaling",
    },
  },
  "evidence-vault-commitments": {
    capabilityIds: ["evidence", "sunrey-formal-assurance"],
    familyRelevance: {
      ATLAS: "Hash-chained audit trail",
      PRISM: "Payment decision sealing",
      NEXUS: "Event provenance cross-check",
    },
  },
  "productive-capacity-moonrey-infrastructure": {
    capabilityIds: [
      "sunrey-productive-capacity",
      "moonrey-policy-governance",
      "sunrey-production-oracles",
      "sunrey-unified-economic-data-fabric",
    ],
    familyRelevance: {
      ATLAS: "GPUV settlement not production-active",
      PRISM: "Productive measurement adapters",
      NEXUS: "Oracle mesh signaling",
    },
  },
  "postgresql-persistence": {
    capabilityIds: ["persistence", "event-fabric"],
    familyRelevance: {
      ATLAS: "Ledger/evidence durability",
      PRISM: "Payment outbox",
      NEXUS: "Inbox/replay for webhooks",
    },
  },
  "consumer-bff-enterprise-api": {
    capabilityIds: ["sunrey-consumer-bff", "sunrey-developer-sdk", "sunrey-developer-platform"],
    familyRelevance: {
      ATLAS: "Must not bypass Kernel for mutations",
      PRISM: "Payment API orchestration",
      NEXUS: "Primary HTTP/event surfaces",
    },
  },
  "cryptographic-pq-architecture": {
    capabilityIds: ["security", "crypto-suite-registry", "sunrey-pqc-testnet", "sunrey-root-of-trust"],
    familyRelevance: {
      ATLAS: "Journal and EA signatures",
      PRISM: "TLS and rail credential envelopes",
      NEXUS: "Wallet and session crypto",
    },
  },
  "messaging-event-infrastructure": {
    capabilityIds: ["events", "event-fabric"],
    familyRelevance: {
      ATLAS: "Post-mutation domain events",
      PRISM: "Payment lifecycle webhooks",
      NEXUS: "Unified signaling backbone",
    },
  },
  "ci-cd-hetzner-deployment": {
    capabilityIds: ["architecture-linting", "sunrey-testnet-rc"],
    familyRelevance: {
      ATLAS: "Kernel gating in CI",
      PRISM: "Provider conformance jobs",
      NEXUS: "Sandbox deploy acceptance",
    },
  },
};

function capabilityMap(manifest) {
  const byId = new Map();
  for (const c of manifest.capabilities ?? []) byId.set(c.id, c);
  return byId;
}

function packageByPath(manifest, ownerPath) {
  return (manifest.packages ?? []).find((p) => p.id === ownerPath || p.path === ownerPath);
}

function classifyImplementationStatus(cap, pkg) {
  if (!cap) return "absent";
  if (cap.status === "SUPERSEDED") return "superseded";
  const notes = `${cap.notes ?? ""} ${pkg?.notes ?? ""}`.toLowerCase();
  if (cap.id === "blockchain-runtime" && cap.status === "PARTIAL") return "partial";
  if (
    notes.includes("simulation") ||
    notes.includes("fixture") ||
    notes.includes("sandbox") ||
    notes.includes("not live") ||
    notes.includes("production remains inactive")
  ) {
    return cap.status === "IMPLEMENTED" ? "simulated" : "partial";
  }
  if (cap.status === "PARTIAL") return "partial";
  if (cap.status === "PLANNED") return "planned";
  if (cap.status === "IMPLEMENTED") return "implemented";
  return String(cap.status ?? "unknown").toLowerCase();
}

function countTestsForOwner(ownerPath, allTests) {
  const slug = ownerPath.replace(/^packages\//, "").replace(/^services\//, "");
  const patterns = [slug, ownerPath.replace(/\//g, "-"), ownerPath.split("/").pop()];
  let n = 0;
  const samples = [];
  for (const t of allTests) {
    const base = path.basename(t);
    if (patterns.some((p) => t.includes(p) || base.includes(p))) {
      n++;
      if (samples.length < 5) samples.push(t);
    }
  }
  return { count: n, samples };
}

function buildSystemsInventory(manifest, allTests) {
  const caps = capabilityMap(manifest);
  const systems = [];
  for (const [id, spec] of Object.entries(AUDIT_SYSTEMS)) {
    const capabilities = spec.capabilityIds.map((cid) => {
      const cap = caps.get(cid);
      const owner = cap?.owner ?? null;
      const pkg = owner ? packageByPath(manifest, owner) : null;
      const testInfo = owner ? countTestsForOwner(owner, allTests) : { count: 0, samples: [] };
      return {
        capabilityId: cid,
        owner,
        manifestStatus: cap?.status ?? "ABSENT",
        implementationClass: classifyImplementationStatus(cap, pkg),
        protected: cap?.protected ?? false,
        evidence: {
          manifestEntry: `docs/architecture/manifest.json#capabilities.${cid}`,
          ownerPackageJson: owner ? `${owner}/package.json` : null,
          canonicalPaths: pkg?.notes?.match(/packages\/[^\s]+/g)?.slice(0, 3) ?? [],
        },
        tests: testInfo,
        securityBoundary:
          pkg?.kernelAuthorizationRequired || pkg?.executionAuthorityRequired
            ? "Kernel + Execution Authority for mutations"
            : pkg?.financialStateMutation
              ? "Financial mutation — verify gating"
              : "Read-only or non-authoritative",
      };
    });
    const worst = capabilities.reduce((a, c) => {
      const rank = {
        absent: 0,
        planned: 1,
        partial: 2,
        simulated: 3,
        implemented: 4,
        superseded: 2,
      };
      return rank[c.implementationClass] < rank[a] ? c.implementationClass : a;
    }, "implemented");
    systems.push({
      systemId: id,
      capabilities,
      aggregateImplementationClass: worst,
      sff3FamilyRelevance: spec.familyRelevance,
    });
  }
  return systems;
}

function buildWorkPackages() {
  /** 60 work packages: 20 ATLAS, 20 PRISM, 20 NEXUS — SFF 3.0 program decomposition */
  const families = [
    {
      family: "ATLAS",
      title: "Adaptive Trusted Ledger & Atomic Settlement",
      items: [
        "Ledger journal invariant hardening and compensating-entry patterns",
        "Execution Authority verification audit across all mutators",
        "Evidence Vault persistence and cross-service sealing",
        "Atomic exchange–ledger DVP integration (replace in-memory settlement ports)",
        "Custody journal alignment with canonical Ledger.postJournal",
        "Holds and available-funds PostgreSQL durability",
        "SunRey Chain Rust consensus ↔ application evidence binding",
        "Block finality receipts for settlement reconciliation",
        "Native asset supply book integrity monitors",
        "Chunk 71 monetary constitution regression suite extension",
        "Formal assurance hooks for ledger posting (TLA+ continuity)",
        "Crash recovery and ledger rehydration qualification",
        "Double-entry balance read model certification",
        "Settlement idempotency keys across accounts and exchange",
        "Treasury vs customer ledger boundary enforcement",
        "Access Fabric commitments without title conveyance",
        "Production economic parameter registry (read-only governance)",
        "Launch-freeze hash binding for economics (no activation)",
        "Post-genesis staged activation gates (rehearsal only)",
        "ATLAS integration test harness (wallet–ledger–exchange)",
      ],
    },
    {
      family: "PRISM",
      title: "Programmable Rail Integration & Settlement Mechanism",
      items: [
        "RailAdapter conformance expansion (sandbox fixtures)",
        "FX quote rationality and stale-quote guards",
        "Cross-border corridor Kernel policy matrix",
        "Payment orchestration outbox to PostgreSQL",
        "Beneficiary change prohibition (agent and API)",
        "Card network simulation to certification harness",
        "Chunk 151 provider candidate onboarding packets",
        "Provider runtime credential envelope (Chunk 149)",
        "Travel Rule simulation to custody handoff",
        "AML/KYC fixture to Kernel screening pipeline",
        "Payment reconciliation batch jobs",
        "Rail selection regulatory filter (not score)",
        "Sandbox HTTP transport fail-closed verification",
        "Banking accounts HTTP surface behind Kernel",
        "Fee assessment and reversal journal patterns",
        "Multi-currency position reporting",
        "Production provider binding rehearsal (Chunk 162)",
        "Operating scope matrix consumption (Chunk 161)",
        "External evidence registry binding (Chunk 160)",
        "PRISM end-to-end sandbox payment qualification",
      ],
    },
    {
      family: "NEXUS",
      title: "Network for Economic Exchange & Unified Signaling",
      items: [
        "Domain event schema versioning and compatibility gates",
        "Transactional outbox/inbox replay qualification",
        "Consumer BFF Kernel-gated mutation paths",
        "Enterprise /api/v1 contract vs accounts runtime gap closure",
        "Webhook delivery and dead-letter operations",
        "Exchange consumer quote and trade APIs hardening",
        "Market surveillance case proposal pipeline",
        "Economic Awareness Fabric observation envelopes",
        "Oracle mesh read models (non-minting)",
        "HIN rights engine and contribution adapter",
        "Personal Data Vault encryption boundaries",
        "AI runtime inference-only enforcement",
        "SunRey Agent ProposalGate qualification",
        "Helios execution-connectivity simulation boundaries",
        "SDK developer platform sandbox credentials",
        "Public data plane and explorer non-authoritative UI",
        "P2P signaling for testnet (not production)",
        "CI seven-stage gate maintenance for NEXUS APIs",
        "Hetzner sandbox deploy acceptance automation",
        "NEXUS cross-service signaling integration tests",
      ],
    },
  ];
  const workPackages = [];
  let n = 1;
  for (const fam of families) {
    for (const title of fam.items) {
      workPackages.push({
        id: `SFF3-WP-${String(n).padStart(3, "0")}`,
        family: fam.family,
        title,
        program: fam.title,
      });
      n++;
    }
  }
  return workPackages;
}

function classifyWorkPackage(wp, systems, manifest) {
  const t = wp.title.toLowerCase();
  const reuse = [
    "ledger",
    "execution authority",
    "evidence vault",
    "kernel",
    "compliance",
    "monetary constitution",
    "outbox",
    "proposalgate",
    "railadapter",
    "chunk 71",
    "chunk 149",
    "chunk 160",
    "chunk 161",
    "chunk 151",
    "chunk 162",
  ];
  const hardening = ["hardening", "audit", "invariant", "regression", "fail-closed", "prohibition", "enforcement", "qualification", "certification", "gates", "monitor"];
  const integration = ["integration", "alignment", "dvp", "binding", "gap closure", "postgresql", "harness", "pipeline", "consumption", "handoff"];
  const extension = ["expansion", "extension", "schema versioning", "replay", "operations", "automation", "read models"];

  let classification = "extension";
  if (reuse.some((k) => t.includes(k))) classification = "reuse";
  else if (hardening.some((k) => t.includes(k))) classification = "hardening";
  else if (integration.some((k) => t.includes(k))) classification = "integration";

  const ownerHints = [];
  if (t.includes("ledger") || t.includes("journal") || t.includes("double-entry"))
    ownerHints.push("packages/ledger", "services/accounts");
  if (t.includes("exchange") || t.includes("dvp") || t.includes("custody"))
    ownerHints.push("packages/sunrey-exchange", "packages/custody");
  if (t.includes("payment") || t.includes("rail") || t.includes("fx") || t.includes("corridor"))
    ownerHints.push("packages/payments");
  if (t.includes("event") || t.includes("webhook") || t.includes("outbox") || t.includes("signaling"))
    ownerHints.push("packages/events");
  if (t.includes("api") || t.includes("bff") || t.includes("sdk"))
    ownerHints.push("services/api", "packages/sunrey-sdk");
  if (t.includes("chain") || t.includes("consensus") || t.includes("finality"))
    ownerHints.push("packages/sunrey-chain");
  if (t.includes("kernel") || t.includes("aml") || t.includes("kyc") || t.includes("screening"))
    ownerHints.push("packages/kernel");
  if (t.includes("agent") || t.includes("helios") || t.includes("ai runtime"))
    ownerHints.push("packages/sunrey-agent", "packages/platform");
  if (t.includes("hin") || t.includes("vault") || t.includes("data vault"))
    ownerHints.push("packages/information-market", "packages/personal-data-vault");
  if (t.includes("oracle") || t.includes("economic awareness"))
    ownerHints.push("packages/economic-awareness-fabric", "packages/sunrey-chain");
  if (t.includes("hetzner") || t.includes("ci "))
    ownerHints.push(".github/workflows", "docs/deployment");

  return {
    ...wp,
    classification,
    recommendedAction: classification === "reuse" ? "Extend canonical owner; do not replace" : classification,
    canonicalOwnerHints: [...new Set(ownerHints)],
    environmentConstraint: "simulation",
    productionActivation: false,
  };
}

function buildGapMatrix(family, systems, workPackages) {
  const familyWps = workPackages.filter((w) => w.family === family);
  const gaps = [];
  for (const wp of familyWps) {
    const related = systems.filter((s) =>
      Object.values(s.sff3FamilyRelevance).some((v) => v.toLowerCase().includes(family.toLowerCase()) || true),
    );
    gaps.push({
      workPackageId: wp.id,
      title: wp.title,
      classification: wp.classification,
      currentBaseline: "See sff-3.0-capability-inventory.json systems[] and manifest capabilities",
      gapType:
        wp.classification === "integration"
          ? "wiring"
          : wp.classification === "hardening"
            ? "assurance"
            : wp.classification === "reuse"
              ? "leverage"
              : "capability-extension",
      duplicateAuthorityRisk: false,
      replaceCanonicalSystem: false,
    });
  }
  return { family, schemaVersion: 1, workPackages: gaps };
}

function buildDependencyGraph(manifest) {
  const nodes = [];
  const edges = [];
  for (const pkg of manifest.packages ?? []) {
    if (pkg.kind !== "package" && pkg.kind !== "service") continue;
    nodes.push({ id: pkg.id, kind: pkg.kind, status: pkg.status });
    for (const dep of pkg.allowedDependencies ?? []) {
      edges.push({ from: pkg.id, to: dep, type: "allowedDependency" });
    }
  }
  return {
    schemaVersion: 1,
    nodeCount: nodes.length,
    edgeCount: edges.length,
    nodes,
    edges,
    notes: "Edges are manifest-declared allowedDependencies only, not runtime import graph.",
  };
}

function buildSecurityRegulatoryRegister() {
  return {
    schemaVersion: 1,
    environment: "simulation",
    liveFlagsEnabled: false,
    dependencies: [
      {
        id: "kernel-six-proofs",
        owner: "packages/kernel",
        regulatoryRole: "Policy and compliance gate before Execution Authority",
        evidence: ["packages/kernel/src/kernel.ts", "tests/phase-1-exit-criterion.test.ts"],
        productionReady: false,
        sff3Relevance: { ATLAS: true, PRISM: true, NEXUS: true },
      },
      {
        id: "execution-authority-hmac",
        owner: "packages/permissions",
        regulatoryRole: "Scoped signed permission for consequential mutations",
        evidence: ["packages/permissions/src/execution-authority.ts", "scripts/check-kernel-gating.mjs"],
        productionReady: false,
        sff3Relevance: { ATLAS: true, PRISM: true, NEXUS: false },
      },
      {
        id: "chunk-161-operating-scope",
        owner: "packages/sunrey-chain/src/mainnet/operating-scope",
        regulatoryRole: "Jurisdiction and corridor eligibility matrix; unknown disabled",
        evidence: ["docs/compliance/chunk-161-operating-scope-matrix.md"],
        productionReady: false,
        sff3Relevance: { ATLAS: false, PRISM: true, NEXUS: true },
      },
      {
        id: "travel-rule-simulation",
        owner: "packages/custody",
        regulatoryRole: "Travel Rule simulation only",
        evidence: ["packages/custody/package.json", "tests/phase-d-custody.test.ts"],
        productionReady: false,
        sff3Relevance: { ATLAS: false, PRISM: true, NEXUS: false },
      },
      {
        id: "market-surveillance",
        owner: "packages/market-surveillance",
        regulatoryRole: "Deterministic alerts and case proposals; no auto-trade",
        evidence: ["packages/market-surveillance/src"],
        productionReady: false,
        sff3Relevance: { ATLAS: false, PRISM: false, NEXUS: true },
      },
      {
        id: "pqc-chunk-60-testnet",
        owner: "packages/security",
        regulatoryRole: "Post-quantum testnet CryptoSuite; not mainnet approval",
        evidence: ["docs/security/chunk-60-post-quantum-integration.md"],
        productionReady: false,
        sff3Relevance: { ATLAS: true, PRISM: true, NEXUS: true },
      },
    ],
    nonNegotiables: [
      "No second ledger",
      "No second blockchain",
      "No Kernel replacement",
      "No Execution Authority replacement",
      "No LIVE_* enablement in SFF 3.0 baseline audit",
    ],
  };
}

function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = readJson("docs/architecture/manifest.json");
  const authorityMap = readJson("docs/productization/sunrey-authority-map.json");
  const commit = auditedCommit();
  const allTests = listTestFiles();

  const systems = buildSystemsInventory(manifest, allTests);
  const workPackagesRaw = buildWorkPackages();
  const workPackages = workPackagesRaw.map((wp) => classifyWorkPackage(wp, systems, manifest));

  const inventory = {
    schemaVersion: 1,
    name: "sff-3.0-repository-capability-inventory",
    purpose:
      "SFF 3.0 engineering baseline audit. Machine-readable evidence map for ATLAS, PRISM, and NEXUS modernization.",
    auditedCommit: commit,
    auditedBranch: "main",
    auditTask: "SFF3-001",
    generatedAt: new Date().toISOString(),
    environment: "simulation",
    liveFlagsEnabled: false,
    manifestCapabilityCount: manifest.capabilities?.length ?? 0,
    packageCount: (manifest.packages ?? []).filter((p) => p.kind === "package").length,
    serviceCount: (manifest.packages ?? []).filter((p) => p.kind === "service").length,
    testFileCount: allTests.length,
    constitution: "docs/architecture/constitution.md",
    manifest: "docs/architecture/manifest.json",
    priorInventory: "docs/productization/sunrey-canonical-implementation-inventory.json",
    systems,
    duplicateAuthorityFindings: [
      {
        finding: "Exchange/custody in-memory coin/fiat ports vs Ledger.postJournal",
        severity: "integration-gap",
        evidence: "docs/productization/SUNREY_CANONICAL_IMPLEMENTATION_INVENTORY.md §3 SETTLEMENT ENTRIES",
        resolution: "integration — extend sunrey-exchange native settlement to ledger",
      },
      {
        finding: "SDK DevelopmentPlatform vs Kernel-gated accounts runtime",
        severity: "api-authority-split",
        evidence: "docs/productization/SUNREY_CANONICAL_IMPLEMENTATION_INVENTORY.md §1",
        resolution: "hardening — BFF must route mutations through services/accounts",
      },
      {
        finding: "TS wallet height++ vs Rust BFT consensus",
        severity: "simulation-double",
        evidence: "docs/productization/SUNREY_CANONICAL_IMPLEMENTATION_INVENTORY.md §3 CONSENSUS",
        resolution: "reuse — Rust node canonical; TS sim is test double only",
      },
      {
        finding: "Protocol treasury (chain) vs customer treasury (packages/treasury)",
        severity: "bounded-context",
        evidence: "docs/productization/sunrey-authority-map.json",
        resolution: "reuse — distinct owners; no merge",
      },
    ],
    productionReadinessLimitations: [
      "ENVIRONMENT=simulation; all LIVE_* flags false",
      "Regulated provider adapters are fixtures/sandbox only",
      "Exchange settlement not ledger-backed",
      "Holds ephemeral without PostgreSQL adapter",
      "blockchain-runtime PARTIAL (no WASM/EVM by design)",
      "Production mainnet/genesis ceremonies are rehearsal-only",
      "PRODUCTION_HSM_KMS_CONFIGURED=false",
    ],
  };

  fs.writeFileSync(path.join(OUT, "sff-3.0-capability-inventory.json"), JSON.stringify(inventory, null, 2) + "\n");

  for (const fam of ["ATLAS", "PRISM", "NEXUS"]) {
    const matrix = buildGapMatrix(fam, systems, workPackages);
    fs.writeFileSync(
      path.join(OUT, `${fam.toLowerCase()}-gap-matrix.json`),
      JSON.stringify(matrix, null, 2) + "\n",
    );
  }

  fs.writeFileSync(
    path.join(OUT, "authority-ownership-map.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        auditedCommit: commit,
        source: "docs/productization/sunrey-authority-map.json + docs/architecture/manifest.json",
        productionPosture: authorityMap.productionPosture,
        nonNegotiable: authorityMap.nonNegotiable,
        authorities: authorityMap.authorities,
        forbiddenParallelPackages: manifest.forbiddenPackages ?? [],
        sff3Guidance: "Extend listed owners only; forbiddenPackages must not be introduced.",
      },
      null,
      2,
    ) + "\n",
  );

  fs.writeFileSync(path.join(OUT, "dependency-graph.json"), JSON.stringify(buildDependencyGraph(manifest), null, 2) + "\n");
  fs.writeFileSync(
    path.join(OUT, "security-regulatory-register.json"),
    JSON.stringify(buildSecurityRegulatoryRegister(), null, 2) + "\n",
  );
  fs.writeFileSync(
    path.join(OUT, "work-package-recommendations.json"),
    JSON.stringify(
      {
        schemaVersion: 1,
        auditedCommit: commit,
        workPackageCount: workPackages.length,
        families: { ATLAS: 20, PRISM: 20, NEXUS: 20 },
        workPackages,
        summary: {
          reuse: workPackages.filter((w) => w.classification === "reuse").length,
          integration: workPackages.filter((w) => w.classification === "integration").length,
          hardening: workPackages.filter((w) => w.classification === "hardening").length,
          extension: workPackages.filter((w) => w.classification === "extension").length,
        },
      },
      null,
      2,
    ) + "\n",
  );

  console.log(`SFF 3.0 audit artifacts written to ${OUT}`);
  console.log(`Commit ${commit}; ${systems.length} systems; ${workPackages.length} work packages`);
}

main();