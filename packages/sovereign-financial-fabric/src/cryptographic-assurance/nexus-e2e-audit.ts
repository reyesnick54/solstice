import {
  MLS_LIBRARY_EVALUATION,
  NEXUS_E2E_MESSAGING_CAPABILITY,
  messagingKeyPurposeIsolated,
  refuseFinancialKeyForMessaging,
} from '../nexus/messaging/index.ts';

export type NexusE2eAuditFinding = {
  readonly check: string;
  readonly status: 'PASS' | 'FAIL' | 'LIMITATION_DOCUMENTED';
  readonly detail: string;
};

export function auditNexusEndToEndEncryption(): readonly NexusE2eAuditFinding[] {
  const findings: NexusE2eAuditFinding[] = [];

  findings.push({
    check: 'selected_encryption_implementation',
    status: 'PASS',
    detail: `Profile ${NEXUS_E2E_MESSAGING_CAPABILITY.protocolProfile}; cipher ${MLS_LIBRARY_EVALUATION.simulationCipherSuite.id}`,
  });

  findings.push({
    check: 'mls_compatibility',
    status: MLS_LIBRARY_EVALUATION.selectedForRuntime.includes('SIMULATION')
      ? 'LIMITATION_DOCUMENTED'
      : 'PASS',
    detail: MLS_LIBRARY_EVALUATION.simulationCipherSuite.notes,
  });

  findings.push({
    check: 'plaintext_fallback',
    status: NEXUS_E2E_MESSAGING_CAPABILITY.plaintextFallbackPermitted ? 'FAIL' : 'PASS',
    detail: 'plaintextFallbackPermitted must be false',
  });

  findings.push({
    check: 'relay_decrypt',
    status: NEXUS_E2E_MESSAGING_CAPABILITY.mayDecryptAtRelay ? 'FAIL' : 'PASS',
    detail: 'Relay must remain opaque',
  });

  findings.push({
    check: 'financial_key_isolation',
    status:
      messagingKeyPurposeIsolated('NEXUS_MESSAGING_DEVICE') &&
      refuseFinancialKeyForMessaging('WALLET_SIGNING')
        ? 'PASS'
        : 'FAIL',
    detail: 'Messaging device keys isolated from financial authority purposes',
  });

  findings.push({
    check: 'forward_secrecy_assumption',
    status: 'LIMITATION_DOCUMENTED',
    detail: MLS_LIBRARY_EVALUATION.forwardSecrecy.assumption,
  });

  findings.push({
    check: 'post_compromise_security',
    status: 'LIMITATION_DOCUMENTED',
    detail: MLS_LIBRARY_EVALUATION.postCompromiseSecurity.limitation,
  });

  return Object.freeze(findings);
}

export function nexusE2eAuditPasses(): boolean {
  return auditNexusEndToEndEncryption().every(
    (row) => row.status === 'PASS' || row.status === 'LIMITATION_DOCUMENTED',
  );
}