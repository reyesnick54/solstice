import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildProductCapabilityManifest, capabilityById } from './manifest.ts';
import { buildTransactionApprovalContract } from './approval-contract.ts';
import { assertTenantScope } from './tenant.ts';
import { buildSff3WebhookEnvelope, signSff3WebhookBody, verifySff3WebhookSignature } from './webhooks.ts';
import { SFF3_PRODUCT_API_CAPABILITY } from './posture.ts';
import { FINANCIAL_STATUS_DEFINITIONS } from './financial-status.ts';

describe('SFF3-054 product-apis', () => {
  it('manifest is simulation-only and lists canonical capabilities', () => {
    const manifest = buildProductCapabilityManifest('2026-11-29T00:00:00.000Z');
    assert.equal(manifest.productionActive, false);
    assert.equal(manifest.environment, 'simulation');
    assert.ok(manifest.capabilities.length >= 10);
    const offramp = capabilityById(manifest, 'prism.consumer.offramp');
    assert.ok(offramp);
    assert.equal(offramp!.consumerBffPath, '/api/v1/offramp/sales');
  });

  it('approval contract exposes independently reviewable terms', () => {
    const approval = buildTransactionApprovalContract({
      approvalId: 'appr_1',
      status: 'EXECUTABLE_QUOTATION',
      recipient: 'ben_1',
      amountMinor: '10000',
      currency: 'USD',
      feesMinor: '50',
      fundingSourceRef: 'acct_1',
      quoteExpiresAt: '2099-01-01T00:00:00.000Z',
    });
    assert.equal(approval.schema, 'sunrey.sff3.transaction-approval.v1');
    assert.equal(approval.independentlyVerifiable, true);
  });

  it('tenant isolation fails closed on mismatch', () => {
    const result = assertTenantScope({ tenantId: 'inst_a', tenantKind: 'institution' }, 'inst_b');
    assert.equal(result.ok, false);
  });

  it('webhooks do not create execution authority', () => {
    const envelope = buildSff3WebhookEnvelope({
      eventType: 'settlement.finality',
      tenantId: 'ten_1',
      correlationId: 'corr_1',
      occurredAt: '2026-11-29T00:00:00.000Z',
      payload: { status: 'COMPLETED_SETTLEMENT' },
    });
    assert.equal(envelope.createsExecutionAuthority, false);
    const sig = signSff3WebhookBody('secret', '{}', '123');
    assert.equal(verifySff3WebhookSignature('secret', '{}', '123', sig), true);
  });

  it('financial status taxonomy is complete', () => {
    assert.equal(FINANCIAL_STATUS_DEFINITIONS.length, 12);
    assert.equal(SFF3_PRODUCT_API_CAPABILITY.mayIssueExecutionAuthority, false);
  });
});