import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { capabilityActivationStoreWithActive, runWithLiveCapabilityResolutionOptions } from '@solstice/config';

import { NiumGateway, SimulatedNium } from '../nium/index.ts';
import { DEFAULT_TREASURY_PAYOUT_LIMITS, TreasuryPayoutService, type PayoutKernelPort, type TeamRecipientInput } from '../treasury/index.ts';
import {
  AIRWALLEX_LIVE_CAPABILITY,
  AirwallexGateway,
  airwallexCredentialsFromEnv,
  airwallexRequestId,
  airwallexStatusToCanonical,
  LiveAirwallexTransport,
  runAirwallexReadinessCheck,
  SimulatedAirwallex,
} from './index.ts';

const kernelAllows: PayoutKernelPort = (i) => ({ allowed: true, authorityId: `ea_${i.payoutId}`, reason: 'ALLOW' });

function setup(options: { usdCents?: bigint; requireSecondApprover?: boolean; withNium?: boolean } = {}) {
  let clock = Date.parse('2026-12-15T09:00:00.000Z');
  const nowMs = () => clock;
  const now = () => new Date(clock).toISOString();
  const awx = new SimulatedAirwallex({ nowMs, ...(options.usdCents === undefined ? {} : { usdCents: options.usdCents }) });
  const gateway = new AirwallexGateway({
    transport: awx,
    credentials: { read: () => ({ clientId: awx.clientId, apiKey: awx.apiKey, loginAs: null }) },
    nowMs,
  });
  const providers: (AirwallexGateway | NiumGateway)[] = [gateway];
  let nium: SimulatedNium | null = null;
  if (options.withNium) {
    nium = new SimulatedNium({ now });
    const n = nium;
    providers.push(
      new NiumGateway({
        transport: n,
        credentials: { read: () => ({ apiKey: n.apiKey, clientHashId: n.clientHashId, customerHashId: n.customerHashId, walletHashId: n.walletHashId }) },
      }),
    );
  }
  const service = new TreasuryPayoutService({
    providers,
    kernel: kernelAllows,
    now,
    limits: { ...DEFAULT_TREASURY_PAYOUT_LIMITS, requireSecondApprover: options.requireSecondApprover ?? false },
  });
  return { awx, nium, gateway, service, advance: (ms: number) => (clock += ms) };
}

const US: TeamRecipientInput = { recipientId: 'tm_us', name: 'US Member', email: null, countryCode: 'US', account: '000987654321', routingCode: '021000021' };
const GB: TeamRecipientInput = { recipientId: 'tm_gb', name: 'UK Member', email: null, countryCode: 'GB', account: '31926819', routingCode: '601613' };
const GR: TeamRecipientInput = { recipientId: 'tm_gr', name: 'Greece Member', email: null, countryCode: 'GR', account: 'GR1601101250000000012300695', routingCode: null };
const BH: TeamRecipientInput = { recipientId: 'tm_bh', name: 'Bahrain Member', email: null, countryCode: 'BH', account: 'BH67BMAG00001299123456', routingCode: 'BMAGBHBM' };
const SA: TeamRecipientInput = { recipientId: 'tm_sa', name: 'Saudi Member', email: null, countryCode: 'SA', account: 'SA0380000000608010167519', routingCode: 'NCBKSAJE' };
const AG: TeamRecipientInput = { recipientId: 'tm_ag', name: 'Antigua Member', email: null, countryCode: 'AG', account: '1234567890', routingCode: 'ANTLAGAG' };

describe('Airwallex wire format', () => {
  it('maps transfer statuses, including PAID and late FAILED', () => {
    assert.equal(airwallexStatusToCanonical('PAID'), 'SETTLED');
    assert.equal(airwallexStatusToCanonical('SENT'), 'PROCESSING');
    assert.equal(airwallexStatusToCanonical('SCHEDULED'), 'PENDING');
    assert.equal(airwallexStatusToCanonical('OVERDUE'), 'PENDING');
    assert.equal(airwallexStatusToCanonical('FAILED'), 'REJECTED');
    assert.equal(airwallexStatusToCanonical('CANCELLED'), 'CANCELLED');
    assert.equal(airwallexStatusToCanonical('CANCELLATION_REQUESTED'), 'PROCESSING');
  });

  it('logs in once and reuses the token until it nears expiry', async () => {
    const { gateway, awx, advance } = setup();
    await gateway.balances();
    await gateway.balances();
    assert.equal(awx.logins, 1);
    advance(29 * 60_000 + 30_000); // inside the last minute: refresh
    await gateway.balances();
    assert.equal(awx.logins, 2);
  });

  it('re-logs in once when a token is revoked early', async () => {
    const { gateway, awx } = setup();
    await gateway.balances();
    awx.revokeTokens();
    const balances = await gateway.balances();
    assert.ok(!('error' in balances));
    assert.equal(awx.logins, 2);
  });

  it('sends exact decimal amounts and the derived request_id', async () => {
    const { awx, gateway } = setup();
    const seen: string[] = [];
    const spy = { send: async (r: Parameters<SimulatedAirwallex['send']>[0]) => (seen.push(r.body), awx.send(r)) };
    const g = new AirwallexGateway({ transport: spy, credentials: { read: () => ({ clientId: awx.clientId, apiKey: awx.apiKey, loginAs: null }) } });
    const corridor = g.corridor('BH')!;
    const ben = await g.createBeneficiary({ recipientId: 'x', name: 'X', email: null, corridor, account: BH.account, routingCode: BH.routingCode });
    assert.ok(ben.ok);
    await g.sendPayout({ payoutId: 'pp', beneficiaryId: ben.ok ? ben.beneficiaryId : '', corridor, amountMinor: 12_345n, purposeCode: 'wages_salary', memo: null });
    const body = seen.at(-1)!;
    assert.match(body, /"transfer_amount":12\.345[,}]/);
    assert.match(body, new RegExp(`"request_id":"${airwallexRequestId('pp')}"`));
    void gateway;
  });
});

describe('Airwallex team payouts', () => {
  it('pays the US, UK, Greece and Bahrain through Airwallex and settles them', async () => {
    const { service, awx } = setup({ usdCents: 500_000n, requireSecondApprover: true });
    for (const m of [US, GB, GR, BH]) assert.equal((await service.registerRecipient(m, 'nick')).state, 'REGISTERED', m.countryCode);
    const amounts: [TeamRecipientInput, bigint][] = [[US, 10_000n], [GB, 8_000n], [GR, 9_000n], [BH, 37_700n]];
    for (const [m, amount] of amounts) {
      await service.requestPayout({ payoutId: `pay_${m.countryCode}`, recipientId: m.recipientId, amountMinor: amount, purposeCode: 'wages_salary' }, 'nick');
      const sent = await service.approve(`pay_${m.countryCode}`, 'mark');
      assert.equal(sent?.state, 'PENDING', `${m.countryCode}: ${sent?.problem}`);
      assert.equal(sent?.provider, 'airwallex');
    }
    awx.settleAll();
    await service.sync();
    for (const [m] of amounts) assert.equal(service.payout(`pay_${m.countryCode}`)?.state, 'PAID');
  });

  it('a PAID transfer that later FAILS is recorded as returned', async () => {
    const { service, awx } = setup();
    await service.registerRecipient(US, 'nick');
    const p = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'wages_salary' }, 'nick');
    awx.advance(p.providerReference!, 'PAID');
    await service.sync();
    assert.equal(service.payout('p1')?.state, 'PAID');
    awx.advance(p.providerReference!, 'FAILED');
    await service.sync();
    assert.equal(service.payout('p1')?.state, 'RETURNED');
  });

  it('a timeout after Airwallex accepted is resolved by request_id, not a second transfer', async () => {
    const { service, awx } = setup();
    await service.registerRecipient(US, 'nick');
    awx.injectFault('TRANSFER_CREATE', 'TIMEOUT_AFTER_PROCESSING');
    const p = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'wages_salary' }, 'nick');
    assert.equal(p.state, 'PENDING');
    assert.equal(awx.transfers.size, 1);
    assert.equal(awx.requests.get('TRANSFER_CREATE'), 1);
  });

  it('a timeout before Airwallex saw it becomes NOT_PLACED only after the grace period', async () => {
    const { service, awx, advance } = setup();
    await service.registerRecipient(US, 'nick');
    awx.injectFault('TRANSFER_CREATE', 'TIMEOUT_BEFORE_PROCESSING');
    assert.equal((await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'wages_salary' }, 'nick')).state, 'UNKNOWN');
    advance(180_000);
    await service.sync();
    assert.equal(service.payout('p1')?.state, 'NOT_PLACED');
    assert.equal(awx.transfers.size, 0);
  });

  it('an insufficient balance is a rejection; a rate limit is not sent', async () => {
    const { service, awx } = setup({ usdCents: 500n });
    await service.registerRecipient(US, 'nick');
    const poor = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'wages_salary' }, 'nick');
    assert.equal(poor.state, 'REJECTED');
    awx.injectFault('TRANSFER_CREATE', 'RATE_LIMIT');
    assert.equal((await service.requestPayout({ payoutId: 'p2', recipientId: 'tm_us', amountMinor: 100n, purposeCode: 'wages_salary' }, 'nick')).state, 'NOT_PLACED');
  });

  it('a login failure means not sent, and no transfer request is made', async () => {
    const { service, awx, advance } = setup();
    await service.registerRecipient(US, 'nick');
    advance(31 * 60_000); // cached token expired: the next call must log in again
    awx.injectFault('LOGIN', 'TIMEOUT_BEFORE_PROCESSING');
    const p = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 100n, purposeCode: 'wages_salary' }, 'nick');
    assert.equal(p.state, 'NOT_PLACED');
    assert.equal(awx.requests.get('TRANSFER_CREATE'), undefined);
  });
});

describe('Routing between Airwallex and Nium', () => {
  it('Saudi Arabia and Antigua default to Nium even with Airwallex preferred', async () => {
    const { service } = setup({ withNium: true });
    assert.equal((await service.registerRecipient(US, 'nick')).provider, 'airwallex');
    assert.equal((await service.registerRecipient(SA, 'nick')).provider, 'nium');
    assert.equal((await service.registerRecipient(AG, 'nick')).provider, 'nium');
  });

  it('an unconfirmed Airwallex route can be chosen explicitly', async () => {
    const { service } = setup({ withNium: true });
    const r = await service.registerRecipient({ ...SA, recipientId: 'tm_sa2', provider: 'airwallex' }, 'nick');
    assert.equal(r.state, 'REGISTERED');
    assert.equal(r.provider, 'airwallex');
    assert.equal(r.currency, 'USD');
  });

  it('without Nium, Saudi Arabia has no default route', async () => {
    const { service } = setup();
    const r = await service.registerRecipient(SA, 'nick');
    assert.equal(r.state, 'FAILED');
    assert.match(r.problem ?? '', /no payout corridor/);
  });

  it('each payout goes through its recipient’s provider and both settle', async () => {
    const { service, awx, nium } = setup({ withNium: true, usdCents: 500_000n });
    await service.registerRecipient(US, 'nick');
    await service.registerRecipient(SA, 'nick');
    const a = await service.requestPayout({ payoutId: 'p_us', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'wages_salary' }, 'nick');
    const n = await service.requestPayout({ payoutId: 'p_sa', recipientId: 'tm_sa', amountMinor: 3_750n, purposeCode: 'IR002' }, 'nick');
    assert.equal(a.provider, 'airwallex');
    assert.equal(n.provider, 'nium');
    awx.settleAll();
    nium!.settleAll();
    await service.sync();
    assert.equal(service.payout('p_us')?.state, 'PAID');
    assert.equal(service.payout('p_sa')?.state, 'PAID');
    const snap = service.snapshot();
    assert.deepEqual(Object.keys(snap.balances).sort(), ['airwallex', 'nium']);
  });
});

describe('Live Airwallex transport (fetch injected, no network)', () => {
  const ENV = { SUNREY_LIVE_CAPABILITIES: AIRWALLEX_LIVE_CAPABILITY, SUNREY_LIVE_AUTHORIZED_BY: 'Nick, test' };
  const LIVE_RESOLUTION = {
    activationStore: capabilityActivationStoreWithActive([AIRWALLEX_LIVE_CAPABILITY]),
  };

  it('refuses to exist while the capability is off', () => {
    assert.throws(() => new LiveAirwallexTransport({ env: {} }), /not active/);
  });

  it('defaults to sandbox; production needs an explicit setting', async () => {
    await runWithLiveCapabilityResolutionOptions(LIVE_RESOLUTION, async () => {
      const urls: string[] = [];
      const fetchFn = async (url: string) => (urls.push(url), { status: 200, text: async () => '[]' });
      await new LiveAirwallexTransport({ env: ENV, fetchFn }).send({ method: 'GET', path: '/api/v1/balances/current', headers: {}, body: '' });
      await new LiveAirwallexTransport({ env: { ...ENV, SUNREY_AIRWALLEX_ENVIRONMENT: 'production' }, fetchFn }).send({
        method: 'GET',
        path: '/api/v1/balances/current',
        headers: {},
        body: '',
      });
      assert.deepEqual(urls, ['https://api.sandbox.airwallex.com/api/v1/balances/current', 'https://api.airwallex.com/api/v1/balances/current']);
    });
  });

  it('refuses unexpected paths and stops when the capability is switched off', async () => {
    await runWithLiveCapabilityResolutionOptions(LIVE_RESOLUTION, async () => {
      const env: Record<string, string> = { ...ENV };
      const t = new LiveAirwallexTransport({ env, fetchFn: async () => ({ status: 200, text: async () => '{}' }) });
      await assert.rejects(t.send({ method: 'GET', path: '/elsewhere', headers: {}, body: '' }), /unexpected Airwallex path/);
      delete env.SUNREY_LIVE_CAPABILITIES;
      await assert.rejects(t.send({ method: 'GET', path: '/api/v1/balances/current', headers: {}, body: '' }), /not active/);
    });
  });

  it('reads credentials from the deployment secrets', () => {
    assert.equal(airwallexCredentialsFromEnv({ SUNREY_AIRWALLEX_CLIENT_ID: 'c' }).read(), null);
    assert.deepEqual(airwallexCredentialsFromEnv({ SUNREY_AIRWALLEX_CLIENT_ID: 'c', SUNREY_AIRWALLEX_API_KEY: 'k' }).read(), {
      clientId: 'c',
      apiKey: 'k',
      loginAs: null,
    });
  });
});

describe('Airwallex readiness check', () => {
  it('passes for working credentials and a funded account, and flags unconfirmed routes', async () => {
    const { gateway } = setup();
    const report = await runAirwallexReadinessCheck(gateway);
    assert.equal(report.ready, true);
    assert.equal(report.checks.find((c) => c.id === 'unconfirmed_routes')?.status, 'WARN');
  });

  it('fails with wrong credentials', async () => {
    const { awx } = setup();
    const gateway = new AirwallexGateway({ transport: awx, credentials: { read: () => ({ clientId: 'x', apiKey: 'y', loginAs: null }) } });
    assert.equal((await runAirwallexReadinessCheck(gateway)).ready, false);
  });
});
