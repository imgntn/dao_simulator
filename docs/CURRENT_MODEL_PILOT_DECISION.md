# Current-model pilot decision

**Campaign:** `current-model-pilot-20260820`  
**Model track:** `current-model-v2`  
**Campaign identity:** `e6cb949cdd007f16331ac580d0c7b6889883b33c5361315ba7d84e6bae5a112e`  
**Runs:** 90/90 completed, 0 failed  
**Validation:** `20260820T001916Z-56192` (all 14 validation checks passed)

This is exploratory pilot evidence from a deliberately dirty working tree. It
is a design gate, not a confirmatory result and not a public claim.

## RQ1 - quorum and participation

The primary outcome was proposal completion rate. Mean completion by quorum
condition was:

| Quorum | Mean completion | Mean quorum reach |
| ---: | ---: | ---: |
| 0.05 | 0.9689 | 1.0000 |
| 0.10 | 0.9689 | 1.0000 |
| 0.20 | 0.9275 | 0.8387 |
| 0.30 | 0.9662 | 0.0528 |
| 0.50 | 0.9680 | 0.0000 |

Decision: do not freeze this endpoint or range for confirmatory execution.
Completion is close to a ceiling and does not track quorum reach consistently.
The next pilot should either narrow the response surface around the transition
region or register a different primary estimand after a written design review.
Quorum reach remains a useful diagnostic, not an automatic replacement primary.

## RQ2 - capture mitigation

The cap factor (`0` versus `0.2`) produced exactly identical whale-influence and
completion values for all ten paired seeds. It is inactive in this base model.

The quadratic threshold factor was active: threshold 250 reduced whale
influence by about 0.222 in paired analysis (95% CI approximately
`[-0.255, -0.189]`, Holm-adjusted pilot p approximately `2.7e-7`). Completion
fell by about 0.017 in the same comparison.

Decision: remove the cap factor from the confirmatory critical path. Before
discarding it entirely, add a policy-application test and, if desired, a cheap
applicability pilot with a deliberately binding cap. Keep quadratic attenuation
as the candidate intervention, subject to a fresh pilot after the design is
amended.

## Next work

1. **RQ1 Root Cause Identified (`proposal_completion_rate` ceiling):**
   `lib/research/builtin-metric-extractor.ts:285-293` defines `proposal_completion_rate` as
   `(approved + completed + rejected) / total`. Because proposals that fail quorum resolve to
   `rejected`, completion stayed near `0.97` even when `quorum_reach_rate` dropped from `1.000`
   to `0.000`. The amended RQ1 pilot narrows the sweep to the active transition region
   `[0.12, 0.16, 0.20, 0.24, 0.28]` and recommends promoting `proposal_approval_rate` (paired
   with `quorum_reach_rate`) as the primary estimand in the written deviation log.
2. **RQ2 Root Cause Fixed (`vote_power_cap_fraction` ordering):**
   `lib/agents/base.ts` previously applied `quadraticThreshold` *before* `capFraction`, making
   the cap non-binding whenever quadratic attenuation was active. `capFraction` now caps raw
   voting power share first, verified by `tests/phase1-to-7-invariants.test.ts`, and the RQ2
   pilot sweep now tests a binding cap `[0, 0.05]` alongside quadratic threshold `[0, 250]`.
3. Regenerated current-model pilot configs via `npm run catalog:current-pilot`.
4. Run the amended pilot, then calculate power from its paired variance.
5. Only then create `current-model-confirmatory-v2-*`.

## Paired-Seed Smoke Verification (Amended Model)

Verified on 3 paired seeds (`920001`, `920019`, `920031`, 120 steps each) after fixing `capFraction` ordering and narrowing RQ1:

| RQ1 Quorum | Mean Approval Rate | Mean Quorum Reach |
| ---: | ---: | ---: |
| 0.12 | 0.333 | 0.667 |
| 0.16 | 0.333 | 0.667 |
| 0.20 | 0.333 | 0.500 |
| 0.24 | 0.167 | 0.333 |
| 0.28 | 0.000 | 0.167 |

| RQ2 Cap | RQ2 Quadratic | Max Single-Voter Share |
| ---: | ---: | ---: |
| 0.00 | 0 | 0.593 |
| 0.00 | 250 | 0.201 |
| 0.05 | 0 | 0.361 |
| 0.05 | 250 | 0.221 |

Both endpoints now exhibit clean, non-degenerate causal variation across the amended pilot grid.

No public research status, homepage claim, or manuscript number should change
from this pilot.
