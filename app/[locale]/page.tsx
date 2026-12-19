import type { ReactNode } from 'react';
import {
  DECISION_BRIEF_SECTIONS,
  CURATED_BRIEF_COPY,
  PAPER_PROFILES,
  JAMES_SITE_URL,
  CALIBRATION_SCORES,
  DAO_TWIN_FEATURES,
  DAO_URLS,
} from '@/lib/home/content';
import {
  readText,
  exists,
  countWords,
  parseBriefMarkdown,
  sectionLabel,
} from '@/lib/home/parsers';
import { getMessages, isValidLocale, defaultLocale } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';
import { PageShell } from '@/components/layout/PageShell';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { InfoCard } from '@/components/ui/InfoCard';
import { BriefDetail } from '@/components/home/BriefDetail';
import { ResearchSection } from '@/components/home/ResearchSection';
import { PaperCard } from '@/components/home/PaperCard';
import { generateResearchProjectJsonLd } from '@/lib/home/structured-data';
import { StickyNav } from '@/components/home/StickyNav';
import { CollapsibleBrief } from '@/components/home/CollapsibleBrief';
import { PodcastPlayer } from '@/components/home/PodcastPlayer';
import { BookingWidget } from '@/components/home/BookingWidget';
import { QuorumReachChart } from '@/components/home/infographics/QuorumReachChart';
import { WhaleInfluenceChart } from '@/components/home/infographics/WhaleInfluenceChart';
import { PipelineFlowChart } from '@/components/home/infographics/PipelineFlowChart';
import { TreasuryVolatilityChart } from '@/components/home/infographics/TreasuryVolatilityChart';
import { CooperationChart } from '@/components/home/infographics/CooperationChart';
import { LLMComparisonChart } from '@/components/home/infographics/LLMComparisonChart';
import { RESEARCH_STATUS, RESEARCH_STATUS_SUMMARY } from '@/lib/home/research-status';

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale: rawLocale } = await params;
  const locale: Locale = isValidLocale(rawLocale) ? rawLocale : defaultLocale;
  const m = getMessages(locale);
  const translationNotice: Partial<Record<Locale, string>> = {
    es: 'La navegacion principal esta traducida. Algunos informes tecnicos permanecen en ingles mientras se completa la revision editorial.',
    zh: '主要导航已翻译。部分技术研究简报在编辑审核完成前仍以英文提供。',
    ja: '主要なナビゲーションは翻訳済みです。一部の技術研究概要は編集レビュー完了まで英語で提供されます。',
  };
  // ---------------------------------------------------------------------------
  // Data preparation
  // ---------------------------------------------------------------------------
  const sections = DECISION_BRIEF_SECTIONS.map((section) => {
    const markdown = readText(section.filePath);
    const parsed = markdown
      ? parseBriefMarkdown(markdown)
      : { overview: null, takeaways: [], notes: [] };
    const curated = CURATED_BRIEF_COPY[section.id] ?? {
      summary: section.whyItMatters,
      whatWeFound: [{ headline: 'Details Available', detail: 'Detailed findings are available in the linked papers.' }],
      whatToDo: ['Review the full brief and apply recommendations to your governance context.'],
      evidence: 'Source paper available in Advanced section.',
    };

    return {
      ...section,
      markdown,
      words: markdown ? countWords(markdown) : 0,
      hasRelatedPaper: exists(section.relatedPaperPath),
      overview: parsed.overview ?? curated.summary,
      takeaways: parsed.takeaways,
      notes: parsed.notes,
      curated,
    };
  });

  const paperCards = PAPER_PROFILES.map((profile) => {
    const currentPdf = exists(`${profile.directory}/main.pdf`)
      ? `${profile.directory}/main.pdf`
      : null;
    const currentTex = exists(`${profile.directory}/main.tex`)
      ? `${profile.directory}/main.tex`
      : null;

    return {
      ...profile,
      currentPdf,
      currentTex,
    };
  });

  const tocItems = sections.map((s) => ({
    id: s.id,
    label: sectionLabel(s.id),
    title: s.title,
  }));

  const infographics: Record<string, ReactNode> = {
    rq1: <QuorumReachChart />,
    rq2: <WhaleInfluenceChart />,
    rq3: <PipelineFlowChart />,
    rq4: <TreasuryVolatilityChart />,
    rq5: <CooperationChart />,
    rq6: <LLMComparisonChart />,
  };

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------
  return (
    <PageShell locale={locale}>
      {/* JSON-LD structured data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: generateResearchProjectJsonLd(locale) }}
      />

      <StickyNav sections={[
        { id: 'why', label: 'Key Findings' },
        { id: 'podcast', label: 'Podcast' },
        { id: 'digital-twins', label: 'Digital Twins' },
        { id: 'simulator', label: 'Simulator' },
        { id: 'charts', label: 'Results' },
        { id: 'research', label: 'Research' },
        { id: 'papers', label: 'Papers' },
        { id: 'consulting', label: 'Consulting' },
        { id: 'advanced', label: 'Advanced' },
      ]} />

      {/* ── Hero ── */}
      <header
        className="relative overflow-hidden rounded-3xl p-5 sm:p-10"
        style={{
          background: 'radial-gradient(ellipse at 30% 0%, rgba(128,48,224,0.18) 0%, transparent 55%), radial-gradient(ellipse at 75% 100%, rgba(8,184,216,0.15) 0%, transparent 50%), radial-gradient(ellipse at 50% 50%, rgba(200,128,24,0.08) 0%, transparent 70%), #040210',
          border: '1px solid rgba(196,144,32,0.28)',
          boxShadow: '0 0 60px rgba(8,184,216,0.08), inset 0 1px 0 rgba(232,192,80,0.15)',
        }}
      >
        {/* Decorative crystal glow orbs */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div style={{ position:'absolute', top:'-40px', left:'-60px', width:'300px', height:'300px', borderRadius:'50%', background:'radial-gradient(circle, rgba(128,48,224,0.12) 0%, transparent 70%)', filter:'blur(40px)' }} />
          <div style={{ position:'absolute', bottom:'-60px', right:'-40px', width:'350px', height:'350px', borderRadius:'50%', background:'radial-gradient(circle, rgba(8,184,216,0.10) 0%, transparent 70%)', filter:'blur(50px)' }} />
          <div style={{ position:'absolute', top:'40%', left:'50%', width:'200px', height:'200px', borderRadius:'50%', background:'radial-gradient(circle, rgba(200,128,24,0.08) 0%, transparent 70%)', filter:'blur(30px)' }} />
        </div>

        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-12">
          {/* Left: text content */}
          <div className="flex-1">
            <p className="mucha-section-heading text-xs">
              {m.home?.tagline ?? 'DAO Research · Made Actionable · Self-Published'}
            </p>
            <h1 className="mt-4 max-w-4xl font-serif-display text-4xl leading-[1.06] sm:text-6xl animate-cave-shimmer">
              {m.home?.heroTitle ?? 'DAO Simulator'}
            </h1>
            <p className="mt-5 max-w-3xl text-lg leading-relaxed sm:text-xl" style={{ color: '#B8B0D4' }}>
              {m.home?.heroDescription ??
                `Explore governance hypotheses from ${RESEARCH_STATUS.legacyExploratoryRunsLabel} legacy simulation runs across ${RESEARCH_STATUS.calibratedDaoCount} calibrated DAO digital twins.`}
            </p>

            {/* TL;DR — illuminated manuscript callout */}
            <div className="cave-callout mt-6 px-5 py-4">
              <p className="mucha-section-heading mb-2 text-[0.65rem]">TL;DR</p>
              <p className="text-[1.05rem] leading-relaxed" style={{ color: '#DDD8F4' }}>
                Small quorum changes cause governance cliffs. Quadratic voting fixes whale capture without sacrificing efficiency. Structure beats scale in cross-DAO cooperation.
              </p>
            </div>

            {/* Primary CTA */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href={`/${locale}/simulate`}
                data-analytics-event="hero_simulator_clicked"
                className="sanctum-cta inline-flex items-center gap-2 rounded-xl px-7 py-3.5 text-lg"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
                </svg>
                Enter the Sanctum
              </a>
              <a
                href="#research"
                data-analytics-event="evidence_opened"
                className="inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-base font-semibold transition"
                style={{ border:'1px solid rgba(196,144,32,0.35)', color:'#E8C050', background:'rgba(196,144,32,0.08)' }}
              >
                Review the Evidence
              </a>
            </div>
          </div>

          {/* Right: hero chart + crystal stat counters */}
          <div className="flex shrink-0 flex-col items-center gap-4 lg:w-[280px]">
            <div className="chart-gallery-item w-full rounded-2xl p-4" style={{ border:'1px solid rgba(196,144,32,0.22)', background:'rgba(10,4,34,0.7)' }}>
              <QuorumReachChart />
            </div>
            <div className="grid w-full grid-cols-3 gap-2 text-center">
              <div className="rounded-xl p-2.5" style={{ background:'rgba(8,184,216,0.10)', border:'1px solid rgba(64,232,255,0.18)' }}>
                <p className="crystal-stat text-xl font-bold" style={{ color:'var(--cx-sal-g)' }}>{RESEARCH_STATUS.legacyExploratoryRunsLabel}</p>
                <p className="text-xs uppercase tracking-wide" style={{ color:'var(--cx-sal)' }}>Exploratory runs</p>
              </div>
              <div className="rounded-xl p-2.5" style={{ background:'rgba(128,48,224,0.10)', border:'1px solid rgba(176,104,248,0.18)' }}>
                <p className="crystal-stat text-xl font-bold" style={{ color:'var(--cx-gov-g)' }}>{RESEARCH_STATUS.calibratedDaoCount}</p>
                <p className="text-xs uppercase tracking-wide" style={{ color:'var(--cx-gov)' }}>DAOs</p>
              </div>
              <div className="rounded-xl p-2.5" style={{ background:'rgba(200,128,24,0.10)', border:'1px solid rgba(240,184,48,0.18)' }}>
                <p className="crystal-stat text-xl font-bold" style={{ color:'var(--cx-coun-g)' }}>{sections.length}</p>
                <p className="text-xs uppercase tracking-wide" style={{ color:'var(--cx-coun)' }}>Briefs</p>
              </div>
            </div>
          </div>
        </div>

        <div className="mucha-rule relative mt-8" />

        <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
          <InfoCard label={m.home?.briefsLabel ?? 'Decision Briefs'}>
            {sections.length} {m.home?.briefsCount ?? 'briefs covering participation, capture, operations, treasury, coordination, LLM governance, and counterfactual rule comparison.'}
          </InfoCard>
          <InfoCard label={m.home?.evidenceLabel ?? 'Evidence Base'}>
            {m.home?.evidenceDesc ?? 'The confirmatory campaign is being regenerated from frozen designs and verified raw runs.'}
          </InfoCard>
          <InfoCard label={m.home?.authorLabel ?? 'Author'}>
            {m.home?.authorDesc ?? 'Research direction and systems thinking by'}{' '}
            <a
              href={JAMES_SITE_URL}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
              style={{ color:'var(--accent-teal)', textDecorationColor:'rgba(23,106,122,0.4)' }}
            >
              James B. Pollack
            </a>
            .{' '}
            <a
              href="https://github.com/imgntn/dao_simulator"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-4"
              style={{ color:'var(--accent-teal)', textDecorationColor:'rgba(23,106,122,0.4)' }}
            >
              GitHub
            </a>
          </InfoCard>
        </div>

        {/* Page table of contents — cave glass pills */}
        <nav aria-label="Page sections" className="relative mt-8 flex flex-wrap gap-2">
          {([
            ['#why', 'Key Findings'],
            ['#questions', 'Choose a Question'],
            ['#podcast', m.home?.podcastListen ?? 'Podcast'],
            ['#digital-twins', 'Digital Twins'],
            ['#simulator', 'Simulator'],
            ['#charts', 'Results'],
            ['#research', 'Research'],
            ['#papers', 'Papers'],
            ['#consulting', 'Consulting'],
          ] as [string, string][]).map(([href, label]) => (
            <a key={href} href={href}
              className="rounded-full px-4 py-2 text-sm font-medium transition-all hover:border-[rgba(64,232,255,0.55)] hover:text-[#40E8FF]"
              style={{
                border: '1px solid rgba(196,144,32,0.28)',
                background: 'rgba(10,4,34,0.60)',
                color: '#B8B0D4',
              }}
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <aside
        aria-label="Research evidence status"
        className="mt-5 rounded-2xl border border-amber-500/35 bg-amber-50 px-5 py-4 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
      >
        <p className="text-sm font-bold uppercase tracking-[0.12em]">
          {RESEARCH_STATUS.classification} - {RESEARCH_STATUS.confirmatoryStatus}
        </p>
        <p className="mt-1 text-sm leading-relaxed">{RESEARCH_STATUS_SUMMARY}</p>
        <a href="#consulting" data-analytics-event="consulting_opened" className="mt-2 inline-flex text-sm font-semibold underline underline-offset-4">
          Discuss a governance question with James
        </a>
      </aside>
      {translationNotice[locale] && (
        <p className="mt-3 rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] px-4 py-3 text-sm text-[var(--text-muted)]" role="note">
          {translationNotice[locale]}
        </p>
      )}

      {/* Start with a question, not a feature tour. */}
      <section id="questions" aria-labelledby="questions-heading" className="mt-6 rounded-2xl border border-[var(--accent-teal)]/30 bg-[var(--surface-panel)] p-5 sm:p-7">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mucha-section-heading text-xs">Start with a question</p>
            <h2 id="questions-heading" className="mt-2 font-serif-display text-2xl text-[var(--text-heading)] sm:text-3xl">What do you want to learn?</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-body-secondary)]">Each path opens a guided scenario and a plain-language outcome summary. You can change every assumption after the first run.</p>
          </div>
          <a href={`/${locale}/evidence`} data-analytics-event="evidence_registry_opened" className="text-sm font-semibold text-[var(--accent-teal)] underline underline-offset-4">See how claims are classified</a>
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-3">
          {[
            ['Participation', 'Will a different quorum or delegation setup bring more voters into the process?', 'community'],
            ['Capture risk', 'How does power concentration change under alternative voting rules?', 'risk'],
            ['Shock resilience', 'Which governance design stays usable when the treasury is under stress?', 'growth'],
          ].map(([title, question, goal]) => (
            <a key={title} href={`/${locale}/simulate?guided=1&goal=${goal}`} className="group rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] p-4 transition hover:border-[var(--accent-teal)] hover:shadow-md">
              <span className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--accent-teal)]">Guided scenario</span>
              <h3 className="mt-2 text-base font-semibold text-[var(--text-heading)] group-hover:text-[var(--accent-teal)]">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-[var(--text-body-secondary)]">{question}</p>
              <span className="mt-3 inline-flex text-sm font-semibold text-[var(--accent-teal)]">Start this path &rarr;</span>
            </a>
          ))}
        </div>
      </section>

      {/* ── Social Proof ── */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 rounded-2xl px-6 py-3 text-sm" style={{ border:'1px solid rgba(196,144,32,0.20)', background:'rgba(10,4,34,0.65)', color:'#B8B0D4' }}>
        <span>Featured on <strong style={{ color:'var(--cx-coun-g)' }}>Green Pill Podcast</strong></span>
        <span className="hidden sm:inline" style={{ color:'rgba(196,144,32,0.35)' }}>◆</span>
        <span><strong style={{ color:'var(--cx-gov-g)' }}>14</strong> DAOs calibrated to real data</span>
        <span className="hidden sm:inline" style={{ color:'rgba(196,144,32,0.35)' }}>◆</span>
        <span><strong style={{ color:'var(--cx-sal-g)' }}>{RESEARCH_STATUS.legacyExploratoryRunsLabel}</strong> exploratory runs</span>
        <span className="hidden sm:inline" style={{ color:'rgba(196,144,32,0.35)' }}>◆</span>
        <a href="https://github.com/imgntn/dao_simulator" target="_blank" rel="noreferrer" style={{ color:'var(--accent-teal)', fontWeight:600 }}>Open Source</a>
      </div>

      {/* ── Key Findings ── */}
      <section id="why" aria-labelledby="why-heading" className="mt-8 rounded-3xl p-7 sm:p-9" style={{ border:'1px solid rgba(196,144,32,0.22)', background:'radial-gradient(ellipse at 20% 0%, rgba(128,48,224,0.12) 0%, transparent 60%), rgba(10,4,34,0.80)' }}>
        <p className="mucha-section-heading mb-3">Key Findings</p>
        <h2 id="why-heading" className="font-serif-display text-3xl sm:text-4xl" style={{ color:'var(--mucha-gold-lt)' }}>
          Three Numbers That Should Change How You Design Governance
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed" style={{ color: '#B8B0D4' }}>
          Exploratory snapshot from the legacy campaign. These figures are hypothesis-generating, not confirmed causal or forecasting results.
        </p>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <a href="#rq1" className="group rounded-2xl border border-[var(--border-warm)] bg-[var(--surface-warm)] p-6 transition hover:border-[var(--accent-teal)] hover:shadow-md">
            <p className="font-serif-display text-4xl font-bold text-[var(--accent-teal)] sm:text-5xl">99%&rarr;0%</p>
            <p className="mt-2 text-base font-semibold text-[var(--text-heading)] group-hover:text-[var(--accent-teal)]">Hidden Governance Cliff</p>
            <p className="mt-1 text-base leading-relaxed text-[var(--text-body-secondary)]">
              A 5-point quorum change collapses proposal passage from near-certain to zero. The drop is a cliff, not a slope.
            </p>
          </a>
          <a href="#rq2" className="group rounded-2xl border border-[var(--border-warm)] bg-[var(--surface-warm)] p-6 transition hover:border-[var(--accent-teal)] hover:shadow-md">
            <p className="font-serif-display text-4xl font-bold text-[var(--accent-teal)] sm:text-5xl">43%</p>
            <p className="mt-2 text-base font-semibold text-[var(--text-heading)] group-hover:text-[var(--accent-teal)]">Fairness Improved Speed</p>
            <p className="mt-1 text-base leading-relaxed text-[var(--text-body-secondary)]">
              Quadratic voting cut whale influence 43% while pass rate rose from 93% to 99%. The fairness-efficiency tradeoff didn&rsquo;t exist.
            </p>
          </a>
          <a href="#rq5" className="group rounded-2xl border border-[var(--border-warm)] bg-[var(--surface-warm)] p-6 transition hover:border-[var(--accent-teal)] hover:shadow-md">
            <p className="font-serif-display text-4xl font-bold text-[var(--accent-gold)] sm:text-5xl">50%</p>
            <p className="mt-2 text-base font-semibold text-[var(--text-heading)] group-hover:text-[var(--accent-teal)]">Structure Beats Scale</p>
            <p className="mt-1 text-base leading-relaxed text-[var(--text-body-secondary)]">
              Specialized cross-DAO partnerships generated 50% more proposals and higher treasury outcomes than generic connections.
            </p>
          </a>
        </div>
      </section>

      {/* ── Podcast ── */}
      <section id="podcast" aria-labelledby="podcast-heading" className="mt-10 rounded-3xl border border-[var(--border-default)] bg-[var(--surface-panel)] p-7 sm:p-9">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
          {/* Podcast icon */}
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-warm-deep)]">
            <svg className="h-8 w-8 text-[var(--accent-gold)]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" />
            </svg>
          </div>

          <div className="flex-1">
            <h2 id="podcast-heading" className="font-serif-display text-3xl text-[var(--text-heading)] sm:text-4xl">
              {m.home?.podcastHeading ?? 'Hear the Story Behind the Research'}
            </h2>
            <p className="mt-3 max-w-3xl text-[1.12rem] leading-relaxed text-[var(--text-body)] sm:text-[1.22rem]">
              {m.home?.podcastEpisode ?? 'Green Pill #123: AI DAO Simulator'}
            </p>
            <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">June 15, 2023</p>
            <p className="mt-2 max-w-3xl text-base leading-relaxed text-[var(--text-body-secondary)]">
              {m.home?.podcastDesc ??
                'James Pollack joined the Green Pill podcast to explore whether a DAO can be run by AI \u2014 the dynamics of agent-based models, what it looks like to put governance on-chain, and the research that became this project.'}
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href="https://www.youtube.com/watch?v=zBP-CLlJIMU&list=PPSV"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] px-5 py-3 text-base font-semibold text-[var(--text-heading)] shadow-sm transition hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.546 12 3.546 12 3.546s-7.505 0-9.377.504A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.504 9.376.504 9.376.504s7.505 0 9.377-.504a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814ZM9.545 15.568V8.432L15.818 12l-6.273 3.568Z" />
                </svg>
                {m.home?.podcastYouTube ?? 'YouTube'}
              </a>
              <a
                href="https://podcasts.apple.com/us/podcast/123-ai-dao-simulator-w-james-pollack/id1609313639?i=1000617149760"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] px-5 py-3 text-base font-semibold text-[var(--text-heading)] shadow-sm transition hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm3.436 14.58c-.18.3-.563.4-.862.22-.013-.007-1.484-.906-1.484-.906-.234-.144-.384-.394-.384-.663V9.5a.75.75 0 0 1 1.5 0v4.972l1.01.623a.64.64 0 0 1 .22.865v-.001ZM12 6.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Zm0 1.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
                </svg>
                {m.home?.podcastApple ?? 'Apple Podcasts'}
              </a>
              <a
                href="https://open.spotify.com/episode/3hrMfrE0blYgZIvX6BRZ5j?si=CtWBClNWTw6KcAXcf3Q_-g"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] px-5 py-3 text-base font-semibold text-[var(--text-heading)] shadow-sm transition hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm4.586 14.424a.622.622 0 0 1-.857.207c-2.348-1.435-5.304-1.76-8.785-.964a.623.623 0 0 1-.277-1.215c3.81-.87 7.077-.496 9.713 1.115a.623.623 0 0 1 .206.857Zm1.224-2.719a.78.78 0 0 1-1.072.257c-2.687-1.652-6.786-2.13-9.965-1.166a.78.78 0 0 1-.452-1.493c3.632-1.102 8.147-.568 11.232 1.33a.78.78 0 0 1 .257 1.072Zm.105-2.835C14.692 8.95 9.375 8.775 6.297 9.71a.935.935 0 0 1-.542-1.79c3.533-1.072 9.404-.865 13.115 1.338a.935.935 0 0 1-1.045 1.553l.09.06Z" />
                </svg>
                {m.home?.podcastSpotify ?? 'Spotify'}
              </a>
            </div>

            {/* Audio player with synchronized transcript */}
            <PodcastPlayer />
          </div>
        </div>
      </section>

      {/* ── Digital Twins ── */}
      <section id="digital-twins" aria-labelledby="digital-twins-heading" className="mt-10 rounded-3xl border border-[var(--border-default)] bg-[var(--surface-panel)] p-7 sm:p-9">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
          {/* Icon */}
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-warm-deep)]">
            <svg className="h-8 w-8 text-[var(--accent-teal)]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
            </svg>
          </div>

          <div className="flex-1">
            <h2 id="digital-twins-heading" className="font-serif-display text-3xl text-[var(--text-heading)] sm:text-4xl">
              {m.home?.digitalTwinsHeading ?? 'Digital Twins: 14 Real DAOs, Simulated'}
            </h2>
            <p className="mt-3 max-w-3xl text-[1.12rem] leading-relaxed text-[var(--text-body)] sm:text-[1.22rem]">
              {m.home?.digitalTwinsDesc ?? 'Every simulation is grounded in reality. We built digital twins of 14 major DAOs \u2014 each one calibrated against real on-chain governance data, Snapshot votes, forum activity, and token prices.'}
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent-teal)]">What</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--text-body-secondary)]">
                  {m.home?.digitalTwinsWhat ?? 'Each twin captures a DAO\u2019s actual governance stack: quorum thresholds, voting periods, proposal pipelines, treasury mechanics, and member archetypes.'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent-gold)]">How</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--text-body-secondary)]">
                  {m.home?.digitalTwinsHow ?? 'Historical profiles drive agent behavior and governance cadence. A 2025 temporal holdout produced 0.473 mean composite similarity; calibrated runs beat persistence for 5/14 DAOs and an uncalibrated simulator for 8/14.'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--text-heading)]">Why</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--text-body-secondary)]">
                  {m.home?.digitalTwinsWhy ?? 'Digital twins let researchers test counterfactual governance changes without risking real treasuries.'}
                </p>
              </div>
            </div>

            {/* DAO twin cards — sorted by calibration score */}
            <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm-deep)] p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  {m.home?.digitalTwinsCategories ?? 'DeFi, Layer 2, Public Goods, Staking, Lending, Identity, Stablecoin, DEX'}
                </p>
                <p className="text-xs text-[var(--text-muted)]">Sorted by held-out similarity</p>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {(m.home?.digitalTwinsDaos ?? 'Uniswap, Compound, Aave, Arbitrum, Optimism, ENS, Lido, Gitcoin, MakerDAO, Curve, Nouns, Balancer, dYdX, SushiSwap')
                  .split(', ')
                  .sort((a, b) => (CALIBRATION_SCORES[b] ?? 0) - (CALIBRATION_SCORES[a] ?? 0))
                  .map((dao) => {
                    const score = CALIBRATION_SCORES[dao];
                    const twin = DAO_TWIN_FEATURES[dao];
                    return (
                      <details
                        key={dao}
                        open
                        className="group rounded-lg border border-[var(--border-default)] bg-[var(--surface-warm)] overflow-hidden"
                      >
                        <summary className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2 select-none">
                          <div className="flex items-center gap-2">
                            {DAO_URLS[dao] ? (
                              <a
                                href={DAO_URLS[dao]}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sm font-semibold text-[var(--text-heading)] underline decoration-[var(--border-default)] underline-offset-2 hover:text-[var(--accent-teal)] hover:decoration-[var(--accent-teal)]"
                              >
                                {dao}
                              </a>
                            ) : (
                              <span className="text-sm font-semibold text-[var(--text-heading)]">{dao}</span>
                            )}
                            {twin && (
                              <span className="rounded px-1.5 py-0.5 text-[0.6rem] font-semibold uppercase tracking-wide bg-[var(--surface-warm-deep)] text-[var(--text-muted)]">
                                {twin.governance}
                              </span>
                            )}
                          </div>
                          {score != null && (
                            <span className={`rounded px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                              score >= 0.6 ? 'bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]'
                                : score >= 0.4 ? 'bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]'
                                : 'bg-[var(--border-subtle)] text-[var(--text-muted)]'
                            }`}>
                              {(score * 100).toFixed(0)}%
                            </span>
                          )}
                        </summary>
                        {twin && (
                          <div className="border-t border-[var(--border-subtle)] px-3 py-2">
                            <ul className="space-y-0.5">
                              {twin.features.map((f, i) => (
                                <li key={i} className="flex items-start gap-1.5 text-xs leading-relaxed text-[var(--text-body-secondary)]">
                                  <span className="mt-[0.35em] h-1 w-1 shrink-0 rounded-full bg-[var(--accent-teal)]" aria-hidden="true" />
                                  {f}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </details>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Transition Zone: Bridge to Simulator ── */}
      <div className="mt-12 overflow-hidden rounded-3xl bg-gradient-to-b from-[var(--surface-page)] via-[#1a1f2e] to-[#030712] px-7 py-12 text-center sm:px-10 sm:py-16">
        <p className="text-sm font-semibold uppercase tracking-[0.26em] text-cyan-400">
          Ready to explore?
        </p>
        <h2 className="mt-3 font-serif-display text-3xl text-white sm:text-4xl">
          See Governance in Motion
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-gray-400 sm:text-lg">
          14 real DAOs. 25 agent types. Every governance rule you can think of.
          Watch agents vote, delegate, and shape treasuries in the interactive Sanctum.
        </p>
        <a
          href={`/${locale}/simulate`}
          className="mt-8 inline-flex items-center gap-2 rounded-xl bg-cyan-700 px-8 py-4 text-lg font-semibold text-white shadow-lg shadow-cyan-700/25 transition hover:bg-cyan-800 hover:shadow-cyan-800/30"
        >
          <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
          </svg>
          Launch Simulator
        </a>
      </div>

      {/* ── Interactive Simulator ── */}
      <section id="simulator" aria-labelledby="simulator-heading" className="mt-10 rounded-3xl border border-[var(--border-default)] bg-[var(--surface-panel)] p-7 sm:p-9">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
          {/* Icon */}
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-warm-deep)]">
            <svg className="h-8 w-8 text-[var(--accent-teal)]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
            </svg>
          </div>

          <div className="flex-1">
            <h2 id="simulator-heading" className="font-serif-display text-3xl text-[var(--text-heading)] sm:text-4xl">
              Interactive Simulator
            </h2>
            <p className="mt-3 max-w-3xl text-[1.12rem] leading-relaxed text-[var(--text-body)] sm:text-[1.22rem]">
              Run your own governance experiments in real time. Pick any of the 14 calibrated DAOs, swap governance rules, toggle forum activity and black swan events, and watch the simulation unfold in the interactive Sanctum.
            </p>

            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent-teal)]">Live Sanctum</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--text-body-secondary)]">
                  Agents move, vote, and form delegations in a live scene. Treasury, token price, and participation update every step.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--accent-gold)]">Counterfactual Testing</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--text-body-secondary)]">
                  Switch between majority, quadratic, conviction, futarchy, and five other governance rules mid-run to see how outcomes change.
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-4">
                <p className="text-sm font-semibold uppercase tracking-wide text-[var(--text-heading)]">Research Console</p>
                <p className="mt-1.5 text-base leading-relaxed text-[var(--text-body-secondary)]">
                  Build parameter sweeps, launch batch experiments, and browse statistical results with confidence intervals &mdash; all from the browser.
                </p>
              </div>
            </div>

            <div className="mt-6">
              <a
                href={`/${locale}/simulate`}
                data-analytics-event="hero_simulator_clicked"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-teal)] px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-[var(--accent-teal-hover)]"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.347a1.125 1.125 0 0 1 0 1.972l-11.54 6.347a1.125 1.125 0 0 1-1.667-.986V5.653Z" />
                </svg>
                Launch Simulator
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ── Chart Gallery ── */}
      <section id="charts" aria-labelledby="charts-heading" className="mt-12 space-y-6">
        <SectionHeading
          id="charts-heading"
          title="Results at a Glance"
          subtitle="Key findings from each research question — click any chart to jump to the full brief"
        />
        <div className="grid gap-5 sm:grid-cols-2">
          {sections.map((section) => {
            const chart = infographics[section.id];
            if (!chart) return null;
            const headline = section.curated.whatWeFound[0]?.headline;
            return (
              <a
                key={`gallery-${section.id}`}
                href={`#${section.id}`}
                className="chart-gallery-item group rounded-2xl border border-[var(--border-default)] bg-[var(--surface-panel)] p-5 shadow-sm transition hover:border-[var(--accent-teal)] hover:shadow-md"
              >
                <div className="pointer-events-none">{chart}</div>
                <p className="mt-3 text-center text-base font-semibold text-[var(--text-heading)] group-hover:text-[var(--accent-teal)]">
                  {sectionLabel(section.id)}: {section.title}
                </p>
                {headline && (
                  <p className="mt-1 text-center text-sm text-[var(--text-muted)]">
                    {headline}
                  </p>
                )}
                {section.curated.whatWeFound[0]?.detail && (
                  <p className="mt-2 border-t border-[var(--border-subtle)] pt-2 text-center text-xs leading-relaxed text-[var(--text-body-secondary)]">
                    <span className="font-semibold text-[var(--accent-teal)]">So what?</span>{' '}
                    {section.curated.whatWeFound[0].detail}
                  </p>
                )}
              </a>
            );
          })}
        </div>
      </section>

      {/* ── Research ── */}
      <section id="research" aria-labelledby="research-heading" className="mt-12 space-y-6">
        <SectionHeading
          id="research-heading"
          title={m.home?.researchHeading ?? 'Research'}
          subtitle={m.home?.researchSubtitle ?? 'Decision briefs across all research questions'}
        />
        <ResearchSection
          tocItems={tocItems}
          briefs={sections.map((s) => ({
            id: s.id,
            title: s.title,
            question: s.question,
            summary: s.curated.summary ?? s.whyItMatters,
          }))}
        >
          {sections.map((section, index) => (
            <CollapsibleBrief
              key={section.id}
              id={section.id}
              label={sectionLabel(section.id)}
              title={section.title}
              question={section.question}
            >
              <BriefDetail
                id={section.id}
                label={sectionLabel(section.id)}
                title={section.title}
                question={section.question}
                whyItMatters={section.whyItMatters}
                curated={section.curated}
                index={index}
                infographic={infographics[section.id]}
                locale={locale}
              />
            </CollapsibleBrief>
          ))}
        </ResearchSection>
      </section>

      {/* ── Papers ── */}
      <section id="papers" aria-labelledby="papers-heading" className="mt-12 space-y-6">
        <SectionHeading
          id="papers-heading"
          title={m.home?.papersHeading ?? 'Papers'}
          subtitle={m.home?.papersSubtitle ?? 'Download full research papers and archives'}
        />

        <div className="grid gap-4 md:grid-cols-2">
          {paperCards.map((paper) => (
            <PaperCard
              key={paper.id}
              label={paper.label}
              description={paper.description}
              currentPdf={paper.currentPdf}
              currentTex={paper.currentTex}
              locale={locale}
            />
          ))}
        </div>

      </section>

      {/* ── Consulting ── */}
      <section id="consulting" aria-labelledby="consulting-heading" className="mt-10 rounded-3xl border border-[var(--border-default)] bg-[var(--surface-panel)] p-7 sm:p-9">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:gap-8">
          {/* Briefcase icon */}
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-warm-deep)]">
            <svg className="h-8 w-8 text-[var(--accent-gold)]" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 14.15v4.25c0 1.094-.787 2.036-1.872 2.18-2.087.277-4.216.42-6.378.42s-4.291-.143-6.378-.42c-1.085-.144-1.872-1.086-1.872-2.18v-4.25m16.5 0a2.18 2.18 0 0 0 .75-1.661V8.706c0-1.081-.768-2.015-1.837-2.175a48.114 48.114 0 0 0-3.413-.387m4.5 8.006c-.194.165-.42.295-.673.38A23.978 23.978 0 0 1 12 15.75c-2.648 0-5.195-.429-7.577-1.22a2.016 2.016 0 0 1-.673-.38m0 0A2.18 2.18 0 0 1 3 12.489V8.706c0-1.081.768-2.015 1.837-2.175a48.111 48.111 0 0 1 3.413-.387m7.5 0V5.25A2.25 2.25 0 0 0 13.5 3h-3a2.25 2.25 0 0 0-2.25 2.25v.894m7.5 0a48.667 48.667 0 0 0-7.5 0" />
            </svg>
          </div>

          <div className="flex-1">
            <h2 id="consulting-heading" className="font-serif-display text-3xl text-[var(--text-heading)] sm:text-4xl">
              {m.home?.consultingHeading ?? 'Work With Me'}
            </h2>
            <p className="mt-3 max-w-3xl text-[1.12rem] leading-relaxed text-[var(--text-body)] sm:text-[1.22rem]">
              {m.home?.consultingDesc ?? 'Looking for expert guidance on DAO governance design, agent-based simulation, or decentralized decision-making? I consult on governance mechanism design, calibration strategies, and simulation-driven policy analysis for DAOs and protocol teams.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <a
                href="mailto:hello@daosimulator.com"
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-teal)] px-6 py-3 text-base font-semibold text-white shadow-sm transition hover:bg-[var(--accent-teal-hover)]"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
                </svg>
                {m.home?.consultingCta ?? 'Get in Touch'}
              </a>
              <a
                href="https://jamesbpollack.com"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] px-5 py-3 text-base font-semibold text-[var(--text-heading)] shadow-sm transition hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)]"
              >
                jamesbpollack.com
              </a>
              <a
                href="https://github.com/imgntn/dao_simulator"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-default)] bg-[var(--surface-warm)] px-5 py-3 text-base font-semibold text-[var(--text-heading)] shadow-sm transition hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)]"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
                </svg>
                GitHub
              </a>
            </div>

            <BookingWidget />
          </div>
        </div>
      </section>

      {/* ── Advanced ── */}
      <section id="advanced" aria-labelledby="advanced-heading" className="mt-12">
        <details className="rounded-3xl border border-[var(--border-default)] bg-[var(--surface-highlight)] p-6 sm:p-7">
          <summary className="cursor-pointer select-none font-serif-display text-2xl text-[var(--text-heading)] sm:text-3xl">
            {m.home?.advancedHeading ?? 'Advanced Section'}
          </summary>
          <p className="mt-3 text-base text-[var(--text-muted)]">
            {m.home?.advancedDesc ?? 'Raw metrics, source files, and full technical artifacts.'}
          </p>

          <div className="mt-5 rounded-2xl border border-[var(--border-warm)] bg-[var(--surface-warm)] p-4">
            <h3 className="text-lg font-semibold text-[var(--text-heading)]">
              {m.home?.briefSourceFiles ?? 'Brief Source Files + Raw Metrics'}
            </h3>
            <p className="mt-1 text-base text-[var(--text-muted)]">
              Each item includes the original brief markdown and full metric notes.
            </p>
            <div className="mt-4 grid gap-3">
              {sections.map((section) => (
                <article
                  key={`${section.id}-advanced`}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-warm-deep)] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-base font-semibold text-[var(--text-heading)]">
                      {sectionLabel(section.id)} {section.title}
                    </p>
                  </div>
                  {section.takeaways.length > 0 && (
                    <details className="mt-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-3">
                      <summary className="cursor-pointer text-base font-semibold text-[var(--text-heading)]">
                        {m.home?.rawMetricTakeaways ?? 'Raw Metric Takeaways'}
                      </summary>
                      <ul className="mt-2 space-y-1.5 text-[0.95rem] text-[var(--text-body-secondary)]">
                        {section.takeaways.map((takeaway, i) => (
                          <li key={`${section.id}-raw-${i}`}>{takeaway}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {section.notes.length > 0 && (
                    <details className="mt-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-warm)] p-3">
                      <summary className="cursor-pointer text-base font-semibold text-[var(--text-heading)]">
                        {m.home?.methodNotes ?? 'Method Notes'}
                      </summary>
                      <ul className="mt-2 space-y-1.5 text-[0.95rem] text-[var(--text-body-secondary)]">
                        {section.notes.map((note, i) => (
                          <li key={`${section.id}-note-${i}`}>{note}</li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              ))}
            </div>
          </div>
        </details>
      </section>
    </PageShell>
  );
}
