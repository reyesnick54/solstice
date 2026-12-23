#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import(pathToFileURL(join(root, 'src/measures/lens/method-digest.ts')).href);
const digest = mod.currentMethodDigest();
const out = join(root, 'src/measures/lens/method-digests.json');
writeFileSync(out, `${JSON.stringify({ methodDigest: digest }, null, 2)}\n`, 'utf8');
console.log(`wrote ${out} methodDigest=${digest}`);