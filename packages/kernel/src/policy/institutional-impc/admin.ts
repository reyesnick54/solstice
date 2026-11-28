import type { UtcInstant } from '../../../../domain/src/time.ts';
import { assertHumanGovernanceApproval, rejectAgentSelfAuthorization } from './approval.ts';
import type { InstitutionalPolicyStore } from './store.ts';
import type { GovernanceApprovalInput, InstitutionalAdminCommand } from './types.ts';

export type InstitutionalAdminResult =
  | { readonly ok: true; readonly recordId: string; readonly lifecycle: string }
  | { readonly ok: false; readonly error: string };

export function executeInstitutionalAdminCommand(
  store: InstitutionalPolicyStore,
  command: InstitutionalAdminCommand,
): InstitutionalAdminResult {
  try {
    switch (command.kind) {
      case 'CREATE_DRAFT': {
        const record = store.createDraft(command.manifest, command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'VALIDATE': {
        const record = store.markValidated(command.recordId, command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'SUBMIT_FOR_APPROVAL': {
        const record = store.transition(command.recordId, 'PENDING_APPROVAL', command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'APPROVE': {
        rejectAgentSelfAuthorization(command.input);
        const record = store.approve(command.input.recordId, command.input.approvalReference, command.input.approvedAt);
        return ok(record.recordId, record.lifecycle);
      }
      case 'SCHEDULE': {
        const record = store.transition(command.recordId, 'SCHEDULED', command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'ACTIVATE': {
        assertHumanGovernanceApproval(command.actorKind);
        const record = store.activate(command.recordId, command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'SUSPEND': {
        const record = store.transition(command.recordId, 'SUSPENDED', command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'REVOKE': {
        const record = store.revoke(command.recordId, command.at);
        return ok(record.recordId, record.lifecycle);
      }
      case 'ROLLBACK': {
        const record = store.rollback(command.recordId, command.targetVersion, command.at);
        return ok(record.recordId, record.lifecycle);
      }
      default: {
        const _exhaustive: never = command;
        return { ok: false, error: String(_exhaustive) };
      }
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

function ok(recordId: string, lifecycle: string): InstitutionalAdminResult {
  return Object.freeze({ ok: true, recordId, lifecycle });
}

export function institutionalAdminApi(store: InstitutionalPolicyStore) {
  return Object.freeze({
    execute: (command: InstitutionalAdminCommand) => executeInstitutionalAdminCommand(store, command),
    getActive: (institutionId: string, at: UtcInstant) => store.getActive(institutionId, at),
    list: (institutionId: string) => store.listByInstitution(institutionId),
  });
}