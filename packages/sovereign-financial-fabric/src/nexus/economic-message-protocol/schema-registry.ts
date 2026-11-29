import { NEGOTIATION_PAYLOAD_SCHEMA } from '../agent-negotiation/constants.ts';
import { EMP_SCHEMA_VERSION } from './constants.ts';
import {
  ECONOMIC_MESSAGE_TYPE_REGISTRY,
  isEconomicMessageType,
  isFunctionalMessageType,
  lookupMessageTypeEntry,
  type EconomicMessageType,
} from './message-type-registry.ts';

export type EmpPayloadSchemaEntry = {
  readonly payloadSchema: string;
  readonly messageTypes: readonly EconomicMessageType[];
  readonly schemaVersion: string;
  readonly compatibleWith: readonly string[];
};

const PAYLOAD_SCHEMAS: readonly EmpPayloadSchemaEntry[] = Object.freeze([
  {
    payloadSchema: 'sunrey.sff3.emp.text-message.v1',
    messageTypes: ['TEXT_MESSAGE'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: 'sunrey.sff3.emp.payment-request.v1',
    messageTypes: ['PAYMENT_REQUEST', 'INVOICE', 'REFUND_REQUEST'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: 'sunrey.sff3.emp.contract-negotiation.v1',
    messageTypes: ['CONTRACT_OFFER', 'CONTRACT_COUNTEROFFER', 'CONTRACT_ACCEPTANCE', 'CONTRACT_REJECTION', 'CONTRACT_EXPIRATION', 'CONTRACT_CANCELLATION'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: 'sunrey.sff3.emp.productive-capacity.v1',
    messageTypes: ['PRODUCTIVE_CAPACITY_OFFER', 'CAPACITY_RESERVATION_REQUEST', 'MACHINE_SERVICE_REQUEST'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: 'sunrey.sff3.emp.data-permission.v1',
    messageTypes: ['DATA_PERMISSION_REQUEST', 'DATA_PERMISSION_RESPONSE', 'COMPUTE_TO_DATA_REQUEST'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: 'sunrey.sff3.emp.settlement-certificate.v1',
    messageTypes: ['SETTLEMENT_CERTIFICATE'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: 'sunrey.sff3.emp.settlement-capsule-ref.v1',
    messageTypes: ['SETTLEMENT_CAPSULE_REFERENCE'],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
  {
    payloadSchema: NEGOTIATION_PAYLOAD_SCHEMA,
    messageTypes: [
      'AGENT_CAPABILITY_REQUEST',
      'AGENT_CAPABILITY_RESPONSE',
      'SERVICE_REQUEST',
      'SERVICE_QUOTE',
      'CONTRACT_OFFER',
      'CONTRACT_COUNTEROFFER',
      'CONTRACT_ACCEPTANCE',
      'CONTRACT_REJECTION',
      'CONTRACT_CANCELLATION',
      'ECONOMIC_INTENT_REFERENCE',
    ],
    schemaVersion: EMP_SCHEMA_VERSION,
    compatibleWith: [],
  },
]);

export class EconomicMessageSchemaRegistry {
  readonly protocolVersion = EMP_SCHEMA_VERSION;

  listMessageTypes(): readonly EconomicMessageType[] {
    return ECONOMIC_MESSAGE_TYPE_REGISTRY.map((row) => row.messageType);
  }

  lookupPayloadSchema(payloadSchema: string): EmpPayloadSchemaEntry | null {
    return PAYLOAD_SCHEMAS.find((row) => row.payloadSchema === payloadSchema) ?? null;
  }

  isCompatible(messageType: string, payloadSchema: string): boolean {
    if (!isEconomicMessageType(messageType)) {
      return false;
    }
    const entry = PAYLOAD_SCHEMAS.find((row) => row.payloadSchema === payloadSchema);
    if (!entry) {
      return false;
    }
    return entry.messageTypes.includes(messageType);
  }

  assertKnownMessageType(messageType: string): EconomicMessageType {
    if (!isEconomicMessageType(messageType)) {
      throw new TypeError(`unsupported economic message type: ${messageType}`);
    }
    return messageType;
  }

  mayTriggerExecutableBehavior(messageType: EconomicMessageType): boolean {
    return isFunctionalMessageType(messageType);
  }

  entryFor(messageType: EconomicMessageType) {
    return lookupMessageTypeEntry(messageType);
  }
}

export const defaultEmpSchemaRegistry = new EconomicMessageSchemaRegistry();