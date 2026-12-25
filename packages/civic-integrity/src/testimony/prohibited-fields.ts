/**
 * Closed field denylist for public testimony artefacts and log JSON.
 * Never store person-identifying testimony content.
 */

const MERGED_PROHIBITED = [
  'name',
  'firstName',
  'lastName',
  'contact',
  'email',
  'phone',
  'phoneNumber',
  'address',
  'addressLine',
  'street',
  'streetAddress',
  'ip',
  'ipAddress',
  'deviceId',
  'deviceIdentifier',
  'freeText',
  'narrative',
  'victimName',
  'perpetratorName',
  'allegedPerpetrator',
  'personName',
  'latitude',
  'longitude',
  'gps',
  'gpsCoordinates',
  'walletAddress',
  'politicalOpinion',
  'partyAffiliation',
] as const;

export const TESTIMONY_PROHIBITED_FIELDS = Object.freeze([...MERGED_PROHIBITED]);

export type TestimonyProhibitedField = (typeof TESTIMONY_PROHIBITED_FIELDS)[number];

export const TESTIMONY_PROHIBITED_FIELD_NAMES = TESTIMONY_PROHIBITED_FIELDS;

export type TestimonyProhibitedFieldName = TestimonyProhibitedField;

const PROHIBITED_SET = new Set<string>(TESTIMONY_PROHIBITED_FIELDS);

export function isTestimonyProhibitedField(fieldName: string): boolean {
  return PROHIBITED_SET.has(fieldName);
}

/** Recursively rejects prohibited keys anywhere in a JSON-shaped value. */
export function assertNoTestimonyProhibitedFields(value: unknown, path = ''): void {
  if (value === null || value === undefined) {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoTestimonyProhibitedFields(value[i], `${path}[${i}]`);
    }
    return;
  }
  if (typeof value === 'object') {
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (PROHIBITED_SET.has(key)) {
        throw new TypeError(`testimony log prohibits field ${path ? `${path}.` : ''}${key}`);
      }
      assertNoTestimonyProhibitedFields(child, path ? `${path}.${key}` : key);
    }
  }
}