import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { createPlatformApi } from './app.ts';
import type { Authenticator } from './context.ts';
import {
  REYBEAM_EXPERIENCE_READ_ROUTES,
  createReyBeamExperienceRoutes,
} from './reybeam-experience-routes.ts';
import {
  REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
  REYBEAM_EXPERIENCE_SIM_IDENTITY,
  ReyBeamExperienceReadService,
} from '@solstice/reybeam/experience';

const silent = (): void => undefined;

const demoAuthenticator: Authenticator = {
  async authenticate() {
    return { userId: 'idn_reybeam_demo', sessionId: 'ses_demo', deviceId: 'dev_demo' };
  },
};

async function getJson(
  url: string,
): Promise<{ status: number; body: unknown }> {
  const response = await fetch(url);
  const text = await response.text();
  return { status: response.status, body: text.length ? JSON.parse(text) : null };
}

describe('ReyBeam experience gateway read contract', () => {
  it('registers read-only GET routes without idempotency', () => {
    const routes = createReyBeamExperienceRoutes(new ReyBeamExperienceReadService());
    for (const signature of REYBEAM_EXPERIENCE_READ_ROUTES) {
      const [method, path] = signature.split(' ');
      const match = routes.find((row) => row.method === method && row.path === path);
      assert.ok(match, signature);
      assert.equal(match!.requiresIdempotency, false);
      assert.equal(match!.method, 'GET');
    }
  });

  it('handlers delegate to domain read port and return contract-shaped bodies', async () => {
    const api = await createPlatformApi({
      config: { port: 0 },
      authenticator: demoAuthenticator,
      logSink: silent,
    });
    try {
      const wallet = await getJson(`${api.url}/api/v1/experience/reybeam/offline-reserve/wallet`);
      assert.equal(wallet.status, 200);
      assert.equal(
        (wallet.body as { contract_version: string }).contract_version,
        REYBEAM_EXPERIENCE_READ_CONTRACT_VERSION,
      );
      assert.equal((wallet.body as { settles_on_read: boolean }).settles_on_read, false);

      const mailbox = await getJson(`${api.url}/api/v1/experience/reybeam/mailbox`);
      assert.equal(mailbox.status, 200);
      assert.equal((mailbox.body as { identity_ref: string }).identity_ref, REYBEAM_EXPERIENCE_SIM_IDENTITY);

      const threads = await getJson(`${api.url}/api/v1/experience/reybeam/threads`);
      assert.equal(threads.status, 200);
      const listed = (threads.body as { threads: { conversation_id: string }[] }).threads;
      assert.equal(listed.length, 1);

      const thread = await getJson(
        `${api.url}/api/v1/experience/reybeam/threads/${encodeURIComponent(listed[0]!.conversation_id)}`,
      );
      assert.equal(thread.status, 200);
      assert.equal((thread.body as { entries: unknown[] }).entries.length, 1);

      const objectKey = (thread.body as { entries: { object_key: string }[] }).entries[0]!.object_key;
      const delivery = await getJson(
        `${api.url}/api/v1/experience/reybeam/delivery/${encodeURIComponent(objectKey)}`,
      );
      assert.equal(delivery.status, 200);
      assert.equal((delivery.body as { money_settles_on_messaging_path: boolean }).money_settles_on_messaging_path, false);

      const inbox = await getJson(`${api.url}/api/v1/experience/reybeam/money-requests/inbox`);
      assert.equal(inbox.status, 200);
      assert.equal((inbox.body as { items: unknown[] }).items.length, 1);
    } finally {
      await api.close();
    }
  });

  it('rejects unauthenticated read access', async () => {
    const api = await createPlatformApi({ config: { port: 0 }, logSink: silent });
    try {
      const res = await getJson(`${api.url}/api/v1/experience/reybeam/mailbox`);
      assert.equal(res.status, 401);
    } finally {
      await api.close();
    }
  });

  it('keeps gateway handlers free of money-movement and business logic imports', () => {
    const source = readFileSync(join(import.meta.dirname, 'reybeam-experience-routes.ts'), 'utf8');
    assert.equal(/postJournal\s*\(/.test(source), false);
    assert.equal(/kernel\.submit/.test(source), false);
    assert.equal(/settleOfflineTransfer/.test(source), false);
    assert.equal(/Ledger/.test(source), false);
    assert.ok(source.includes('reybeamExperienceReadService'));
  });
});