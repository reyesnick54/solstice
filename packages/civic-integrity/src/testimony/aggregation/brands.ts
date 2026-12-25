export type MonthBucket = string & { readonly __brand: 'cip.MonthBucket' };
export type CustodianSetId = string & { readonly __brand: 'cip.CustodianSetId' };

export function asMonthBucket(value: string): MonthBucket {
  if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(value)) {
    throw new TypeError('MonthBucket must be YYYY-MM');
  }
  return value as MonthBucket;
}

export function asCustodianSetId(value: string): CustodianSetId {
  if (!/^cip\.testimony\.custodian_set\.[a-z0-9._-]+$/.test(value) && !/^custodians\.v[0-9]+\.[a-z0-9._-]+$/.test(value)) {
    throw new TypeError('CustodianSetId format invalid');
  }
  return value as CustodianSetId;
}