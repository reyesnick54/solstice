import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { assertNoDenylistedFields, CIVIC_EVENT_TYPES, type CivicEventTypeName } from './common.ts';

const SCHEMA_DIR = join(dirname(fileURLToPath(import.meta.url)), 'schemas');

const INTEGER_STRING = /^\d+$/;

type JsonSchema = {
  readonly type?: string;
  readonly const?: unknown;
  readonly enum?: readonly unknown[];
  readonly required?: readonly string[];
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly additionalProperties?: boolean;
  readonly items?: JsonSchema;
  readonly minLength?: number;
  readonly pattern?: string;
  readonly oneOf?: readonly JsonSchema[];
};

const schemaCache = new Map<CivicEventTypeName, JsonSchema>();

function schemaPath(eventType: CivicEventTypeName): string {
  const snake = eventType
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
  return join(SCHEMA_DIR, `${snake}.v1.schema.json`);
}

export function loadCivicEventSchema(eventType: CivicEventTypeName): JsonSchema {
  const cached = schemaCache.get(eventType);
  if (cached) {
    return cached;
  }
  const text = readFileSync(schemaPath(eventType), 'utf8');
  const schema = JSON.parse(text) as JsonSchema;
  schemaCache.set(eventType, schema);
  return schema;
}

function validateNode(schema: JsonSchema, value: unknown, path: string): void {
  if (schema.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError(`${path}: expected object`);
    }
    const obj = value as Record<string, unknown>;
    const required = schema.required ?? [];
    for (const key of required) {
      if (!(key in obj)) {
        throw new TypeError(`${path}: missing required field ${key}`);
      }
    }
    const props = schema.properties ?? {};
    for (const key of Object.keys(obj)) {
      if (!(key in props)) {
        if (schema.additionalProperties === false) {
          throw new TypeError(`${path}: unexpected field ${key}`);
        }
        continue;
      }
      const propSchema = props[key]!;
      if (propSchema.oneOf) {
        validateNode({ oneOf: propSchema.oneOf }, obj[key], `${path}.${key}`);
        continue;
      }
      validateNode(propSchema, obj[key], `${path}.${key}`);
    }
    return;
  }
  if (schema.type === 'string') {
    if (typeof value !== 'string') {
      throw new TypeError(`${path}: expected string`);
    }
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      throw new TypeError(`${path}: string too short`);
    }
    if (schema.pattern === '^\\d+$' && !INTEGER_STRING.test(value)) {
      throw new TypeError(`${path}: expected integer minor-units string`);
    }
    if (schema.const !== undefined && value !== schema.const) {
      throw new TypeError(`${path}: const mismatch`);
    }
    if (schema.enum && !(schema.enum as readonly string[]).includes(value)) {
      throw new TypeError(`${path}: enum mismatch`);
    }
    return;
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value)) {
      throw new TypeError(`${path}: expected array`);
    }
    if (schema.items) {
      for (let i = 0; i < value.length; i += 1) {
        validateNode(schema.items, value[i], `${path}[${i}]`);
      }
    }
    return;
  }
  if (schema.oneOf) {
    let lastError: unknown;
    for (const option of schema.oneOf) {
      try {
        validateNode(option, value, path);
        return;
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : new TypeError(`${path}: oneOf failed`);
  }
}

function validateVerifierReference(value: unknown, path: string): void {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${path}: expected verifier reference object`);
  }
  const obj = value as Record<string, unknown>;
  if (obj.kind === 'EPOCH_PSEUDONYM') {
    if (typeof obj.epochPseudonym !== 'string' || obj.epochPseudonym.length === 0) {
      throw new TypeError(`${path}: epochPseudonym required`);
    }
    return;
  }
  if (obj.kind === 'NULLIFIER') {
    if (typeof obj.nullifier !== 'string' || obj.nullifier.length === 0) {
      throw new TypeError(`${path}: nullifier required`);
    }
    return;
  }
  throw new TypeError(`${path}: verifier reference must be epoch pseudonym or nullifier`);
}

export function validateCivicEventPayload(eventType: CivicEventTypeName, payload: unknown): void {
  if (!(CIVIC_EVENT_TYPES as readonly string[]).includes(eventType)) {
    throw new TypeError(`unknown civic event type ${eventType}`);
  }
  assertNoDenylistedFields(payload);
  validateNode(loadCivicEventSchema(eventType), payload, 'payload');
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>;
    for (const key of ['fetcherId', 'attesterId', 'verifierId', 'assigneeId'] as const) {
      if (key in obj) {
        validateVerifierReference(obj[key], `payload.${key}`);
      }
    }
  }
}

export function listCivicEventSchemaFiles(): string[] {
  return CIVIC_EVENT_TYPES.map((eventType) => schemaPath(eventType));
}