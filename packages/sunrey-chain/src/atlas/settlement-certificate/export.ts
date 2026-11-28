import { commitCanonical } from '../../hash.ts';

import type { AscMachineExportV1, AtlasSettlementCertificate } from './types.ts';

export function exportAscMachineV1(certificate: AtlasSettlementCertificate): AscMachineExportV1 {
  const exportDigest = commitCanonical({
    domain: 'sunrey.atlas.asc.export.machine.v1',
    certificateBindingCommitment: certificate.certificateBindingCommitment,
    evidenceBundleRoot: certificate.evidenceBundleRoot,
    certificateStatus: certificate.certificateStatus,
    issuerSignatureHex: certificate.issuerSignatureHex,
  });
  return Object.freeze({
    exportFormat: 'atlas.asc.machine.v1',
    certificate,
    exportDigest,
  });
}