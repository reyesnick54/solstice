export const CIVIC_DEVELOPER_SCOPE_CHALLENGE = 'CIVIC_CHALLENGE' as const;
export const CIVIC_DEVELOPER_SCOPE_READ = 'CIVIC_INTEGRITY_READ' as const;

export type CivicDeveloperCredential = Readonly<{
  readonly credentialId: string;
  readonly memberId: string;
  readonly scopes: readonly string[];
}>;

export type CivicDeveloperKeyRegistry = Readonly<{
  readonly resolveApiKey: (apiKey: string) => CivicDeveloperCredential | null;
}>;

export function credentialHasCivicScope(scopes: readonly string[], required: string): boolean {
  return scopes.includes(required);
}

export function fixtureDeveloperKeyRegistry(): CivicDeveloperKeyRegistry {
  const table = new Map<string, CivicDeveloperCredential>([
    [
      'cip_dev_challenge_fixture_key',
      Object.freeze({
        credentialId: 'cred.cip.challenge.fixture',
        memberId: 'member.cip.challenger.fixture',
        scopes: Object.freeze([CIVIC_DEVELOPER_SCOPE_CHALLENGE, CIVIC_DEVELOPER_SCOPE_READ]),
      }),
    ],
    [
      'cip_dev_read_fixture_key',
      Object.freeze({
        credentialId: 'cred.cip.read.fixture',
        memberId: 'member.cip.reader.fixture',
        scopes: Object.freeze([CIVIC_DEVELOPER_SCOPE_READ]),
      }),
    ],
  ]);
  return Object.freeze({
    resolveApiKey: (apiKey) => table.get(apiKey) ?? null,
  });
}