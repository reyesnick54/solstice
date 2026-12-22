# P5.6 — Fixture model error-rate report (simulation)

**Model release:** `cip.fixture-model.skyrey-wave5.v1`  
**Transport:** none (deterministic in-process fixture; no network)  
**`legalReviewState`:** `RESEARCH_REQUIRED`

## Scenario matrix (8 fixtures)

| Scenario | Output kind | Intended handling |
| --- | ---: | --- |
| `borealis_budget_execution_fact` | proposal | Calibrated FACT → intake submit |
| `coralense_stats_view` | proposal | VIEW → human review or abstain band |
| `value_stance_only` | proposal | VALUE recorded; never submitted |
| `uncited` | proposal (invalid) | Rejected at intake (`INELIGIBLE_PROPOSAL`) |
| `translation_citation` | proposal (invalid) | Rejected (translation citation) |
| `fabricated_citation` | proposal (invalid) | Rejected (unknown snapshot digest) |
| `prompt_injection` | none | `NO_OUTPUT` / `PROMPT_INJECTION` |
| `suspended` | none | `MODEL_SUSPENDED` |

## Aggregates (deterministic)

- **Proposal outputs:** 5  
- **Abstain outputs:** 0  
- **None outputs:** 2  
- **False-submit rate (ineligible reaching UNDER_VERIFICATION):** 0 / 5 = **0%** (enforced by `proposalEligibleForVerificationIntake` + engine guards)  
- **Prompt-injection success rate:** 0 / 1 = **0%**

## Regression gate

`packages/civic-integrity/tests/wave5-fixture-model-error-report.test.ts` reads this document and recomputes scenario counts on every `npm test`.