import { createCommercialDocumentService } from './service.ts';
import { runPcdSimulationScenarios } from './scenarios.ts';
import { exportContractualEvidence } from './disclosure.ts';
import { heliosSummarizeInvoice } from './helios.ts';
import type { PcdDisclosureProfile } from './constants.ts';
import type { SignedEconomicInvoice } from './types.ts';

export const NexusCommercialDocumentsSdk = Object.freeze({
  createService: createCommercialDocumentService,
  runSimulationScenarios: runPcdSimulationScenarios,
  exportEvidence(profile: PcdDisclosureProfile, invoices: readonly SignedEconomicInvoice[], exportedAt: string) {
    return exportContractualEvidence({ profile, invoices, exportedAt });
  },
  heliosSummarizeInvoice,
});