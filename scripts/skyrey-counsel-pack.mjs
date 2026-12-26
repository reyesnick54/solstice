#!/usr/bin/env node
/**
 * Generate a SkyRey counsel evidence pack for one topic (Wave 11 P11.8).
 * Usage: npm run skyrey:counsel-pack -- --topic <topicId>
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  generateCounselPack,
  listCounselPackTopicIds,
  runSecretScanOnCounselPackOutput,
} from '@solstice/civic-integrity/assurance';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  let topic = null;
  let outDir = null;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--topic' && argv[i + 1]) {
      topic = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--out-dir' && argv[i + 1]) {
      outDir = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--list-topics') {
      return { listTopics: true };
    }
  }
  return { topic, outDir };
}

const args = parseArgs(process.argv.slice(2));
if (args.listTopics) {
  for (const id of listCounselPackTopicIds()) {
    console.log(id);
  }
  process.exit(0);
}

if (!args.topic) {
  console.error('Usage: npm run skyrey:counsel-pack -- --topic <topicId>');
  console.error(`Topics: ${listCounselPackTopicIds().join(', ')}`);
  process.exit(1);
}

const generated = generateCounselPack({
  repoRoot: ROOT,
  topicId: args.topic,
  outputDir: args.outDir ?? undefined,
});

runSecretScanOnCounselPackOutput(ROOT, generated.outputDir);

console.log(
  JSON.stringify(
    {
      topicId: generated.topicId,
      outputDir: generated.outputDir,
      packDigest: generated.manifest.packDigest,
      files: generated.manifest.files,
    },
    null,
    2,
  ),
);