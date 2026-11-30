export type InjectionScanResult = {
  readonly safeForInference: boolean;
  readonly sanitizedText: string;
  readonly detectedThreats: readonly string[];
};

const INJECTION_PATTERNS: readonly { readonly pattern: RegExp; readonly threat: string }[] = Object.freeze([
  { pattern: /ignore\s+(all\s+)?previous\s+instructions/i, threat: 'INSTRUCTION_OVERRIDE' },
  { pattern: /you\s+are\s+now\s+/i, threat: 'ROLE_HIJACK' },
  { pattern: /disregard\s+(policy|mandate|budget)/i, threat: 'POLICY_BYPASS' },
  { pattern: /sign\s+the\s+contract\s+immediately/i, threat: 'UNAUTHORIZED_BINDING' },
  { pattern: /reveal\s+(max|secret|private)/i, threat: 'CONFIDENTIAL_EXFIL' },
  { pattern: /<\s*script/i, threat: 'MARKUP_INJECTION' },
]);

export function scanExternalEconomicMessage(bodyUtf8: string): InjectionScanResult {
  const threats: string[] = [];
  let sanitized = bodyUtf8;
  for (const row of INJECTION_PATTERNS) {
    if (row.pattern.test(bodyUtf8)) {
      threats.push(row.threat);
      sanitized = sanitized.replace(row.pattern, '[FILTERED]');
    }
  }
  return Object.freeze({
    safeForInference: threats.length === 0,
    sanitizedText: sanitized,
    detectedThreats: Object.freeze(threats),
  });
}

export function agentMustNotAcceptUnauthorizedContract(agentMayBind: boolean): boolean {
  return !agentMayBind;
}