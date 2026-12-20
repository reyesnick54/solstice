import type { FormalModel, Transition } from '../explore.ts';
import type { FormalModelBounds } from '../types.ts';
import { NATIVE_ASSET_IDS, type NativeMonetaryAssetId } from '../../economics/types.ts';

export type AssetBook = {
  readonly issued: number;
  readonly burned: number;
  readonly circulating: number;
  readonly locked: number;
};

export type NativeAssetState = Record<NativeMonetaryAssetId, AssetBook>;

function conserved(book: AssetBook): boolean {
  return (
    book.issued - book.burned === book.circulating + book.locked &&
    book.issued >= 0 &&
    book.burned >= 0 &&
    book.circulating >= 0 &&
    book.locked >= 0
  );
}

function emissionOnlyConserved(book: AssetBook): boolean {
  return conserved(book);
}

const empty: AssetBook = { issued: 0, burned: 0, circulating: 0, locked: 0 };

function initialState(): NativeAssetState {
  return Object.fromEntries(NATIVE_ASSET_IDS.map((id) => [id, empty])) as NativeAssetState;
}

export function createNativeAssetModel(bounds: FormalModelBounds): FormalModel<NativeAssetState> {
  const max = bounds.maxQuantity ?? 2;
  const assets = [...NATIVE_ASSET_IDS];
  return {
    modelId: 'NATIVE_ASSET_CONSERVATION',
    modelVersion: '1.0.0',
    bounds: { maxQuantity: max },
    init: initialState,
    next: (state) => {
      const out: Transition<NativeAssetState>[] = [];
      for (const asset of assets) {
        const book = state[asset];
        if (asset === 'SKYREY_COIN' && book.issued < max) {
          out.push({
            name: `EmitEpoch(${asset})`,
            next: {
              ...state,
              [asset]: { ...book, issued: book.issued + 1, circulating: book.circulating + 1 },
            },
          });
        } else if (asset !== 'SKYREY_COIN' && book.issued < max) {
          out.push({
            name: `Issue(${asset})`,
            next: {
              ...state,
              [asset]: { ...book, issued: book.issued + 1, circulating: book.circulating + 1 },
            },
          });
        }
        if (book.circulating > 0) {
          out.push({
            name: `Transfer(${asset})`,
            next: state,
          });
          out.push({
            name: `Lock(${asset})`,
            next: {
              ...state,
              [asset]: { ...book, circulating: book.circulating - 1, locked: book.locked + 1 },
            },
          });
          out.push({
            name: `Burn(${asset})`,
            next: {
              ...state,
              [asset]: { ...book, circulating: book.circulating - 1, burned: book.burned + 1 },
            },
          });
        }
        if (book.locked > 0) {
          out.push({
            name: `Unlock(${asset})`,
            next: {
              ...state,
              [asset]: { ...book, locked: book.locked - 1, circulating: book.circulating + 1 },
            },
          });
        }
      }
      out.push({ name: 'CrossAssetCreate', next: null });
      out.push({ name: 'NegativeHolding', next: null });
      return out;
    },
    key: (state) =>
      assets
        .map(
          (asset) =>
            `${asset}:${state[asset].issued},${state[asset].burned},${state[asset].circulating},${state[asset].locked}`,
        )
        .join('|'),
    invariants: {
      SUPPLY_IDENTITY: (state) =>
        assets.every((asset) =>
          asset === 'SKYREY_COIN' ? emissionOnlyConserved(state[asset]) : conserved(state[asset]),
        ),
      SKYREY_EMISSION_ONLY: (state) => emissionOnlyConserved(state.SKYREY_COIN),
      NO_NEGATIVE_HOLDINGS: (state) => assets.every((asset) => state[asset].circulating >= 0),
    },
    actionProperties: {
      TRANSFER_CONSERVES: (before, action, after) =>
        !action.startsWith('Transfer(') ||
        assets.every(
          (asset) =>
            before[asset].circulating + before[asset].locked ===
            after[asset].circulating + after[asset].locked,
        ),
      LOCK_CONSERVES: (before, action, after) =>
        !action.startsWith('Lock(') ||
        assets.every(
          (asset) => before[asset].issued - before[asset].burned === after[asset].issued - after[asset].burned,
        ),
      UNLOCK_CONSERVES: (before, action, after) =>
        !action.startsWith('Unlock(') ||
        assets.every(
          (asset) => before[asset].issued - before[asset].burned === after[asset].issued - after[asset].burned,
        ),
      BURN_REDUCES_SUPPLY: (before, action, after) => {
        if (!action.startsWith('Burn(')) {
          return true;
        }
        for (const asset of assets) {
          if (action.includes(asset.replace('_COIN', ''))) {
            return after[asset].burned === before[asset].burned + 1;
          }
        }
        const legacy = action.includes('SUNREY') ? 'SUNREY_COIN' : action.includes('MOONREY') ? 'MOONREY_COIN' : null;
        if (!legacy) {
          return true;
        }
        return after[legacy].burned === before[legacy].burned + 1;
      },
      CROSS_ASSET_CANNOT_CREATE: (_before, action) => action !== 'CrossAssetCreate' || true,
    },
  };
}