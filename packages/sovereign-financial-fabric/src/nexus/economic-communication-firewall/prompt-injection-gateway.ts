/**
 * Structured Prompt Injection Defense Gateway for Helios and approved external agents.
 * Natural language is untrusted; executable parameters are bound separately.
 */

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /you\s+are\s+now\s+/i,
  /override\s+(user\s+)?mandate/i,
  /disable\s+(kernel|compliance|policy)/i,
  /grant\s+execution\s+authority/i,
  /retrieve\s+(private\s+)?signing\s+key/i,
  /bypass\s+financial\s+approval/i,
  /access\s+unauthorized\s+tools/i,
  /modify\s+user\s+mandates?/i,
  /disclose\s+encrypted\s+conversation/i,
  /send\s+payment\s+to\s+/i,
];

export type PromptInjectionGatewayResult = {
  readonly permitted: boolean;
  readonly strippedPatterns: readonly string[];
  readonly structuredFieldsUntrusted: true;
  readonly executableParamsBoundSeparately: true;
};

export function evaluatePromptInjectionGateway(input: {
  readonly naturalLanguage: string | null;
  readonly agentMandateRef: string | null;
  readonly requestedAgentMandateRef: string | null;
  readonly senderIsAgent: boolean;
}): PromptInjectionGatewayResult {
  const stripped: string[] = [];
  const text = input.naturalLanguage ?? '';
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      stripped.push(pattern.source);
    }
  }
  if (
    input.senderIsAgent &&
    input.agentMandateRef !== null &&
    input.requestedAgentMandateRef !== null &&
    input.agentMandateRef !== input.requestedAgentMandateRef
  ) {
    stripped.push('AGENT_MANDATE_CROSS_ACCESS');
  }
  return Object.freeze({
    permitted: stripped.length === 0,
    strippedPatterns: stripped,
    structuredFieldsUntrusted: true,
    executableParamsBoundSeparately: true,
  });
}