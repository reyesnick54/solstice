import { runCryptoBenchmarks, type BenchmarkRow } from '@solstice/security';

export function runSff3CryptographicBenchmarks(): readonly BenchmarkRow[] {
  return runCryptoBenchmarks();
}

export function summarizeBenchmarkBandwidth(rows: readonly BenchmarkRow[]): {
  readonly maxSignatureBytes: number;
  readonly maxPublicKeyBytes: number;
} {
  let maxSignatureBytes = 0;
  let maxPublicKeyBytes = 0;
  for (const row of rows) {
    if (row.signatureBytes && row.signatureBytes > maxSignatureBytes) {
      maxSignatureBytes = row.signatureBytes;
    }
    if (row.publicKeyBytes && row.publicKeyBytes > maxPublicKeyBytes) {
      maxPublicKeyBytes = row.publicKeyBytes;
    }
  }
  return Object.freeze({ maxSignatureBytes, maxPublicKeyBytes });
}