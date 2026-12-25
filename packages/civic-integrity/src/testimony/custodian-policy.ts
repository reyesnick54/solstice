import { digestTestimonyLogEntry, type TestimonyLogEntry } from './log-entry.ts';
import {
  type TestimonyLogCosignedHead,
  verifyTestimonyLogCosignedHead,
  type TestimonyHeadSignatureVerifier,
} from './tree-head.ts';
import {
  type TestimonyLogInclusionProof,
  verifyTestimonyLogConsistencyProof,
  verifyTestimonyLogInclusionProof,
} from './transparency-log.ts';

export type CustodianDecryptAuditRequest = Readonly<{
  readonly requestEntry: TestimonyLogEntry;
  readonly inclusionProof: TestimonyLogInclusionProof;
  readonly cosignedHead: TestimonyLogCosignedHead;
  readonly lastSeenHead: TestimonyLogCosignedHead['head'] | null;
  readonly consistencyPath: readonly string[];
  readonly headsBySize: ReadonlyMap<number, string>;
  readonly verifier: TestimonyHeadSignatureVerifier;
}>;

export type CustodianAuditDecision =
  | { readonly outcome: 'ALLOW' }
  | { readonly outcome: 'REFUSE'; readonly reason: string }
  | { readonly outcome: 'HALT_SPLIT_VIEW'; readonly treeSize: number; readonly roots: readonly string[] };

/**
 * P10.6 upgrade: custodian acts only on decryption requests present in the cosigned log,
 * with consistency from its last seen head. Split views halt all custodians.
 */
export function auditCustodianDecryptRequest(input: CustodianDecryptAuditRequest): CustodianAuditDecision {
  const expectedDigest = digestTestimonyLogEntry(input.requestEntry);
  if (input.requestEntry.kind !== 'DECRYPTION_REQUEST') {
    return { outcome: 'REFUSE', reason: 'entry is not a decryption request' };
  }
  if (!verifyTestimonyLogCosignedHead(input.cosignedHead, input.verifier)) {
    return { outcome: 'REFUSE', reason: 'cosigned head invalid' };
  }
  const { head } = input.cosignedHead;
  const altRoot = input.headsBySize.get(head.treeSize);
  if (altRoot !== undefined && altRoot !== head.rootHash) {
    return {
      outcome: 'HALT_SPLIT_VIEW',
      treeSize: head.treeSize,
      roots: Object.freeze([altRoot, head.rootHash]),
    };
  }
  if (
    input.inclusionProof.treeSize !== head.treeSize ||
    input.inclusionProof.rootHash !== head.rootHash
  ) {
    return { outcome: 'REFUSE', reason: 'inclusion proof does not match cosigned head' };
  }
  if (input.inclusionProof.leafHash !== expectedDigest) {
    return { outcome: 'REFUSE', reason: 'inclusion proof leaf digest mismatch' };
  }
  if (
    !verifyTestimonyLogInclusionProof({
      leafIndex: input.inclusionProof.leafIndex,
      treeSize: input.inclusionProof.treeSize,
      leafHash: input.inclusionProof.leafHash,
      rootHash: input.inclusionProof.rootHash,
      inclusionPath: input.inclusionProof.inclusionPath,
    })
  ) {
    return { outcome: 'REFUSE', reason: 'inclusion proof failed verification' };
  }
  if (input.lastSeenHead !== null) {
    if (head.treeSize < input.lastSeenHead.treeSize) {
      return { outcome: 'REFUSE', reason: 'cosigned head regresses tree size' };
    }
    if (head.treeSize === input.lastSeenHead.treeSize) {
      if (head.rootHash !== input.lastSeenHead.rootHash) {
        return {
          outcome: 'HALT_SPLIT_VIEW',
          treeSize: head.treeSize,
          roots: Object.freeze([input.lastSeenHead.rootHash, head.rootHash]),
        };
      }
    } else {
      if (input.consistencyPath.length === 0) {
        return { outcome: 'REFUSE', reason: 'consistency proof required when log grows' };
      }
      const ok = verifyTestimonyLogConsistencyProof({
        firstSize: input.lastSeenHead.treeSize,
        secondSize: head.treeSize,
        firstRoot: input.lastSeenHead.rootHash,
        secondRoot: head.rootHash,
        consistencyPath: input.consistencyPath,
      });
      if (!ok) {
        return { outcome: 'REFUSE', reason: 'consistency proof failed' };
      }
    }
  }
  return { outcome: 'ALLOW' };
}