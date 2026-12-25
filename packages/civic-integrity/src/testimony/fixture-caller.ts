/** Branded simulation fixture caller — only constructible from testimony fixtures in tests. */

export const TESTIMONY_SIMULATION_FIXTURE_CALLER_BRAND = Symbol.for(
  'solstice.civic.testimony.simulation_fixture_caller',
);

export type TestimonySimulationFixtureCaller = Readonly<{
  readonly [TESTIMONY_SIMULATION_FIXTURE_CALLER_BRAND]: true;
}>;

/** Guarded entry for simulation tests and in-repo fixtures only. */
export function markTestimonySimulationFixtureCaller(): TestimonySimulationFixtureCaller {
  return Object.freeze({ [TESTIMONY_SIMULATION_FIXTURE_CALLER_BRAND]: true as const });
}

export function isTestimonySimulationFixtureCaller(
  caller: unknown,
): caller is TestimonySimulationFixtureCaller {
  return (
    typeof caller === 'object' &&
    caller !== null &&
    (caller as TestimonySimulationFixtureCaller)[TESTIMONY_SIMULATION_FIXTURE_CALLER_BRAND] === true
  );
}