import { asUtcInstant } from '@solstice/domain';

import type { ReyBeamFramedObject, ReyBeamTransportPort } from './transport-port.ts';
import {
  bindReyBeamTransportPort,
  framedObjectIdentity,
  isReyBeamTransportLinkState,
} from './transport-port.ts';

export const REYBEAM_TRANSPORT_CONFORMANCE_CHECK_IDS = [
  'PORT_KIND_AND_LIVE_POSTURE',
  'DISCOVER_PEERS_SHAPE',
  'LINK_STATE_ENUM',
  'SESSION_OPEN_CLOSE_LIFECYCLE',
  'SEND_RECEIVE_PRESERVES_ENVELOPE_DIGEST',
  'RECEIVE_EMPTY_WHEN_IDLE',
] as const;

export type ReyBeamTransportConformanceCheckId =
  (typeof REYBEAM_TRANSPORT_CONFORMANCE_CHECK_IDS)[number];

export type ReyBeamTransportConformanceCheck = Readonly<{
  readonly id: ReyBeamTransportConformanceCheckId;
  readonly passed: boolean;
  readonly detail: string;
}>;

export type ReyBeamTransportConformanceReport = Readonly<{
  readonly adapter_label: string;
  readonly checks: readonly ReyBeamTransportConformanceCheck[];
  readonly qualified: boolean;
}>;

export type RunReyBeamTransportConformanceInput = Readonly<{
  readonly adapter_label: string;
  readonly port: ReyBeamTransportPort;
  /** Counterparty adapter on the same simulated link (required for send/receive round-trip checks). */
  readonly counterparty_port: ReyBeamTransportPort;
  readonly local_peer_id: Parameters<ReyBeamTransportPort['openSession']>[0]['local_peer_id'];
  readonly remote_peer_id: Parameters<ReyBeamTransportPort['openSession']>[0]['remote_peer_id'];
  readonly profile: Parameters<ReyBeamTransportPort['openSession']>[0]['profile'];
  readonly fixture_frame: ReyBeamFramedObject;
  readonly opened_at?: string;
}>;

function check(
  id: ReyBeamTransportConformanceCheckId,
  passed: boolean,
  detail: string,
): ReyBeamTransportConformanceCheck {
  return Object.freeze({ id, passed, detail });
}

/**
 * Contract harness for ReyBeam transport adapters. Any simulation or persistence
 * adapter should pass this suite before wiring into relay flows.
 */
export function runReyBeamTransportConformanceSuite(
  input: RunReyBeamTransportConformanceInput,
): ReyBeamTransportConformanceReport {
  const checks: ReyBeamTransportConformanceCheck[] = [];
  const port = bindReyBeamTransportPort(input.port);
  const openedAt = asUtcInstant(input.opened_at ?? '2026-12-17T00:00:00Z');

  checks.push(
    check(
      'PORT_KIND_AND_LIVE_POSTURE',
      port.kind === 'REYBEAM_TRANSPORT_PORT' && port.liveConnectivity === false,
      port.kind === 'REYBEAM_TRANSPORT_PORT' && port.liveConnectivity === false
        ? 'port declares simulation-only posture'
        : 'port must set kind REYBEAM_TRANSPORT_PORT and liveConnectivity false',
    ),
  );

  const peers = port.discoverPeers();
  const peerShapeOk =
    Array.isArray(peers) &&
    peers.every(
      (peer) =>
        typeof peer.peer_id === 'string' &&
        peer.peer_id.length > 0 &&
        typeof peer.domain === 'string' &&
        Array.isArray(peer.profiles) &&
        peer.profiles.length > 0,
    );
  const remoteListed = peers.some((peer) => peer.peer_id === input.remote_peer_id);
  checks.push(
    check(
      'DISCOVER_PEERS_SHAPE',
      peerShapeOk && remoteListed,
      peerShapeOk && remoteListed
        ? 'discoverPeers returned peers including remote'
        : 'discoverPeers must list structured peers including the conformance remote peer',
    ),
  );

  const link = port.linkState();
  checks.push(
    check(
      'LINK_STATE_ENUM',
      isReyBeamTransportLinkState(link),
      isReyBeamTransportLinkState(link)
        ? `linkState is ${link}`
        : `linkState must be one of UP, DOWN, DEGRADED (got ${String(link)})`,
    ),
  );

  const opened = port.openSession({
    local_peer_id: input.local_peer_id,
    remote_peer_id: input.remote_peer_id,
    profile: input.profile,
    opened_at: openedAt,
  });
  if (!opened.ok) {
    checks.push(
      check(
        'SESSION_OPEN_CLOSE_LIFECYCLE',
        false,
        `openSession failed: ${opened.code} ${opened.detail}`,
      ),
    );
    checks.push(
      check(
        'SEND_RECEIVE_PRESERVES_ENVELOPE_DIGEST',
        false,
        'skipped: session not opened',
      ),
    );
    checks.push(
      check(
        'RECEIVE_EMPTY_WHEN_IDLE',
        false,
        'skipped: session not opened',
      ),
    );
    return finalizeReport(input.adapter_label, checks);
  }

  const sessionId = opened.session.session_id;
  const closed = port.closeSession(sessionId);
  const reopen = port.openSession({
    local_peer_id: input.local_peer_id,
    remote_peer_id: input.remote_peer_id,
    profile: input.profile,
    opened_at: openedAt,
  });
  const lifecycleOk =
    closed.ok &&
    reopen.ok &&
    (() => {
      const afterCloseSend = port.send({
        session_id: sessionId,
        frame: input.fixture_frame,
      });
      return !afterCloseSend.ok && afterCloseSend.code === 'SESSION_NOT_FOUND';
    })();
  checks.push(
    check(
      'SESSION_OPEN_CLOSE_LIFECYCLE',
      lifecycleOk,
      lifecycleOk
        ? 'open, close, and closed-session send rejection succeeded'
        : 'session lifecycle must open, close, and reject sends on closed sessions',
    ),
  );

  if (!reopen.ok) {
    checks.push(
      check(
        'SEND_RECEIVE_PRESERVES_ENVELOPE_DIGEST',
        false,
        'skipped: could not reopen session',
      ),
    );
    checks.push(
      check(
        'RECEIVE_EMPTY_WHEN_IDLE',
        false,
        'skipped: could not reopen session',
      ),
    );
    return finalizeReport(input.adapter_label, checks);
  }

  const activeSessionId = reopen.session.session_id;
  const idleReceive = port.receive({ session_id: activeSessionId });
  const idleOk = !idleReceive.ok && idleReceive.code === 'RECEIVE_EMPTY';
  checks.push(
    check(
      'RECEIVE_EMPTY_WHEN_IDLE',
      idleOk,
      idleOk ? 'idle receive returned RECEIVE_EMPTY' : 'receive on empty queue must return RECEIVE_EMPTY',
    ),
  );

  const counterparty = bindReyBeamTransportPort(input.counterparty_port);
  const counterpartySession = counterparty.openSession({
    local_peer_id: input.remote_peer_id,
    remote_peer_id: input.local_peer_id,
    profile: input.profile,
    opened_at: openedAt,
  });
  if (!counterpartySession.ok) {
    checks.push(
      check(
        'SEND_RECEIVE_PRESERVES_ENVELOPE_DIGEST',
        false,
        `counterparty openSession failed: ${counterpartySession.code}`,
      ),
    );
    port.closeSession(activeSessionId);
    return finalizeReport(input.adapter_label, checks);
  }

  const sent = port.send({ session_id: activeSessionId, frame: input.fixture_frame });
  if (!sent.ok) {
    checks.push(
      check(
        'SEND_RECEIVE_PRESERVES_ENVELOPE_DIGEST',
        false,
        `send failed: ${sent.code} ${sent.detail}`,
      ),
    );
    port.closeSession(activeSessionId);
    counterparty.closeSession(counterpartySession.session.session_id);
    return finalizeReport(input.adapter_label, checks);
  }

  const received = counterparty.receive({
    session_id: counterpartySession.session.session_id,
  });
  const digestOk =
    received.ok &&
    received.frame.envelope_digest === input.fixture_frame.envelope_digest &&
    received.frame.object_key === input.fixture_frame.object_key &&
    received.frame.object_id === input.fixture_frame.object_id &&
    framedObjectIdentity(received.frame).envelope_digest === input.fixture_frame.envelope_digest;
  checks.push(
    check(
      'SEND_RECEIVE_PRESERVES_ENVELOPE_DIGEST',
      digestOk,
      digestOk
        ? 'round-trip preserved object_id, object_key, and envelope_digest'
        : 'send/receive must not alter envelope_digest or object identity',
    ),
  );

  port.closeSession(activeSessionId);
  counterparty.closeSession(counterpartySession.session.session_id);
  return finalizeReport(input.adapter_label, checks);
}

function finalizeReport(
  adapter_label: string,
  checks: ReyBeamTransportConformanceCheck[],
): ReyBeamTransportConformanceReport {
  const frozen = Object.freeze(checks.map((row) => Object.freeze(row)));
  return Object.freeze({
    adapter_label,
    checks: frozen,
    qualified: frozen.every((row) => row.passed),
  });
}
