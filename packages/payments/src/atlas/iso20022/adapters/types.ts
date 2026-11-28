import type { InstitutionalFinancialMessage } from '../../canonical-message.ts';
import type { InstitutionMessageProfile } from '../../profiles/institution-profile.ts';
import type { AtlasValidationFailure } from '../../validation/rejection.ts';
import type { SafeXmlDocument } from '../../xml/safe-xml.ts';
import type { Iso20022MessageFamily } from '../families.ts';
import type { Iso20022SchemaVersion } from '../versions.ts';

export type Iso20022ParseResult =
  | {
      readonly ok: true;
      readonly family: Iso20022MessageFamily;
      readonly version: Iso20022SchemaVersion;
      readonly message: InstitutionalFinancialMessage;
      readonly paymentStatus: string | null;
    }
  | { readonly ok: false; readonly failures: readonly AtlasValidationFailure[] };

export type Iso20022BuildResult =
  | { readonly ok: true; readonly xml: string; readonly version: Iso20022SchemaVersion }
  | { readonly ok: false; readonly failures: readonly AtlasValidationFailure[] };

export interface Iso20022MessageAdapter {
  readonly family: Iso20022MessageFamily;
  readonly supportedVersions: readonly Iso20022SchemaVersion[];
  parseInbound(
    document: SafeXmlDocument,
    declaredVersion: Iso20022SchemaVersion,
    profile: InstitutionMessageProfile,
    createdAt: string,
    originalPayloadSha256: string,
  ): Iso20022ParseResult;
  buildOutbound(
    message: InstitutionalFinancialMessage,
    profile: InstitutionMessageProfile,
    version: Iso20022SchemaVersion,
    extra?: Readonly<Record<string, string>>,
  ): Iso20022BuildResult;
}