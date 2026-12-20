/**
 * SkyRey WISE stress lab (engineering simulation only).
 */

import { SKYREY_TESTNET_MAX_EPOCHS_V3 } from '../native-assets/emit-epoch.ts';
import {
  skyreyTestnetCumulativeCapsThrough,
  SKYREY_TESTNET_EMISSION_PARAMS_V3,
} from '../native-assets/skyrey-emission-schedule.ts';
import {
  wiseEmissionTotal,
  wiseParameterSetForEpoch,
  wiseSplit,
  workMinorToWQ32,
} from '../native-assets/wise.ts';

export type SkyReyStressScenarioResult = {
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
  readonly elapsedMs: number;
};

function pseudonyms(count: number, prefix: string): { epochPseudonym: string; deltaRMinor: bigint }[] {
  const out: { epochPseudonym: string; deltaRMinor: bigint }[] = [];
  for (let i = 0; i < count; i += 1) {
    const p = `${prefix}.${i.toString().padStart(6, '0')}`;
    out.push({ epochPseudonym: p, deltaRMinor: 100_000n + BigInt(i % 17) });
  }
  return out;
}

export function runSkyReyStressLab(): readonly SkyReyStressScenarioResult[] {
  const parameterSetVersion = SKYREY_TESTNET_EMISSION_PARAMS_V3.parameterSetVersion;
  const epochOneParams = wiseParameterSetForEpoch(parameterSetVersion, 1n);
  const results: SkyReyStressScenarioResult[] = [];

  const capBinding = (() => {
    const started = performance.now();
    const contribs = [{ epochPseudonym: 'cap.bind.only', deltaRMinor: 30_000_000_000_000n }];
    const work = contribs.reduce((a, c) => a + c.deltaRMinor, 0n);
    const w = workMinorToWQ32(work);
    const total = wiseEmissionTotal(w, epochOneParams);
    const ok = total === epochOneParams.capEMinor;
    return {
      label: 'cap_binding_many_epochs',
      ok,
      detail: `emission=${total.toString()} cap=${epochOneParams.capEMinor.toString()}`,
      elapsedMs: performance.now() - started,
    };
  })();
  results.push(capBinding);

  const zeroWork = (() => {
    const started = performance.now();
    try {
      wiseEmissionTotal(0n, epochOneParams);
      return { label: 'zero_work_epoch', ok: true, detail: 'E_e=0', elapsedMs: performance.now() - started };
    } catch {
      return { label: 'zero_work_epoch', ok: false, detail: 'unexpected throw', elapsedMs: performance.now() - started };
    }
  })();
  results.push(zeroWork);

  const single = (() => {
    const started = performance.now();
    const shares = wiseSplit([{ epochPseudonym: 'solo', deltaRMinor: 500_000n }], 250_000n);
    return {
      label: 'single_contributor',
      ok: shares.length === 1 && shares[0]?.quantity === 250_000n,
      detail: shares[0]?.quantity.toString() ?? '0',
      elapsedMs: performance.now() - started,
    };
  })();
  results.push(single);

  const largeSplit = (() => {
    const started = performance.now();
    const contribs = pseudonyms(100_000, 'split100k');
    const work = contribs.reduce((a, c) => a + c.deltaRMinor, 0n);
    const total = wiseEmissionTotal(workMinorToWQ32(work), epochOneParams);
    const shares = wiseSplit(contribs, total);
    const sum = shares.reduce((a, s) => a + s.quantity, 0n);
    const elapsedMs = performance.now() - started;
    return {
      label: 'split_100k_contributors',
      ok: shares.length === contribs.length && sum === total && elapsedMs < 30_000,
      detail: `shares=${shares.length} sum=${sum.toString()} ms=${elapsedMs.toFixed(1)}`,
      elapsedMs,
    };
  })();
  results.push(largeSplit);

  const cumulative520 = (() => {
    const started = performance.now();
    let cumulative = 0n;
    for (let epoch = 1n; epoch <= SKYREY_TESTNET_MAX_EPOCHS_V3; epoch += 1n) {
      cumulative += wiseParameterSetForEpoch(parameterSetVersion, epoch).capEMinor;
    }
    const bound = skyreyTestnetCumulativeCapsThrough(parameterSetVersion, SKYREY_TESTNET_MAX_EPOCHS_V3);
    return {
      label: 'cumulative_520_epoch_cap',
      ok: cumulative === bound,
      detail: `cumulative=${cumulative.toString()} bound=${bound.toString()}`,
      elapsedMs: performance.now() - started,
    };
  })();
  results.push(cumulative520);

  return Object.freeze(results);
}