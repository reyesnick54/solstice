/**
 * Safe, dependency-free XML surface reader for institutional messages.
 * External entities, DTDs, and processing instructions are rejected.
 */

export const DEFAULT_XML_LIMITS = Object.freeze({
  maxBytes: 512_000,
  maxDepth: 32,
  maxElements: 8_192,
  maxAttributeLength: 4_096,
  maxTextLength: 65_536,
});

export type XmlLimits = typeof DEFAULT_XML_LIMITS;

export type XmlParseError = {
  readonly code:
    | 'XML_EMPTY'
    | 'XML_TOO_LARGE'
    | 'XML_EXTERNAL_ENTITY'
    | 'XML_DTD_FORBIDDEN'
    | 'XML_PROCESSING_INSTRUCTION'
    | 'XML_MALFORMED'
    | 'XML_DEPTH_EXCEEDED'
    | 'XML_ELEMENT_LIMIT'
    | 'XML_UNCLOSED_TAG';
  readonly message: string;
};

export type XmlElement = {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly text: string;
  readonly children: readonly XmlElement[];
};

export type SafeXmlDocument = {
  readonly root: XmlElement | null;
  readonly elementCount: number;
};

const ENTITY_PATTERN = /<!ENTITY|SYSTEM\s+["']|PUBLIC\s+["']|&#x?[0-9a-fA-F]+;/i;
const DTD_PATTERN = /<!DOCTYPE/i;
const PI_PATTERN = /<\?/;

export function parseSafeXml(xml: string, limits: XmlLimits = DEFAULT_XML_LIMITS):
  | { readonly ok: true; readonly document: SafeXmlDocument }
  | { readonly ok: false; readonly error: XmlParseError } {
  const trimmed = xml.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: { code: 'XML_EMPTY', message: 'empty XML payload' } };
  }
  if (trimmed.length > limits.maxBytes) {
    return { ok: false, error: { code: 'XML_TOO_LARGE', message: `XML exceeds ${limits.maxBytes} bytes` } };
  }
  if (DTD_PATTERN.test(trimmed)) {
    return { ok: false, error: { code: 'XML_DTD_FORBIDDEN', message: 'DOCTYPE declarations are forbidden' } };
  }
  if (ENTITY_PATTERN.test(trimmed)) {
    return { ok: false, error: { code: 'XML_EXTERNAL_ENTITY', message: 'entity references are forbidden' } };
  }

  let payload = stripXmlDeclaration(trimmed);
  if (PI_PATTERN.test(payload)) {
    return { ok: false, error: { code: 'XML_PROCESSING_INSTRUCTION', message: 'processing instructions are forbidden' } };
  }

  try {
    const { root, elementCount } = parseElements(payload, limits);
    return { ok: true, document: Object.freeze({ root, elementCount }) };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'malformed XML';
    const code: XmlParseError['code'] =
      message.includes('depth') ? 'XML_DEPTH_EXCEEDED'
      : message.includes('element limit') ? 'XML_ELEMENT_LIMIT'
      : message.includes('unclosed') ? 'XML_UNCLOSED_TAG'
      : 'XML_MALFORMED';
    return { ok: false, error: { code, message } };
  }
}

type MutableElement = {
  name: string;
  attributes: Record<string, string>;
  text: string;
  children: MutableElement[];
};

function parseElements(source: string, limits: XmlLimits): { root: XmlElement | null; elementCount: number } {
  let index = 0;
  let elementCount = 0;
  const stack: MutableElement[] = [];

  const skipWhitespace = (): void => {
    while (index < source.length && /\s/.test(source[index] ?? '')) {
      index += 1;
    }
  };

  const readName = (): string => {
    const start = index;
    while (index < source.length && /[A-Za-z0-9_:.-]/.test(source[index] ?? '')) {
      index += 1;
    }
    const name = source.slice(start, index);
    if (name.length === 0) {
      throw new Error('malformed tag name');
    }
    return name;
  };

  const readUntil = (terminator: string): string => {
    const start = index;
    const end = source.indexOf(terminator, start);
    if (end < 0) {
      throw new Error('unclosed tag');
    }
    const value = source.slice(start, end);
    index = end + terminator.length;
    return value;
  };

  let root: MutableElement | null = null;

  while (index < source.length) {
    skipWhitespace();
    if (index >= source.length) {
      break;
    }
    if (source[index] !== '<') {
      const textStart = index;
      while (index < source.length && source[index] !== '<') {
        index += 1;
      }
      const text = source.slice(textStart, index).trim();
      if (text.length > 0) {
        const parent = stack[stack.length - 1];
        if (!parent) {
          throw new Error('malformed XML text outside root');
        }
        if (parent.text.length + text.length > limits.maxTextLength) {
          throw new Error('text node too large');
        }
        parent.text = parent.text.length === 0 ? text : `${parent.text} ${text}`;
      }
      continue;
    }

    if (source.startsWith('</', index)) {
      index += 2;
      const name = readName();
      skipWhitespace();
      if (source[index] !== '>') {
        throw new Error('malformed closing tag');
      }
      index += 1;
      const current = stack.pop();
      if (!current || current.name !== name) {
        throw new Error('unclosed tag mismatch');
      }
      continue;
    }

    index += 1;
    const name = readName();
    const node: MutableElement = { name, attributes: {}, text: '', children: [] };
    skipWhitespace();

    while (index < source.length && source[index] !== '>' && source[index] !== '/') {
      const attrName = readName();
      skipWhitespace();
      if (source[index] !== '=') {
        throw new Error('malformed attribute');
      }
      index += 1;
      skipWhitespace();
      const quote = source[index];
      if (quote !== '"' && quote !== "'") {
        throw new Error('malformed attribute value');
      }
      index += 1;
      const attrValue = readUntil(quote);
      if (attrValue.length > limits.maxAttributeLength) {
        throw new Error('attribute value too large');
      }
      node.attributes[attrName] = attrValue;
      skipWhitespace();
    }

    const selfClosing = source[index] === '/';
    if (selfClosing) {
      index += 2;
      if (source[index - 1] !== '>' && source[index] !== '>') {
        throw new Error('malformed self-closing tag');
      }
      if (source[index] === '>') {
        index += 1;
      }
    } else {
      if (source[index] !== '>') {
        throw new Error('malformed tag');
      }
      index += 1;
    }

    elementCount += 1;
    if (elementCount > limits.maxElements) {
      throw new Error('element limit exceeded');
    }

    if (stack.length === 0) {
      if (root !== null) {
        throw new Error('multiple root elements');
      }
      root = node;
    } else {
      const parent = stack[stack.length - 1];
      if (parent.children.length >= limits.maxElements) {
        throw new Error('element limit exceeded');
      }
      parent.children.push(node);
    }

    if (!selfClosing) {
      if (stack.length >= limits.maxDepth) {
        throw new Error('depth exceeded');
      }
      stack.push(node);
    }
  }

  if (stack.length !== 0) {
    throw new Error('unclosed tag');
  }

  return {
    root: root ? freezeElement(root) : null,
    elementCount,
  };
}

function freezeElement(node: MutableElement): XmlElement {
  return Object.freeze({
    name: node.name,
    attributes: Object.freeze({ ...node.attributes }),
    text: node.text,
    children: Object.freeze(node.children.map((child) => freezeElement(child))),
  });
}

/** Collect first text for each local element name (depth-first). */
export function collectElementTexts(root: XmlElement | null): Readonly<Record<string, string>> {
  const out: Record<string, string> = {};
  if (!root) {
    return out;
  }
  const walk = (el: XmlElement): void => {
    const key = localName(el.name);
    if (el.text.length > 0 && out[key] === undefined) {
      out[key] = el.text;
    }
    for (const child of el.children) {
      walk(child);
    }
  };
  walk(root);
  return Object.freeze(out);
}

export function findFirstElement(root: XmlElement | null, local: string): XmlElement | null {
  if (!root) {
    return null;
  }
  const queue: XmlElement[] = [root];
  while (queue.length > 0) {
    const el = queue.shift();
    if (!el) {
      break;
    }
    if (localName(el.name) === local) {
      return el;
    }
    queue.push(...el.children);
  }
  return null;
}

export function findElements(root: XmlElement | null, local: string): readonly XmlElement[] {
  if (!root) {
    return [];
  }
  const found: XmlElement[] = [];
  const walk = (el: XmlElement): void => {
    if (localName(el.name) === local) {
      found.push(el);
    }
    for (const child of el.children) {
      walk(child);
    }
  };
  walk(root);
  return Object.freeze(found);
}

function stripXmlDeclaration(source: string): string {
  if (!source.startsWith('<?xml')) {
    return source;
  }
  const end = source.indexOf('?>');
  if (end < 0) {
    return source;
  }
  return source.slice(end + 2).trim();
}

function localName(name: string): string {
  const idx = name.indexOf(':');
  return idx >= 0 ? name.slice(idx + 1) : name;
}

export function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}