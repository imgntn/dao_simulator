'use client';

import { useEffect, useRef } from 'react';
import { useTutorialStore } from '@/lib/browser/tutorial-store';

interface Props {
  onClose: () => void;
}

export function HelpOverlay({ onClose }: Props) {
  const startTutorial = useTutorialStore(s => s.start);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  const handleTutorial = () => {
    onClose();
    startTutorial();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative bg-[var(--sim-surface)] border border-[var(--sim-border)] rounded-lg shadow-2xl max-w-lg w-full mx-4 max-h-[85vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 bg-[var(--sim-surface)] flex items-center justify-between px-5 py-3 border-b border-[var(--sim-border)]">
          <h2 id="help-dialog-title" className="text-base font-semibold text-[var(--sim-text)]">
            DAO Simulator — Help
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close help dialog"
            className="text-[var(--sim-text-muted)] hover:text-[var(--sim-text)] text-lg leading-none px-1"
          >
            &times;
          </button>
        </div>

        {/* Content */}
        <div className="px-5 py-4 space-y-5 text-sm text-[var(--sim-text-secondary)] leading-relaxed">
          <button
            type="button"
            onClick={handleTutorial}
            className="w-full px-4 py-2 rounded bg-[var(--sim-accent-bold)] hover:bg-[var(--sim-accent-hover)] text-white text-sm font-medium"
          >
            Start Guided Tutorial
          </button>

          <Section title="Getting Started">
            <ul className="list-disc ml-4 space-y-1">
              <li><b>Play / Pause</b> — start or stop the simulation clock</li>
              <li><b>Step</b> — advance exactly one tick while paused</li>
              <li><b>Speed</b> — adjust how fast ticks execute (1&times; &ndash; 60&times;)</li>
              <li><b>Reset</b> — restart with the current settings</li>
              <li><b>Fork</b> — create a counterfactual what-if branch from the current step</li>
            </ul>
          </Section>

          <Section title="The Sanctum">
            <p>The Sanctum depicts the DAO as a living subterranean governance hall:</p>
            <ul className="list-disc ml-4 space-y-1">
              <li><b>The Long Table</b> — governance stewards, proposal creators, delegates, and validators</li>
              <li><b>The Cambium</b> — traders, investors, speculators, and market makers</li>
              <li><b>The Stacks</b> — developers, auditors, artists, and service providers</li>
              <li><b>Council Alcove</b> — regulators, arbitrators, risk managers, and whistleblowers</li>
              <li><b>The Shallows</b> — collectors, stakers, and passive members</li>
            </ul>
          </Section>

          <Section title="Visual Storytelling">
            <ul className="list-disc ml-4 space-y-1">
              <li><b>Vote Banners &amp; Ceremonies</b> — voting stewards gather toward the altar with color-coded signals</li>
              <li><b>Delegation Arcs</b> — glowing golden streams connect delegators to representatives</li>
              <li><b>Black Swan Weather</b> — storm surges mark exogenous shocks and governance crises</li>
              <li><b>Cave Chronicle</b> — click any event in the Event Feed to jump directly to that step</li>
            </ul>
          </Section>

          <Section title="Analytics &amp; Tools">
            <ul className="list-disc ml-4 space-y-1">
              <li><b>Export</b> — download simulation data as CSV, JSON, or events log</li>
              <li><b>Annotations</b> — double-click the timeline scrubber to attach notes to specific steps</li>
              <li><b>Compare &amp; Branch</b> — run paired-seed comparisons or fork counterfactual governance rules</li>
              <li><b>Multi-Run</b> — execute fast headless Monte Carlo batches with 95% confidence intervals</li>
              <li><b>Evidence Workbench</b> — inspect verified campaign findings and launch any condition into the Sanctum</li>
            </ul>
          </Section>

          <Section title="Keyboard Shortcuts">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs font-mono">
              <Shortcut keys="Space" action="Play / Pause" />
              <Shortcut keys="&rarr; / ." action="Step forward" />
              <Shortcut keys="Shift+R" action="Reset simulation" />
              <Shortcut keys="1-5" action="Navigate to hall" />
              <Shortcut keys="0" action="Reset camera view" />
              <Shortcut keys="Esc" action="Close dialog / exit time-travel" />
              <Shortcut keys="L" action="Jump to LIVE" />
              <Shortcut keys="P" action="Toggle Proposals drawer" />
              <Shortcut keys="D" action="Toggle Delegation streams" />
              <Shortcut keys="Shift+P" action="Toggle Perf HUD" />
              <Shortcut keys="?" action="Toggle help" />
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-[var(--sim-text)] mb-1.5">{title}</h3>
      {children}
    </div>
  );
}

function Shortcut({ keys, action }: { keys: string; action: string }) {
  return (
    <>
      <span className="text-[var(--sim-accent)]" dangerouslySetInnerHTML={{ __html: keys }} />
      <span className="text-[var(--sim-text-muted)]">{action}</span>
    </>
  );
}
