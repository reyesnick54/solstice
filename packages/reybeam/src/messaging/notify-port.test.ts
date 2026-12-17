import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { asUtcInstant } from '../receipt/scoped-receipt.ts';
import { createSimReyBeamNotifyAdapter } from '../testing/sim-notify-adapter.ts';
import {
  REYBEAM_NOTIFICATION_MILESTONES,
  alertContainsForbiddenContent,
  buildPolicyPermittedAlertContent,
  createInMemoryReyBeamNotificationDedupStore,
  deterministicNotificationAlertId,
  raiseMilestoneNotification,
  type ReyBeamNotificationMilestoneEvent,
} from './notify-port.ts';

const NOW = asUtcInstant('2026-12-17T09:00:00.000Z');

function milestoneEvent(
  milestone: ReyBeamNotificationMilestoneEvent['milestone'],
  correlation_ref: string,
): ReyBeamNotificationMilestoneEvent {
  return Object.freeze({
    milestone,
    recipient_ref: 'participant:alice',
    correlation_ref,
    raised_at: NOW,
  });
}

describe('ReyBeam notification port', () => {
  for (const milestone of REYBEAM_NOTIFICATION_MILESTONES) {
    it(`raises exactly one alert for milestone ${milestone}`, () => {
      const sim = createSimReyBeamNotifyAdapter();
      const dedup = createInMemoryReyBeamNotificationDedupStore();
      const event = milestoneEvent(milestone, `corr:${milestone}:1`);

      const first = raiseMilestoneNotification(sim.port, dedup, event, sim.resolveAlertId);
      assert.equal(first.outcome, 'raised');
      if (first.outcome !== 'raised') {
        return;
      }

      const second = raiseMilestoneNotification(sim.port, dedup, event, sim.resolveAlertId);
      assert.equal(second.outcome, 'duplicate');

      const alerts = sim.deliveredAlerts();
      assert.equal(alerts.length, 1);
      assert.equal(alerts[0]!.milestone, milestone);
      assert.equal(alerts[0]!.alert_id, first.alert.alert_id);
    });
  }

  it('never places message body or sensitive payment detail in alert content', () => {
    const sim = createSimReyBeamNotifyAdapter();
    const dedup = createInMemoryReyBeamNotificationDedupStore();
    const sensitiveMessageBody = 'wire $4,200.00 to offshore memo: secret-transfer';
    const sensitiveAmount = '420000';
    const event = milestoneEvent('new_message', `corr:msg:${sensitiveMessageBody.length}`);

    const raised = raiseMilestoneNotification(sim.port, dedup, event, sim.resolveAlertId);
    assert.equal(raised.outcome, 'raised');
    if (raised.outcome !== 'raised') {
      return;
    }

    const forbidden = [sensitiveMessageBody, sensitiveAmount, 'offshore', 'memo:', 'wire $'];
    assert.equal(alertContainsForbiddenContent(raised.alert, forbidden), false);

    const copy = buildPolicyPermittedAlertContent(event.milestone);
    assert.equal(raised.alert.title, copy.title);
    assert.equal(raised.alert.body, copy.body);
  });

  it('uses deterministic alert ids for the same milestone event', () => {
    const event = milestoneEvent('payment_received', 'corr:pay:42');
    const idA = deterministicNotificationAlertId(event);
    const idB = deterministicNotificationAlertId(event);
    assert.equal(idA, idB);

    const simOne = createSimReyBeamNotifyAdapter();
    const simTwo = createSimReyBeamNotifyAdapter();
    const dedupOne = createInMemoryReyBeamNotificationDedupStore();
    const dedupTwo = createInMemoryReyBeamNotificationDedupStore();

    const rOne = raiseMilestoneNotification(simOne.port, dedupOne, event, simOne.resolveAlertId);
    const rTwo = raiseMilestoneNotification(simTwo.port, dedupTwo, event, simTwo.resolveAlertId);
    assert.equal(rOne.outcome, 'raised');
    assert.equal(rTwo.outcome, 'raised');
    if (rOne.outcome !== 'raised' || rTwo.outcome !== 'raised') {
      return;
    }
    assert.equal(rOne.alert.alert_id, rTwo.alert.alert_id);
  });

  it('does not double-alert a de-duplicated milestone', () => {
    const sim = createSimReyBeamNotifyAdapter();
    const dedup = createInMemoryReyBeamNotificationDedupStore();
    const event = milestoneEvent('money_request_pending', 'corr:req:9');

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const outcome = raiseMilestoneNotification(sim.port, dedup, event, sim.resolveAlertId);
      if (attempt === 0) {
        assert.equal(outcome.outcome, 'raised');
      } else {
        assert.equal(outcome.outcome, 'duplicate');
      }
    }
    assert.equal(sim.deliveredAlerts().length, 1);
  });
});