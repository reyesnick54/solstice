import type { Brand } from '../../../../domain/src/brand.ts';

export type AtlasSettlementId = Brand<string, 'AtlasSettlementId'>;
export type AtlasSettlementLegId = Brand<string, 'AtlasSettlementLegId'>;
export type AtlasSettlementCorrelationId = Brand<string, 'AtlasSettlementCorrelationId'>;

export function asAtlasSettlementId(value: string): AtlasSettlementId {
  if (!value.startsWith('aset_')) {
    throw new Error('settlement id must use aset_ prefix');
  }
  return value as AtlasSettlementId;
}

export function asAtlasSettlementLegId(value: string): AtlasSettlementLegId {
  if (!value.startsWith('asleg_')) {
    throw new Error('settlement leg id must use asleg_ prefix');
  }
  return value as AtlasSettlementLegId;
}

export function asAtlasSettlementCorrelationId(value: string): AtlasSettlementCorrelationId {
  return value as AtlasSettlementCorrelationId;
}

export function newAtlasSettlementId(seed: string): AtlasSettlementId {
  return asAtlasSettlementId(`aset_${seed}`);
}

export function newAtlasSettlementLegId(settlementId: AtlasSettlementId, ordinal: number): AtlasSettlementLegId {
  return asAtlasSettlementLegId(`asleg_${settlementId}_${ordinal}`);
}