# Simulator Report Cards

This folder versions qualitative health checks for the DAO simulator. Each report card should be committed with the code state it evaluates so changes in performance, UX, architecture, and documentation are traceable over time.

## How to Add a Report Card

1. Copy `TEMPLATE.md` to `YYYY-MM-DD-short-label.md`.
2. Record the commit under review with `git rev-parse --short HEAD`.
3. Grade each area using the same scale.
4. Keep notes concrete: what improved, what remains risky, and what should be checked next.
5. Update the index below.
6. If the report claims release readiness, include security status from `npm.cmd audit --audit-level=moderate` and GitHub Dependabot open alerts.

## Grade Scale

| Grade | Meaning |
| --- | --- |
| A | Strong, measurable, and low-risk. |
| B | Solid, but with known limitations or polish debt. |
| C | Functional but visibly incomplete, fragile, or hard to reason about. |
| D | Present but unreliable or likely to block users. |
| F | Missing or broken. |

Use `+` and `-` when the area sits near a boundary.

## Index

| Date | Report | Commit | Summary |
| --- | --- | --- | --- |
| 2026-08-19 | [Impact Program](2026-08-19-impact-program.md) | `84dd0618e` baseline | Adds question-first activation, a public exploratory claim registry, replay-oriented sharing, outcome interpretation, conversion paths, LCP buckets, and a measurable next-step contract. |
| 2026-08-18 | [Hard-A Site Recovery](2026-08-18-hard-a-site-recovery.md) | `60fd2581f` baseline | Regrades the live product under an external-facing bar and sequences trust, navigation, homepage, simulator, accessibility, discovery, and conversion repairs. |
| 2026-08-17 | [A++ Production Recovery](2026-08-17-a-plus-production-recovery.md) | working tree on `c9b78aa1d` | Fixes production CSP hydration and podcast media, adds an optimized-production browser gate, restores CI browser/security checks, and clears all known npm vulnerabilities. Publication remains the final external gate. |
| 2026-05-09 | [Hard-A Upgrade](2026-05-09-hard-a-upgrade.md) | `ba7082bbf` | Restores straight As under the harder scale with performance budgets, lifecycle diagnostics, UX validation, visual artifacts, structured explanations, release gates, and clear security checks. |
| 2026-05-09 | [Harder-A Reassessment](2026-05-09-harder-a-reassessment.md) | `fcf24c409` | Recalibrates the former A grades into B baselines and defines the new harder-A acceptance evidence. |
| 2026-05-09 | [Straight-A Readiness](2026-05-09-straight-a-readiness.md) | `fcf24c409` | Regraded as the B baseline under the harder scale: useful foundations, but not yet budgeted, replayable, or visual-regression protected. |
| 2026-05-08 | [Sanctum Performance & UX Baseline](2026-05-08-sanctum-performance-ux.md) | `f11f274b3` | First versioned report card after Three.js renderer, demand rendering, hot-path cleanup, and timing HUD work. |
| 2026-08-19 | [Current-Model Overhaul](2026-08-19-model-overhaul.md) | working tree | Resets the research spine around a smaller current-model product and evidence loop. |
