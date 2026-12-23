/**
 * Sealed in-memory mapping from epoch pseudonym to track-record pseudonym (Wave 7).
 * Never anchored, logged, or exposed in events — verification job + track-record code only.
 */

export class SealedTrackRecordStore {
  private readonly byEpochPseudonym = new Map<string, string>();

  seal(epochPseudonym: string, recordPseudonym: string): void {
    if (epochPseudonym.length === 0 || recordPseudonym.length === 0) {
      throw new TypeError('epoch and record pseudonyms are required');
    }
    if (this.byEpochPseudonym.has(epochPseudonym)) {
      throw new Error('epoch pseudonym already sealed');
    }
    this.byEpochPseudonym.set(epochPseudonym, recordPseudonym);
  }

  lookup(epochPseudonym: string): string | undefined {
    return this.byEpochPseudonym.get(epochPseudonym);
  }
}