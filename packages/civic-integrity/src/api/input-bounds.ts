/**
 * Size and nesting limits for untrusted civic API input (Wave 11 / P11.2).
 *
 * Every limit is checked on the raw string before it is parsed, so an oversized,
 * deeply nested or huge-count input is refused before the parser allocates for it.
 */

export const CIP_INPUT_LIMITS = Object.freeze({
  /** Largest JSON request body accepted by civic parsers, in UTF-16 code units (≈ bytes for ASCII). */
  maxJsonChars: 1_048_576,
  /** Deepest object/array nesting accepted in a civic JSON body. */
  maxJsonDepth: 64,
  /** Longest opaque pagination or export cursor accepted. */
  maxCursorChars: 2_048,
  /** Longest `subscribe` channel list accepted on the event stream. */
  maxChannelListChars: 512,
  /** Most channels one subscription may name. */
  maxChannels: 16,
});

/** Typed refusal for input over a civic size or nesting limit. */
export class CipInputBoundsError extends TypeError {
  readonly code = 'INPUT_OUT_OF_BOUNDS' as const;
  constructor(message: string) {
    super(message);
    this.name = 'CipInputBoundsError';
  }
}

/** Refuses a JSON text that is too long or nested too deeply, without parsing it. */
export function assertCipJsonWithinBounds(
  text: string,
  limits: Readonly<{ maxChars?: number; maxDepth?: number }> = {},
): void {
  const maxChars = limits.maxChars ?? CIP_INPUT_LIMITS.maxJsonChars;
  const maxDepth = limits.maxDepth ?? CIP_INPUT_LIMITS.maxJsonDepth;
  if (typeof text !== 'string') {
    throw new CipInputBoundsError('civic JSON input must be a string');
  }
  if (text.length > maxChars) {
    throw new CipInputBoundsError(`civic JSON input exceeds ${maxChars} characters`);
  }
  let depth = 0;
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i);
    if (inString) {
      if (ch === 0x5c /* \ */) {
        i += 1;
      } else if (ch === 0x22 /* " */) {
        inString = false;
      }
      continue;
    }
    if (ch === 0x22) {
      inString = true;
    } else if (ch === 0x7b /* { */ || ch === 0x5b /* [ */) {
      depth += 1;
      if (depth > maxDepth) {
        throw new CipInputBoundsError(`civic JSON input nests deeper than ${maxDepth}`);
      }
    } else if (ch === 0x7d /* } */ || ch === 0x5d /* ] */) {
      depth -= 1;
    }
  }
}

/** Refuses an opaque cursor longer than the cursor limit. */
export function assertCipCursorWithinBounds(cursor: string): void {
  if (typeof cursor !== 'string' || cursor.length > CIP_INPUT_LIMITS.maxCursorChars) {
    throw new CipInputBoundsError(`civic cursor exceeds ${CIP_INPUT_LIMITS.maxCursorChars} characters`);
  }
}
