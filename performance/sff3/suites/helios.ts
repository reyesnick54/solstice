import { interpretMandateLanguage } from '../../../packages/agent/src/interpretation.ts';
import { systemClock } from '../../../packages/config/src/clock.ts';
import { compileEconomicMandate, mandateDraftFromInterpretation } from '../../../packages/platform/src/mandate/compiler.ts';
import { heliosH33ActiveWorkOrder, heliosH33BaseScope } from '../../helios/fixtures.ts';
import { captureEnvironment } from '../../lib/env-metadata.ts';
import type { SuiteResult } from '../../lib/report.ts';
import { summarizeLatencyMs, timeMs } from '../../lib/stats.ts';

export async function runHeliosSuite(profile: 'ci' | 'full'): Promise<SuiteResult> {
  const started = Date.now();
  const samples = profile === 'ci' ? 8 : 25;
  const now = systemClock.now();
  const mandateSamples: number[] = [];
  const workOrderSamples: number[] = [];

  for (let i = 0; i < samples; i += 1) {
    mandateSamples.push(
      await timeMs(() => {
        const interpretation = interpretMandateLanguage({
          subjectId: `sub-${i}`,
          sourceText: 'Keep $2,000 liquid. Ask before any move over $1,000.',
          now,
        });
        if (!interpretation.ok) throw new Error('interpretation failed');
        const draft = mandateDraftFromInterpretation(interpretation.value, now);
        const compiled = compileEconomicMandate({ draft, now });
        if (!compiled.ok) throw new Error('compile failed');
        void compiled.value;
      }),
    );
    workOrderSamples.push(
      await timeMs(() => {
        heliosH33ActiveWorkOrder('cust-sff3-059', `sub-${i}`, now, `k${i}`);
        void heliosH33BaseScope();
      }),
    );
  }

  const modelSimMs = summarizeLatencyMs(mandateSamples);
  const internalMs = summarizeLatencyMs(workOrderSamples);

  return {
    suite: 'helios',
    status: 'BENCHMARKED',
    durationMs: Date.now() - started,
    cases: [
      {
        name: 'mandate_compile_authorization_path',
        latency: modelSimMs,
        attribution: 'internal_sunrey_processing',
        note: 'No live model provider; simulates interpretation + mandate compile only',
        status: 'BENCHMARKED',
      },
      {
        name: 'work_order_context_assembly',
        latency: internalMs,
        attribution: 'internal_sunrey_processing',
        status: 'BENCHMARKED',
      },
    ],
    environment: captureEnvironment({ benchmarkTool: 'sff3-059', benchmarkToolVersion: 'helios-suite' }),
    notes: ['Model-provider latency not measured without configured inference endpoint'],
  };
}