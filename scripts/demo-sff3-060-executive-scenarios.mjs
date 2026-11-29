#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const { runSff30ExecutiveDemonstrations } = await import('../services/api/src/sff3-060-executive-demonstrations.ts');

const bundle = await runSff30ExecutiveDemonstrations();
console.log(JSON.stringify(bundle, null, 2));
process.exit(bundle.ok ? 0 : 1);