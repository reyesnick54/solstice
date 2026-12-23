import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);

/** Resolved install root for `@digitalbazaar/bbs-signatures@3.1.0` (pseudonym/blind APIs are not in package exports). */
export function bbsSignaturesPackageRoot(): string {
  const entry = require.resolve('@digitalbazaar/bbs-signatures');
  return dirname(entry);
}

export function bbsSignaturesModuleUrl(relativePathFromLib: string): string {
  return pathToFileURL(join(bbsSignaturesPackageRoot(), relativePathFromLib)).href;
}