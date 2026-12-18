import { NextRequest, NextResponse } from 'next/server';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import yaml from 'yaml';
import { isPathInside, projectRoot, projectPath } from '@/lib/utils/server-paths';
import { requireAuth } from '@/lib/auth';
import { isRecord, noStoreHeadersFrom, readStringField } from '@/lib/utils/http-safety';

export const runtime = 'nodejs';

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function normalizePath(baseDir: string, relativePath: string): string {
  const resolved = path.resolve(projectRoot(), relativePath);
  const base = path.resolve(baseDir);
  if (!isPathInside(base, resolved)) {
    throw new Error(`Path is outside allowed directory: ${relativePath}`);
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`Path not found: ${relativePath}`);
  }
  return resolved;
}

const MAX_CONCURRENT_CUSTOM_JOBS = 2;
const activeCustomPids = new Set<number>();

function pruneActiveCustomPids(): void {
  for (const pid of activeCustomPids) {
    try {
      process.kill(pid, 0);
    } catch {
      activeCustomPids.delete(pid);
    }
  }
}

function getTsxCliScript(): string | null {
  const cli = path.join(projectRoot(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
  return fs.existsSync(cli) ? cli : null;
}

function spawnTsx(scriptPath: string, args: string[], logFile: string): number | null {
  ensureDir(path.dirname(logFile));
  fs.appendFileSync(logFile, `\n[${new Date().toISOString()}] starting ${scriptPath} ${args.join(' ')}\n`);

  const logFd = fs.openSync(logFile, 'a');
  const tsxCli = getTsxCliScript();
  try {
    if (!tsxCli) {
      throw new Error('Local tsx CLI not found in node_modules/tsx/dist/cli.mjs');
    }
    const child = spawn(process.execPath, [tsxCli, scriptPath, ...args], {
      cwd: projectRoot(),
      detached: true,
      stdio: ['ignore', logFd, logFd],
    });
    child.unref();
    return child.pid ?? null;
  } finally {
    fs.closeSync(logFd);
  }
}

function buildRedirect(request: NextRequest, params: Record<string, string>): NextResponse {
  const url = new URL('/console', request.url);
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      url.searchParams.set(key, value);
    }
  }
  return NextResponse.redirect(url, { status: 303 });
}

function jsonResponse(body: unknown, init: ResponseInit = {}): NextResponse {
  return NextResponse.json(body, {
    ...init,
    headers: noStoreHeadersFrom(init.headers),
  });
}

export async function POST(request: NextRequest) {
  const authError = await requireAuth(request);
  if (authError) return authError;

  const contentType = request.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  let action = '';
  let configPath = '';
  let resultsDir = '';
  let inlineConfig: Record<string, unknown> | null = null;

  if (isJson) {
    const parsed: unknown = await request.json().catch(() => ({}));
    const body = isRecord(parsed) ? parsed : {};
    action = readStringField(body.action, 50);
    configPath = readStringField(body.configPath, 500);
    resultsDir = readStringField(body.resultsDir, 500);
    if (isRecord(body.inlineConfig)) {
      inlineConfig = body.inlineConfig;
    }
  } else {
    const formData = await request.formData();
    action = String(formData.get('action') || '');
    configPath = String(formData.get('configPath') || '');
    resultsDir = String(formData.get('resultsDir') || '');
  }

  try {
    const normalizedProfile = 'full';

    function respond(params: Record<string, string>) {
      if (isJson) {
        return jsonResponse({
          success: true,
          action: params.action,
          target: params.target,
          pid: params.pid ? Number(params.pid) : null,
          logFile: params.log || null,
        });
      }
      return buildRedirect(request, params);
    }

    switch (action) {
      case 'run': {
        const resolvedConfig = normalizePath(projectPath('experiments'), configPath);
        const logFile = path.join(projectPath('logs', 'research-ui'), `run-${Date.now()}.log`);
        const pid = spawnTsx('scripts/experiment-manager.ts', ['run', resolvedConfig], logFile);
        return respond({
          action,
          target: configPath,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      case 'run-custom': {
        pruneActiveCustomPids();
        if (activeCustomPids.size >= MAX_CONCURRENT_CUSTOM_JOBS) {
          return jsonResponse({ error: `Maximum ${MAX_CONCURRENT_CUSTOM_JOBS} concurrent custom jobs reached` }, { status: 429 });
        }
        if (!inlineConfig) {
          return jsonResponse({ error: 'inlineConfig required for run-custom' }, { status: 400 });
        }
        const serializedYaml = yaml.stringify(inlineConfig);
        if (serializedYaml.length > 64 * 1024) {
          return jsonResponse({ error: 'inlineConfig exceeds 64KB limit' }, { status: 413 });
        }
        if (typeof inlineConfig.name !== 'string' || inlineConfig.name.trim().length === 0) {
          return jsonResponse({ error: 'inlineConfig.name must be a non-empty string' }, { status: 400 });
        }
        ensureDir(projectPath('experiments', 'custom'));
        const filename = `custom-${Date.now()}.yaml`;
        const customPath = path.join(projectPath('experiments', 'custom'), filename);
        fs.writeFileSync(customPath, serializedYaml, 'utf8');
        const logFile = path.join(projectPath('logs', 'research-ui'), `run-custom-${Date.now()}.log`);
        const pid = spawnTsx('scripts/experiment-manager.ts', ['run', customPath], logFile);
        if (pid) activeCustomPids.add(pid);
        return respond({
          action,
          target: `experiments/custom/${filename}`,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      case 'resume': {
        const resolvedConfig = normalizePath(projectPath('experiments'), configPath);
        const logFile = path.join(projectPath('logs', 'research-ui'), `resume-${Date.now()}.log`);
        const pid = spawnTsx('scripts/experiment-manager.ts', ['resume', resolvedConfig], logFile);
        return respond({
          action,
          target: configPath,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      case 'report': {
        const resolvedResults = normalizePath(projectPath('results'), resultsDir);
        const logFile = path.join(projectPath('logs', 'research-ui'), `report-${Date.now()}.log`);
        const pid = spawnTsx('scripts/generate-research-quality-report.ts', [resolvedResults], logFile);
        return respond({
          action,
          target: resultsDir,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      case 'paper-update': {
        const logFile = path.join(projectPath('logs', 'research-ui'), `paper-update-${Date.now()}.log`);
        const updateArgs = ['--paper-dir', 'paper', '--profile', 'full'];
        const pid = spawnTsx('scripts/paper-update.ts', updateArgs, logFile);
        return respond({
          action,
          target: `profile:${normalizedProfile}`,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      case 'paper-compile': {
        const logFile = path.join(projectPath('logs', 'research-ui'), `paper-compile-${Date.now()}.log`);
        const pid = spawnTsx('scripts/paper-compile.ts', ['--profile', normalizedProfile], logFile);
        return respond({
          action,
          target: `profile:${normalizedProfile}`,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      case 'paper-archive': {
        const logFile = path.join(projectPath('logs', 'research-ui'), `paper-archive-${Date.now()}.log`);
        const pid = spawnTsx('scripts/paper-archive.ts', ['--profile', normalizedProfile], logFile);
        return respond({
          action,
          target: `profile:${normalizedProfile}`,
          pid: pid ? String(pid) : '',
          log: path.relative(projectRoot(), logFile).replace(/\\/g, '/'),
        });
      }
      default:
        return jsonResponse({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return jsonResponse({ error: message }, { status: 400 });
  }
}
