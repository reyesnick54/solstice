/** Deployment environments for testimony vault posture tests (does not change compile-time flags). */

export const TESTIMONY_DEPLOYMENT_ENVIRONMENTS = [
  'SIMULATION',
  'SANDBOX',
  'TESTNET',
  'STAGING',
  'PRODUCTION',
] as const;

export type TestimonyDeploymentEnvironment = (typeof TESTIMONY_DEPLOYMENT_ENVIRONMENTS)[number];