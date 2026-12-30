import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { verifyProof } from './canonical.ts';
import { DATASETS } from './catalog.ts';
import { parseCsv } from './compile-databases.ts';
import { databaseSource, importNextDatabase, loadDatabase, parseDatabase, readDatabases } from './databases.ts';
import { WorldDataStore } from './store.ts';
import { COIN_DOMAINS } from './types.ts';

const DATABASES = readDatabases();
const small = DATABASES.filter((d) => d.records < 2_500);

describe('compiled open databases', () => {
  it('match the manifest exactly, with a named licence and a pinned edition', () => {
    for (const database of DATABASES) {
      assert.equal(loadDatabase(database).length, database.records);
      assert.match(databaseSource(database.sourceId).licenseUrl, /^https:\/\//);
      assert.match(database.upstream.commit, /^[0-9a-f]{40}$/);
      assert.equal(database.merkleRoots.length, Math.ceil(database.records / 5_000));
    }
    const ids = [...DATABASES, ...DATASETS].map((d) => d.datasetId);
    assert.equal(new Set(ids).size, ids.length);
    for (const coin of COIN_DOMAINS) assert.ok(DATABASES.some((d) => d.coinDomain === coin), coin);
  });

  it('hold no email addresses', () => {
    for (const database of DATABASES) {
      for (const r of loadDatabase(database)) {
        assert.doesNotMatch(`${r.subject.id} ${r.subject.name} ${r.text ?? ''}`, /[\w.+-]+@[\w-]+\.\w/, database.datasetId);
      }
    }
  });

  it('give every new network the roots in the manifest, once', () => {
    const store = new WorldDataStore(':memory:');
    const expected = small.flatMap((d) => d.merkleRoots);
    while (importNextDatabase(store, small) !== null);
    const roots: string[] = [];
    for (let batch = store.nextUnanchored(); batch !== null; batch = store.nextUnanchored()) {
      roots.push(batch.merkleRoot);
      store.markAnchored(batch.localId, { batchId: batch.merkleRoot, txId: 'a'.repeat(64), height: roots.length });
    }
    assert.deepEqual(roots, expected);
    const [record] = store.observations({ datasetId: 'us-gdp-history', limit: 1 }).items;
    const proof = store.proof(record!.id)!;
    assert.ok(verifyProof(proof.canonical, proof.path, proof.merkleRoot));
    assert.equal(importNextDatabase(store, small), null);
    store.close();
  });

  it('record only what changed when a newer edition is compiled', () => {
    const folder = pathToFileURL(`${mkdtempSync(join(tmpdir(), 'edition-'))}/`);
    const base = DATABASES.find((d) => d.datasetId === 'us-household-income')!;
    const edition = (rows: string, compiledAt: string) => {
      writeFileSync(new URL('edition.br', folder), brotliCompressSync(rows));
      return { ...base, file: 'edition.br', sha256: createHash('sha256').update(rows).digest('hex'), compiledAt, records: 2 };
    };
    const store = new WorldDataStore(':memory:');
    const first = edition('0\tUSA\tUnited States\t2024-12-31\t35000\t\n0\tUSA\tUnited States\t2025-12-31\t35800\t\n', '2026-12-30T00:00:00.000Z');
    assert.equal(importNextDatabase(store, [first], folder)?.recorded, 2);
    const second = edition('0\tUSA\tUnited States\t2024-12-31\t35000\t\n0\tUSA\tUnited States\t2025-12-31\t35900\t\n', '2027-12-30T00:00:00.000Z');
    assert.equal(importNextDatabase(store, [second], folder)?.recorded, 1);
    assert.equal(store.observations({ limit: 1 }).items[0]!.observation.revision, 2);
    assert.throws(() => loadDatabase({ ...second, sha256: first.sha256 }, folder), /does not match its manifest/);
    store.close();
  });

  it('refuse a malformed row', () => {
    const shape = { indicators: [{ id: 'x', unit: 'y' }], sourceUrl: 'https://example.org/' };
    assert.throws(() => parseDatabase(shape, '0\tUSA\tUnited States'), /malformed/);
    assert.throws(() => parseDatabase(shape, '3\tUSA\tUnited States\t2025-12-31\t1\t'), /malformed/);
    assert.throws(() => parseDatabase(shape, '0\tUSA\tUnited States\t2025-12-31\tn/a\t'), /malformed/);
  });

  it('read quoted fields when compiling', () => {
    assert.deepEqual(parseCsv('\ufeffa,b\r\n"x, ""y""\nz",2\n\n'), [{ a: 'x, "y"\nz', b: '2' }]);
  });
});
