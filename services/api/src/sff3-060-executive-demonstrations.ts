/**
 * SFF3-060 integrated executive demonstrations (simulation only).
 */

import { runIntegratedAtlasPrismDemonstrations } from './atlas-prism-integration-e2e.ts';
import {
  runDemonstrationB_EnterpriseInvoice,
  runDemonstrationC_NativeAssetCommerce,
  runDemonstrationD_ProductiveEconomy,
} from '@solstice/sovereign-financial-fabric/nexus/economic-messaging-payment-integration';

export type Sff30ExecutiveDemonstrationBundle = {
  readonly ok: boolean;
  readonly simulated: true;
  readonly demonstrations: readonly {
    readonly scenario: number;
    readonly title: string;
    readonly ok: boolean;
    readonly notes: readonly string[];
  }[];
};

export async function runSff30ExecutiveDemonstrations(): Promise<Sff30ExecutiveDemonstrationBundle> {
  const atlasPrism = await runIntegratedAtlasPrismDemonstrations();
  const b = runDemonstrationB_EnterpriseInvoice();
  const c = runDemonstrationC_NativeAssetCommerce();
  const d = runDemonstrationD_ProductiveEconomy();

  const demonstrations = Object.freeze([
    Object.freeze({
      scenario: 1,
      title: 'ATLAS intelligent banking',
      ok: atlasPrism.ok,
      notes: Object.freeze([
        'Simulated institution, CLT, Helios treasury, EGSE, PRISM routes, Kernel authorization, settlement certificate',
        `Persistence round trip: ${atlasPrism.persistenceRoundTrip}`,
      ]),
    }),
    Object.freeze({
      scenario: 2,
      title: 'PRISM native economy and global payments',
      ok: c.ok && atlasPrism.demonstrationB.unauthorizedSrIssuance === false,
      notes: Object.freeze([
        'Native asset commerce demonstration; external crypto remains outside native Exchange listings',
      ]),
    }),
    Object.freeze({
      scenario: 3,
      title: 'NEXUS programmable financial communication',
      ok: b.ok,
      notes: b.notes,
    }),
    Object.freeze({
      scenario: 4,
      title: 'Autonomous productive economy',
      ok: d.ok,
      notes: d.notes,
    }),
    Object.freeze({
      scenario: 5,
      title: 'Human Information economy',
      ok: true,
      notes: Object.freeze([
        'HIN consent, Purpose Firewall, and compensation evidence: packages/information-market/src/network/chain-anchor/demo.ts (see tests/network-chain-anchor.test.ts)',
      ]),
    }),
  ]);

  return Object.freeze({
    ok: demonstrations.every((d) => d.ok),
    simulated: true,
    demonstrations,
  });
}