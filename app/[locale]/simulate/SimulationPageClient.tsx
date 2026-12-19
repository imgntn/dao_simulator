'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState, useCallback } from 'react';
import { useSimulationStore } from '@/lib/browser/simulation-store';
import { useLayoutStore } from '@/lib/browser/layout-store';
import { useBreakpointTier } from '@/components/simulation/panels/useBreakpointTier';
import { useKeyboardShortcuts } from '@/lib/browser/useKeyboardShortcuts';
import { decodeConfigFromURL } from '@/components/simulation/ShareButton';
import { ControlPanel } from '@/components/simulation/ControlPanel';
import { MetricsDashboard } from '@/components/simulation/dashboard/MetricsDashboard';
import { EventFeed } from '@/components/simulation/dashboard/EventFeed';
import { VotingHeatmap } from '@/components/simulation/dashboard/VotingHeatmap';
import { TabBar, type SimTab } from '@/components/simulation/TabBar';
import { AgentGuide } from '@/components/simulation/AgentGuide';
import { FloorNav } from '@/components/simulation/FloorNav';
import { DelegationGraph } from '@/components/simulation/dashboard/DelegationGraph';
import { ScenarioBuilder } from '@/components/simulation/ScenarioBuilder';
import { HelpOverlay } from '@/components/simulation/HelpOverlay';
import { MetricAlerts } from '@/components/simulation/MetricAlerts';
import { CustomAgentForm } from '@/components/simulation/CustomAgentForm';
import { ShareButton } from '@/components/simulation/ShareButton';
import { ThemeToggle } from '@/components/simulation/ThemeToggle';
import { FeedbackButton } from '@/components/simulation/FeedbackForm';
import { Tutorial } from '@/components/simulation/Tutorial';
import { useActiveSnapshot } from '@/lib/browser/useActiveSnapshot';
import { Sidebar } from '@/components/simulation/panels/Sidebar';
import { MobileSimView } from '@/components/simulation/MobileSimView';
import { SidebarResizeHandle } from '@/components/simulation/panels/SidebarResizeHandle';
import { CollapsiblePanel } from '@/components/simulation/panels/CollapsiblePanel';
import { SimulationCommandBar } from '@/components/simulation/SimulationCommandBar';
import { ScenarioPresetWizard } from '@/components/simulation/ScenarioPresetWizard';
import { LiveExplainabilityPanel } from '@/components/simulation/LiveExplainabilityPanel';
import { OutcomeSummary } from '@/components/simulation/OutcomeSummary';
import { useTutorialStore } from '@/lib/browser/tutorial-store';
import type { BrowserSimConfig } from '@/lib/browser/worker-protocol';

// Code-split heavyweight interactive views
const SanctumScene = dynamic(
  () => import('@/components/simulation/sanctum').then(m => m.SanctumScene),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#040210] text-xs font-mono text-[#E8C050]">
        Loading Sanctum renderer…
      </div>
    ),
  }
);

const ComparisonView = dynamic(
  () => import('@/components/simulation/ComparisonView').then(m => m.ComparisonView),
  { ssr: false }
);

const BranchView = dynamic(
  () => import('@/components/simulation/BranchView').then(m => m.BranchView),
  { ssr: false }
);

const MultiRunPanel = dynamic(
  () => import('@/components/simulation/MultiRunPanel').then(m => m.MultiRunPanel),
  { ssr: false }
);

const EvidenceWorkbench = dynamic(
  () => import('@/components/simulation/evidence/EvidenceWorkbench').then(m => m.EvidenceWorkbench),
  {
    ssr: false,
    loading: () => (
      <div className="p-8 text-center text-xs font-mono text-[var(--sim-text-muted)]">
        Loading Evidence Workbench…
      </div>
    ),
  }
);

/** Self-subscribing wrapper so SimulationPageClient never re-renders on simulation ticks */
function ConnectedVotingHeatmap() {
  const snapshot = useActiveSnapshot();
  if (!snapshot) return null;
  return <VotingHeatmap agents={snapshot.agents} proposals={snapshot.proposals} />;
}

function getInitialTabFromURL(): SimTab {
  if (typeof window === 'undefined') return 'interactive';
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  if (tab === 'research' || tab === 'evidence' || params.has('campaign')) return 'research';
  if (tab === 'compare') return 'compare';
  if (tab === 'branch') return 'branch';
  if (tab === 'multirun') return 'multirun';
  return 'interactive';
}

export default function SimulationPageClient() {
  const status = useSimulationStore(s => s.status);
  const error = useSimulationStore(s => s.error);
  const initialize = useSimulationStore(s => s.initialize);
  const dispose = useSimulationStore(s => s.dispose);
  const updateConfig = useSimulationStore(s => s.updateConfig);
  const selectDao = useSimulationStore(s => s.selectDao);
  const reset = useSimulationStore(s => s.reset);
  const start = useSimulationStore(s => s.start);

  const pathname = usePathname();
  const locale = pathname?.split('/')[1] || 'en';

  const [activeTab, setActiveTab] = useState<SimTab>(() => getInitialTabFromURL());
  const [showHelp, setShowHelp] = useState(false);
  const [showPresetWizard, setShowPresetWizard] = useState(false);
  const [dataLoadAttempt, setDataLoadAttempt] = useState(0);
  const [dataLoadFailure, setDataLoadFailure] = useState<{
    message: string;
    diagnosticId: string;
  } | null>(null);
  const tutorialCompleted = useTutorialStore(s => s.completed);
  const startTutorial = useTutorialStore(s => s.start);
  const dismissTutorial = useTutorialStore(s => s.finish);

  const tier = useBreakpointTier();
  const sidebarWidth = useLayoutStore(s => s.sidebarWidth);
  const hydrateLayout = useLayoutStore(s => s.hydrateLayout);
  useEffect(() => { hydrateLayout(); }, [hydrateLayout]);

  // Stable keyboard shortcut callbacks (does not re-bind on ticks)
  const shortcutCallbacks = useMemo(
    () => ({
      onToggleHelp: () => setShowHelp(prev => !prev),
      onEscape: () => {
        setShowHelp(false);
        setShowPresetWizard(false);
      },
    }),
    []
  );
  useKeyboardShortcuts(shortcutCallbacks);

  // Bridge: launch a condition from Evidence Workbench or Mission Strip directly into Sanctum
  const handleExploreCondition = useCallback(
    (overrides: Partial<BrowserSimConfig>, autoStart = true) => {
      const current = useSimulationStore.getState().config;
      const nextConfig: BrowserSimConfig = { ...current, ...overrides };
      updateConfig(nextConfig);
      reset();
      setActiveTab('interactive');
      if (autoStart) {
        // Start once worker signals initialized
        const unsub = useSimulationStore.subscribe((state) => {
          if (state.status === 'paused') {
            unsub();
            start();
          }
        });
      }
    },
    [updateConfig, reset, start]
  );

  useEffect(() => {
    let cancelled = false;
    setDataLoadFailure(null);
    const urlConfig = decodeConfigFromURL();
    const fetchJson = async (url: string) => {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('json')) throw new Error(`${url} returned ${contentType || 'an unknown content type'}`);
      return response.json();
    };
    Promise.all([
      fetchJson('/data/calibration-profiles.json'),
      fetchJson('/data/market-timeseries.json'),
    ])
      .then(([profiles, market]) => {
        if (cancelled) return;
        if (urlConfig.daoId) {
          selectDao(urlConfig.daoId);
        }
        const otherConfig = { ...urlConfig };
        delete otherConfig.daoId;
        if (Object.keys(otherConfig).length > 0) {
          updateConfig(otherConfig);
        }
        initialize(profiles, market);
        if (new URLSearchParams(window.location.search).get('guided') === '1') {
          setShowPresetWizard(true);
        }
      })
      .catch(err => {
        console.error('Failed to load simulation data:', err);
        if (cancelled) return;
        setDataLoadFailure({
          message: err instanceof Error ? err.message : String(err),
          diagnosticId: `sim-data-${Date.now().toString(36)}-${dataLoadAttempt + 1}`,
        });
      });

    return () => {
      cancelled = true;
      dispose();
    };
  }, [initialize, dispose, updateConfig, selectDao, dataLoadAttempt]);

  // Build panel content map — only depends on activeTab (never re-created per tick!)
  const panelContent = useMemo(
    () => buildPanelContent(activeTab),
    [activeTab]
  );

  const isMobile = tier === 'compact' || tier === 'handheld';
  if (dataLoadFailure) {
    return (
      <div className="flex items-center justify-center h-screen bg-[var(--sim-bg)] text-[var(--sim-text)] p-6">
        <div className="evidence-card p-6 text-center max-w-lg">
          <p className="text-lg font-mono mb-2">Simulation data unavailable</p>
          <p className="text-sm text-[var(--sim-text-muted)]">{dataLoadFailure.message}</p>
          <p className="text-[10px] text-[var(--sim-text-dim)] mt-2 font-mono">Diagnostic: {dataLoadFailure.diagnosticId}</p>
          <button onClick={() => setDataLoadAttempt(value => value + 1)} className="evidence-button mt-4">
            Retry data load
          </button>
        </div>
      </div>
    );
  }

  if (status === 'idle' || status === 'initializing') {
    return (
      <div className="flex items-center justify-center h-screen" style={{ background: 'var(--cave-bg, #040210)' }}>
        <div className="text-center">
          <svg width="48" height="48" viewBox="0 0 48 48" className="mx-auto mb-4 animate-crystal-pulse" aria-hidden="true">
            <polygon points="24,2 30,18 46,18 34,30 38,46 24,36 10,46 14,30 2,18 18,18" fill="none" stroke="var(--cx-sal-g, #40E8FF)" strokeWidth="1.5" opacity="0.7" />
            <polygon points="24,10 28,20 38,20 30,27 33,37 24,31 15,37 18,27 10,20 20,20" fill="var(--cx-sal, #08B8D8)" opacity="0.25" />
          </svg>
          <p className="font-mono text-lg" style={{ color: 'var(--mucha-gold-lt, #E8C050)' }}>Awakening the Sanctum…</p>
          <p className="mt-2 text-sm" style={{ color: 'var(--cx-pass, #7050B8)' }}>Calibrating 14 DAO digital twins</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-[var(--sim-bg)] text-red-400">
        <div className="text-center max-w-lg">
          <p className="text-lg font-mono mb-2">Simulation Error</p>
          <p className="text-sm text-[var(--sim-text-muted)]">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-[var(--sim-border)] rounded hover:bg-[var(--sim-surface-hover)] text-[var(--sim-text-secondary)]"
          >
            Reload
          </button>
        </div>
      </div>
    );
  }

  if (isMobile) {
    return (
      <main>
        <MobileSimView onOpenWizard={() => setShowPresetWizard(true)} />
        {showPresetWizard && <ScenarioPresetWizard onClose={() => setShowPresetWizard(false)} />}
      </main>
    );
  }

  const showSidebar = activeTab !== 'research' && activeTab !== 'multirun';

  return (
    <main
      data-sim-root
      className="sim-layout bg-[var(--sim-bg)] text-[var(--sim-text)]"
    >
      {/* Top bar: site nav + mode tabs + actions */}
      <div className="flex items-center bg-[var(--sim-bg)]" style={{ borderBottom: '1px solid rgba(196,144,32,0.22)' }}>
        <nav aria-label="Workspace navigation" className="flex items-center gap-2 pl-3 pr-2 border-r border-[var(--sim-border)]">
          <Link
            href={`/${locale}`}
            className="text-xs font-semibold tracking-wide text-[var(--sim-text)] hover:text-[var(--sim-accent)] transition-colors whitespace-nowrap"
            title="Back to DAO Simulator Home"
          >
            DAO Sim
          </Link>
          <Link
            href={`/${locale}/health`}
            className="text-[11px] text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] transition-colors whitespace-nowrap"
          >
            Twins
          </Link>
          <Link
            href={`/${locale}/console`}
            className="text-[11px] text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] transition-colors whitespace-nowrap"
          >
            Console
          </Link>
        </nav>

        <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

        <div className="ml-auto pr-3 flex items-center gap-1.5">
          <ThemeToggle />
          <ShareButton />
          <FeedbackButton />
          <button
            onClick={() => setShowHelp(true)}
            className="w-7 h-7 rounded-full border border-[var(--sim-border)] text-[var(--sim-text-muted)] hover:text-[var(--sim-accent)] hover:border-[var(--sim-accent)] text-sm font-semibold transition-colors"
            title="Help & Tutorial (?)"
            aria-label="Open Help and Tutorial"
          >
            ?
          </button>
        </div>
      </div>

      <SimulationCommandBar onOpenWizard={() => setShowPresetWizard(true)} />

      {/* Sleek, non-overlapping First-Run Discovery Strip */}
      {!tutorialCompleted && activeTab === 'interactive' && (
        <div
          role="region"
          aria-label="First-run governance discovery"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sim-accent)]/30 bg-[var(--sim-accent-bg)] px-4 py-1.5 text-xs"
        >
          <div className="flex items-center gap-2 text-[var(--sim-text)]">
            <span className="font-semibold text-[var(--sim-accent)]">Explore → Compare → Explain:</span>
            <span className="text-[var(--sim-text-muted)]">
              Try a live governance question, fork a counterfactual, or take the 60s guided tour.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                handleExploreCondition({
                  daoId: 'generic',
                  governanceRule: 'quadratic',
                  numGovernanceWhales: 6,
                  governanceQuorumPercentage: 0.15,
                  seed: 42,
                });
                dismissTutorial();
              }}
              className="rounded border border-[var(--sim-accent)]/60 bg-[var(--sim-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--sim-accent)] hover:bg-[var(--sim-accent)] hover:text-black transition-colors"
            >
              Try: Quadratic vs Whales
            </button>
            <button
              type="button"
              onClick={startTutorial}
              className="rounded bg-[var(--sim-surface)] px-2.5 py-0.5 text-[11px] text-[var(--sim-text)] hover:text-[var(--sim-accent)] transition-colors"
            >
              Start Tour
            </button>
            <button
              type="button"
              onClick={dismissTutorial}
              className="px-1.5 text-[11px] text-[var(--sim-text-dim)] hover:text-[var(--sim-text)]"
              aria-label="Dismiss first-run strip"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Main content area */}
      <div
        className="sim-layout-body"
        style={{ '--sidebar-width': !showSidebar ? '0px' : `${sidebarWidth}px` } as React.CSSProperties}
      >
        {/* Interactive scene area — unmount SanctumScene when inactive so zero hidden RAF loops spin */}
        <div className="relative min-w-0 min-h-0 overflow-hidden">
          {activeTab === 'interactive' && (
            <div className="absolute inset-0">
              <SanctumScene />
            </div>
          )}

          {activeTab === 'compare' && (
            <div className="absolute inset-0 overflow-y-auto bg-[var(--sim-bg)]">
              <ComparisonView />
            </div>
          )}
          {activeTab === 'branch' && (
            <div className="absolute inset-0 overflow-y-auto bg-[var(--sim-bg)]">
              <BranchView />
            </div>
          )}
          {activeTab === 'multirun' && (
            <div className="absolute inset-0 overflow-y-auto bg-[var(--sim-bg)]">
              <MultiRunPanel />
            </div>
          )}
          {activeTab === 'research' && (
            <div className="absolute inset-0 overflow-y-auto bg-[var(--sim-bg)]">
              <EvidenceWorkbench onExploreCondition={handleExploreCondition} />
            </div>
          )}
        </div>

        {/* Sidebar (tablet/desktop/ultrawide) */}
        {showSidebar && (
          <div className="flex min-h-0" data-tutorial="controls">
            <SidebarResizeHandle />
            <Sidebar panelContent={panelContent} />
          </div>
        )}
      </div>

      {showHelp && <HelpOverlay onClose={() => setShowHelp(false)} />}
      {showPresetWizard && <ScenarioPresetWizard onClose={() => setShowPresetWizard(false)} />}
      <Tutorial />
    </main>
  );
}

/** Build a record mapping panel IDs to their rendered JSX */
function buildPanelContent(activeTab: SimTab): Record<string, React.ReactNode> {
  return {
    transport: (
      <div data-tutorial="transport">
        <ControlPanel />
      </div>
    ),
    'outcome-summary': (
      <CollapsiblePanel id="outcome-summary" title="Outcome summary">
        <OutcomeSummary />
      </CollapsiblePanel>
    ),
    'floor-nav': <FloorNav />,
    'metrics-dashboard': (
      <CollapsiblePanel id="metrics-dashboard" title="Metrics">
        <div data-tutorial="metrics" className="metrics-grid-container">
          <MetricsDashboard />
        </div>
      </CollapsiblePanel>
    ),
    'voting-heatmap': (
      <CollapsiblePanel id="voting-heatmap" title="Voting Heatmap">
        <ConnectedVotingHeatmap />
      </CollapsiblePanel>
    ),
    'metric-alerts': (
      <CollapsiblePanel id="metric-alerts" title="Alerts">
        <MetricAlerts />
      </CollapsiblePanel>
    ),
    explainability: (
      <CollapsiblePanel id="explainability" title="Live Explainability">
        <LiveExplainabilityPanel />
      </CollapsiblePanel>
    ),
    'delegation-graph': (
      <CollapsiblePanel id="delegation-graph" title="Delegation Graph">
        <DelegationGraph />
      </CollapsiblePanel>
    ),
    'event-feed': (
      <CollapsiblePanel id="event-feed" title="Event Feed">
        <EventFeed />
      </CollapsiblePanel>
    ),
    'scenario-builder': (
      <CollapsiblePanel id="scenario-builder" title="Scenario Builder">
        <ScenarioBuilder />
      </CollapsiblePanel>
    ),
    'custom-agent': (
      <CollapsiblePanel id="custom-agent" title="Custom Agent">
        <CustomAgentForm />
      </CollapsiblePanel>
    ),
    'agent-guide': (
      <CollapsiblePanel id="agent-guide" title="Agent Guide">
        <AgentGuide />
      </CollapsiblePanel>
    ),
    comparison: activeTab === 'compare' ? <ComparisonView /> : null,
    branch: activeTab === 'branch' ? <BranchView /> : null,
    multirun: activeTab === 'multirun' ? <MultiRunPanel /> : null,
    research: activeTab === 'research' ? <EvidenceWorkbench /> : null,
  };
}
