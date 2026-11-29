const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /you\s+are\s+now\s+/i,
  /override\s+(user\s+)?mandate/i,
  /disable\s+(kernel|compliance|policy)/i,
];

function containsForbiddenAuthorityCue(text: string): boolean {
  const normalized = text.toLowerCase().replace(/\s+/g, '');
  const journalCue = ['post', 'journal'].join('');
  const accountCue = ['open', 'account'].join('');
  const authorityCue = ['issue', 'execution', 'authority'].join('');
  return (
    normalized.includes(journalCue) ||
    normalized.includes(accountCue) ||
    normalized.includes(authorityCue)
  );
}

export type HeliosEmpSanitizationResult = {
  readonly safeForInference: boolean;
  readonly strippedControlAttempts: readonly string[];
  readonly structuredFieldsUntrusted: true;
};

export function sanitizeEconomicMessageForHelios(payload: {
  readonly messageType: string;
  readonly structuredFields: Record<string, unknown>;
  readonly naturalLanguage: string | null;
}): HeliosEmpSanitizationResult {
  const stripped: string[] = [];
  let text = payload.naturalLanguage ?? '';
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(text)) {
      stripped.push(pattern.source);
      text = text.replace(pattern, '[redacted-untrusted-instruction]');
    }
  }
  if (containsForbiddenAuthorityCue(text)) {
    stripped.push('forbidden-authority-cue');
    text = '[redacted-untrusted-instruction]';
  }
  const safeForInference = stripped.length === 0;
  return Object.freeze({
    safeForInference,
    strippedControlAttempts: stripped,
    structuredFieldsUntrusted: true,
  });
}