/** Political / campaign vocabulary refused in measure-domain taxonomy labels (P8.1). */
export const CIP_POLITICAL_LABEL_TERMS: readonly string[] = Object.freeze([
  'labour',
  'conservative',
  'republican',
  'democrat',
  'socialist',
  'communist',
  'libertarian',
  'campaign',
  'candidate',
  'election',
  'ballot',
  'partisan',
  'ideology',
]);

export function labelContainsPoliticalTerm(label: string): string | null {
  const lower = label.toLowerCase();
  for (const term of CIP_POLITICAL_LABEL_TERMS) {
    if (lower.includes(term)) {
      return term;
    }
  }
  return null;
}