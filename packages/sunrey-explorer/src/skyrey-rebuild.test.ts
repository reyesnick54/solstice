import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { canonicalProjectionHash } from './canonical.ts';
import { developmentChainFixture } from './fixtures.ts';
import { ExplorerIndexer } from './indexer.ts';
import { ExplorerQueryService } from './queries.ts';
import { assertNoSecrets } from './privacy.ts';
import { InMemoryExplorerIndex } from './store.ts';

describe('explorer SkyRey rebuild', () => {
  it('rebuild from genesis yields identical SkyRey views', () => {
    const chain = developmentChainFixture(5);
    const first = new ExplorerIndexer(chain, { store: new InMemoryExplorerIndex() });
    first.indexFromGenesis();
    const q1 = new ExplorerQueryService(first);
    const saved = q1.skyrey();
    const hash = canonicalProjectionHash(first.store.projection());

    const second = new ExplorerIndexer(chain, { store: new InMemoryExplorerIndex() });
    second.indexFromGenesis();
    const q2 = new ExplorerQueryService(second);
    assert.deepEqual(q2.skyrey(), saved);
    assert.equal(canonicalProjectionHash(second.store.projection()), hash);
    assert.equal(saved.epochs.length, 1);
    assert.equal(saved.trades.length, 1);
    assertNoSecrets(saved);
    assert.doesNotMatch(JSON.stringify(saved), /civicScore|epochPseudonym|personId/i);
  });
});