import { describe, it } from 'node:test';

import { runMeasureStoreContractSuite } from '@solstice/civic-integrity/measures';
import { createPgMeasureStore } from '../../packages/persistence/src/civic-integrity/pg-measure-store.ts';
import {
  closePersistencePools,
  createPersistencePools,
} from '../../packages/persistence/src/postgres/pools.ts';
import { resetPersistedData } from '../../packages/persistence/src/index.ts';

import { persistenceAvailable, preparePersistence } from './helpers.ts';

describe('Civic measures persistence', () => {
  it('PgMeasureStore satisfies the shared measure store contract', async (t) => {
    if (!persistenceAvailable()) {
      t.skip('SUNREY_PERSISTENCE_TEST is not set');
      return;
    }
    const env = await preparePersistence();
    const pools = createPersistencePools(env);
    try {
      await runMeasureStoreContractSuite(async () => {
        await resetPersistedData(env);
        return createPgMeasureStore(pools.customer);
      });
    } finally {
      await closePersistencePools(pools);
    }
  });
});