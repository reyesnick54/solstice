import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

const ROOT = join(import.meta.dirname, '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const REMOVED = /\/api\/v1\/civic|sunrey-civic-v1\.openapi|sunrey-civic-verifier-v1|civic-platform-envelope|sunrey\.civic\.api_envelope\.v1|civic-paid/;

describe('P9.10 civic API documentation', () => {
  const docs = [
    'api/README.md',
    'docs/architecture/SKYREY_WAVE9_API_PLATFORM.md',
    'docs/architecture/adr/ADR-0057-skyrey-civic-api-platform.md',
    'docs/api/civic/reference.md',
    'packages/civic-integrity/README.md',
    ...readdirSync(join(ROOT, 'docs/api/civic/guides')).map((name) => `docs/api/civic/guides/${name}`),
  ];

  it('no document describes a removed civic surface', () => {
    for (const rel of docs) {
      // Paragraphs that record the removal itself may name the removed surfaces.
      const paragraphs = read(rel).split(/\n\s*\n/).filter((p) => !/removed|must not be reintroduced/i.test(p));
      for (const paragraph of paragraphs) {
        assert.doesNotMatch(paragraph, REMOVED, `${rel}: ${paragraph.slice(0, 80)}`);
      }
    }
  });

  it('the generated reference lists every Integrity and Verification operation and every event channel', () => {
    const reference = read('docs/api/civic/reference.md');
    for (const spec of ['api/sunrey-integrity-v1.openapi.yaml', 'api/sunrey-verification-v1.openapi.yaml']) {
      for (const [, id] of read(spec).matchAll(/operationId:\s*(\S+)/g)) {
        assert.ok(reference.includes(`\`${id}\``), `${id} missing from docs/api/civic/reference.md (run npm run generate:sunrey-api-reference)`);
      }
    }
    const channels = read('api/sunrey-civic-events-v1.asyncapi.yaml').split(/^channels:\s*$/m)[1]!.split(/^\S/m)[0]!;
    for (const [, channel] of channels.matchAll(/^ {2}([A-Za-z0-9_.-]+):\s*$/gm)) {
      assert.ok(reference.includes(`\`${channel}\``), channel);
    }
  });

  it('every guide links only to files that exist', () => {
    for (const rel of docs.filter((d) => d.startsWith('docs/api/civic/guides/'))) {
      for (const [, target] of read(rel).matchAll(/`((?:api|docs|packages)\/[^`\s]+\.(?:ya?ml|json|md|mjs|ts))`/g)) {
        assert.doesNotThrow(() => read(target!), `${rel} → ${target}`);
      }
    }
  });
});
