/**
 * Closed field denylist for public testimony package JSON. Never store person-identifying testimony content.
 */

export const TESTIMONY_PROHIBITED_FIELDS = Object.freeze([
  'victimName',
  'perpetratorName',
  'personName',
  'email',
  'phone',
  'ipAddress',
  'deviceId',
  'freeText',
  'narrative',
  'addressLine',
  'streetAddress',
  'gpsCoordinates',
  'walletAddress',
  'politicalOpinion',
  'partyAffiliation',
] as const);

export type TestimonyProhibitedField = (typeof TESTIMONY_PROHIBITED_FIELDS)[number];

const PROHIBITED_SET = new Set<string>(TESTIMONY_PROHIBITED_FIELDS);

export function isTestimonyProhibitedField(fieldName: string): boolean {
  return PROHIBITED_SET.has(fieldName);
}