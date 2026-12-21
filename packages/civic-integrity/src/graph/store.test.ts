import { describe } from 'node:test';

import { createInMemoryCegStore } from './memory-store.ts';
import { registerCegStoreContractTests } from './store.contract.ts';

registerCegStoreContractTests('InMemoryCegStore contract', () => createInMemoryCegStore());

describe('InMemoryCegStore', () => {
  // Contract coverage lives in registerCegStoreContractTests above.
});