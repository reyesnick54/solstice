/**
 * NEXUS SDK example — enterprise invoice validation and PEI candidate path (simulation).
 */

import { NexusEmpSdk, runEmpSimulationScenarios } from '../src/nexus-developer/index.ts';

const scenarios = runEmpSimulationScenarios();
const invoiceScenario = scenarios.find((s) => s.scenario === 'B_enterprise_invoice');
console.log(
  JSON.stringify({
    invoiceScenarioPassed: invoiceScenario?.passed ?? false,
    empSdkSurface: typeof NexusEmpSdk.validateMessage,
    note: 'Payment execution requires Kernel ALLOW and Execution Authority outside NEXUS SDK',
  }),
);