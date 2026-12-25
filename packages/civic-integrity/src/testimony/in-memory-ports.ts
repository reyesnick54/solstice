import type { TestimonyVaultPorts } from './ports.ts';
import type { TestimonyAuditEventV1 } from './audit-trail.ts';
import type { TestimonyPartnerRegistration, TestimonyPublicCommitment, TestimonyCustodianSetRecord } from './types-public.ts';

export type InMemoryTestimonyPorts = TestimonyVaultPorts & {
  readonly spy: Readonly<{
    readonly partnerWrites: number;
    readonly intakeWrites: number;
    readonly anchorWrites: number;
    readonly custodianWrites: number;
    readonly auditWrites: number;
    readonly keyGenCalls: number;
    readonly randomCalls: number;
  }>;
};

export function createInMemoryTestimonyPorts(input?: {
  readonly onRandom?: () => void;
  readonly onKeyGen?: () => void;
}): InMemoryTestimonyPorts {
  const partners = new Map<string, TestimonyPartnerRegistration>();
  const intakeRows: TestimonyPublicCommitment[] = [];
  const anchors: { commitment: TestimonyPublicCommitment; digest: string }[] = [];
  const custodianSets = new Map<string, TestimonyCustodianSetRecord>();
  const auditEvents: TestimonyAuditEventV1[] = [];
  const spy = {
    partnerWrites: 0,
    intakeWrites: 0,
    anchorWrites: 0,
    custodianWrites: 0,
    auditWrites: 0,
    keyGenCalls: 0,
    randomCalls: 0,
  };
  return Object.freeze({
    spy,
    partners: Object.freeze({
      register: async (row: TestimonyPartnerRegistration) => {
        spy.partnerWrites += 1;
        partners.set(row.partnerId, row);
      },
      get: async (partnerId: string) => partners.get(partnerId) ?? null,
    }),
    intake: Object.freeze({
      saveSealed: async (row: TestimonyPublicCommitment) => {
        spy.intakeWrites += 1;
        intakeRows.push(row);
      },
    }),
    anchors: Object.freeze({
      anchor: async (commitment: TestimonyPublicCommitment, anchorDigest: string) => {
        spy.anchorWrites += 1;
        anchors.push({ commitment, digest: anchorDigest });
      },
    }),
    custodianSets: Object.freeze({
      save: async (row: TestimonyCustodianSetRecord) => {
        spy.custodianWrites += 1;
        custodianSets.set(`${row.custodianSetId}:v${row.version}`, row);
      },
      getActive: async (custodianSetId: string) => {
        for (const row of custodianSets.values()) {
          if (row.custodianSetId === custodianSetId && row.active) {
            return row;
          }
        }
        return null;
      },
    }),
    audit: Object.freeze({
      append: async (event: TestimonyAuditEventV1) => {
        spy.auditWrites += 1;
        auditEvents.push(event);
      },
      list: async () => Object.freeze([...auditEvents]),
    }),
    keys: Object.freeze({
      generateKeyPair: async () => {
        spy.keyGenCalls += 1;
        input?.onKeyGen?.();
        return {
          publicKey: Uint8Array.from({ length: 32 }, (_, i) => i + 1),
          secretKey: Uint8Array.from({ length: 32 }, (_, i) => 255 - i),
        };
      },
    }),
  });
}