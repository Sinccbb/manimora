import { app } from 'electron';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  ManimFriendlyError,
  ManimQuality,
  ManimRenderRequest,
  ManimRenderResult,
} from '../src/types/ipc';
import type { ContentBounds } from '../src/types/project';

const activeJobs = new Map<string, { proc: ChildProcess; canceled: boolean }>();

function getCacheDir(): string {
  return path.join(app.getPath('userData'), 'manimora-cache');
}

function getPartialMediaDir(clipId: string, quality: ManimQuality): string {
  const safeId = clipId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(
    app.getPath('userData'),
    'manimora-partial-cache',
    `${safeId}_${quality}`
  );
}

function detectSceneName(code: string): string | null {
  const match = code.match(/class\s+([A-Za-z_][A-Za-z0-9_]*)\s*\([^)]*Scene[^)]*\)\s*:/);
  return match ? match[1] : null;
}

export function prepareManimScript(
  rawCode: string,
  width: number,
  height: number,
  fps: number,
  quality: ManimQuality
): { script: string; sceneName: string; headerLines: number } {
  const effectiveW = quality === 'draft' ? Math.round(width / 2) : width;
  const effectiveH = quality === 'draft' ? Math.round(height / 2) : height;
  const effectiveFps = quality === 'draft' ? Math.min(24, fps) : fps;

  const sceneName = detectSceneName(rawCode);
  let body = rawCode;
  let wrapperHeaderCount = 0;

  if (!sceneName) {
    const indented = rawCode
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `        ${line}` : ''))
      .join('\n');
    body = `from manim import *\n\nclass ManiMoraScene(Scene):\n    def construct(self):\n${indented || '        pass'}\n`;
    wrapperHeaderCount = 4;
  }

  const configHeader = [
    'from manim import config as _mm_cfg',
    `_mm_cfg.pixel_width = ${effectiveW}`,
    `_mm_cfg.pixel_height = ${effectiveH}`,
    `_mm_cfg.frame_rate = ${effectiveFps}`,
    'SKALA_UNIVERSAL = 1.2',
    '',
  ].join('\n');

  return {
    script: `${configHeader}${body}`,
    sceneName: sceneName || 'ManiMoraScene',
    headerLines: 5 + wrapperHeaderCount,
  };
}

export function translateManimError(
  rawLog: string,
  headerLinesOffset: number
): ManimFriendlyError {
  const lines = rawLog.split(/\r?\n/);

  // Look for line number in scene.py
  let rawLineNum: number | undefined;
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(/scene\.py",?\s+line\s+(\d+)/i) || lines[i].match(/line\s+(\d+)/i);
    if (m) {
      rawLineNum = Number(m[1]);
      break;
    }
  }
  const lineNumber =
    rawLineNum !== undefined
      ? Math.max(1, rawLineNum - headerLinesOffset)
      : undefined;

  const linePrefix = lineNumber ? `Line ${lineNumber}: ` : '';

  if (/SyntaxError/i.test(rawLog)) {
    if (/was never closed|unterminated|EOF/i.test(rawLog)) {
      return {
        lineNumber,
        friendlyMessage: `${linePrefix}Syntax error — missing closing parenthesis, bracket, or quote.`,
        rawLog,
      };
    }
    return {
      lineNumber,
      friendlyMessage: `${linePrefix}Python syntax error. Check colons (:), commas, or quotes.`,
      rawLog,
    };
  }

  if (/IndentationError/i.test(rawLog)) {
    return {
      lineNumber,
      friendlyMessage: `${linePrefix}Indentation error — check spaces at the start of the line.`,
      rawLog,
    };
  }

  if (/NameError:\s*name\s+'([^']+)'/i.test(rawLog)) {
    const name = rawLog.match(/NameError:\s*name\s+'([^']+)'/i)?.[1] ?? 'unknown';
    return {
      lineNumber,
      friendlyMessage: `${linePrefix}Unknown name "${name}". Did you misspell a Manim class or variable?`,
      rawLog,
    };
  }

  if (/latex error|pdflatex|ValueError: latex/i.test(rawLog)) {
    return {
      lineNumber,
      friendlyMessage: `${linePrefix}LaTeX formula error — check your MathTex braces { } or backslash commands.`,
      rawLog,
    };
  }

  if (/ENOENT|not recognized as an internal or external command/i.test(rawLog)) {
    return {
      friendlyMessage:
        'Manim CLI was not found on your system PATH. Please verify `manim` is installed.',
      rawLog,
    };
  }

  const lastNonEmpty = [...lines].reverse().find((l) => l.trim().length > 0);
  return {
    lineNumber,
    friendlyMessage: `${linePrefix}${lastNonEmpty || 'Manim failed to render this script.'}`,
    rawLog,
  };
}

async function probeVideoMeta(
  filePath: string
): Promise<{ duration?: number; width?: number; height?: number }> {
  return new Promise((resolve) => {
    execFile(
      'ffprobe',
      [
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        filePath,
      ],
      { timeout: 8000, windowsHide: true },
      (err, stdout) => {
        if (err) return resolve({});
        try {
          const parsed = JSON.parse(stdout) as {
            format?: { duration?: string };
            streams?: Array<{
              codec_type?: string;
              width?: number;
              height?: number;
            }>;
          };
          const d = Number(parsed.format?.duration);
          const vs = parsed.streams?.find((s) => s.codec_type === 'video');
          resolve({
            duration:
              Number.isFinite(d) && d > 0
                ? Math.round(d * 100) / 100
                : undefined,
            width: vs?.width,
            height: vs?.height,
          });
        } catch {
          resolve({});
        }
      }
    );
  });
}

async function computeContentBounds(
  filePath: string,
  videoWidth?: number,
  videoHeight?: number
): Promise<ContentBounds | undefined> {
  if (!videoWidth || !videoHeight) return undefined;
  return new Promise((resolve) => {
    execFile(
      'ffmpeg',
      [
        '-c:v',
        'libvpx-vp9',
        '-i',
        filePath,
        '-vf',
        'fps=4,alphaextract,bbox=min_val=10',
        '-f',
        'null',
        '-',
      ],
      { timeout: 12000, windowsHide: true, maxBuffer: 8 * 1024 * 1024 },
      (_err, stdout, stderr) => {
        const log = `${stdout}\n${stderr}`;
        let minX = Number.POSITIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let maxX = -1;
        let maxY = -1;

        for (const m of log.matchAll(
          /x1:(\d+)\s+x2:(\d+)\s+y1:(\d+)\s+y2:(\d+)/g
        )) {
          const x1 = Number(m[1]);
          const x2 = Number(m[2]);
          const y1 = Number(m[3]);
          const y2 = Number(m[4]);
          if (x2 >= x1 && y2 >= y1) {
            minX = Math.min(minX, x1);
            maxX = Math.max(maxX, x2);
            minY = Math.min(minY, y1);
            maxY = Math.max(maxY, y2);
          }
        }

        if (maxX < 0 || maxY < 0) {
          return resolve(undefined);
        }

        const pad = 16;
        const x1 = Math.max(0, minX - pad);
        const y1 = Math.max(0, minY - pad);
        const x2 = Math.min(videoWidth, maxX + pad);
        const y2 = Math.min(videoHeight, maxY + pad);

        resolve({
          x: Math.round((x1 / videoWidth) * 1000) / 1000,
          y: Math.round((y1 / videoHeight) * 1000) / 1000,
          width: Math.max(0.05, Math.round(((x2 - x1) / videoWidth) * 1000) / 1000),
          height: Math.max(0.05, Math.round(((y2 - y1) / videoHeight) * 1000) / 1000),
        });
      }
    );
  });
}

async function findRenderedVideo(
  dir: string,
  preferredName?: string
): Promise<string | null> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let fallback: string | null = null;
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'partial_movie_files') continue;
      const found = await findRenderedVideo(full, preferredName);
      if (found) {
        if (!preferredName || path.basename(found) === preferredName) return found;
        fallback = fallback ?? found;
      }
    } else if (entry.isFile() && /\.(webm|mov|mp4)$/i.test(entry.name)) {
      if (preferredName && entry.name === preferredName) return full;
      fallback = fallback ?? full;
    }
  }
  return fallback;
}

export async function renderManimClip(
  req: ManimRenderRequest,
  onProgress: (percent: number, message: string) => void
): Promise<ManimRenderResult> {
  // Cancel any existing render for the same clip
  await cancelManimRender(req.clipId);

  const { script, sceneName, headerLines } = prepareManimScript(
    req.code,
    req.width,
    req.height,
    req.fps,
    req.quality
  );

  const hash = crypto
    .createHash('sha256')
    .update(`${script}|${req.quality}|${req.width}x${req.height}@${req.fps}`)
    .digest('hex')
    .slice(0, 24);

  const cacheDir = path.join(getCacheDir(), hash);
  const cachedFile = path.join(cacheDir, 'scene.webm');
  const boundsFile = path.join(cacheDir, 'bounds.json');

  try {
    await fs.access(cachedFile);
    const meta = await probeVideoMeta(cachedFile);
    let contentBounds: ContentBounds | undefined;
    try {
      const rawBounds = await fs.readFile(boundsFile, 'utf-8');
      contentBounds = JSON.parse(rawBounds) as ContentBounds;
    } catch {
      contentBounds = await computeContentBounds(
        cachedFile,
        meta.width,
        meta.height
      );
      if (contentBounds) {
        await fs
          .writeFile(boundsFile, JSON.stringify(contentBounds), 'utf-8')
          .catch(() => {});
      }
    }
    onProgress(100, 'Loaded from cache');
    return {
      success: true,
      cacheKey: hash,
      outputPath: cachedFile,
      duration: meta.duration,
      contentBounds,
      cacheHit: true,
    };
  } catch {
    // Not cached yet
  }

  const workDir = path.join(os.tmpdir(), `manimora_work_${crypto.randomUUID()}`);
  const mediaDir = getPartialMediaDir(req.clipId, req.quality);
  const scriptPath = path.join(workDir, 'scene.py');
  const outputFileName = `out_${hash}.webm`;

  await fs.mkdir(workDir, { recursive: true });
  await fs.mkdir(mediaDir, { recursive: true });
  await fs.writeFile(scriptPath, script, 'utf-8');

  const qualityFlag = req.quality === 'draft' ? '-ql' : '-qh';
  const args = [
    'render',
    scriptPath,
    sceneName,
    '-t',
    '--format=webm',
    qualityFlag,
    '-o',
    outputFileName,
    '--media_dir',
    mediaDir,
  ];

  onProgress(5, 'Starting Manim...');

  const totalAnims = Math.max(
    1,
    (script.match(/\bself\.(play|wait)\s*\(/g) || []).length
  );

  return new Promise<ManimRenderResult>((resolve) => {
    let rawLog = '';
    let currentAnim = 0;
    let maxReportedPct = 5;
    const proc = spawn('manim', args, {
      cwd: workDir,
      windowsHide: true,
    });

    const job = { proc, canceled: false };
    activeJobs.set(req.clipId, job);

    const handleChunk = (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      rawLog += text;

      const animMatches = [...text.matchAll(/Animation\s+(\d+)/gi)];
      if (animMatches.length > 0) {
        const latestAnim = Number(animMatches[animMatches.length - 1][1]);
        if (Number.isFinite(latestAnim)) {
          currentAnim = Math.max(currentAnim, latestAnim);
        }
      }

      const pctMatches = [...text.matchAll(/(\d{1,3})%/g)];
      if (pctMatches.length > 0) {
        const rawPct = Math.min(100, Math.max(0, Number(pctMatches[pctMatches.length - 1][1])));
        const denom = Math.max(totalAnims, currentAnim + 1);
        const linearPct = 10 + ((currentAnim + rawPct / 100) / denom) * 84;
        const nextPct = Math.min(95, Math.max(maxReportedPct, Math.round(linearPct)));
        if (nextPct > maxReportedPct) {
          maxReportedPct = nextPct;
          onProgress(nextPct, 'Rendering animation...');
        }
      } else if (animMatches.length > 0) {
        const denom = Math.max(totalAnims, currentAnim + 1);
        const approxPct = Math.min(
          94,
          Math.max(maxReportedPct, Math.round(10 + (currentAnim / denom) * 84))
        );
        if (approxPct > maxReportedPct) {
          maxReportedPct = approxPct;
          onProgress(approxPct, 'Rendering animation...');
        }
      }
    };

    proc.stdout.on('data', handleChunk);
    proc.stderr.on('data', handleChunk);

    proc.on('error', async (err) => {
      activeJobs.delete(req.clipId);
      await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
      resolve({
        success: false,
        cacheKey: hash,
        error: translateManimError(`${rawLog}\n${err.message}`, headerLines),
      });
    });

    proc.on('close', async (code) => {
      activeJobs.delete(req.clipId);
      if (job.canceled) {
        await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
        resolve({ success: false, canceled: true, cacheKey: hash });
        return;
      }

      if (code !== 0) {
        await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
        resolve({
          success: false,
          cacheKey: hash,
          error: translateManimError(rawLog, headerLines),
        });
        return;
      }

      try {
        const rendered = await findRenderedVideo(mediaDir, outputFileName);
        if (!rendered) {
          throw new Error('Manim completed but no output video file was found.');
        }
        await fs.mkdir(cacheDir, { recursive: true });
        await fs.copyFile(rendered, cachedFile);
        const meta = await probeVideoMeta(cachedFile);
        const contentBounds = await computeContentBounds(
          cachedFile,
          meta.width,
          meta.height
        );
        if (contentBounds) {
          await fs
            .writeFile(boundsFile, JSON.stringify(contentBounds), 'utf-8')
            .catch(() => {});
        }
        onProgress(100, 'Render complete');
        resolve({
          success: true,
          cacheKey: hash,
          outputPath: cachedFile,
          duration: meta.duration,
          contentBounds,
          cacheHit: false,
        });
      } catch (err) {
        resolve({
          success: false,
          cacheKey: hash,
          error: translateManimError(
            `${rawLog}\n${err instanceof Error ? err.message : String(err)}`,
            headerLines
          ),
        });
      } finally {
        await fs.rm(workDir, { recursive: true, force: true }).catch(() => {});
      }
    });
  });
}

export async function cancelManimRender(clipId: string): Promise<void> {
  const job = activeJobs.get(clipId);
  if (job) {
    job.canceled = true;
    job.proc.kill('SIGTERM');
    activeJobs.delete(clipId);
  }
}
