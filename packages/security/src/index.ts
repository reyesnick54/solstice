export {
  AES_256_GCM,
  AES_GCM_IV_BYTES,
  AES_GCM_KEY_BYTES,
  ALGORITHM_NOTES,
  ED25519,
  ENVELOPE_SCHEMA_VERSION,
  ENVELOPE_SCHEMA_VERSION_HYBRID_KEM_AAD,
  ENCRYPTION_ALGORITHMS,
  HASH_ALGORITHMS,
  HMAC_KEY_BYTES,
  HMAC_SHA256,
  SHA_256,
  SIGNING_ALGORITHMS,
  type EncryptionAlgorithm,
  type HashAlgorithm,
  type SigningAlgorithm,
} from './algorithms.ts';

export {
  ALGORITHM_FAMILIES,
  ALGORITHM_IDS,
  APPLICATION_MAC_ALGORITHM_ID,
  CLASSICAL_SIGNATURE_ALGORITHM_ID,
  SECP256K1_NOT_AN_ALIAS,
  STANDARDIZED_PQ_KEM_IDS,
  STANDARDIZED_PQ_SIGNATURE_IDS,
  assertAlgorithmId,
  canonicalPqAlgorithmId,
  isAlgorithmId,
  type AlgorithmId,
} from './algorithm-ids.ts';

export {
  FUTURE_PROVIDER_KINDS,
  PRODUCTION_ADAPTER_RULES,
  type FutureProviderAdapter,
  type FutureProviderKind,
} from './adapters.ts';

export {
  SECURITY_AUDIT_KINDS,
  auditFromMetadata,
  type SecurityAuditKind,
  type SecurityAuditPayload,
  type SecurityEventSink,
  type SecurityEvidenceSink,
} from './audit.ts';

export { systemSecurityClock, type SecurityClock } from './clock.ts';

export {
  aesGcmDecrypt,
  aesGcmEncrypt,
  generateDek,
  openEnvelope,
  sealEnvelope,
  unwrapDek,
  wrapDek,
  type DataKey,
  type EncryptedEnvelope,
} from './envelope.ts';

export {
  aesGcmDecryptWithAadCommit,
  aesGcmEncryptWithAadCommit,
  type AeadCommitCiphertext,
} from './envelope-aead-commit.ts';

export {
  GF256_PRIMITIVE_POLY,
  gf256Add,
  gf256Div,
  gf256EvalPoly,
  gf256Inv,
  gf256Mul,
  gf256Pow,
} from './gf256.ts';

export {
  shamirCombineShares,
  shamirSplitSecret,
  type RandomBytePort,
  type ShamirShareSet,
} from './shamir.ts';

export {
  SECURITY_FAILURE_CODES,
  SecurityError,
  securityErr,
  securityOk,
  unwrapSecurity,
  type SecurityFailure,
  type SecurityFailureCode,
  type SecurityResult,
} from './errors.ts';

export { sha256Hex } from './hash.ts';

export {
  CIVIC_BBS_CIPHERSUITE,
  civicBbsDerivePresentation,
  civicBbsPublicKeyHex,
  civicBbsSignMessages,
  civicBbsVerifyPresentation,
  civicBbsVerifySignedCredential,
  generateCivicBbsIssuerKeyPair,
  type CivicBbsKeyPair,
  type CivicBbsPresentation,
  type CivicBbsSignedCredential,
} from './bbs/civic-bbs.ts';

export {
  BLIND_RSA_MODULUS_BITS,
  BLIND_RSA_PREPARE_PREFIX_BYTES,
  SUITE_SUNREY_RSABSSA_SHA384_PSS_RANDOMIZED_V1,
  blindRsaBlind,
  blindRsaBlindSign,
  blindRsaFinalize,
  blindRsaPrepare,
  blindRsaPreparedPayload,
  blindRsaVerify,
  generateBlindRsaKeyPair,
  importBlindRsaPublicKey,
  type BlindRsaKey,
  type BlindRsaKeyPair,
} from './blind-rsa/blind-rsa.ts';

export { hmacSha256Hex, verifyHmacSha256Hex, type HmacSignature } from './hmac.ts';

export {
  SERVICE_CAPABILITIES,
  SERVICE_ROLES,
  ServiceIdentityRegistry,
  assertServiceCapability,
  isCredentialExpired,
  type ServiceCapability,
  type ServiceIdentity,
  type ServiceRole,
} from './identity.ts';

export {
  KEY_STATUSES,
  assertTransition,
  canSignOrEncrypt,
  canVerifyOrDecrypt,
  canTransition,
  isKeyStatus,
  isTerminalStatus,
  type KeyStatus,
} from './lifecycle.ts';

export {
  ASSURANCE_KEY_LIFECYCLE_STATES,
  ASSURANCE_TO_CANONICAL_STATUS,
  allAssuranceStatesMapToCanonical,
  assertAssuranceTransition,
  assuranceSignAllowed,
  assuranceVerifyAllowed,
  canAssuranceTransition,
  canonicalStatusFromAssurance,
  isAssuranceKeyLifecycleState,
  type AssuranceKeyLifecycleState,
} from './assurance-key-lifecycle.ts';

export { freezeKeyMetadata, type KeyMetadata, type KeyVersionRef } from './metadata.ts';

export type {
  DataKeyHandle,
  KeyProvider,
  PublicKeyMaterial,
  Signature,
} from './provider.ts';

export {
  APPLICATION_KEY_PURPOSES,
  CHAIN_KEY_PURPOSES,
  CHAIN_PURPOSE_DEFAULT_SUITE,
  KEY_PURPOSES,
  PURPOSE_ALGORITHMS,
  assertKeyPurpose,
  isApplicationKeyPurpose,
  isChainKeyPurpose,
  isKeyPurpose,
  type ApplicationKeyPurpose,
  type ChainKeyPurpose,
  type KeyPurpose,
} from './purposes.ts';

export {
  CRYPTO_ENVIRONMENTS,
  CryptoSuiteRegistry,
  SUITE_LIFECYCLE_STATES,
  SUITE_SUNREY_APP_HMAC_V1,
  SUITE_SUNREY_ED25519_DEPRECATED,
  SUITE_SUNREY_ED25519_V1,
  SUITE_SUNREY_ED25519_VERIFY_ONLY,
  SUITE_SUNREY_HYBRID_ED25519_MLDSA_V1,
  SUITE_SUNREY_HYBRID_SIM_V1,
  SUITE_SUNREY_MLDSA_65_V1,
  SUITE_SUNREY_MLKEM_768_V1,
  SUITE_SUNREY_SLHDSA_V1,
  createDefaultCryptoSuiteRegistry,
  createTestCryptoSuiteRegistry,
  cryptoSuiteId,
  defaultCryptoSuites,
  freezeCryptoSuite,
  isSuiteLifecycleState,
  testFixtureCryptoSuites,
  type CryptoEnvironment,
  type CryptoSuite,
  type CryptoSuiteId,
  type SuiteLifecycleState,
  type VerificationGracePolicy,
} from './crypto-suite.ts';

export {
  HYBRID_COMBINERS,
  HYBRID_VERIFICATION_POLICIES,
  KEY_LIFECYCLE_STATES,
  freezeHybridSignatureDescriptor,
  freezePublicKeyDescriptor,
  freezeSignatureDescriptor,
  isKeyLifecycleState,
  keyId,
  keyVersion,
  type HybridCombiner,
  type HybridSignatureDescriptor,
  type HybridVerificationPolicy,
  type KemObjectDescriptor,
  type KeyId,
  type KeyLifecycleState,
  type KeyVersion,
  type PublicKeyDescriptor,
  type SignatureDescriptor,
} from './crypto-descriptors.ts';

export {
  SIGNED_BINDING_SCHEMA_VERSION,
  bindingDigest,
  createSignedBinding,
  encodeSignedBinding,
  payloadHash,
  type SignedBinding,
} from './crypto-binding.ts';

export { signHybrid, verifyHybrid, type HybridSignInput } from './crypto-hybrid.ts';

export {
  generateHybridKemKeyPair,
  openEnvelopeHybridKem,
  openEnvelopeHybridKemWithClassicalOnlyMaster,
  sealEnvelopeHybridKem,
  type HybridKemEncryptedEnvelope,
  type HybridKemKeyPair,
} from './envelope-hybrid-kem.ts';

export {
  aesGcmDecryptWithAssociatedData,
  aesGcmEncryptWithAssociatedData,
} from './aes-gcm-aad.ts';

export {
  openHybridKemRecipientEnvelope,
  sealToHybridKemRecipient,
  type HybridKemAadEncryptedEnvelope,
} from './envelope-hybrid-kem-aad.ts';

export {
  testimonyDataKeyCommitment,
  verifyTestimonyDataKeyCommitment,
} from './testimony-key-commitment.ts';

export {
  AEAD_HMAC_COMMITMENT_ALGORITHM,
  openAeadHmacCommitment,
  sealAeadHmacCommitment,
  type AeadHmacCommitmentV1,
} from './aead-hmac-commitment.ts';

export {
  rfc9162ConsistencyProof,
  rfc9162InclusionProof,
  rfc9162LeafDigestHex,
  rfc9162MerkleRoot,
  rfc9162VerifyInclusion,
  type Rfc9162ConsistencyProof,
  type Rfc9162InclusionProof,
} from './rfc9162-merkle.ts';

export {
  gf256Add,
  gf256Div,
  gf256Mul,
  shamirCombineGf256,
  shamirSplitGf256,
  type ShamirShareV1,
  type ShamirSplitInput,
} from './shamir-gf256.ts';

export { shamirProactiveRenewGf256, type ShamirRenewInput } from './shamir-share-renewal.ts';

export {
  CRYPTO_POLICY_ENGINE_ID,
  CRYPTO_POLICY_MUTATION_API,
  CRYPTO_POLICY_OUTCOMES,
  CRYPTO_POLICY_REASON_CODES,
  canOriginate,
  evaluateCryptoPolicy,
  type CryptoActorType,
  type CryptoPolicyDecision,
  type CryptoPolicyInput,
  type CryptoPolicyOutcome,
  type CryptoPolicyReasonCode,
} from './crypto-policy.ts';

export {
  CRYPTO_MIGRATION_STATES,
  HYBRID_REQUIRED_ROLES,
  INITIAL_CRYPTO_MIGRATION_STATE,
  MIGRATION_TRANSITION_OWNER,
  isCryptoMigrationState,
  type CryptoMigrationState,
} from './crypto-migration.ts';

export {
  FORBIDDEN_PRIVATE_KEY_SURFACES,
  PRIVATE_KEY_FIELD_NAMES,
  assertNoPrivateKeyMaterial,
  findPrivateKeyLeakage,
  rejectErrorWithSecret,
  safePublicLog,
} from './crypto-leakage.ts';

export { CRYPTO_PROVIDER_PERMIT, PROVIDER_ONLY_FILES, assertProviderPermit } from './crypto-guard.ts';

export type {
  GeneratedKeyPair,
  KemProvider,
  ProviderCatalog,
  SharedSecretHandle,
  SignatureProvider,
} from './crypto-providers.ts';

export {
  ED25519_ENVIRONMENT_LABEL,
  ED25519_PROVIDER_ID,
  ED25519_PUBLIC_KEY_BYTES,
  ED25519_SECRET_KEY_BYTES,
  ED25519_SIGNATURE_BYTES,
  Ed25519SignatureProvider,
  createEd25519SignatureProvider,
} from './ed25519-provider.ts';

export {
  SIMULATION_PQ_ENVIRONMENT_LABEL,
  SIMULATION_PQ_PROVIDER_ID,
  SimulationPqKemProvider,
  SimulationPqSignatureProvider,
  createSimulationPqKemProvider,
  createSimulationPqSignatureProvider,
} from './pq-simulation-provider.ts';

export {
  SecurityProviderCatalog,
  createFailClosedPqCatalog,
  createSecurityProviderCatalog,
} from './provider-catalog.ts';

export { PQC_LIBRARY_SELECTION } from './pqc-library-selection.ts';

export {
  ML_DSA_65_V1,
  ML_KEM_768_V1,
  NOBLE_PQ_ENVIRONMENT_LABEL,
  NOBLE_PQ_PROVIDER_ID,
  SLH_DSA_SHA2_128S_V1,
  STANDARDIZED_PQ_ZEROIZATION_NOTE,
  StandardizedMlKemProvider,
  StandardizedPqSignatureProvider,
  createMlDsa65Provider,
  createMlKem768Provider,
  createSlhDsaSha2128sProvider,
} from './pq-provider.ts';

export {
  HYBRID_ENCODING_VERSION,
  decodeHybridComponent,
  encodeHybridComponent,
  isHybridEncoded,
} from './pq-encoding.ts';

export {
  MAX_HYBRID_ENVELOPE_BYTES,
  MAX_P2P_PQ_MESSAGE_BYTES,
  MAX_PQ_PUBLIC_KEY_BYTES,
  MAX_PQ_SIGNATURE_BYTES,
  MAX_REMOTE_SIGNER_SIGNATURE_BYTES,
  ML_DSA_65_V1_PUBLIC_KEY_BYTES,
  ML_DSA_65_V1_SECRET_KEY_BYTES,
  ML_DSA_65_V1_SEED_BYTES,
  ML_DSA_65_V1_SIGNATURE_BYTES,
  ML_KEM_768_V1_CIPHERTEXT_BYTES,
  ML_KEM_768_V1_PUBLIC_KEY_BYTES,
  ML_KEM_768_V1_SECRET_KEY_BYTES,
  ML_KEM_768_V1_SEED_BYTES,
  ML_KEM_768_V1_SHARED_SECRET_BYTES,
  SLH_DSA_SHA2_128S_V1_PUBLIC_KEY_BYTES,
  SLH_DSA_SHA2_128S_V1_SECRET_KEY_BYTES,
  SLH_DSA_SHA2_128S_V1_SEED_BYTES,
  SLH_DSA_SHA2_128S_V1_SIGNATURE_BYTES,
} from './pq-sizes.ts';

export {
  TESTNET_HYBRID_MIGRATION_SCHEDULE,
  historicalVerifyAllowed,
  migrationStateAtHeight,
  policyAcceptedSuites,
  roleAcceptsSuiteForSign,
  type HeightActivatedCryptoSchedule,
} from './crypto-height-policy.ts';

export {
  LOCAL_TEST_PQ_ENVIRONMENT_LABEL,
  LOCAL_TEST_PQ_SIGNER_ID,
  LocalTestPqSigningProvider,
  createLocalTestPqSigningProvider,
} from './local-test-pq-signer.ts';

export { CRYPTOGRAPHIC_INVENTORY } from './crypto-inventory.ts';

export { RFC8032_ED25519_TEST1, RFC8032_ED25519_TEST3, RFC8032_ED25519_VECTORS } from './ed25519-vectors.ts';

export { runCryptoBenchmarks, type BenchmarkRow } from './crypto-benchmark.ts';

export {
  SIGNATURE_DOMAINS,
  SIGNATURE_DOMAIN_VALUES,
  consensusDomainForMessageType,
  encodeSignatureDomainCommit,
  isSignatureDomain,
  type SignatureDomain,
} from './signature-domains.ts';

export {
  BLOCKCHAIN_KEY_BACKEND_KINDS,
  DevelopmentSoftwareBlockchainKeyProvider,
  UnavailableBlockchainKeyProvider,
  createBlockchainKeyProvider,
  type BlockchainKeyBackendKind,
  type BlockchainKeyHandle,
  type BlockchainKeyProvider,
  type BlockchainKeyProviderFactoryInput,
  type BlockchainKeyRotationEvent,
  type BlockchainSignRequest,
  type DevelopmentSoftwareKeyEntry,
} from './blockchain-key-provider.ts';

export { signWithSuite, verifyWithSuite, type SuiteSignRequest } from './suite-signer.ts';

export {
  newCorrelationId,
  newSecurityToken,
  safeEqual,
  safeEqualHex,
  secureRandomBytes,
  secureRandomHex,
  type IdentifierKind,
  type RandomBytesPort,
} from './random.ts';

export { GF256_IRREDUCIBLE, gf256Inv, gf256Pow, gf256Sub } from './shamir/gf256.ts';

export {
  shamirCombineShares,
  shamirEvalPolynomialAt,
  shamirLagrangeCoefficientAtZero,
  shamirRandomPolynomialWithConstant,
  shamirSplitSecret,
  type ShamirShare,
  type ShamirSplitResult,
} from './shamir/shamir.ts';

export {
  AccessToken,
  PrivateKeyMaterial,
  SENSITIVE_TYPE_NAMES,
  SecretValue,
  SessionSecret,
  WrappedCredential,
} from './redaction.ts';

export {
  CompositeSecretProvider,
  CloudRunSecretProvider,
  InMemorySecretProvider,
  SECRET_REFERENCE_SCHEME,
  parseSecretReference,
  secretRef,
  type SecretProvider,
  type SecretReference,
} from './secrets.ts';

export {
  SIMULATION_ENVIRONMENT_LABEL,
  SIMULATION_PROVIDER_ID,
  SimulationKeyProvider,
  createSimulationKeyProvider,
  type SimulationKeyProviderOptions,
} from './simulation.ts';

export {
  InMemoryKeyMetadataStore,
  type KeyMetadataStore,
  type ServiceIdentityStore,
} from './store.ts';

export { UnavailableKeyProvider } from './unavailable.ts';

export {
  HSM_ALGORITHM_CAPABILITIES,
  HSM_IMPLEMENTATION_STATES,
  HSM_KEY_IMPORT_POLICIES,
  HSM_KMS_KINDS,
  PQ_CAPABILITY_FLAGS,
  PQ_HARDWARE_READINESS,
  negotiateSuiteCapability,
  type HsmAlgorithmCapability,
  type HsmAttestationMetadata,
  type HsmAuditEventReference,
  type HsmBackupReference,
  type HsmGenerateInput,
  type HsmHealth,
  type HsmImportInput,
  type HsmImplementationState,
  type HsmKeyHandle,
  type HsmKeyImportPolicy,
  type HsmKmsCapabilities,
  type HsmKmsKind,
  type HsmKmsProvider,
  type HsmProviderVersion,
  type HsmSignInput,
  type PqCapabilityFlag,
  type PqHardwareReadiness,
} from './hsm-kms.ts';

export * from './ceremony/index.ts';

export * from './regulated/index.ts';

export * from './productization/index.ts';

export {
  REDACTED,
  assertLogPayloadSafe,
  redactLogRecord,
  redactLogValue,
  safeLogLine,
  shouldRedactKey,
  shouldRedactValue,
} from './safe-logging.ts';

export * as zkProof from './zk-proof/index.ts';

export {
  DEVELOPMENT_HSM_ENVIRONMENT_LABEL,
  DEVELOPMENT_HSM_PROVIDER_ID,
  DEVELOPMENT_HSM_VERSION,
  DEVELOPMENT_KMS_ENVIRONMENT_LABEL,
  DEVELOPMENT_KMS_PROVIDER_ID,
  DevelopmentHsmSimulator,
  DevelopmentKmsSimulator,
  createDevelopmentHsmSimulator,
  createDevelopmentKmsSimulator,
} from './hsm-simulator.ts';
export { deriveSimulationKeySecrets, MIN_SIMULATION_KEY_SEED_LENGTH } from './simulation-key-seed.ts';
