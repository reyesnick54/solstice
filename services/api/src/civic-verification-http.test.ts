import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPlatformApi } from './app.ts';
import { MemoryRateLimitRepository } from './rate-limit.ts';
import { MemoryIdempotencyRepository } from './idempotency.ts';

async function request(
  url: string,
  init: { readonly method?: string; readonly headers?: Record<string, string>; readonly body?: string } = {},
) {
  const response = await fetch(url, {
    method: init.method ?? 'GET',
    ...(init.headers ? { headers: init.headers } : {}),
    ...(init.body !== undefined ? { body: init.body } : {}),
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text.length ? JSON.parse(text) : null };
}

describe('P9.5 verifier HTTP privacy', () => {
  it('logs for verification routes contain no IP, user agent, or session bearer', async () => {
    const logs: string[] = [];
    const rateLimit = new MemoryRateLimitRepository();
    const api = await createPlatformApi({
      config: { port: 0 },
      logSink: (line) => logs.push(line),
      rateLimit,
      idempotency: new MemoryIdempotencyRepository(),
    });
    try {
      const res = await request(`${api.url}/v1/verification/epochs/epoch:v:wave9:1`, {
        headers: { 'user-agent': 'SecretAgent/1.0', 'x-forwarded-for': '203.0.113.50' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get('cache-control'), 'no-store');
      const joined = logs.join('\n');
      assert.ok(!joined.includes('203.0.113.50'));
      assert.ok(!joined.includes('SecretAgent'));
      assert.ok(!joined.includes('VerifierSession'));
    } finally {
      await api.close();
    }
  });

  it('rate limiter holds no IP keys for verifier routes', async () => {
    const rateLimit = new MemoryRateLimitRepository();
    const api = await createPlatformApi({ config: { port: 0 }, rateLimit, logSink: () => undefined });
    try {
      await request(`${api.url}/v1/verification/epochs/epoch:v:wave9:1`, {
        headers: { 'x-forwarded-for': '198.51.100.10' },
      });
      const buckets = (rateLimit as unknown as { buckets: Map<string, unknown> }).buckets;
      for (const key of buckets.keys()) {
        assert.ok(!key.startsWith('ip:'), `unexpected IP bucket ${key}`);
      }
    } finally {
      await api.close();
    }
  });
});