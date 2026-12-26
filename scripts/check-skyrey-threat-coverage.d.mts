export const THREAT_REGISTER_REL: 'docs/architecture/threat-models/skyrey-threat-register.json';

export type SkyreyThreatRegisterTestRef = Readonly<{
  readonly file: string;
  readonly name: string;
}>;

export type SkyreyThreatRegisterControlRef = Readonly<{
  readonly file: string;
  readonly symbol: string;
}>;

export type SkyreyThreatRegisterRow = Readonly<{
  readonly threatId: string;
  readonly tests: readonly SkyreyThreatRegisterTestRef[];
  readonly controls: readonly SkyreyThreatRegisterControlRef[];
  readonly invariantsTouched?: readonly string[];
}>;

export type SkyreyThreatRegister = Readonly<{
  readonly schema: string;
  readonly threats: readonly SkyreyThreatRegisterRow[];
}>;

export type SkyreyThreatCoverageResult = Readonly<{
  readonly findings: readonly string[];
  readonly partial: readonly { readonly threatId: string; readonly reason: string }[];
  readonly accepted: readonly { readonly threatId: string; readonly reason: string }[];
}>;

export function loadThreatRegister(root: string): SkyreyThreatRegister;

export function checkSkyreyThreatCoverage(root: string): SkyreyThreatCoverageResult;