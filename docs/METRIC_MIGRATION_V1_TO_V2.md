# Metric migration: legacy definitions to publication definitions

Registry schema: `1.1.0`

This map is normative for all regenerated publication campaigns. Results made
with a legacy definition must not be pooled with version 2 results. Campaign
manifests must record the registry schema and the definition version of every
reported metric.

| Stable metric ID | Legacy behavior | Publication behavior | Version | Compatibility |
| --- | --- | --- | --- | --- |
| `average_turnout` | Divided every proposal’s cast voting power by final-run voting power. | Uses the proposal-time total-supply snapshot, with current voting power only as a legacy-record fallback. | 2.0.0 | Recompute from raw proposal snapshots. |
| `quorum_reach_rate` | Applied final/current supply and governance thresholds to historical proposals. | Applies each proposal’s snapshotted supply and quorum rule. | 2.0.0 | Recompute; legacy values are not comparable. |
| `voting_power_utilization` | Divided total cast power by final supply times proposal count. | Averages proposal-level turnout using each proposal’s supply snapshot. | 2.0.0 | Recompute. |
| `delegate_concentration` | Reported the vote-weight share cast by the top decile of voters. | Reports HHI of incoming delegated-token shares. | 2.0.0 | Construct changed; never relabel legacy values. The retained top-holder voting construct is `whale_influence`. |
| `wealth_mobility` | Reported `1 - final token Gini`, an equality level rather than mobility. | Reports normalized absolute displacement between initial and final member wealth ranks. | 2.0.0 | Construct changed; requires initial balances and final stable member IDs. |
| `token_conservation_error` | Did not reconcile all explicit mints, burns, escrow, AMM, and member accounts. | Reports the absolute difference between accounted supply and initial supply plus explicit mints minus burns. | 2.0.0 | Requires the publication ledger and supply snapshot. |
| `avg_time_to_decision` | Used the final simulation step when a terminal proposal lacked a resolution timestamp and left the unit implicit. | Includes only terminal proposals with valid creation and resolution timestamps and reports elapsed hours. | 2.0.0 | Recompute; missing resolution times are excluded from the estimand and counted in data-quality reporting. |
| `voter_concentration_gini` | Used only final-run members, losing eligible members who exited and potentially omitting historical inactivity. | Uses the union of proposal-time eligible-voter snapshots, cast voters, and final members, including zero-vote eligible members. | 2.0.0 | Recompute from proposal snapshots. |
| `voter_retention_rate` | Split proposals in container order. | Sorts by creation time before comparing voters in the first and second chronological halves. | 2.0.0 | Recompute when proposal storage order was not chronological. |
| `governance_activity_index` | Multiplied proposals per step by participation calculated against final supply and by the terminal-decision fraction. | Multiplies proposals per 100 steps by snapshot-based average turnout and by the terminal-decision fraction. | 2.0.0 | Legacy values differ by scale and denominator; recompute. |

## Empty opportunities and missing state

The registry distinguishes two numeric-zero cases:

- `zero-is-observed-absence`: zero is the observed count or absence.
- `zero-is-undefined-denominator-sentinel`: the simulator preserves numeric
  compatibility with zero when no opportunity set or denominator exists.

For the second case, analysis tables must also report the opportunity count and
must not describe the sentinel as an observed zero-valued behavioral response.
Missing required simulator state is an error; non-finite values are rejected
before aggregation, checkpointing, and export.

## Regeneration rule

All legacy baselines, summary tables, charts, and manuscript claims involving a
version 2 metric are stale. They must be regenerated from verified raw runs
whose manifests bind the current experiment configuration, simulator commit,
calibration inputs, seed derivation schema, and metric registry.
