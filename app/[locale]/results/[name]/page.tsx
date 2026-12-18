import fs from 'fs';
import path from 'path';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageShell } from '@/components/layout/PageShell';
import { getMessages, isValidLocale, defaultLocale } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';
import { projectPath } from '@/lib/utils/server-paths';

const MAX_FILE_BYTES = 200_000;

function listResultFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .filter((name) => {
      const ext = path.extname(name).toLowerCase();
      return ['.md', '.json', '.csv', '.txt', '.log'].includes(ext);
    })
    .sort();
}

async function readFilePreview(filePath: string): Promise<{ content: string; truncated: boolean }> {
  const stats = fs.statSync(filePath);
  if (stats.size > MAX_FILE_BYTES) {
    const stream = fs.createReadStream(filePath, { encoding: 'utf8', start: 0, end: MAX_FILE_BYTES });
    let content = '';
    for await (const chunk of stream) {
      content += chunk;
    }
    return { content, truncated: true };
  }

  return { content: fs.readFileSync(filePath, 'utf8'), truncated: false };
}

function getParam(value: string | string[] | undefined): string {
  if (!value) return '';
  return Array.isArray(value) ? value[0] ?? '' : value;
}

export default async function ResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; name: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale: rawLocale, name } = await params;
  const locale: Locale = isValidLocale(rawLocale) ? rawLocale : defaultLocale;
  const m = getMessages(locale);
  const resolvedSearchParams = searchParams ? await searchParams : undefined;

  const resultDir = projectPath('results', name);
  if (!fs.existsSync(resultDir)) {
    notFound();
  }

  const files = listResultFiles(resultDir);
  const requestedFile = getParam(resolvedSearchParams?.file);
  const safeFile = requestedFile ? path.basename(requestedFile) : '';
  const fileExists = safeFile && files.includes(safeFile);
  const selectedFile = fileExists ? safeFile : '';

  let preview: { content: string; truncated: boolean } | null = null;
  if (selectedFile) {
    const filePath = path.join(resultDir, selectedFile);
    preview = await readFilePreview(filePath);
  }

  let statusSummary: Record<string, string> = {};
  const statusPath = path.join(resultDir, 'status.json');
  if (fs.existsSync(statusPath)) {
    try {
      const status = JSON.parse(fs.readFileSync(statusPath, 'utf8')) as {
        state?: string;
        lastUpdate?: string;
        startTime?: string;
        progress?: {
          completedRuns?: number;
          totalRuns?: number;
          percentComplete?: number;
        };
      };
      statusSummary = {
        state: status.state ?? 'unknown',
        lastUpdate: status.lastUpdate ?? 'unknown',
        startTime: status.startTime ?? 'unknown',
        progress: typeof status.progress?.percentComplete === 'number'
          ? `${status.progress.percentComplete.toFixed(1)}% (${status.progress.completedRuns ?? 0}/${status.progress.totalRuns ?? 0})`
          : 'unknown',
      };
    } catch {
      statusSummary = { state: 'invalid status.json' };
    }
  }

  let summaryMetrics: Array<[string, string]> = [];
  const summaryPath = path.join(resultDir, 'summary.json');
  if (fs.existsSync(summaryPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(summaryPath, 'utf8')) as Record<string, unknown>;
      summaryMetrics = Object.entries(parsed)
        .filter(([, v]) => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
        .slice(0, 12)
        .map(([k, v]) => [k, typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(4)) : String(v)]);
    } catch {
      summaryMetrics = [];
    }
  }

  return (
    <PageShell variant="console" locale={locale}>
      <header className="space-y-2">
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href={`/${locale}`} className="text-[var(--accent-gold)] hover:text-[var(--accent-teal)]">
            {m.results?.backToHome ?? 'Back to home'}
          </Link>
          <Link href={`/${locale}/simulate?tab=research`} className="text-[var(--accent-teal)] hover:text-[var(--accent-teal-hover)]">
            Evidence Workbench
          </Link>
          <Link href={`/${locale}/console`} className="text-[var(--accent-teal)] hover:text-[var(--accent-teal-hover)]">
            {m.results?.backToConsole ?? 'Back to console'}
          </Link>
        </div>
        <h1 className="text-3xl font-semibold text-[var(--text-heading)]">
          {m.results?.heading ?? 'Results'}: {name}
        </h1>
      </header>

      {summaryMetrics.length > 0 && (
        <section className="mt-6 rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel)] p-4">
          <h2 className="text-lg font-semibold text-[var(--text-heading)] mb-3">Summary Metrics</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {summaryMetrics.map(([key, val]) => (
              <div key={key} className="rounded border border-[var(--border-default)] bg-[var(--surface-warm)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-faint)] truncate">{key}</div>
                <div className="mt-0.5 font-mono text-sm text-[var(--text-heading)] truncate">{val}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8 rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel)] p-4">
        <h2 className="text-lg font-semibold text-[var(--text-heading)]">
          {m.results?.status ?? 'Status'}
        </h2>
        {Object.keys(statusSummary).length === 0 ? (
          <p className="text-sm text-[var(--text-faint)]">
            {m.results?.noStatus ?? 'No status.json found.'}
          </p>
        ) : (
          <dl className="mt-3 grid gap-2 text-sm text-[var(--text-body-secondary)]">
            {Object.entries(statusSummary).map(([key, value]) => (
              <div key={key} className="flex flex-col sm:flex-row sm:gap-2">
                <dt className="w-32 text-[var(--text-faint)] uppercase text-xs tracking-wide">{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section className="mt-6 rounded-lg border border-[var(--border-default)] bg-[var(--surface-panel)] p-4 space-y-4">
        <h2 className="text-lg font-semibold text-[var(--text-heading)]">
          {m.results?.files ?? 'Files'}
        </h2>
        {files.length === 0 ? (
          <p className="text-sm text-[var(--text-faint)]">
            {m.results?.noFiles ?? 'No files found.'}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {files.map((file) => (
              <Link
                key={file}
                href={`/${locale}/results/${name}?file=${encodeURIComponent(file)}`}
                className={`px-3 py-1.5 rounded-md text-xs border ${
                  selectedFile === file
                    ? 'border-[var(--accent-teal)] text-[var(--accent-teal)] bg-[var(--surface-highlight)]'
                    : 'border-[var(--border-strong)] text-[var(--text-body-secondary)] hover:border-[var(--accent-teal)]'
                }`}
              >
                {file}
              </Link>
            ))}
          </div>
        )}

        {selectedFile && preview && (
          <div className="rounded-md border border-[var(--border-default)] bg-[var(--surface-warm-deep)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-faint)] mb-3">
              <span>{selectedFile}</span>
              {preview.truncated && (
                <span>
                  {m.results?.previewTruncated ?? 'Preview truncated at'} {MAX_FILE_BYTES} bytes
                </span>
              )}
            </div>
            <pre className="whitespace-pre-wrap text-sm text-[var(--text-body-secondary)]">
              {preview.content}
            </pre>
          </div>
        )}
      </section>
    </PageShell>
  );
}
