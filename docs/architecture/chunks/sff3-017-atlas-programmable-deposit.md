# SFF3-017 — ATLAS Bank-Issued Programmable Deposit Gateway

Capability: `sunrey-atlas-programmable-deposit-gateway`  
Owner: `packages/sunrey-chain/src/atlas/programmable-deposits`

Institutional deposit claims are bank-issued liability representations managed through ATLAS. They are **not** SunRey Coin, MoonRey Coin, external stablecoins, corporate treasury objects, customer wallet balances, or exchange-listed crypto assets.

Production banking remains disabled. Issuance workflows verify Execution Authority presented by callers; the gateway does not issue authority or post canonical ledger journals.