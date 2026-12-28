/** Talks to the local validators: reads over loopback, writes through the operator tool. */

import { spawn } from 'node:child_process';

import { SOURCES } from '../../../packages/sunrey-chain/src/world-data/catalog.ts';
import type { AnchorPort, AnchorResult } from '../../../packages/sunrey-chain/src/world-data/pipeline.ts';
import type { BatchRow } from '../../../packages/sunrey-chain/src/world-data/store.ts';

export type ChainReply = { readonly status: number; readonly body: unknown };

const READ_TIMEOUT_MS = 5_000;
const OPS_TIMEOUT_MS = 200_000;

export class ChainClient implements AnchorPort {
  readonly #ports: readonly number[];
  readonly #opsBinary: string;
  readonly #secret: string;

  constructor(input: { readonly operatorPorts: readonly number[]; readonly opsBinary: string; readonly secret: string }) {
    this.#ports = input.operatorPorts;
    this.#opsBinary = input.opsBinary;
    this.#secret = input.secret;
  }

  /** Ask validators in order until one answers; any of them holds the full chain. */
  async read(path: string): Promise<ChainReply> {
    let failure: unknown = new Error('no validators configured');
    for (const port of this.#ports) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
        return { status: response.status, body: await response.json() };
      } catch (error) {
        failure = error;
      }
    }
    throw failure;
  }

  async #livePort(): Promise<number> {
    for (const port of this.#ports) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/ready`, { signal: AbortSignal.timeout(READ_TIMEOUT_MS) });
        if (response.ok) return port;
      } catch {
        // try the next validator
      }
    }
    throw new Error('no validator is ready');
  }

  async ops(args: readonly string[], input = ''): Promise<Record<string, unknown>> {
    const port = await this.#livePort();
    return new Promise((resolve, reject) => {
      const child = spawn(this.#opsBinary, ['--node', `127.0.0.1:${port}`, '--wait', ...args], {
        env: { SUNREY_TESTNET_SECRET: this.#secret },
        stdio: ['pipe', 'pipe', 'pipe'],
        timeout: OPS_TIMEOUT_MS,
      });
      let out = '';
      let err = '';
      child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString('utf8')));
      child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString('utf8')));
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve(JSON.parse(out) as Record<string, unknown>);
        else reject(new Error(err.trim() || `operator tool exited with ${String(code)}`));
      });
      child.stdin.on('error', () => undefined);
      child.stdin.end(input);
    });
  }

  async anchor(batch: BatchRow, schemaId: string): Promise<AnchorResult> {
    const input = JSON.stringify({
      coin_domain: batch.coinDomain,
      source_id: batch.sourceId,
      dataset_id: batch.datasetId,
      license_id: SOURCES.find((source) => source.id === batch.sourceId)?.licenseId ?? 'UNKNOWN',
      schema_id: schemaId,
      merkle_root: batch.merkleRoot,
      leaf_count: batch.leafCount,
      window_from_ms: batch.windowFromMs,
      window_to_ms: batch.windowToMs,
    });
    const described = await this.ops(['anchor', '--describe'], input);
    const batchId = String(described['batch_id']);
    // The process may have died after the chain accepted this batch but before
    // the store recorded it. The batch id is derived from content, so look first.
    const known = await this.#find(batchId);
    if (known !== null) return known;
    const result = await this.ops(['anchor'], input);
    return { batchId, txId: String(result['tx_id']), height: Number(result['height']) };
  }

  async #find(batchId: string): Promise<AnchorResult | null> {
    const reply = await this.read(`/v1/anchor?batch=${batchId}`);
    if (reply.status !== 200) return null;
    const body = reply.body as { tx_id: string; height: number };
    return { batchId, txId: body.tx_id, height: body.height };
  }
}
