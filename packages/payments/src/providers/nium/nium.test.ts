import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { capabilityActivationStoreWithActive, runWithLiveCapabilityResolutionOptions } from '@solstice/config';

import {
  DEFAULT_TREASURY_PAYOUT_LIMITS,
  TreasuryPayoutService,
  type PayoutKernelPort,
  type TeamRecipientInput,
} from '../treasury/index.ts';
import {
  isValidIban,
  LiveNiumTransport,
  minorToDecimal,
  NIUM_LIVE_CAPABILITY,
  NiumGateway,
  niumCredentialsFromEnv,
  niumExternalId,
  niumStatusToCanonical,
  runNiumReadinessCheck,
  SimulatedNium,
} from './index.ts';

const kernelAllows: PayoutKernelPort = (i) => ({ allowed: true, authorityId: `ea_${i.payoutId}`, reason: 'ALLOW' });

function setup(options: { kernel?: PayoutKernelPort; usdCents?: bigint; requireSecondApprover?: boolean } = {}) {
  let clock = Date.parse('2026-12-15T09:00:00.000Z');
  const now = () => new Date(clock).toISOString();
  const nium = new SimulatedNium({ now, ...(options.usdCents === undefined ? {} : { usdCents: options.usdCents }) });
  const gateway = new NiumGateway({
    transport: nium,
    credentials: {
      read: () => ({
        apiKey: nium.apiKey,
        clientHashId: nium.clientHashId,
        customerHashId: nium.customerHashId,
        walletHashId: nium.walletHashId,
      }),
    },
  });
  const service = new TreasuryPayoutService({
    providers: [gateway],
    kernel: options.kernel ?? kernelAllows,
    now,
    limits: { ...DEFAULT_TREASURY_PAYOUT_LIMITS, requireSecondApprover: options.requireSecondApprover ?? true },
  });
  return { nium, gateway, service, advance: (ms: number) => (clock += ms) };
}

const TEAM: Record<string, TeamRecipientInput> = {
  US: { recipientId: 'tm_us', name: 'US Member', email: 'us@sunrey.xyz', countryCode: 'US', account: '000987654321', routingCode: '021000021' },
  GB: { recipientId: 'tm_gb', name: 'UK Member', email: null, countryCode: 'GB', account: '31926819', routingCode: '601613' },
  GR: { recipientId: 'tm_gr', name: 'Greece Member', email: null, countryCode: 'GR', account: 'GR16 0110 1250 0000 0001 2300 695', routingCode: null },
  BH: { recipientId: 'tm_bh', name: 'Bahrain Member', email: null, countryCode: 'BH', account: 'BH67BMAG00001299123456', routingCode: 'BMAGBHBM' },
  AG: { recipientId: 'tm_ag', name: 'Antigua Member', email: null, countryCode: 'AG', account: '1234567890', routingCode: 'ANTLAGAG' },
  SA: { recipientId: 'tm_sa', name: 'Saudi Member', email: null, countryCode: 'SA', account: 'SA0380000000608010167519', routingCode: null },
};

describe('Nium wire format and helpers', () => {
  it('formats minor units exactly, including three-decimal BHD', () => {
    assert.equal(minorToDecimal(12_345n, 2), '123.45');
    assert.equal(minorToDecimal(12_345n, 3), '12.345');
    assert.equal(minorToDecimal(5n, 2), '0.05');
  });

  it('validates IBAN check digits', () => {
    assert.equal(isValidIban('GR1601101250000000012300695'), true);
    assert.equal(isValidIban('GR1601101250000000012300696'), false);
    assert.equal(isValidIban('SA0380000000608010167519'), true);
  });

  it('maps Nium statuses to canonical rail statuses', () => {
    assert.equal(niumStatusToCanonical('PAID'), 'SETTLED');
    assert.equal(niumStatusToCanonical('RETURN'), 'RETURNED');
    assert.equal(niumStatusToCanonical('SENT_TO_BANK'), 'PROCESSING');
    assert.equal(niumStatusToCanonical('INITIATED'), 'PENDING');
    assert.equal(niumStatusToCanonical('EXPIRED'), 'CANCELLED');
    assert.equal(niumStatusToCanonical('FAILED'), 'REJECTED');
    assert.equal(niumStatusToCanonical('SOMETHING_NEW'), 'UNKNOWN');
  });

  it('derives a stable externalId per payout', () => {
    assert.equal(niumExternalId('p1'), niumExternalId('p1'));
    assert.notEqual(niumExternalId('p1'), niumExternalId('p2'));
  });

  it('sends the amount as an exact JSON number and the externalId as the idempotency key', async () => {
    const seen: { headers: Record<string, string>; body: string }[] = [];
    const { nium, gateway } = setup();
    const spy = { send: async (r: Parameters<SimulatedNium['send']>[0]) => (seen.push({ headers: { ...r.headers }, body: r.body }), nium.send(r)) };
    const g = new NiumGateway({ transport: spy, credentials: { read: () => ({ apiKey: nium.apiKey, clientHashId: nium.clientHashId, customerHashId: nium.customerHashId, walletHashId: nium.walletHashId }) } });
    const ben = await g.createBeneficiary({ recipientId: 'x', name: 'X', email: null, corridor: (await import('./corridors.ts')).NIUM_CORRIDORS.BH, account: 'BH67BMAG00001299123456', routingCode: 'BMAGBHBM' });
    assert.ok(ben.ok);
    await g.sendPayout({ payoutId: 'pp', beneficiaryId: ben.ok ? ben.beneficiaryId : '', corridor: (await import('./corridors.ts')).NIUM_CORRIDORS.BH, amountMinor: 12_345n, purposeCode: 'IR002', memo: null });
    const payout = seen.at(-1)!;
    assert.match(payout.body, /"destinationAmount":12\.345[,}]/);
    assert.equal(payout.headers['x-request-id'], niumExternalId('pp'));
    void gateway;
  });
});

describe('Team payouts to all six countries', () => {
  it('registers a team member in each country and pays each one after a second approval', async () => {
    const { service, nium } = setup({ usdCents: 500_000n });
    for (const member of Object.values(TEAM)) {
      const r = await service.registerRecipient(member, 'nick');
      assert.equal(r.state, 'REGISTERED', `${member.countryCode}: ${r.problem}`);
    }
    const amounts: Record<string, bigint> = { US: 10_000n, GB: 8_000n, GR: 9_000n, BH: 3_770n * 10n, AG: 10_000n, SA: 37_500n };
    for (const [cc, amount] of Object.entries(amounts)) {
      const requested = await service.requestPayout({ payoutId: `pay_${cc}`, recipientId: TEAM[cc]!.recipientId, amountMinor: amount, purposeCode: 'IR002' }, 'nick');
      assert.equal(requested.state, 'PENDING_APPROVAL');
      const sent = await service.approve(`pay_${cc}`, 'mark');
      assert.equal(sent?.state, 'PENDING', `${cc}: ${sent?.problem}`);
      assert.ok(sent?.authorityId);
    }
    assert.equal(nium.remittances.size, 6);
    nium.settleAll();
    await service.sync();
    for (const cc of Object.keys(amounts)) assert.equal(service.payout(`pay_${cc}`)?.state, 'PAID', cc);
    assert.equal(service.payout('pay_BH')?.amountDisplay, '37.700 BHD');
    assert.equal(service.payout('pay_AG')?.currency, 'USD');
    assert.ok(service.verifyEventLog());
  });

  it('refuses bad bank details before anything reaches Nium', async () => {
    const { service, nium } = setup();
    const badIban = await service.registerRecipient({ ...TEAM.GR!, recipientId: 'bad1', account: 'GR1601101250000000012300696' }, 'nick');
    assert.equal(badIban.state, 'FAILED');
    assert.match(badIban.problem ?? '', /check digits/);
    const noSort = await service.registerRecipient({ ...TEAM.GB!, recipientId: 'bad2', routingCode: null }, 'nick');
    assert.match(noSort.problem ?? '', /sort code/);
    const wrongCountry = await service.registerRecipient({ ...TEAM.US!, recipientId: 'bad3', countryCode: 'FR' }, 'nick');
    assert.match(wrongCountry.problem ?? '', /no payout corridor/);
    assert.equal(nium.requests.get('BENEFICIARY'), undefined);
  });
});

describe('Payout controls', () => {
  it('the requester cannot approve their own payout', async () => {
    const { service, nium } = setup();
    await service.registerRecipient(TEAM.US!, 'nick');
    await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 10_000n, purposeCode: 'IR002' }, 'nick');
    const self = await service.approve('p1', 'nick');
    assert.equal(self?.state, 'PENDING_APPROVAL');
    assert.equal(nium.requests.get('REMITTANCE'), undefined);
  });

  it('enforces the per-payout limit and unknown recipients', async () => {
    const { service } = setup();
    await service.registerRecipient(TEAM.US!, 'nick');
    const big = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 50_001n, purposeCode: 'IR002' }, 'nick');
    assert.equal(big.state, 'REFUSED');
    assert.match(big.problem ?? '', /ABOVE_PER_PAYOUT_LIMIT/);
    const nobody = await service.requestPayout({ payoutId: 'p2', recipientId: 'ghost', amountMinor: 100n, purposeCode: 'IR002' }, 'nick');
    assert.match(nobody.problem ?? '', /RECIPIENT_NOT_REGISTERED/);
  });

  it('returns the Kernel refusal unchanged and sends nothing', async () => {
    const { service, nium } = setup({ kernel: () => ({ allowed: false, authorityId: null, reason: 'BLOCK: purpose proof failed' }) });
    await service.registerRecipient(TEAM.US!, 'nick');
    await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 10_000n, purposeCode: 'IR002' }, 'nick');
    const result = await service.approve('p1', 'mark');
    assert.equal(result?.state, 'REFUSED');
    assert.equal(result?.problem, 'kernel: BLOCK: purpose proof failed');
    assert.equal(nium.requests.get('REMITTANCE'), undefined);
  });

  it('a payout id is paid at most once', async () => {
    const { service, nium } = setup({ requireSecondApprover: false });
    await service.registerRecipient(TEAM.US!, 'nick');
    await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 10_000n, purposeCode: 'IR002' }, 'nick');
    await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 10_000n, purposeCode: 'IR002' }, 'nick');
    assert.equal(nium.remittances.size, 1);
  });

  it('the kill switch voids pending approvals and blocks new payouts', async () => {
    const { service } = setup();
    await service.registerRecipient(TEAM.US!, 'nick');
    await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 10_000n, purposeCode: 'IR002' }, 'nick');
    service.engageKillSwitch('nick', 'test');
    assert.equal(service.payout('p1')?.state, 'REFUSED');
    const blocked = await service.requestPayout({ payoutId: 'p2', recipientId: 'tm_us', amountMinor: 100n, purposeCode: 'IR002' }, 'nick');
    assert.match(blocked.problem ?? '', /KILL_SWITCH_ENGAGED/);
  });

  it('a Nium rejection is recorded, and a return is reflected after sync', async () => {
    const { service, nium } = setup({ usdCents: 5_000n, requireSecondApprover: false });
    await service.registerRecipient(TEAM.US!, 'nick');
    const tooMuch = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 10_000n, purposeCode: 'IR002' }, 'nick');
    assert.equal(tooMuch.state, 'REJECTED');
    assert.match(tooMuch.problem ?? '', /Insufficient/);

    const ok = await service.requestPayout({ payoutId: 'p2', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'IR002' }, 'nick');
    assert.equal(ok.state, 'PENDING');
    nium.advance(ok.providerReference!, 'SENT_TO_BANK');
    nium.advance(ok.providerReference!, 'RETURN');
    await service.sync();
    assert.equal(service.payout('p2')?.state, 'RETURNED');
  });
});

describe('Ambiguous Nium answers', () => {
  it('a timeout after Nium accepted the payout is resolved by lookup, not a second payout', async () => {
    const { service, nium } = setup({ requireSecondApprover: false });
    await service.registerRecipient(TEAM.SA!, 'nick');
    nium.injectFault('REMITTANCE', 'TIMEOUT_AFTER_PROCESSING');
    const result = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_sa', amountMinor: 37_500n, purposeCode: 'IR002' }, 'nick');
    assert.equal(result.state, 'PENDING');
    assert.ok(result.providerReference);
    assert.equal(nium.remittances.size, 1);
    assert.equal(nium.requests.get('REMITTANCE'), 1);
  });

  it('a timeout before Nium saw it becomes NOT_PLACED only after the grace period', async () => {
    const { service, nium, advance } = setup({ requireSecondApprover: false });
    await service.registerRecipient(TEAM.US!, 'nick');
    nium.injectFault('REMITTANCE', 'TIMEOUT_BEFORE_PROCESSING');
    const result = await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'IR002' }, 'nick');
    assert.equal(result.state, 'UNKNOWN');
    await service.sync();
    assert.equal(service.payout('p1')?.state, 'UNKNOWN');
    advance(180_000);
    await service.sync();
    assert.equal(service.payout('p1')?.state, 'NOT_PLACED');
    assert.equal(nium.remittances.size, 0);
    assert.equal(nium.requests.get('REMITTANCE'), 1, 'never re-sent');
  });

  it('a server error is ambiguous; a rate limit means not sent', async () => {
    const { service, nium } = setup({ requireSecondApprover: false });
    await service.registerRecipient(TEAM.US!, 'nick');
    nium.injectFault('REMITTANCE', 'SERVER_ERROR');
    assert.equal((await service.requestPayout({ payoutId: 'p1', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'IR002' }, 'nick')).state, 'UNKNOWN');
    nium.injectFault('REMITTANCE', 'RATE_LIMIT');
    assert.equal((await service.requestPayout({ payoutId: 'p2', recipientId: 'tm_us', amountMinor: 1_000n, purposeCode: 'IR002' }, 'nick')).state, 'NOT_PLACED');
  });
});

describe('Live Nium transport (fetch injected, no network)', () => {
  const ENV = { SUNREY_LIVE_CAPABILITIES: NIUM_LIVE_CAPABILITY, SUNREY_LIVE_AUTHORIZED_BY: 'Nick, test' };
  const LIVE_RESOLUTION = { activationStore: capabilityActivationStoreWithActive([NIUM_LIVE_CAPABILITY]) };

  it('refuses to exist while the capability is off', () => {
    assert.throws(() => new LiveNiumTransport({ env: {} }), /not active/);
  });

  it('defaults to sandbox; production needs an explicit setting', async () => {
    await runWithLiveCapabilityResolutionOptions(LIVE_RESOLUTION, async () => {
      const urls: string[] = [];
      const fetchFn = async (url: string) => (urls.push(url), { status: 200, text: async () => '{}' });
      await new LiveNiumTransport({ env: ENV, fetchFn }).send({ method: 'GET', path: '/v1/client/x', headers: {}, body: '' });
      await new LiveNiumTransport({ env: { ...ENV, SUNREY_NIUM_ENVIRONMENT: 'production' }, fetchFn }).send({
        method: 'GET',
        path: '/v1/client/x',
        headers: {},
        body: '',
      });
      assert.deepEqual(urls, ['https://gateway.nium.com/api/v1/client/x', 'https://api.spend.nium.com/api/v1/client/x']);
    });
  });

  it('stops when the capability is switched off', async () => {
    await runWithLiveCapabilityResolutionOptions(LIVE_RESOLUTION, async () => {
      const env: Record<string, string> = { ...ENV };
      const t = new LiveNiumTransport({ env, fetchFn: async () => ({ status: 200, text: async () => '{}' }) });
      delete env.SUNREY_LIVE_CAPABILITIES;
      await assert.rejects(t.send({ method: 'GET', path: '/v1/client/x', headers: {}, body: '' }), /not active/);
    });
  });

  it('reads all four Nium credentials or none', () => {
    assert.equal(niumCredentialsFromEnv({ SUNREY_NIUM_API_KEY: 'k' }).read(), null);
    assert.ok(
      niumCredentialsFromEnv({
        SUNREY_NIUM_API_KEY: 'k',
        SUNREY_NIUM_CLIENT_HASH_ID: 'c',
        SUNREY_NIUM_CUSTOMER_HASH_ID: 'u',
        SUNREY_NIUM_WALLET_HASH_ID: 'w',
      }).read(),
    );
  });
});

describe('Nium readiness check', () => {
  it('passes for working credentials and a funded wallet', async () => {
    const { gateway } = setup();
    const report = await runNiumReadinessCheck(gateway);
    assert.equal(report.ready, true);
    assert.equal(report.checks.find((c) => c.id === 'funded')?.status, 'PASS');
  });

  it('fails with a wrong API key', async () => {
    const { nium } = setup();
    const gateway = new NiumGateway({
      transport: nium,
      credentials: { read: () => ({ apiKey: 'wrong', clientHashId: nium.clientHashId, customerHashId: nium.customerHashId, walletHashId: nium.walletHashId }) },
    });
    const report = await runNiumReadinessCheck(gateway);
    assert.equal(report.ready, false);
  });
});
