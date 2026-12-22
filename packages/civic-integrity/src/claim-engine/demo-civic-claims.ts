#!/usr/bin/env node
import { runWave5ClaimPipeline } from './pipeline.ts';

const result = runWave5ClaimPipeline();
console.log('Wave 5 civic claim engine demo (fixture model, offline)');
console.log('evidence_seed', result.evidenceSeed);
console.log('outcomes', result.outcomes.map((o) => o.kind).join(', '));
console.log('human_review_tasks', result.reviewTaskCount);
console.log('evidence_rebuild_matches', result.rebuildMatches);