/** Deliberate I4 violation fixture — architectural linter must reject field name `rank`. */
export type BadMeasureShape = Readonly<{
  readonly rank: number;
}>;
