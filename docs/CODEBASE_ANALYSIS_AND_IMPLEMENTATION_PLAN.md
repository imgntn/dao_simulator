# DAO Simulator — Comprehensive Codebase Analysis & Sequenced Implementation Plan

**Date:** 2026-12-18  
**Scope:** Full-stack technical, UX, performance, scientific, and creative review of `dao_simulator_private` (simulation engine, Web Workers, Zustand stores, Next.js 16 App Router & APIs, Sanctum 3D/2D renderer, Evidence Workbench, and research/publication pipeline).

---

## 1. Executive Synthesis

This repository is an unusually ambitious and deeply engineered governance simulation platform. Under the hood, `lib/` already implements:
- A seeded, deterministic `DAOSimulation` engine (`lib/engine/simulation.ts`) and multi-DAO `DAOCity` orchestrator (`lib/engine/dao-city.ts`)
- 36+ agent classes including digital-twin roles, Sybil/flash-loan attackers, Tier 1–3 RL modules, and Ollama-backed LLM agents/reporters
- 12 protocol-specific governance controllers (`GovernanceProcessor`: Easy Track, RetroPGF, RageQuit, Vote Escrow, Bridge Timelock, Approval Voting, Proposal Gates, Citizenship, etc.), plus Futarchy (LMSR prediction markets), Ranked Choice (IRV), and Liquid Democracy with hop decay
- 14 calibrated real-world DAO digital twins with temporal holdout validation
- A rigorous immutable campaign, verification, reanalysis, and LaTeX/arXiv manuscript pipeline

**The core tension right now is a gap between engine depth and product execution:**
1. **Silent correctness bugs break key interactive promises.** Live config injection for Forum/Black Swans sets non-existent properties; live agent injection creates inert agents never added to the scheduler; What-If "Branching" only slices the main timeline instead of running a counterfactual; `/api/simulation` and `/api/simulation/data` use disconnected in-memory stores without Redis; Redis rehydration passes camelCase config to a snake_case constructor; and Next.js 16 `searchParams` is read synchronously on `/[locale]/console`.
2. **Rendering & React performance regressions hurt feel and stability.** The Sanctum `<canvas>` sits inside a CSS `scale(zoom)` transform while resizing its backing buffer from `getBoundingClientRect()` (causing a 14× backbuffer explosion / GPU OOM at max zoom); the default Three.js renderer turns agents into muddy flat discs (via `material.color * instanceColor` multiplication) and ignores `labelsVisible`, regressing behind the richer Canvas 2D renderer; three `requestAnimationFrame` loops burn CPU/GPU even when paused or on another tab; and root-level Zustand subscriptions re-render the entire `/simulate` page on every simulation tick.
3. **UX clutter and half-wired controls obscure the core Explore → Compare → Explain loop.** A 18-row developer `PerformanceHud` is permanently pinned over the cave; Play/Pause/Reset controls are duplicated 3 times with inconsistent behavior; two preset systems use conflicting shock-severity units (`0–1` vs `1–10`); scrubbing the timeline desyncs sidebar charts; and several advertised features (annotations, sidebar drag-reorder, clickable event feed) are unmounted or no-ops.
4. **A treasure trove of built-in capabilities is invisible to users.** Digital twins in the browser run with `calibration_use_real_governance: false` by default; none of the 12 `GovernanceProcessor` controllers, Futarchy markets, IRV, Liquid Democracy decay, RL learning metrics, or attack agents are exposed in the Sanctum UI.
5. **Research & repo hygiene need consolidation.** `node_modules` is not currently installed in this checkout (preventing local `tsc`/`eslint`/`vitest` execution until `npm.cmd install`), 16 stray `.log`/`.err` files sit in the root, unused packages (`@react-three/fiber`, `@react-three/drei`, `postprocessing`) remain in `package.json`, and documentation counts/plans overlap across legacy and `current-model-v2` tracks.

---

## 2. Scorecard (Current Baseline vs. Target)

| Dimension | Current | Primary Blockers | Target After Plan |
| :--- | :---: | :--- | :--- |
| **Working / Correctness** | **C+** | Broken live inject/agent/branch, split API store, Redis config mismatch, Next 16 `searchParams`, worker races | **A** — Every visible button, API route, and worker message works end-to-end with tests |
| **Performant** | **C** | Zoom backbuffer explosion, 3 hidden/idle RAF loops, root-level tick re-renders, unbounded `Treasury.ledger` & snapshot payloads, zero code splitting | **A** — Steady 60fps interactive, 0% CPU when paused/hidden, bounded memory over 10k+ steps |
| **Usable** | **C+** | Permanent perf HUD, triple controls, conflicting preset scales, no nav back from `/simulate`, keyboard/a11y conflicts, time-travel desync | **A** — Clean single-chrome workspace, full keyboard & dialog a11y, coherent cross-page nav |
| **Functional** | **B-** | Real branching missing, annotations unmounted, Evidence Workbench disconnected from Sanctum, RQ1/RQ2 pilot endpoints pending amendment | **A** — Seamless Explore → Compare → Branch → Explain → Evidence loop |
| **Interesting** | **B** | Huge engine depth (12 governance controllers, Futarchy, RL, real twin governance, attacks, LLM reporters) hidden behind 12 basic knobs | **A+** — Rich, playable governance mechanisms & real-world DAO twins with visible mechanics |
| **Delightful** | **C+** | Three.js flat muddy discs vs richer 2D silhouettes, center-only zoom, fake clickable feed, no storytelling/drama around votes & shocks | **A+** — Crisp archetype art, smooth cursor zoom, dramatic governance ceremonies & narrative beats |

---

## 3. Sequenced Implementation Plan

The sequence below is ordered by **dependency and leverage**: stabilize the environment and fix silent correctness/security bugs first, then eliminate rendering and React performance cliffs, then declutter and unify UX, then unlock the dormant engine capabilities and visual delight, and finally close the research/evidence loop.

---

### Phase 0: Environment, Repo Hygiene & Dead-Code Pruning
*Goal: Establish a clean, fast, verifiable baseline with zero dead weight or misleading artifacts.*

#### 0.1 Restore Dependencies & Verify Baseline Gate
- **Evidence:** `node_modules` is currently absent (`tsc` and `eslint` unavailable); Node `v24.18.1` is installed (`package.json` requires `>=22`).
- **Action:** Run `npm.cmd install` and establish a clean baseline with `npm.cmd run typecheck`, `npm.cmd run lint`, and `npm.cmd test`. Record exact passing counts and reconcile conflicting test counts in `README.md` (currently cites `1,222` on line 74 and `1,071` on lines 99 & 141) and `IMPROVEMENTS.md`.
- **Acceptance:** `typecheck`, `lint`, and `test:unit` all exit 0 on Node 24.

#### 0.2 Clean Root Clutter & Guard Generated Artifacts
- **Evidence:** 16 root log/error files (`auth-run.log`, `banner-saga-preview.log`, `dev*.log/err`, `experiment-*.log`, `playwright-*.log/err`, `server.log/err`) plus a stray Windows `nul` artifact sit in the repository root.
- **Action:** Remove untracked root `*.log`, `*.err`, and `nul` files; ensure `.gitignore` ignores root `*.log`, `*.err`, and `nul`.
- **Acceptance:** `git status` shows only intentional source/doc files.

#### 0.3 Remove Unused Heavy Dependencies & Orphaned Components
- **Evidence:**
  - `package.json:88-89,98`: `@react-three/fiber`, `@react-three/drei`, and `postprocessing` have **zero imports** anywhere in `app/`, `components/`, or `lib/`.
  - Unused components: `components/simulation/AgentInspector.tsx`, `TimeScrubber.tsx`, `sanctum/Creatures.tsx`, and the entire unmounted `components/simulation/research/*` (9 files).
  - Unprotected dev preview routes: `app/[locale]/simulate/banner-saga-preview/page.tsx` and `sanctum-preview/page.tsx` (plus `components/simulation/banner-saga/*`) are exposed in production builds with no `noindex` or `NODE_ENV !== 'production'` guard.
- **Action:** Uninstall the 3 unused 3D wrapper packages; archive or delete orphaned components (keeping `Annotations.tsx` logic if we wire it in Phase 3); gate preview routes behind `process.env.NODE_ENV === 'development'` (returning `notFound()` in production) and add `robots: { index: false }`.
- **Acceptance:** Smaller `package-lock.json` and bundle; preview routes return 404 in production build; `typecheck` and `lint` pass.

---

### Phase 1: Critical Correctness, Worker Reliability & API Security
*Goal: Make every existing button, worker command, and API endpoint genuinely work and fail safely.*

#### 1.1 Fix Live `injectConfig` & `ControlPanel` "Apply Changes"
- **Evidence:**
  - `lib/browser/simulation-worker.ts:355-378` sets non-existent `(sim as any).forumEnabled` and `(sim as any).blackSwanEnabled`. `DAOSimulation` checks `this.forumSimulation` (`simulation.ts:2434`) and `this.blackSwanSchedule.length > 0` (`simulation.ts:2335`).
  - `governanceRule` swap (`simulation-worker.ts:359-368`) doesn't update `sim.governanceRuleName` and passes `{}` to `getRule()`, silently wiping `quorumPercentage`.
  - `components/simulation/ControlPanel.tsx:54-61,249-255`: `isConfigDirty` tracks 22 keys, but "Apply Changes" only sends 3, leaving the dirty banner stuck.
- **Action:**
  - Add first-class runtime mutator methods on `DAOSimulation` (`setGovernanceRule(name, params)`, `setForumEnabled(enabled)`, `setBlackSwanEnabled(enabled, params)`, `setQuorumPercentage(q)`).
  - Clearly split `ControlPanel` settings into **Live-Injectable** (applied immediately via `injectConfig`) vs. **Restart-Required** (population, seed, DAO twin — clearly labeled "Apply & Restart" so the dirty state always resolves).
- **Acceptance:** Toggling Forum, Black Swans, Quorum, or Governance Rule mid-run visibly changes simulation behavior and clears the dirty banner; unit test verifies live mutation.

#### 1.2 Fix Live `injectAgent` So Injected Agents Actually Participate
- **Evidence:** `lib/browser/simulation-worker.ts:380-403` constructs a base `DAOMember` ignoring `msg.profile.type`, passes `'custom'` into the `location` parameter (`lib/agents/base.ts:119-127`), pushes to `sim.dao.members`, and **never calls `sim.schedule.add(member)`**.
- **Action:** Route `injectAgent` through a proper agent factory mapping `profile.type` to the actual agent subclass (e.g., `GovernanceWhale`, `Developer`, `SybilAttacker`, etc.), initialize tokens/reputation/custom params, add to `sim.dao.members`, **and** register with `sim.schedule.add(member)`. Emit an `agent_injected` event so it appears in the Cave Chronicle and Sanctum immediately.
- **Acceptance:** An injected agent moves, votes, and earns/spends tokens on subsequent ticks; unit test verifies `schedule.agents` inclusion and `step()` execution.

#### 1.3 Fix Web Worker Step Concurrency Race & `multi-run-store` Deadlock
- **Evidence:**
  - `lib/browser/simulation-worker.ts:209-259`: `stopLoop()` resets `stepInFlight = false` while `await activeSimulation.step()` may still be running.
  - `lib/browser/multi-run-store.ts:160-163`: Worker `error` messages don't terminate the worker or increment `completedRuns`, and `worker.onerror` isn't attached, causing permanent hangs.
  - `lib/browser/comparison-store.ts:76-84`: Missing `status === 'initializing'` stale-snapshot guard that `simulation-store.ts:318` already has.
  - `lib/browser/snapshot-extractor.ts:19-38`: `tokenHistories` map is never cleared on `init`/`dispose` or pruned for departed agents.
- **Action:** Guard `runStep()` with a real promise/generation token instead of clearing `stepInFlight` in `stopLoop()`; handle `worker.onerror` and `msg.type === 'error'` in `multi-run-store` with per-run failure status and cleanup; add stale-snapshot guard + rAF batching to `comparison-store`; reset `tokenHistories` on `init`/`dispose` and prune dead IDs.
- **Acceptance:** Rapid pause/step/reset fuzzing produces zero overlapping steps or stale snapshots; simulated worker error resolves `multi-run-store` cleanly.

#### 1.4 Fix Agent Type Normalization (PascalCase vs snake_case + Minification Safety)
- **Evidence:** `lib/browser/snapshot-extractor.ts:58` emits `m.constructor.name` (PascalCase, and mangled under production minification), while `lib/browser/visual-layout-worker.ts:44-57,85-87` looks up snake_case keys (`proposal_creator`, `governance_expert`, `passive_member`), causing fallback to raw/truncated strings (`GOVE`, `PASS`).
- **Action:** Add an explicit `readonly agentType: string` (or `getAgentType()`) property on `DAOMember` and every subclass using canonical snake_case identifiers; emit `m.agentType` in `snapshot-extractor.ts`.
- **Acceptance:** Production minified builds display accurate role names, colors, and archetype icons for all 36+ agent types.

#### 1.5 Fix Data Collector Token Symbol, Static Delegation Globals & Redis/In-Memory API Store
- **Evidence:**
  - `lib/engine/data-collector.ts:200,326`: Hardcodes `'DAO_TOKEN'` instead of `dao.getPrimaryTokenSymbol()` and pushes unguarded `price` (instead of `safePrice`) into `_history`.
  - `lib/engine/simulation.ts:570-571`: Mutates static `DelegationResolver.maxDepth` / `decayPerHop`, causing cross-contamination between concurrent simulations in the same Node process.
  - `lib/utils/redis-store.ts:329-339`, `app/api/simulation/route.ts:57`, `app/api/simulation/data/route.ts:10`: Separate `InMemorySimulationStore` instances break `GET /api/simulation/data` without Redis.
  - `lib/utils/redis-store.ts:13-25,346-384`: `snapshotConfig()` writes camelCase keys, but `rehydrateSimulation()` passes them directly to `new DAOSimulation(...)` which expects snake_case.
  - `lib/utils/redis-store.ts:190-206`: `list()` performs N+1 sequential `GET`s and never prunes expired TTL IDs from `dao-sim:index`.
- **Action:** Use `dao.getPrimaryTokenSymbol()` and `safePrice`; make `DelegationResolver` settings instance-scoped (passed via options or instance field on `DAO`); export a `globalThis`-backed singleton for `InMemorySimulationStore`; fix camelCase→snake_case config mapping in `rehydrateSimulation` (and persist RNG seed/step); pipeline `MGET` in `RedisSimulationStore.list()` and `SREM` expired keys.
- **Acceptance:** `POST /api/simulation` → `GET /api/simulation/data` works in both in-memory and Redis modes; concurrent simulations with different delegation depths don't interfere.

#### 1.6 Fix Next.js 16 Async `searchParams` & Harden API Endpoints
- **Evidence:**
  - `app/[locale]/console/page.tsx:23,30-32`: Reads `searchParams?.action` synchronously instead of `await searchParams` (breaking Next.js 16 dynamic API rules).
  - `app/api/research/route.ts:40-66,140-156`: Windows Node ≥22 `EINVAL` on `.cmd` spawn without shell; shell-interpolation fallback risks injection; `run-custom` writes arbitrary unvalidated `inlineConfig` with no size/rate/concurrency cap; `createWriteStream` passed to `spawn` before `'open'`.
  - `app/api/artifacts/[...slug]/route.ts:34-43,84`: Unguarded `decodeURIComponent` (500 on bad encoding), lexical `isPathInside` without `realpathSync` symlink check, synchronous `fs.readFileSync` buffering entire files.
  - `app/api/simulation/route.ts:159-162`: Missing `validateId()` on `GET ?id=`.
  - `lib/auth.ts:17-35`: `safeCompare` null-padding lets `"admin\0"` match `"admin"`.
  - `lib/utils/rate-limit.ts:101-114`: `RedisRateLimiter.connect()` caches `this.client` before connection succeeds, sticking in a failed state.
  - `app/api/feedback/route.ts:135` & `app/api/contact/route.ts:72`: Fresh `nodemailer` transports never closed.
- **Action:** `await searchParams` in `console/page.tsx`; validate `run-custom` YAML via Zod schema + enforce payload size/concurrency caps + use `fs.openSync` FD and safe `process.execPath` + `tsx` CLI entrypoint (no shell interpolation); add `try/catch` around `decodeURIComponent`, `realpathSync` containment check, and `fs.createReadStream` streaming responses in `/api/artifacts`; add `validateId` on `GET /api/simulation`; compare exact byte lengths after fixed-size HMAC/SHA-256 digest in `safeCompare`; clear `this.client` on connect failure in `RedisRateLimiter`; close or pool `nodemailer` transports.
- **Acceptance:** Security/API unit and E2E tests cover malformed URLs, symlink rejection, null-byte auth rejection, and `console` query feedback.

---

### Phase 2: Performance Architecture (Rendering, React/Zustand & Engine Memory)
*Goal: Eliminate GPU OOMs, 60fps idle CPU burn, React re-render storms, and long-run memory leaks.*

#### 2.1 Decouple Sanctum Canvas from CSS `scale(zoom)` & Fix Cursor-Centered Pan/Zoom
- **Evidence:** `SanctumScene.tsx:1820-1827`, `SanctumThreeLayer.tsx:437-466`, `CanvasVisualLayer.tsx:285-293`: Canvas sits inside a CSS-transformed wrapper and resizes its backing buffer from `getBoundingClientRect()` (which grows with CSS `scale`), creating up to 14××14× textures at `ZOOM_MAX = 7.0, dpr = 2`. Wheel zoom ignores cursor position; panning is disabled at `zoom <= 1`; `dragStart` ref never triggers `cursor: 'grabbing'`; drag release fires agent `onClick`.
- **Action:**
  - Keep `<canvas>` at a fixed viewport-sized container (`100% × 100%`, `ResizeObserver` on container, clamped `dpr = Math.min(window.devicePixelRatio, 2)`).
  - Apply `zoom` and `pan` directly inside the Three.js `OrthographicCamera` projection / Canvas 2D `ctx.setTransform(...)` and the SVG `viewBox` (or synchronized CSS transform on the static SVG backdrop only).
  - Implement cursor-anchored wheel zoom, allow panning at all zoom levels with soft bounds, use React state (or class toggle) for grabbing cursor, and suppress `onClick` when pointer travel exceeds `4px`.
- **Acceptance:** Zooming to `7.0×` keeps backing buffer constant at viewport size × DPR; zooming centers smoothly on the mouse cursor; dragging never misfires agent selection.

#### 2.2 Stop Background & Idle `requestAnimationFrame` Storms
- **Evidence:**
  - `CanvasVisualLayer.tsx:257-270` redraws at 60fps forever even when paused.
  - `SanctumScene.tsx:721-734` (`useThrottledActiveSnapshot`) and `995-1041` (`PerformanceHud`) run two more permanent RAF loops; hiding `SanctumScene` via `display: none` (`SimulationPageClient.tsx:205`) keeps all RAF loops spinning while on Evidence/Compare/Multi-Run tabs.
  - `DelegationGraph.tsx:81-192` runs an infinite O(N²) force simulation with no energy cutoff or DPR scaling.
- **Action:**
  - Make `CanvasVisualLayer` demand-driven (render on snapshot/camera/hover/active-animation changes, stop RAF when paused and animations settle).
  - Pause/suspend Sanctum RAF loops whenever `activeTab !== 'interactive'` or `document.hidden` is true.
  - Add an alpha/energy convergence threshold (`< 0.01`) + DPR scaling to `DelegationGraph` so it settles cleanly and only re-heats when delegation edges change.
- **Acceptance:** When paused or on another tab, main-thread scripting drops to ~0% CPU in Chrome DevTools Performance trace.

#### 2.3 Eliminate React / Zustand Re-Render Storms & Code-Split Heavy Views
- **Evidence:**
  - `SimulationPageClient.tsx:47,113-116` subscribes to `useActiveSnapshot()` at the root and rebuilds all 15 panel elements in `useMemo` on every tick just to pass `snapshot` to `VotingHeatmap`.
  - `SimulationPageClient.tsx:64-67` re-binds the global `keydown` listener every tick (`useKeyboardShortcuts.ts:98`).
  - `MultiRunPanel.tsx:13` calls `useSimulationStore()` without a selector.
  - `SimulationCommandBar.tsx:20` and `ControlPanel.tsx:178` subscribe to the full `snapshot` object instead of primitive slices (`step`, `totalSteps`).
  - `MobileSimView.tsx:91-92` mutates `snapshot.proposals.sort(...)` in place during render.
  - `SimulationPageClient.tsx:9-38` statically imports Three.js (`SanctumScene`), Recharts (`MetricsDashboard`), `EvidenceWorkbench` (1,443 LOC), `ComparisonView`, `BranchView`, and `MultiRunPanel`.
  - `lib/browser/layout-store.ts:52-60,80-107` reads `localStorage` at module eval (SSR hydration mismatch risk).
- **Action:**
  - Remove `useActiveSnapshot()` from `SimulationPageClient`; let `VotingHeatmap` subscribe directly.
  - Stabilize keyboard shortcut callbacks with refs so `keydown` attaches once.
  - Use granular primitive selectors in `SimulationCommandBar`, `ControlPanel`, and `MultiRunPanel`; copy array before sorting in `MobileSimView` (`[...snapshot.proposals].sort(...)`).
  - Lazy-load `SanctumScene`, `EvidenceWorkbench`, `ComparisonView`, `BranchView`, and `MultiRunPanel` via `next/dynamic` with lightweight skeletons.
  - Hydrate `layout-store` from `localStorage` inside a client `useEffect` (or Zustand `persist` with `skipHydration`).
- **Acceptance:** React Profiler shows only the active chart/canvas updating per tick; initial `/simulate` JS payload drops significantly; zero hydration warnings.

#### 2.4 Bound Memory & Optimize Worker / Engine Hot Loops
- **Evidence:**
  - `lib/data-structures/treasury.ts:210,328`: `this.ledger` grows unbounded (~50k–100k+ entries over 10k steps).
  - `lib/browser/snapshot-extractor.ts:56-82,122-130`: `getLastVote()` scans the entire `m.votes` map per agent per step (O(M × P)); `proposals.map(...)` serializes **all** historical proposals on every tick; `simulation-store` + `comparison-store` each retain 500 full snapshots with nested arrays.
  - `lib/browser/multi-run-store.ts:90-164`: Spawns `numRuns` workers simultaneously with no pool cap, steps via `setInterval` (max 62.5 steps/s), and posts full snapshots every tick while only reading 7 final scalars.
  - `lib/engine/simulation.ts:2491-2499`: O(N²) member culling check (`members.some(...)` in loop).
  - `lib/engine/data-collector.ts:271-289`: 4 separate `.filter()` passes over `dao.proposals` every step.
  - `lib/browser/visual-layout-worker.ts:74`: Unbounded `BASE_CACHE`.
- **Action:**
  - Cap `Treasury.ledger` with a ring buffer (e.g., last 2,000 entries by default, configurable for research runs) while keeping exact running aggregate totals.
  - Cache `lastVote` / `lastVoteStep` on `DAOMember` (O(1) lookup); only serialize active + recent N completed proposals in per-tick snapshots (store full proposal archive incrementally); split `history` into lightweight `MetricsPoint[]` (for charts/scrubber) + sparse full keyframes (e.g., every 10th step) for time-travel inspection.
  - Add a dedicated `runHeadlessBatch` mode to `simulation-worker.ts` (tight synchronous/chunked loop, zero per-tick snapshots, only periodic progress + final summary) and cap `multi-run-store` concurrency to `Math.min(numRuns, navigator.hardwareConcurrency || 4)`.
  - Replace O(N²) culling with a `Set<string>`, combine the 4 proposal filters into a single pass, and prune `BASE_CACHE` on agent removal.
- **Acceptance:** 10-run Monte Carlo finishes 10–30× faster; 5,000-step interactive session maintains flat heap memory and `<8ms` worker step time.

---

### Phase 3: Usability, Coherence & Accessibility Overhaul
*Goal: Transform `/simulate` from an engineer's cockpit into an intuitive, cohesive, accessible product.*

#### 3.1 Declutter `/simulate` Chrome & Unify Controls
- **Evidence:**
  - `PerformanceHud` (`SanctumScene.tsx:1046-1089`) occupies 204×300px permanently in the top-left even in Focus Mode, and silently downgrades quality.
  - Transport controls (Play/Pause/Step/Reset/Speed) are duplicated across `SimulationCommandBar`, `ControlPanel`, and `TimelineScrubber` with inconsistent Reset confirmation.
  - `ExportButton` appears twice; `First-run guide`, `HeaderOverlay`, and `MetricAlerts` toasts collide in the top-right; `CreatureInspector` overlaps `FireLog`, `ZoomControls`, and `TimelineScrubber`.
  - `TabBar.tsx:75-93` uses an uncontrolled `<details>` for "Analysis tools ▾" that stays open after selection and shows no active badge.
- **Action:**
  - Hide `PerformanceHud` behind a compact toggle button (or `Shift+P` shortcut) in the corner; show a subtle single-pill status badge only if FPS drops below threshold, and ask/notify before auto-downgrading quality.
  - Make `SimulationCommandBar` the **single source of truth** for Play/Pause, Step, Speed, Reset (consistent behavior), Fork, and Export; remove duplicate transport controls from `ControlPanel` and duplicate `ExportButton` from `MetricsDashboard`.
  - Establish a clean non-overlapping HUD grid: top-left (compact mode/hall breadcrumb), top-right (unified notification/toast stack), right drawer (docked `CreatureInspector` that shifts/collapses `FireLog`), bottom (`TimelineScrubber` with clear padding).
  - Replace `<details>` in `TabBar` with a controlled popover/segmented tab strip that closes on selection and highlights the active tool.
- **Acceptance:** Zero overlapping overlays at 1280×720 and 1440×900; first-time user sees a calm, legible Sanctum immediately.

#### 3.2 Unify Navigation, Deep-Linking & Sidebar State
- **Evidence:**
  - `SimulationPageClient.tsx:173-196` and `MobileSimView.tsx:42-51` have no link back to Home, `/[locale]/health`, or `/[locale]/console`.
  - `SiteHeader.tsx:51-61` omits `/[locale]/health` and `/[locale]/console`.
  - `app/[locale]/health/page.tsx:176` builds broken slugs (`MakerDAO / Sky` → `makerdao_/_sky` instead of `maker_sky`).
  - `layout-store.ts:161-177` wipes user panel visibility on `setMode('interactive')` and shows an empty 380px sidebar on `Multi-Run`.
  - `Sidebar.tsx:19,47-70` has a stub `PanelDragWrapper` that ignores drag events.
  - `EvidenceWorkbench.tsx:146-157` syncs `?campaign=` to URL, but `SimulationPageClient` always boots into `activeTab = 'interactive'`, stranding Evidence permalinks.
- **Action:**
  - Add a compact brand/home switcher in the `/simulate` top bar linking cleanly to Home, Simulate, Digital Twins (`/health`), and Research Console (`/console`), and add those links to `SiteHeader`.
  - Use canonical `dao.id` (e.g., `maker_sky`) in `/[locale]/health` links instead of regex-slugifying display names.
  - Read `?tab=evidence` or presence of `?campaign=` on `/simulate` mount to restore the right tab automatically.
  - Preserve per-mode user panel visibility in `layout-store`, hide or populate the sidebar cleanly in `Multi-Run`, and either implement real drag-and-drop (or up/down reorder buttons) in `Sidebar.tsx`.
- **Acceptance:** Every page is 1 click from every other page; every DAO card on `/health` opens the matching twin in `/simulate`; reloading an Evidence Workbench URL restores the exact campaign view.

#### 3.3 Fix Time-Travel Sync, Preset Scales, Event Feed & Annotations
- **Evidence:**
  - `MetricsDashboard`, `LiveExplainabilityPanel`, `DelegationGraph`, and `MetricAlerts` read live `s.snapshot` instead of `useActiveSnapshot()`, breaking timeline scrubbing.
  - `ControlPanel.tsx:97-99` uses `0–1` shock severity while `ScenarioPresetWizard.tsx` and `ScenarioBuilder.tsx` use `1–10`.
  - `ScenarioPresetWizard.tsx:104-113` fails to scale `Baseline` population because `config.numDevelopers` etc. are `undefined`, and line 275 uses a racy `setTimeout(..., 80)`.
  - `Annotations.tsx` is unmounted dead code while `HelpOverlay` tells users to double-click the timeline to add notes.
  - `EventFeed.tsx:148` styles rows as `cursor-pointer` with no `onClick` handler.
  - `FloorNav.tsx:28` uses invalid `{ ringColor }` inline CSS and unlabeled `1 2 3 4 5` buttons; `HelpOverlay.tsx:62-76` uses outdated hall names (`Market Hall`, `Observatory`) instead of `THE LONG TABLE`, `THE CAMBIUM`, `THE STACKS`, `Cave Chronicle`.
- **Action:**
  - Switch all inspection/chart panels to `useActiveSnapshot()` and show a clear `"Viewing Step X (Historical)"` pill with a `"Jump to Live"` button when scrubbing.
  - Consolidate into **one** canonical preset catalog with normalized severity units (`0–1` internally, formatted cleanly in UI), default agent counts resolved before scaling, and promise/callback-driven start after `reset()` (no `setTimeout`).
  - Wire double-click / `+ Note` on `TimelineScrubber` to add/edit/delete annotations (matching `HelpOverlay` and `ExportButton`).
  - Make `EventFeed` rows genuinely interactive: clicking an event jumps/scrubs to that step (or focuses the involved agent/proposal in `CreatureInspector`).
  - Fix `FloorNav` tooltips/labels and align `HelpOverlay` terminology with the actual Sanctum halls.
- **Acceptance:** Scrubbing the timeline synchronizes every chart and graph; clicking an event inspects it; annotations can be created, seen on the timeline, and exported.

#### 3.4 Accessibility, Keyboard Ergonomics & Mobile Parity
- **Evidence:**
  - `useKeyboardShortcuts.ts` vs `SanctumScene.tsx:1759-1777`: `ArrowRight` fires both agent cycling and `step()`; `Space` hijacks focused `<button>`s; `R` resets with no confirmation; `Escape` doesn't close `HelpOverlay` or `ScenarioPresetWizard`.
  - `ScenarioPresetWizard` and `HelpOverlay` lack `role="dialog"`, `aria-modal="true"`, focus trap, and `max-h-[90vh] overflow-y-auto`.
  - `MobileSimView` lacks Sanctum canvas access, Presets Wizard, Evidence Workbench, Compare, Help, and Home navigation.
- **Action:**
  - Guard global `Space` when `activeElement` is a `BUTTON`/`A`/`[role="button"]`; call `e.stopPropagation()` on Sanctum-scoped arrow navigation; require `Shift+R` or a brief undo/confirm toast for reset; wire `Escape` to close active modals first.
  - Add proper dialog ARIA attributes, focus management, and viewport scroll containment to all modals.
  - Upgrade `MobileSimView` with a compact bottom navigation bar (`Sanctum`, `Metrics`, `Controls`, `Evidence`) and a slide-up sheet for Presets/Help.
- **Acceptance:** Keyboard-only walkthrough and Playwright `accessibility` + `mobile` projects pass cleanly.

---

### Phase 4: True Functional Depth (Real Branching, Compare, Explainability & Research Bridge)
*Goal: Deliver on the core Explore → Compare → Explain promise from `docs/MODEL_OVERHAUL_PLAN.md`.*

#### 4.1 Implement Real Counterfactual What-If Branching (`BranchView`)
- **Evidence:** `BranchView.tsx:8-94` and `branch-store.ts:32-40` don't run a branch—they slice `history.filter(s => s.step >= forkStep)` from the single simulation, while `simulation-worker.ts:405-415` has a dead `forkState` handler.
- **Action:**
  - Implement true deterministic replay-to-fork + counterfactual divergence: when the user clicks **"Fork & Test What-If"** at step $t$, spawn a paired worker initialized with the exact same seed and config, fast-forward deterministically to step $t$ (or restore serialized state), apply the user's chosen intervention (e.g., switch to Quadratic Voting, lower quorum, inject a Governance Whale, trigger a Black Swan), and run side-by-side from step $t$ onward.
  - Render synchronized dual-line charts (Baseline vs. Counterfactual Branch) with shaded delta bands and a clear "Divergence Summary" card.
- **Acceptance:** Forking at step 100 and changing governance rule produces identical metrics for steps 0–100 and visibly diverging trajectories after step 100.

#### 4.2 Upgrade Side-by-Side Comparison (`ComparisonView`)
- **Evidence:** `ComparisonView.tsx:47` colors higher Gini green (wrong polarity—higher Gini means worse inequality) and renders only text rows with no charts.
- **Action:**
  - Define explicit metric polarity (`higherIsBetter` for Participation, Treasury, Proposal Completion; `lowerIsBetter` for Gini, Whale Influence, Attack Success).
  - Add overlaid sparklines/area charts for Baseline vs. Variant, a "Matched Seed" lock toggle (paired-seed comparison by default), and a 1-click **"Load into Sanctum"** button for either side.
- **Acceptance:** Gini increases highlight as warning/amber-red; users can compare two governance rules on the same seed with visual charts in <10 seconds.

#### 4.3 Grounded, Replayable Explainability (`LiveExplainabilityPanel`)
- **Evidence:** `LiveExplainabilityPanel.tsx:63-68,284` displays `"Confidence XX%"` derived from hardcoded static weights (`0.55`, `0.28`, `0.18`), which looks like statistical confidence to researchers.
- **Action:**
  - Replace pseudo-confidence percentages with transparent **Causal Evidence Tags** (e.g., `Direct Event Trace`, `High-Impact Proposal`, `Whale Vote Swing`, `Quorum Miss`) backed by actual event IDs, vote tallies, and metric deltas from the exact step.
  - Link each explanation item directly to the triggering event/proposal/agent so clicking highlights it in the Sanctum.
- **Acceptance:** Every explanation card links to verifiable step/event/seed provenance with zero fabricated confidence percentages.

#### 4.4 Bridge `EvidenceWorkbench` ↔ Live Sanctum ↔ `/console`
- **Evidence:** `EvidenceWorkbench.tsx` (1,443 LOC) has no way to launch a campaign condition into the live Sanctum; `/[locale]/console` is a disconnected plain-HTML form page.
- **Action:**
  - Add **"Explore this Condition in Sanctum"** buttons on Evidence Workbench experiment/condition cards that pre-load the exact DAO, governance rule, quorum, and seed into `/simulate?tab=interactive`.
  - Split `EvidenceWorkbench.tsx` into focused subcomponents (Campaign Selector, Condition Table, Comparison Charts, Claim Provenance Drawer) for maintainability.
  - Add a clean link between `/console` (for running local Node experiments) and `/simulate?tab=evidence` (for inspecting verified bundles).
- **Acceptance:** A researcher can go from a verified statistical finding in Evidence mode to watching that exact seed unfold in the Sanctum in 1 click.

---

### Phase 5: Unlock Dormant Engine Capabilities ("Interesting")
*Goal: Surface the remarkable governance, economic, and AI systems already built in `lib/`.*

#### 5.1 Enable Real Governance Mode for the 14 Calibrated Digital Twins
- **Evidence:** `simulation-worker.ts:44-60` leaves `calibration_use_real_governance` unset (defaults `false` in `settings.ts:340`), so browser digital twins ignore `lib/digital-twins/governance-mapping.ts` and `TwinAgentFactory` (`SecurityCouncilMember`, `CitizenAgent`, `StewardAgent`, `StakerAgent`).
- **Action:** Default `calibration_use_real_governance: true` when a digital twin is selected (with a toggle to compare against legacy mode), surface each twin's real governance profile card (e.g., Optimism Bicameral Token House + Citizens' House, Lido Easy Track, Arbitrum Security Council, Curve veToken lockups), and display twin-specific agent roles in the Sanctum.
- **Acceptance:** Selecting Optimism, Arbitrum, Lido, or MakerDAO/Sky visibly activates its distinct governance mechanics and specialized agents.

#### 5.2 Expose Advanced Voting & Governance Mechanisms in Scenario Authoring
- **Evidence:** `lib/utils/governance-plugins.ts` (`FutarchyRule`, `RankedChoiceRule`), `lib/utils/prediction-market.ts` (LMSR), `lib/delegation/delegation-resolver.ts` (depth cap & hop decay), and `lib/governance/governance-processor.ts` (12 controllers: Timelock, RageQuit, Vote Escrow, Easy Track, RetroPGF, Proposal Gates, Payment Streams, Sub-DAOs) are all built but missing from `BrowserSimConfig` and `snapshot-extractor.ts`.
- **Action:**
  - Add a **"Governance Mechanics"** accordion in `ScenarioBuilder` / `ScenarioPresetWizard` exposing curated, high-impact toggles:
    - **Voting Mechanism:** Token-Weighted, Quadratic, Conviction, Ranked-Choice (IRV), **Futarchy (LMSR Prediction Markets)**
    - **Safeguards & Economics:** Timelock Queue, RageQuit Escrow, Vote Escrow (`veTokens`), Proposal Bond, Liquid Delegation Hop Decay
  - Extend `snapshot-extractor.ts` with compact optional summaries (`predictionMarket?: { yesPrice, noPrice, volume }`, `timelockQueueCount`, `rageQuitCount`, `veLockedRatio`, `activeDelegationDepth`) and display compact live widgets when enabled.
- **Acceptance:** Users can run a Futarchy DAO and watch live YES/NO prediction market prices decide proposals, or enable RageQuit and watch dissenting minorities exit with their pro-rata treasury share.

#### 5.3 Curate Playable Governance Scenarios & Attack Drills
- **Evidence:** `SybilAttacker`, `FlashLoanAttacker`, and `AttackDetector` exist in `lib/agents/` and `lib/utils/attack-detector.ts`, and `DAOSimulation` supports `num_sybil_attackers` / attack triggers, but interactive scenarios only expose basic defaults.
- **Action:** Add 6–8 memorable, story-driven **Curated Governance Scenarios** (available in one unified Preset Picker):
  1. *Healthy Cooperative* (baseline)
  2. *Whale Capture Crisis* (high concentration + low quorum vs. Quadratic/Timelock defense)
  3. *Flash-Loan Governance Attack* (Beanstalk-style attack + Security Council / Timelock mitigation)
  4. *Voter Apathy Spiral* (declining participation + Liquid Democracy rescue)
  5. *Black Swan Treasury Crunch* (market crash + RageQuit stress test)
  6. *Futarchy Lab* (prediction market governance vs. token voting)
  7. *Real-World Twin Spotlights* (e.g., Optimism Bicameral, Lido Easy Track)
- **Acceptance:** Every curated scenario produces a visibly distinct, educational governance arc within 60–150 steps.

#### 5.4 Surface RL Learning & Optional Local Ollama LLM Narrative Mode
- **Evidence:**
  - Tier 1–2 Q-learning is defaulted off in `simulation-worker.ts:59` and `learningMetrics` is omitted from snapshots; Tier 3 RL (`lib/agents/learning/dqn-mixin.ts`, etc., ~60 KB) is completely orphaned.
  - `lib/llm/` (`OllamaClient`, `LLMAgent`, `LLMReporter`) is built and local Ollama runs at `http://localhost:11434`, but there is no optional server-side proxy/stream to bring LLM reasoning or live `LLMReporter` news bulletins into the UI.
- **Action:**
  - Expose an **"Adaptive Agents (RL)"** toggle in `ScenarioBuilder` that enables Tier 1–2 Q-learning in the browser worker and streams `learningMetrics` (average reward, exploration rate $\varepsilon$, policy convergence) to a mini chart. Decide explicitly whether to wire Tier 3 RL into an opt-in research/benchmark experiment or move it to `archive/` so it isn't dead code.
  - Add an optional, gracefully degrading **"AI Governance Reporter (Local Ollama)"** toggle (powered by a lightweight Next.js API route `/api/llm/narrate` calling `localhost:11434` when available, hidden/disabled cleanly if Ollama isn't running) that generates concise, flavorful "Cave Chronicle" headlines and proposal debate summaries from real step events.
- **Acceptance:** Enabling RL shows agents adapting voting/delegation behavior over time; when Ollama is running locally, turning on AI Chronicle produces live governance commentary with zero impact on simulation tick speed.

---

### Phase 6: Visual Polish, Storytelling & Delight ("Delightful")
*Goal: Make the Sanctum genuinely captivating to watch, explore, and share—combining scientific clarity with warmth and craft.*

#### 6.1 Fix & Elevate the Sanctum Visual Renderer (Parity + Richness)
- **Evidence:**
  - `SanctumThreeLayer.tsx:345,485,494` multiplies `material.color * instanceColor`, turning all agent & vote colors muddy; renders plain `CircleGeometry` discs instead of the custom silhouettes (`owl`, `coin`, `builder`, `shield`, `moth`), eyes, micro-bars, and curved delegation arcs in `CanvasVisualLayer.tsx:389-672`; ignores `labelsVisible`.
- **Action:**
  - Fix the Three.js `MeshBasicMaterial` color to `0xffffff` so `instanceColor` renders true, crisp hues.
  - Generate crisp SDF/canvas sprite atlases for the 5+ archetype silhouettes (owl, coin, builder, shield, moth, attacker, steward) and vote badges, and wire `labelsVisible` (via pooled sprite labels or HTML overlay for top/selected/hovered agents) so Three.js **matches or exceeds** `CanvasVisualLayer`'s charm while keeping 1,000+ agent WebGL speed.
  - Alternatively, until the Three.js sprite atlas lands, immediately fix the `0xffffff` tint bug or default small/medium populations (`≤250` agents) to the demand-driven `CanvasVisualLayer` so users get the rich illustrated creatures right away.
- **Acceptance:** Both WebGL and Canvas 2D renderers show unmistakable, vibrant archetype silhouettes, clear vote states, curved delegation flows, and working `LAB` labels.

#### 6.2 Add Governance Drama, Micro-Interactions & Visual Storytelling
- **Evidence:** Right now votes, proposal passes/failures, black swans, and whale swings happen quietly in numbers and small log lines; the Sanctum has rich visual foundations (ceremony walks, altar, fire log, black swan weather) that can shine much brighter with subtle polish.
- **Action:**
  - **Proposal Ceremony Moments:** When a major proposal enters voting or resolves, animate a crisp floating banner / altar pulse (warm gold glow on pass, amber shimmer on timelock, muted ember on fail, dramatic storm pulse on Black Swan or Attack Detected).
  - **Delegation & Influence Lens:** Add a quick toggle (`D` key or toolbar pill) to spotlight delegation streams and highlight top delegates with subtle halo rings so governance concentration is *viscerally* visible at a glance.
  - **Smooth Agent Following & Spotlight:** Selecting an agent smoothly pans/tracks them (if Follow is on), dims unrelated noise slightly, and shows a human-readable "Why I voted this way" mini-card (archetype, token share, delegation power, last vote, recent token trend).
  - **Optional Tactile Audio (Muted by Default):** Add a lightweight Web Audio API synthesizer (zero external audio asset weight, opt-in toggle) for gentle paper/chime ticks on proposal pass, soft low thrum on Black Swan, and subtle click on step—borrowing the warm craft from `docs/COZY_GAME_DESIGN.md` without compromising scientific seriousness.
- **Acceptance:** Watching a 200-step run tells a clear visual story without needing to stare at raw tables; audio is strictly opt-in and muted by default.

#### 6.3 Guided First-Run "5-Minute Governance Discovery" & Shareable Permalinks
- **Evidence:** `docs/report-cards/2026-08-19-model-overhaul.md` grades Product Journey **B-** because a new user faces too many tools before completing one question → comparison → explanation loop.
- **Action:**
  - Replace the overlapping floating tutorial card with a sleek, dismissible **3-step Mission Strip** for first-time visitors:
    1. *Pick a Governance Question* (e.g., "Can Quadratic Voting stop Whale Capture?" — 1 click loads preset)
    2. *Run & Compare* (1 click forks/compares baseline vs. intervention on the same seed)
    3. *Inspect Why* (highlights the causal event & metric delta)
  - Ensure permalink URL sharing encodes DAO twin, governance rule, quorum, seed, scenario preset, and active tab cleanly so any interesting discovery can be shared and replayed deterministically.
- **Acceptance:** A brand-new user completes Explore → Compare → Explain in under 2 minutes with zero documentation.

---

### Phase 7: Current-Model Research Pilot & Publication Readiness
*Goal: Keep the academic/evidence track honest, deterministic, and ready for confirmatory runs per `docs/MODEL_OVERHAUL_PLAN.md` and `docs/CURRENT_MODEL_PILOT_DECISION.md`.*

#### 7.1 Amend `current-model-v2` Pilot Endpoints & Binding-Cap Test
- **Evidence:** `docs/CURRENT_MODEL_PILOT_DECISION.md`:
  - RQ1 completion rate hit a near-ceiling (`0.927–0.969` across quorums `0.05–0.50`) despite quorum reach dropping from `1.000` to `0.000`.
  - RQ2 voting-power cap (`0` vs `0.2`) was completely inactive (identical results on all 10 paired seeds).
- **Action:**
  - Investigate why proposal completion stayed ~0.97 when quorum reach was `0.000` (verify denominator/status definition in `experiment-runner.ts` / `governance-processor.ts`) and amend RQ1 primary estimand or quorum transition range in a written deviation log entry.
  - Add a unit test proving a binding voting-power cap alters effective voting power, verify whether `0.2` wasn't binding or wasn't wired into the voting path, and update RQ2 pilot config accordingly.
  - Re-run the cheap paired pilot (`current-model-pilot-*`), verify non-degenerate variation, and recalculate confirmatory power before funding `current-model-confirmatory-v2-*`.
- **Acceptance:** Amended pilot passes determinism, shows non-degenerate RQ1 variation, and proves RQ2 cap/quadratic effects cleanly; `HANDOFF.md` and `EXPERIMENT_STATUS.md` updated to reflect the active `current-model-v2` track.

---

## 4. Recommended Execution Order (Quick Wins vs. Deep Work)

| Sprint | Phases Included | Estimated Impact |
| :--- | :--- | :--- |
| **Sprint 1 — Stabilize & Unbreak** | Phase 0 (0.1–0.3) + Phase 1 (1.1–1.6) | Everything builds, tests pass, zero silent no-ops, secure APIs, fixed worker/store bugs |
| **Sprint 2 — Make It Fast & Crisp** | Phase 2 (2.1–2.4) + Phase 6.1 | Smooth 60fps Sanctum, no zoom GPU OOM, 0% idle CPU, vibrant archetype rendering |
| **Sprint 3 — Make It Usable & Cohesive** | Phase 3 (3.1–3.4) + Phase 4 (4.1–4.4) | Clean single-chrome UI, real What-If branching, accurate Compare, time-travel sync, Evidence→Sanctum bridge |
| **Sprint 4 — Make It Unforgettable** | Phase 5 (5.1–5.4) + Phase 6 (6.2–6.3) | Real-world DAO twins, Futarchy/RageQuit/veTokens, attack drills, RL/Ollama Chronicle, governance storytelling |
| **Sprint 5 — Scientific Closure** | Phase 7 (7.1) | Non-degenerate `current-model-v2` pilot ready for confirmatory evidence |
