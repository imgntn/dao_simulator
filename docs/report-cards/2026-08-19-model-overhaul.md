# Current-Model Overhaul Report Card

Date: 2026-08-19  
Scope: product experience, simulation model, research evidence, and release
workflow

## Current grade under a stricter bar

| Area | Grade | Evidence | A bar for the overhaul |
| --- | --- | --- | --- |
| Product journey | B- | Explore, guided simulation, and evidence surfaces exist, but the primary user decision is still broad and tool-heavy. | A new user completes one question -> comparison -> explanation loop without paper knowledge. |
| Model integrity | C+ | Provenance and deterministic guards exist, but the public research boundary still spans an incomplete campaign and a materially changed model. | A named current-model track has non-degenerate pilot outcomes and explicit identity hashes. |
| Research focus | C+ | Four confirmatory RQs plus many exploratory catalogs create too much surface area for the current state. | One or two primary questions are powered and fully reproducible before expansion. |
| Evidence trust | B | Claim registry and verification infrastructure exist, and legacy results are labeled exploratory. | Every public number resolves to a verified current-model campaign and replayable artifact. |
| Maintainability | B- | The codebase has strong infrastructure but many overlapping plans, experiments, and historical paths. | Product, model, research, and publication boundaries are explicit and independently testable. |

## Sequenced implementation checklist

1. Add and adopt the current-model overhaul plan. **Complete.**
2. Mark the old campaign as legacy and stop treating it as resumable evidence. **Complete.**
3. Choose the first one or two current-model questions and remove the rest from
   the critical path. **Pending product decision.**
4. Add a current-model identity to campaign creation and evidence summaries.
   **Complete: campaign manifests and publication bundles now include a named
   model track.**
5. Build a small paired pilot for each retained question and inspect endpoint
   variation before sizing the final campaign. **Complete: 90/90 verified runs;
   endpoint amendments are recorded in `CURRENT_MODEL_PILOT_DECISION.md`.**
6. Tighten the Explore -> Compare -> Explain workflow and its browser test.
   **Pending.**
7. Run the minimal confirmatory campaign, then regenerate claims and manuscript
   artifacts from verified outputs. **Blocked until the amended pilot passes.**

## Next gate

Do not spend on the legacy campaign. The next meaningful milestone is a clean
current-model pilot with deterministic replay, non-degenerate primary outcomes,
and a user-visible comparison that can be explained from raw events.
