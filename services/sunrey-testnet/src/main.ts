/**
 * SunRey Testnet-2: seven validators, the open-data pipeline and the public
 * read API in one service. Test network only; its coins have no monetary value.
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { resolveLiveCapabilities } from '@solstice/config';
import {
  DATASETS,
  importNextDatabase,
  readDatabases,
  WorldDataLiveTransport,
  WorldDataPipeline,
  WorldDataStore,
} from '@solstice/sunrey-chain/world-data';
import { ChainClient } from './chain-client.ts';
import { createGateway } from './gateway.ts';
import { ValidatorSupervisor } from './supervisor.ts';

const env = process.env;

function setting(name: string, fallback: string): string {
  const value = env[name]?.trim();
  return value === undefined || value === '' ? fallback : value;
}

function positive(name: string, fallback: number): number {
  const value = Number(setting(name, String(fallback)));
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${name} must be a positive whole number`);
  return value;
}

function log(event: string, fields: Readonly<Record<string, unknown>> = {}): void {
  console.log(JSON.stringify({ at: new Date().toISOString(), service: 'sunrey-testnet', event, ...fields }));
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Give the operator treasury test units of SunRey Coin and MoonRey Coin, once.
 * SkyRey Coin has no such step: it is only ever emitted against an anchored
 * civic settlement, on the test network too.
 */
async function issueLaunchUnits(chain: ChainClient): Promise<void> {
  const units = setting('SUNREY_TESTNET_LAUNCH_UNITS', '');
  if (units === '') return;
  if (!/^[1-9]\d{0,29}$/.test(units)) throw new Error('SUNREY_TESTNET_LAUNCH_UNITS must be a whole number of smallest units');
  const summary = (await chain.read('/v1/summary')).body as {
    coins: readonly { asset_id: string; supply: { issued: string } }[];
  };
  for (const coin of ['SUNREY_COIN', 'MOONREY_COIN']) {
    if (summary.coins.find((c) => c.asset_id === coin)?.supply.issued !== '0') continue;
    const result = await chain.ops(['issue', '--coin', coin, '--units', units, '--authorization', `launch-${coin.toLowerCase()}`]);
    log('launch_units_issued', { coin, units, height: result['height'] });
  }
}

async function main(): Promise<void> {
  if (process.getuid?.() === 0) throw new Error('refusing to run as root');
  const secret = env['SUNREY_TESTNET_SECRET']?.trim() ?? '';
  if (secret.length < 32) throw new Error('SUNREY_TESTNET_SECRET must be set to at least 32 characters');
  const dataDir = setting('SUNREY_TESTNET_DATA_DIR', '/var/lib/sunrey');
  const binDir = setting('SUNREY_TESTNET_BIN_DIR', '/usr/local/bin');
  mkdirSync(dataDir, { recursive: true });

  const supervisor = new ValidatorSupervisor({
    binary: join(binDir, 'sunrey-validator-node'),
    dataDir,
    secret,
    blockIntervalMs: positive('SUNREY_BLOCK_INTERVAL_MS', 10_000),
    p2pBasePort: 27_000,
    operatorBasePort: 28_000,
    log,
  });
  supervisor.start();

  const chain = new ChainClient({
    operatorPorts: supervisor.operatorPorts,
    opsBinary: join(binDir, 'sunrey-testnet-ops'),
    secret,
  });
  const store = new WorldDataStore(join(dataDir, 'world-data.sqlite'));

  const collecting = resolveLiveCapabilities(env).active.has('world.data.public');
  if (!collecting) log('collection_off', { capability: 'world.data.public' });

  const gateway = createGateway({
    chain,
    store,
    collecting: () => collecting,
    allowedOrigins: setting(
      'SUNREY_TESTNET_ALLOWED_ORIGINS',
      'https://dashboard.sunrey.xyz,https://app.sunrey.xyz,https://blockchain.sunrey.xyz',
    )
      .split(',')
      .map((origin) => origin.trim()),
  });
  const port = positive('PORT', 10_000);
  gateway.listen(port, '0.0.0.0', () => log('listening', { port }));

  let running = true;
  let stopping = false;
  const stop = (signal: string): void => {
    if (stopping) return;
    stopping = true;
    running = false;
    log('stopping', { signal });
    gateway.close();
    void supervisor.stop().then(() => {
      store.close();
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));

  while (running) {
    try {
      const summary = (await chain.read('/v1/summary')).body as { advancing?: boolean };
      if (summary.advancing === true) break;
    } catch {
      // validators are still starting
    }
    await sleep(1_000);
  }

  await issueLaunchUnits(chain).catch((error: unknown) =>
    log('launch_issuance_failed', { error: error instanceof Error ? error.message : String(error) }),
  );

  const pipeline = new WorldDataPipeline({
    store,
    chain,
    datasets: DATASETS,
    log,
    transport: collecting ? new WorldDataLiveTransport({ env }) : { getText: () => Promise.reject(new Error('collection is off')) },
  });

  const anchorLoop = async (): Promise<void> => {
    let delay = 1_000;
    while (running) {
      try {
        const worked = await pipeline.anchorOnce();
        delay = worked ? 50 : 2_000;
      } catch (error) {
        delay = Math.min(delay * 2, 60_000);
        if (running) log('anchor_failed', { error: error instanceof Error ? error.message : String(error), retryInMs: delay });
      }
      await sleep(delay);
    }
  };
  const collectLoop = async (): Promise<void> => {
    while (running && collecting) {
      const worked = await pipeline.collectOnce();
      // One request at a time, with a pause: these are shared public services.
      await sleep(worked ? 1_500 : 10_000);
    }
  };
  // The compiled databases ship with the code, so they need no outside
  // connection and no live switch. One at a time keeps the API answering.
  const databases = readDatabases();
  const databaseLoop = async (): Promise<void> => {
    while (running) {
      try {
        const imported = importNextDatabase(store, databases);
        if (imported === null) return;
        log('database_recorded', { dataset: imported.database.datasetId, coin: imported.database.coinDomain, records: imported.recorded });
      } catch (error) {
        // A damaged file must not stop the network or the live feeds.
        log('database_failed', { error: error instanceof Error ? error.message : String(error) });
        return;
      }
      await sleep(1_000);
    }
  };
  await Promise.all([anchorLoop(), collectLoop(), databaseLoop()]);
}

main().catch((error: unknown) => {
  log('fatal', { error: error instanceof Error ? error.message : String(error) });
  process.exit(1);
});
