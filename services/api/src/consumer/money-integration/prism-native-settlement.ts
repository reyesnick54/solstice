/**
 * Consumer BFF bridge for SFF3-027 PRISM native settlement views.
 * Balances remain authoritative in custody, chain, and ledger owners.
 */

export {
  mapPrismFillToConsumerBffView,
  type ConsumerBffNativeSettlementView,
} from '@solstice/payments/prism-native-custody-settlement';