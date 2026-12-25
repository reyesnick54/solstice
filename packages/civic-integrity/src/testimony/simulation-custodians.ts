/**
 * Wave 10 P10.2 simulation custodian directory (replaced by anchored custodian sets in P10.4).
 * Fixture keys only — never used for production custody.
 */

import { createHash } from 'node:crypto';

import { generateHybridKemKeyPair } from '@solstice/security';

import {
  CUSTODIAN_SET_SCHEMA,
  type CustodianRecordV1,
  type CustodianSetV1,
  validateCustodianSet,
} from './custodian-sets.ts';

export type SimulationCustodianV1 = Readonly<{
  readonly custodianId: string;
  readonly organisation: string;
  readonly jurisdiction: string;
  readonly operatorKind: 'SUNREY' | 'INDEPENDENT';
  readonly kemPublicKey: Uint8Array;
  readonly kemSecretKey: Uint8Array;
  readonly signingPublicKey: Uint8Array;
  readonly x: number;
}>;

const SIM_SEEDS = [
  { custodianId: 'cust_sim_alpha', organisation: 'Alpha Rights Archive', jurisdiction: 'CH', operatorKind: 'INDEPENDENT' as const, x: 1, purpose: 'skyrey-testimony-custodian-sim-alpha' },
  { custodianId: 'cust_sim_beta', organisation: 'Beta Witness Lab', jurisdiction: 'CA', operatorKind: 'INDEPENDENT' as const, x: 2, purpose: 'skyrey-testimony-custodian-sim-beta' },
  { custodianId: 'cust_sim_gamma', organisation: 'Gamma Civic Vault', jurisdiction: 'DE', operatorKind: 'INDEPENDENT' as const, x: 3, purpose: 'skyrey-testimony-custodian-sim-gamma' },
  { custodianId: 'cust_sim_delta', organisation: 'Delta Field Desk', jurisdiction: 'KE', operatorKind: 'INDEPENDENT' as const, x: 4, purpose: 'skyrey-testimony-custodian-sim-delta' },
  { custodianId: 'cust_sim_sunrey', organisation: 'SunRey Simulation Custody', jurisdiction: 'US', operatorKind: 'SUNREY' as const, x: 5, purpose: 'skyrey-testimony-custodian-sim-sunrey' },
] as const;

export const SIMULATION_CUSTODIAN_SET_ID = 'cip.testimony.custodian_set.simulation.v1' as const;

export function buildSimulationCustodianDirectory(): readonly SimulationCustodianV1[] {
  return Object.freeze(
    SIM_SEEDS.map((row) => {
      const seed = createHash('sha256').update(`sunrey/civic/testimony/custodian_sim/${row.purpose}/v1`, 'utf8').digest();
      const kem = generateHybridKemKeyPair(seed);
      const signingPublicKey = createHash('sha256')
        .update(`sunrey/civic/testimony/custodian_signing/${row.custodianId}/v1`)
        .digest();
      return Object.freeze({
        custodianId: row.custodianId,
        organisation: row.organisation,
        jurisdiction: row.jurisdiction,
        operatorKind: row.operatorKind,
        kemPublicKey: kem.publicKey,
        kemSecretKey: kem.secretKey,
        signingPublicKey,
        x: row.x,
      });
    }),
  );
}

export function buildSimulationCustodianSetV1(version = 1): CustodianSetV1 {
  const rows = buildSimulationCustodianDirectory();
  const custodians = rows.map(
    (row): CustodianRecordV1 =>
      Object.freeze({
        custodianId: row.custodianId,
        organisation: row.organisation,
        jurisdiction: row.jurisdiction,
        operatorKind: row.operatorKind,
        kemPublicKey: row.kemPublicKey,
        signingPublicKey: row.signingPublicKey,
        x: row.x,
      }),
  ) as unknown as CustodianSetV1['custodians'];
  const set: CustodianSetV1 = Object.freeze({
    schema: CUSTODIAN_SET_SCHEMA,
    custodianSetId: SIMULATION_CUSTODIAN_SET_ID,
    version,
    threshold: 3,
    custodians,
    activatedAt: '2025-01-01T00:00:00Z',
  });
  validateCustodianSet(set);
  return set;
}