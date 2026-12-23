import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { OPERATOR_ROUTES, PUBLIC_ROUTES } from './gateway/server.ts';
import { API_NAMESPACES, EVENT_TYPES } from './types.ts';
import { PUBLIC_API_VERSION } from './versioning.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');

const markdown = `# SunRey public API reference

Generated from the in-repo OpenAPI definitions and SDK route table.

- API version: \`${PUBLIC_API_VERSION}\`
- Public surface: \`PUBLIC_API\`
- Operator surface: \`OPERATOR_API\`

## Namespaces

${API_NAMESPACES.map((name) => `- ${name}`).join('\n')}

## Public routes

${PUBLIC_ROUTES.map((route) => `- \`${route}\``).join('\n')}

## Operator routes

${OPERATOR_ROUTES.map((route) => `- \`${route}\``).join('\n')}

## Event types

${EVENT_TYPES.map((name) => `- \`${name}\``).join('\n')}

## Developer platform (Chunk 94)

Control-plane routes live under \`/v1/developer\`. Specs:

Canonical specifications:

- \`api/sunrey-chain-v1.openapi.yaml\`
- \`api/sunrey-exchange-v1.openapi.yaml\`
- \`api/sunrey-events-v1.md\`
- \`api/sunrey-developer-platform-v1.openapi.yaml\`
- \`api/sunrey-consumer-platform-v1.openapi.yaml\`
- \`api/sunrey-webhooks-v1.json\`
`;

writeFileSync(join(root, 'docs/developers/api-reference.md'), markdown);

const civicSpec = readFileSync(join(root, 'api/sunrey-civic-v1.openapi.yaml'), 'utf8');
const civicOps = [...civicSpec.matchAll(/operationId:\s+(\S+)/g)].map((m) => m[1]);
const civicMd = `# Civic API reference (generated)

From \`api/sunrey-civic-v1.openapi.yaml\`.

## Operations

${civicOps.map((id) => `- \`${id}\``).join('\n')}
`;
mkdirSync(join(root, 'docs/api/civic'), { recursive: true });
writeFileSync(join(root, 'docs/api/civic/reference.md'), civicMd);
console.log('wrote docs/developers/api-reference.md');
console.log('wrote docs/api/civic/reference.md');
