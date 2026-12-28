/**
 * Runs the seven Testnet-2 validators as separate processes on one host and
 * restarts any that exit.
 *
 * Seven processes on one machine prove the consensus protocol, not
 * decentralization: one operator and one host can stop or replace all of them.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export const VALIDATORS = Object.freeze(['A', 'B', 'C', 'D', 'E', 'F', 'G']);

const RESTART_MIN_MS = 1_000;
const RESTART_MAX_MS = 60_000;
const HEALTHY_AFTER_MS = 60_000;
const STOP_GRACE_MS = 8_000;

export type SupervisorConfig = {
  readonly binary: string;
  readonly dataDir: string;
  readonly secret: string;
  readonly blockIntervalMs: number;
  readonly p2pBasePort: number;
  readonly operatorBasePort: number;
  readonly log: (event: string, fields: Readonly<Record<string, unknown>>) => void;
};

export class ValidatorSupervisor {
  readonly #config: SupervisorConfig;
  readonly #children = new Map<string, ChildProcess>();
  readonly #backoff = new Map<string, number>();
  readonly restarts = new Map<string, number>();
  #stopping = false;

  constructor(config: SupervisorConfig) {
    this.#config = config;
  }

  get operatorPorts(): readonly number[] {
    return VALIDATORS.map((_, index) => this.#config.operatorBasePort + index);
  }

  start(): void {
    for (const name of VALIDATORS) this.#launch(name);
  }

  #launch(name: string): void {
    if (this.#stopping) return;
    const { binary, dataDir, secret, blockIntervalMs, p2pBasePort, operatorBasePort, log } = this.#config;
    const index = VALIDATORS.indexOf(name);
    const directory = join(dataDir, 'validators', name);
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const startedAt = Date.now();
    const child = spawn(binary, [], {
      // Only what a validator needs: no inherited service environment.
      env: {
        SUNREY_NETWORK_ID: 'net_sunrey_testnet_2',
        SUNREY_CHAIN_ID: 'chn_sunrey_testnet_2',
        SUNREY_TESTNET_SECRET: secret,
        SUNREY_BLOCK_INTERVAL_MS: String(blockIntervalMs),
        SUNREY_VALIDATOR_NAME: name,
        SUNREY_DATA_DIR: directory,
        SUNREY_P2P_ADDR: `127.0.0.1:${p2pBasePort + index}`,
        SUNREY_OPERATOR_ADDR: `127.0.0.1:${operatorBasePort + index}`,
        // Each validator dials the ones before it: exactly one link per pair.
        SUNREY_SEEDS: VALIDATORS.slice(0, index)
          .map((_, peer) => `127.0.0.1:${p2pBasePort + peer}`)
          .join(','),
        RUST_LOG: 'warn',
      },
      stdio: ['ignore', 'inherit', 'inherit'],
    });
    this.#children.set(name, child);
    const ended = (reason: string): void => {
      if (this.#children.get(name) !== child) return;
      this.#children.delete(name);
      if (this.#stopping) return;
      const healthy = Date.now() - startedAt >= HEALTHY_AFTER_MS;
      const delay = healthy ? RESTART_MIN_MS : Math.min((this.#backoff.get(name) ?? RESTART_MIN_MS / 2) * 2, RESTART_MAX_MS);
      this.#backoff.set(name, delay);
      this.restarts.set(name, (this.restarts.get(name) ?? 0) + 1);
      log('validator_exited', { validator: name, reason, restartInMs: delay });
      setTimeout(() => this.#launch(name), delay).unref();
    };
    child.on('error', (error) => ended(error.message));
    child.on('exit', (code, signal) => ended(signal ?? `code ${String(code)}`));
  }

  async stop(): Promise<void> {
    this.#stopping = true;
    const children = [...this.#children.values()];
    const exited = Promise.all(children.map((child) => new Promise((resolve) => child.once('exit', resolve))));
    for (const child of children) child.kill('SIGTERM');
    const timer = setTimeout(() => children.forEach((child) => child.kill('SIGKILL')), STOP_GRACE_MS);
    await exited;
    clearTimeout(timer);
  }
}
