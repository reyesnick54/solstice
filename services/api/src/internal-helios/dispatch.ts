import type { HeliosOperatorDashboardService } from '@solstice/platform/helios/operator-dashboard';
import {
  HELIOS_OPERATOR_KILL_REASON_CODES,
  HELIOS_OPERATOR_KILL_SCOPES,
} from '@solstice/platform/helios/operator-dashboard';
import type { IdentityService } from '@solstice/identity';

import { bffError, type BffErrorEnvelope } from '../consumer/errors.ts';
import { paginate, pageSizeOf } from '../consumer/pagination.ts';
import type { BffPrincipal } from '../consumer/ports.ts';
import { authorizeHeliosOperatorRoute } from './auth.ts';

export type InternalHeliosDispatchInput = {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly body: unknown;
  readonly principal: BffPrincipal;
  readonly requestId: string;
  readonly authorization?: string;
  readonly identity?: IdentityService;
  readonly surface: HeliosOperatorDashboardService;
};

export type InternalHeliosDispatchResult =
  | { readonly status: number; readonly body: unknown }
  | { readonly notInternalHelios: true };

const BASE = '/api/v1/internal/helios';

export function dispatchInternalHelios(input: InternalHeliosDispatchInput): InternalHeliosDispatchResult {
  if (!input.path.startsWith(BASE)) {
    return { notInternalHelios: true };
  }

  const relative = input.path.slice(BASE.length) || '/';
  const mutation = input.method === 'POST' || input.method === 'PUT' || input.method === 'PATCH' || input.method === 'DELETE';
  const authFailure = authorizeHeliosOperatorRoute({
    principal: input.principal,
    method: input.method,
    requestId: input.requestId,
    body: input.body,
    mutation,
    ...(input.identity ? { identity: input.identity } : {}),
    ...(input.authorization ? { authorization: input.authorization } : {}),
  });
  if (authFailure) {
    return { status: authFailure.errorCode === 'STEP_UP_REQUIRED' ? 401 : 403, body: authFailure };
  }

  if (relative === '/status' && input.method === 'GET') {
    return { status: 200, body: input.surface.status(input.requestId) };
  }
  if (relative === '/portfolio' && input.method === 'GET') {
    return { status: 200, body: input.surface.portfolio(input.requestId) };
  }
  if (relative === '/orders' && input.method === 'GET') {
    return listOrders(input);
  }
  if (relative === '/fills' && input.method === 'GET') {
    return listFills(input);
  }
  if (relative === '/strategies' && input.method === 'GET') {
    return { status: 200, body: Object.freeze({ items: input.surface.strategies() }) };
  }
  if (relative === '/research' && input.method === 'GET') {
    return { status: 200, body: Object.freeze({ items: input.surface.research() }) };
  }
  if (relative === '/kill' && input.method === 'POST') {
    return postKill(input);
  }
  if (relative === '/rearm' && input.method === 'POST') {
    return postRearm(input);
  }
  if (relative.startsWith('/mandates/') && relative.endsWith('/approve') && input.method === 'POST') {
    const mandateId = relative.slice('/mandates/'.length, -'/approve'.length);
    return postMandateApprove(input, mandateId);
  }

  return {
    status: 404,
    body: bffError({
      errorCode: 'NOT_FOUND',
      category: 'NOT_FOUND',
      message: 'route not found',
      retryable: false,
      requestId: input.requestId,
    }),
  };
}

function listOrders(input: InternalHeliosDispatchInput): { readonly status: number; readonly body: unknown } {
  const venueId = input.query.venueId ?? input.query.venue_id;
  const executionLabel = input.query.executionLabel ?? input.query.execution_label;
  let items = input.surface.orders();
  if (venueId) {
    items = items.filter((row) => row.venueId === venueId);
  }
  if (executionLabel) {
    items = items.filter((row) => row.executionLabel === executionLabel);
  }
  const page = paginate(
    items,
    'helios_orders',
    input.query.cursor,
    pageSizeOf(input.query.pageSize ?? input.query.page_size),
  );
  if ('error' in page) {
    return {
      status: 400,
      body: bffError({
        errorCode: page.error,
        category: 'VALIDATION',
        message: 'invalid pagination cursor',
        retryable: false,
        requestId: input.requestId,
      }),
    };
  }
  return { status: 200, body: page };
}

function listFills(input: InternalHeliosDispatchInput): { readonly status: number; readonly body: unknown } {
  const orderId = input.query.orderId ?? input.query.order_id;
  let items = input.surface.fills();
  if (orderId) {
    items = items.filter((row) => row.orderId === orderId);
  }
  const page = paginate(
    items,
    'helios_fills',
    input.query.cursor,
    pageSizeOf(input.query.pageSize ?? input.query.page_size),
  );
  if ('error' in page) {
    return {
      status: 400,
      body: bffError({
        errorCode: page.error,
        category: 'VALIDATION',
        message: 'invalid pagination cursor',
        retryable: false,
        requestId: input.requestId,
      }),
    };
  }
  return { status: 200, body: page };
}

function postKill(input: InternalHeliosDispatchInput): { readonly status: number; readonly body: unknown } {
  const rec = bodyRecord(input.body);
  const scope = typeof rec.scope === 'string' ? rec.scope.toUpperCase() : '';
  if (!(HELIOS_OPERATOR_KILL_SCOPES as readonly string[]).includes(scope)) {
    return validation(input.requestId, 'scope must be GLOBAL, STRATEGY, or VENUE');
  }
  const reasonCode = typeof rec.reasonCode === 'string' ? rec.reasonCode : '';
  if (!(HELIOS_OPERATOR_KILL_REASON_CODES as readonly string[]).includes(reasonCode)) {
    return validation(input.requestId, 'reasonCode is not permitted');
  }
  const target = typeof rec.target === 'string' ? rec.target : scope === 'GLOBAL' ? 'GLOBAL' : '';
  if (target.length === 0) {
    return validation(input.requestId, 'target is required');
  }
  const result = input.surface.kill(input.requestId, {
    scope: scope as 'GLOBAL' | 'STRATEGY' | 'VENUE',
    target,
    reasonCode: reasonCode as never,
    actorId: input.principal.actorId,
    ...(typeof rec.note === 'string' ? { note: rec.note } : {}),
  });
  return { status: 200, body: result };
}

function postRearm(input: InternalHeliosDispatchInput): { readonly status: number; readonly body: unknown } {
  const rec = bodyRecord(input.body);
  const killSwitchId = typeof rec.killSwitchId === 'string' ? rec.killSwitchId : '';
  if (killSwitchId.length === 0) {
    return validation(input.requestId, 'killSwitchId is required');
  }
  const reasonCode = typeof rec.reasonCode === 'string' ? rec.reasonCode : 'OPERATOR_MANUAL_HALT';
  if (!(HELIOS_OPERATOR_KILL_REASON_CODES as readonly string[]).includes(reasonCode)) {
    return validation(input.requestId, 'reasonCode is not permitted');
  }
  const result = input.surface.rearm(input.requestId, {
    killSwitchId,
    reasonCode: reasonCode as never,
    actorId: input.principal.actorId,
  });
  if ('error' in result) {
    return {
      status: 404,
      body: bffError({
        errorCode: 'NOT_FOUND',
        category: 'NOT_FOUND',
        message: 'kill switch not found',
        retryable: false,
        requestId: input.requestId,
      }),
    };
  }
  return { status: 200, body: result };
}

function postMandateApprove(
  input: InternalHeliosDispatchInput,
  mandateId: string,
): { readonly status: number; readonly body: unknown } {
  const rec = bodyRecord(input.body);
  const workOrderId = typeof rec.workOrderId === 'string' ? rec.workOrderId : '';
  if (workOrderId.length === 0) {
    return validation(input.requestId, 'workOrderId is required');
  }
  const reasonCode = typeof rec.reasonCode === 'string' ? rec.reasonCode : 'MANDATE_HUMAN_APPROVAL';
  const result = input.surface.approveMandate(input.requestId, {
    mandateId,
    workOrderId,
    reasonCode,
    actorId: input.principal.actorId,
  });
  return { status: 200, body: result };
}

function bodyRecord(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
}

function validation(requestId: string, message: string): { readonly status: number; readonly body: BffErrorEnvelope } {
  return {
    status: 422,
    body: bffError({
      errorCode: 'VALIDATION_FAILED',
      category: 'VALIDATION',
      message,
      retryable: false,
      requestId,
    }),
  };
}