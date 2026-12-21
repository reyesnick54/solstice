/** Scan snapshots for planted private-person content; never admit quarantined bytes into the CEG. */

const PRIVATE_PERSON_PLANT = /PRIVATE_PERSON_PLANT:/;

export type PersonalDataScanResult =
  | { readonly status: 'CLEAR' }
  | { readonly status: 'QUARANTINED'; readonly reasonCode: 'PRIVATE_PERSON_PLANT' };

export function scanSnapshotForPrivatePersonData(text: string): PersonalDataScanResult {
  if (PRIVATE_PERSON_PLANT.test(text)) {
    return Object.freeze({ status: 'QUARANTINED', reasonCode: 'PRIVATE_PERSON_PLANT' });
  }
  return Object.freeze({ status: 'CLEAR' });
}