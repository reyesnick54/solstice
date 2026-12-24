#!/usr/bin/env node
/**
 * Validate API specifications under api/.
 * Does not redesign the APIs. Phase B owns production API/BFF architecture.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse as parseYaml } from 'yaml';

import { parseJsonStrict } from './check-json-integrity.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HTTP_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace']);
const SECRET_RES = [
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bsk_live_[0-9a-zA-Z]{16,}\b/,
  /-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/,
  /\bnpm_[A-Za-z0-9]{36,}\b/,
];

function deriveOperationId(method, path) {
  return `${method}_${path.replaceAll(/[{}]/g, '').replaceAll(/[^A-Za-z0-9]+/g, '_').replaceAll(/^_|_$/g, '')}`;
}

function extractOperations(text) {
  const operations = [];
  let currentPath = null;
  let currentOp = null;
  for (const line of text.split(/\r?\n/)) {
    const pathMatch = /^  (\/\S+):\s*$/.exec(line);
    if (pathMatch) {
      currentPath = pathMatch[1];
      currentOp = null;
      continue;
    }
    const methodMatch = /^    ([A-Za-z]+):\s*$/.exec(line);
    if (methodMatch && currentPath && HTTP_METHODS.has(methodMatch[1].toLowerCase())) {
      currentOp = {
        method: methodMatch[1].toLowerCase(),
        path: currentPath,
        operationId: null,
      };
      operations.push(currentOp);
      continue;
    }
    const idMatch = /^      operationId:\s*['"]?([A-Za-z0-9._-]+)['"]?\s*$/.exec(line);
    if (idMatch && currentOp) {
      currentOp.operationId = idMatch[1];
    }
  }
  for (const operation of operations) {
    if (!operation.operationId) {
      operation.operationId = deriveOperationId(operation.method, operation.path);
    }
  }
  return operations;
}

function extractRefs(text) {
  return [...text.matchAll(/\$ref:\s*['"]([^'"]+)['"]/g)].map((match) => match[1]);
}

function refExists(text, ref) {
  if (!ref.startsWith('#/')) return false;
  const parts = ref.slice(2).split('/');
  const name = parts[parts.length - 1];
  if (!name) return false;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^\\s+${escaped}:\\s*$`, 'm').test(text);
}

const CIP_ENVELOPE_REF_RE =
  /cip-envelope-v1\.schema\.json|#\/components\/schemas\/CipApiEnvelopeV1|components\/cip-envelope-v1/;

function isCipWave9OpenApi(text) {
  return /^\s+x-cip-wave9:\s*true\s*$/m.test(text);
}

function extractOperationBlocks(text) {
  const blocks = [];
  const lines = text.split(/\r?\n/);
  let currentPath = null;
  let inOp = false;
  let opStart = 0;
  let opMeta = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const pathMatch = /^  (\/\S+):\s*$/.exec(line);
    if (pathMatch) {
      if (inOp && opMeta) {
        blocks.push({ ...opMeta, body: lines.slice(opStart, i).join('\n') });
      }
      currentPath = pathMatch[1];
      inOp = false;
      opMeta = null;
      continue;
    }
    const methodMatch = /^    ([A-Za-z]+):\s*$/.exec(line);
    if (methodMatch && currentPath && HTTP_METHODS.has(methodMatch[1].toLowerCase())) {
      if (inOp && opMeta) {
        blocks.push({ ...opMeta, body: lines.slice(opStart, i).join('\n') });
      }
      inOp = true;
      opStart = i;
      opMeta = { method: methodMatch[1].toLowerCase(), path: currentPath };
    }
  }
  if (inOp && opMeta) {
    blocks.push({ ...opMeta, body: lines.slice(opStart).join('\n') });
  }
  return blocks;
}

function checkCipWave9EnvelopeResponses(rel, text) {
  const findings = [];
  if (!isCipWave9OpenApi(text)) {
    return findings;
  }
  const envelopePath = join(ROOT, 'api/components/cip-envelope-v1.schema.json');
  if (!existsSync(envelopePath)) {
    findings.push('api/components/cip-envelope-v1.schema.json: missing (required for x-cip-wave9 specs)');
  }
  for (const block of extractOperationBlocks(text)) {
    if (!/["']200["']:/.test(block.body)) {
      continue;
    }
    const segments = block.body.split(/["']200["']:/);
    const after200 = segments.slice(1).join('"200":');
    if (!CIP_ENVELOPE_REF_RE.test(after200)) {
      findings.push(
        `${rel}: Wave 9 ${block.method.toUpperCase()} ${block.path} HTTP 200 must reference CIP envelope (cip-envelope-v1.schema.json)`,
      );
    }
  }
  return findings;
}

function scanSecrets(rel, text) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    for (const re of SECRET_RES) {
      if (re.test(line)) {
        findings.push(`${rel}:${i + 1}: example or spec text looks like a real secret`);
      }
    }
  }
  return findings;
}


/** AsyncAPI 3.x structural check (no dependency): channels, messages, envelope $refs. */
export function checkAsyncApiSpec(rel, text, root = ROOT) {
  const findings = [];
  if (!/^asyncapi:\s*3\./m.test(text)) {
    findings.push(`${rel}: asyncapi version must be 3.x`);
  }
  if (!/^info:/m.test(text) || !/^  title:\s+\S/m.test(text) || !/^  version:\s+\S/m.test(text)) {
    findings.push(`${rel}: info.title and info.version are required`);
  }
  const channelsBlock = /^channels:\n([\s\S]*?)^\S/m.exec(text);
  if (!channelsBlock) {
    findings.push(`${rel}: channels object is required`);
    return findings;
  }
  const channels = [...channelsBlock[1].matchAll(/^  ([A-Za-z0-9_]+):\s*$/gm)].map((m) => m[1]);
  if (channels.length === 0) {
    findings.push(`${rel}: no channels found`);
  }
  for (const ref of extractRefs(text)) {
    if (ref.startsWith('#/')) {
      if (!refExists(text, ref)) {
        findings.push(`${rel}: unresolved $ref ${ref}`);
      }
      continue;
    }
    const external = ref.match(/^\.\/(.+)$/);
    if (!external || !existsSync(join(root, 'api', external[1]))) {
      findings.push(`${rel}: unresolved $ref ${ref}`);
    }
  }
  if (isCipWave9OpenApi(text)) {
    const messages = /^  messages:\n([\s\S]*)$/m.exec(text)?.[1] ?? '';
    for (const channel of channels) {
      const block = new RegExp(`^    ${channel}Message:\\n([\\s\\S]*?)(?=^    \\S|(?![\\s\\S]))`, 'm').exec(messages);
      if (!block || !CIP_ENVELOPE_REF_RE.test(block[1])) {
        findings.push(`${rel}: Wave 9 channel ${channel} message payload must reference CIP envelope (cip-envelope-v1.schema.json)`);
      }
    }
  }
  return findings;
}

export function checkApiSpecs(root = ROOT) {
  const findings = [];
  const apiDir = join(root, 'api');
  if (!existsSync(apiDir)) {
    return { findings: ['api/: directory missing'], files: 0 };
  }
  const files = readdirSync(apiDir).sort().filter((name) => /\.(ya?ml|json)$/.test(name));
  if (files.length === 0) {
    findings.push('api/: no specification files found');
  }
  for (const name of files) {
    const rel = `api/${name}`;
    const text = readFileSync(join(root, rel), 'utf8');
    findings.push(...scanSecrets(rel, text));
    if (name.endsWith('.json')) {
      let parsed;
      try {
        parsed = parseJsonStrict(text, rel);
      } catch (error) {
        findings.push(error instanceof Error ? error.message : String(error));
        continue;
      }
      const version = parsed.apiVersion ?? parsed.event_version ?? parsed.schemaVersion ?? parsed.version;
      if (version == null) {
        findings.push(`${rel}: versioned API metadata is missing`);
      }
      continue;
    }
    try {
      parseYaml(text, { strict: true, uniqueKeys: true });
    } catch (error) {
      findings.push(`${rel}: invalid YAML: ${error instanceof Error ? error.message.split('\n')[0] : String(error)}`);
      continue;
    }
    if (/^asyncapi:/m.test(text)) {
      findings.push(...checkAsyncApiSpec(rel, text, root));
      continue;
    }
    if (!/^openapi:\s*3\./m.test(text)) {
      findings.push(`${rel}: openapi version must be 3.x`);
    }
    if (!/^info:/m.test(text)) {
      findings.push(`${rel}: info object is required`);
    }
    if (!/^  title:\s+\S/m.test(text)) {
      findings.push(`${rel}: info.title is required`);
    }
    if (!/^  version:\s+\S/m.test(text)) {
      findings.push(`${rel}: versioned API metadata (info.version) is required`);
    }
    if (!/^paths:/m.test(text)) {
      findings.push(`${rel}: paths object is required`);
    }
    const operations = extractOperations(text);
    if (operations.length === 0) {
      findings.push(`${rel}: no HTTP operations found`);
    }
    const ids = new Map();
    for (const operation of operations) {
      const previous = ids.get(operation.operationId);
      if (previous) {
        findings.push(
          `${rel}: duplicate operationId "${operation.operationId}" (${previous.method} ${previous.path} and ${operation.method} ${operation.path})`,
        );
      }
      ids.set(operation.operationId, operation);
    }
    for (const ref of extractRefs(text)) {
      if (!refExists(text, ref)) {
        const external = ref.match(/^\.\/(.+)$/);
        if (external && existsSync(join(root, 'api', external[1]))) {
          continue;
        }
        findings.push(`${rel}: unresolved $ref ${ref}`);
      }
    }
    findings.push(...checkCipWave9EnvelopeResponses(rel, text));
  }
  const componentsDir = join(apiDir, 'components');
  if (existsSync(componentsDir)) {
    for (const name of readdirSync(componentsDir).sort().filter((n) => n.endsWith('.json'))) {
      const rel = `api/components/${name}`;
      const text = readFileSync(join(root, rel), 'utf8');
      findings.push(...scanSecrets(rel, text));
      try {
        parseJsonStrict(text, rel);
      } catch (error) {
        findings.push(error instanceof Error ? error.message : String(error));
      }
    }
  }
  return { findings, files: files.length };
}

function main() {
  const { findings } = checkApiSpecs(ROOT);
  if (findings.length > 0) {
    console.error('[API] specification validation failed:');
    for (const finding of findings) {
      console.error(`  ${finding}`);
    }
    process.exit(1);
  }
  console.log('[API] OpenAPI and contract specs: ok');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
