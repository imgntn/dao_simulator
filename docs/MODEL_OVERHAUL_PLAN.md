# Current-Model Overhaul Plan

**Status:** active reset plan  
**Decision:** preserve the historical research, but do not extend its claims or
resume its incomplete campaign as if it described the current simulator.

## Why this reset is justified

The legacy evidence was frozen before material changes to the simulation engine,
agents, governance processor, calibration loader, and experiment definitions.
The latest confirmatory manifest is also incomplete (900 of 8,100 planned runs,
with only the quorum experiment completed). Those results are useful history,
but they are not a valid description of the current model.

## What stays

- `legacy-exploratory-20260718`: immutable historical baseline and comparator.
- The research charter's estimands, practical-effect thresholds, paired-seed
  design, multiplicity rules, and provenance requirements, subject to a written
  amendment review.
- The campaign, analysis, claim-registry, and reproduction infrastructure.
- The public wording that current numerical findings are exploratory.

## What changes

The current work is organized around a deliberately small product and evidence
spine:

1. **Explore:** a first-time user can configure one governance question, run it,
   and understand the outcome without reading the paper.
2. **Compare:** one matched intervention-versus-baseline comparison is the
   primary research workflow.
3. **Explain:** every displayed outcome links to the metric definition, event
   trace, seed, and model identity.
4. **Evidence:** only verified, current-model campaigns can support public
   quantitative claims.

The first confirmatory release should focus on one or two decision-relevant
questions (recommended: participation/quorum and capture mitigation). Proposal
throughput, treasury resilience, LLM agents, cross-DAO transport, and broad
mechanism sweeps remain exploratory until the core loop is stable and powered.

## Gates before an expensive campaign

1. Freeze a named current-model track with Git, lockfile, configuration,
   calibration-input, metric-registry, and RNG identities. Campaign manifests
   now record a named `modelTrack` (default `current-model-v2`); use
   `--model-track` or `DAO_SIMULATOR_MODEL_TRACK` for a new track.
2. Pass deterministic sequential/parallel/resume and city-order checks.
3. Run 10-20 paired pilot seeds for every retained question.
4. Reject or amend endpoints with ceiling, floor, zero-inflation, or no causal
   variation; append every amendment to the deviation log.
5. Recalculate power from current-model pilot variance.
6. Run the smallest complete confirmatory campaign only after the gates pass.

The first current-model pilot completed as campaign
`current-model-pilot-20260820`. It passed execution and provenance checks but
identified a near-ceiling RQ1 completion endpoint and an inactive RQ2 cap
factor. The amended pilot must resolve those issues before confirmatory sizing.

## Explicitly not required now

- Finishing the old 8,100-run campaign.
- Reproducing every legacy headline percentage.
- Running LLM, cross-DAO, city, RL, or robustness catalogs before the core loop
  has useful variation and a stable user workflow.
- Rewriting the entire simulator or deleting historical artifacts.

## Proposed campaign names

- `legacy-exploratory-20260718` - historical comparator (never overwrite).
- `current-model-pilot-YYYYMMDD` - endpoint, determinism, and power checks.
- `current-model-confirmatory-v2-YYYYMMDD` - first public evidence candidate.

## Definition of ready

We are ready to spend on the first current-model confirmatory campaign when a
fresh user can complete the Explore -> Compare -> Explain loop, the pilot shows
non-degenerate primary outcomes, and the campaign manifest can prove exactly
which model and inputs produced every run.
