import { SFF3_DOCTRINE } from '../doctrine/index.ts';

import { SFF3_059_REFERENCE, SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY_ID } from './constants.ts';

export const SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY = Object.freeze({
  capabilityId: SFF3_PERFORMANCE_QUALIFICATION_CAPABILITY_ID,
  reference: SFF3_059_REFERENCE,
  environment: SFF3_DOCTRINE.environment,
  mayPostJournal: false,
  mayIssueExecutionAuthority: false,
  mayMintSunRey: false,
  mayMintMoonRey: false,
  mayActivateProduction: false,
  mayDisableKernelGating: false,
  mayBypassReconciliation: false,
  productionActivated: false,
  measuredResultsOnly: true,
});