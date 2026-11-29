import { VER_EVIDENCE_KIND } from './constants.ts';
import { buildEconomicEvidenceCorrelationGraph, defaultProtocolVersion, type VerReceiptBuildMaterial } from './commitment.ts';
import { buildVerEvidenceRefsFromIssue } from './integration.ts';
import { attachVerChainAnchor } from './anchoring.ts';
import { signVerifiedEconomicReceipt } from './signing.ts';
import { verifyVerifiedEconomicReceipt, type VerifyVerifiedEconomicReceiptInput } from './verification.ts';
import type { VerEvidenceReferences, VerIssuerSigningSecret, VerifiedEconomicReceipt } from './types.ts';
import { createVerReceiptStore, type VerReceiptStore } from './store.ts';

export type VerEvidenceVaultPort = {
  seal(kind: string, payload: unknown): { readonly evidenceId: string };
};

export type VerIssueInput = Omit<VerReceiptBuildMaterial, 'protocolVersion' | 'correlationGraphCommitment'> & {
  readonly evidenceRefs?: VerEvidenceReferences;
  readonly reconciliationEvidenceRefs?: readonly string[];
  readonly evidenceVaultRefs?: readonly string[];
  readonly chainAvailable?: boolean;
};

export type VerService = {
  readonly issue: (input: VerIssueInput, signingSecret: VerIssuerSigningSecret) => VerifiedEconomicReceipt;
  readonly verify: (input: Omit<VerifyVerifiedEconomicReceiptInput, 'receipt'> & { readonly receiptId: string }) => ReturnType<typeof verifyVerifiedEconomicReceipt> | null;
  readonly get: (receiptId: string) => VerifiedEconomicReceipt | undefined;
  readonly store: VerReceiptStore;
};

export function createVerService(evidence?: VerEvidenceVaultPort): VerService {
  const store = createVerReceiptStore();

  return Object.freeze({
    store,
    issue(input: VerIssueInput, signingSecret: VerIssuerSigningSecret) {
      const correlationGraphCommitment = buildEconomicEvidenceCorrelationGraph(
        input.evidenceRefs ??
          buildVerEvidenceRefsFromIssue({
            ...input,
            reconciliationEvidenceRefs: input.reconciliationEvidenceRefs ?? Object.freeze([]),
            evidenceVaultRefs: input.evidenceVaultRefs ?? Object.freeze([]),
          }),
      );
      let receipt = signVerifiedEconomicReceipt(
        {
          ...input,
          protocolVersion: defaultProtocolVersion(),
          correlationGraphCommitment,
        },
        signingSecret,
      );
      if (input.chainAvailable !== false) {
        receipt = attachVerChainAnchor(receipt, input.createdAt, input.chainAvailable ?? true);
      }
      store.put(receipt);
      evidence?.seal(VER_EVIDENCE_KIND, receipt);
      return receipt;
    },
    verify(input) {
      const receipt = store.get(input.receiptId);
      if (!receipt) {
        return null;
      }
      return verifyVerifiedEconomicReceipt({ ...input, receipt });
    },
    get(receiptId: string) {
      return store.get(receiptId);
    },
  });
}