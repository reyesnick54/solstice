import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { moneyRequestSettlesOnMessagingPath } from '../messaging/delivery-read.ts';
import { ReyBeamExperienceReadService } from './read-service.ts';
import { REYBEAM_EXPERIENCE_SIM_IDENTITY } from './simulation-seed.ts';
import { REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION } from './types.ts';

describe('ReyBeam Wave 5 experience read service', () => {
  it('returns simulation mailbox, threads, delivery, inbox, and wallet views', () => {
    const service = new ReyBeamExperienceReadService();
    service.ensureSimulationIdentity(REYBEAM_EXPERIENCE_SIM_IDENTITY);

    const wallet = service.getOfflineReserveWalletStatus(REYBEAM_EXPERIENCE_SIM_IDENTITY);
    assert.ok(wallet);
    assert.equal(wallet.contract_version, REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION);
    assert.equal(wallet.settles_on_read, false);
    assert.equal(wallet.live_capability_active, false);

    const mailbox = service.getMailbox(REYBEAM_EXPERIENCE_SIM_IDENTITY);
    assert.ok(mailbox);
    assert.equal(mailbox.inbound_count, 1);

    const threads = service.listThreads(REYBEAM_EXPERIENCE_SIM_IDENTITY);
    assert.equal(threads.length, 1);

    const thread = service.getThread(REYBEAM_EXPERIENCE_SIM_IDENTITY, threads[0]!.conversation_id);
    assert.ok(thread);
    assert.equal(thread.entries.length, 1);

    const inbox = service.getMoneyRequestInbox(REYBEAM_EXPERIENCE_SIM_IDENTITY);
    assert.ok(inbox);
    assert.equal(inbox.items.length, 1);

    const delivery = service.getDeliveryState(
      REYBEAM_EXPERIENCE_SIM_IDENTITY,
      thread.entries[0]!.object_key,
    );
    assert.ok(delivery);
    assert.equal(delivery.money_settles_on_messaging_path, false);
    assert.equal(moneyRequestSettlesOnMessagingPath(), false);
  });
});