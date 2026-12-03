import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import type { EnvironmentCapabilities } from '../src/types/ipc';
import type { MediaAsset, MediaKind } from '../src/types/project';

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v']);
const AUDIO_EXTS = new Set(['.mp3', '.wav', '.aac', '.m4a', '.ogg', '.flac']);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif']);

function execFileAsync(
  command: string,
  args: string[],
  timeoutMs = 15000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr || error.message));
          return;
        }
        resolve({ stdout, stderr });
      }
    );
  });
}

export function inferMediaKind(filePath: string): MediaKind {
  const ext = path.extname(filePath).toLowerCase();
  if (VIDEO_EXTS.has(ext)) return 'video';
  if (AUDIO_EXTS.has(ext)) return 'audio';
  if (IMAGE_EXTS.has(ext)) return 'image';
  return 'video';
}

function parseFps(rate?: string): number | undefined {
  if (!rate || !rate.includes('/')) return undefined;
  const [numStr, denStr] = rate.split('/');
  const num = Number(numStr);
  const den = Number(denStr);
  if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return undefined;
  return Math.round((num / den) * 100) / 100;
}

async function generateThumbnail(
  filePath: string,
  kind: MediaKind
): Promise<string | undefined> {
  if (kind === 'audio') return undefined;

  if (kind === 'image') {
    try {
      const ext = path.extname(filePath).toLowerCase().replace('.', '') || 'png';
      const buf = await fs.readFile(filePath);
      if (buf.byteLength <= 512 * 1024) {
        return `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${buf.toString('base64')}`;
      }
    } catch {
      // Fallback to ffmpeg resize below
    }
  }

  const tmpThumb = path.join(
    os.tmpdir(),
    `manimora_thumb_${crypto.randomUUID()}.jpg`
  );
  try {
    const args =
      kind === 'video'
        ? ['-ss', '0.5', '-i', filePath, '-vframes', '1', '-vf', 'scale=240:-1', '-q:v', '6', '-y', tmpThumb]
        : ['-i', filePath, '-vframes', '1', '-vf', 'scale=240:-1', '-q:v', '6', '-y', tmpThumb];
    await execFileAsync('ffmpeg', args, 10000);
    const data = await fs.readFile(tmpThumb);
    return `data:image/jpeg;base64,${data.toString('base64')}`;
  } catch {
    return undefined;
  } finally {
    await fs.unlink(tmpThumb).catch(() => {});
  }
}

export async function probeMediaFile(filePath: string): Promise<MediaAsset> {
  const kind = inferMediaKind(filePath);
  const name = path.basename(filePath);
  const id = `asset_${crypto.randomUUID().slice(0, 8)}`;

  let duration = kind === 'image' ? 5 : 10;
  let width: number | undefined;
  let height: number | undefined;
  let fps: number | undefined;
  let hasAudio = kind === 'audio';

  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);
    const parsed = JSON.parse(stdout) as {
      format?: { duration?: string };
      streams?: Array<{
        codec_type?: string;
        width?: number;
        height?: number;
        r_frame_rate?: string;
        duration?: string;
      }>;
    };

    const videoStream = parsed.streams?.find((s) => s.codec_type === 'video');
    const audioStream = parsed.streams?.find((s) => s.codec_type === 'audio');

    if (videoStream) {
      width = videoStream.width;
      height = videoStream.height;
      fps = parseFps(videoStream.r_frame_rate);
    }
    if (audioStream) {
      hasAudio = true;
    }

    const rawDur = Number(parsed.format?.duration ?? videoStream?.duration);
    if (kind !== 'image' && Number.isFinite(rawDur) && rawDur > 0) {
      duration = Math.round(rawDur * 1000) / 1000;
    }
  } catch {
    // Keep sensible defaults if ffprobe is unavailable or file has no duration header
  }

  const thumbnailDataUrl = await generateThumbnail(filePath, kind);

  return {
    id,
    name,
    filePath,
    kind,
    duration,
    width,
    height,
    fps,
    hasAudio,
    thumbnailDataUrl,
  };
}

async function checkBinary(
  cmd: string,
  args: string[],
  timeoutMs = 10000
): Promise<{ ok: boolean; firstLine?: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, timeoutMs);
    const combined = `${stdout}\n${stderr}`.trim();
    const out = combined.split(/\r?\n/).find((l) => l.trim().length > 0);
    return { ok: true, firstLine: out };
  } catch {
    return { ok: false };
  }
}

async function checkManim(): Promise<{ ok: boolean; firstLine?: string }> {
  const direct = await checkBinary('manim', ['--version'], 15000);
  if (direct.ok) return direct;
  const viaPy = await checkBinary('python', ['-m', 'manim', '--version'], 15000);
  if (viaPy.ok) return viaPy;
  return checkBinary('py', ['-m', 'manim', '--version'], 15000);
}

export async function probeEnvironment(): Promise<EnvironmentCapabilities> {
  const [ffmpeg, ffprobe, python, manim, latex] = await Promise.all([
    checkBinary('ffmpeg', ['-version']),
    checkBinary('ffprobe', ['-version']),
    checkBinary('python', ['--version']),
    checkManim(),
    checkBinary('pdflatex', ['--version']),
  ]);

  return {
    ffmpegAvailable: ffmpeg.ok,
    ffprobeAvailable: ffprobe.ok,
    pythonAvailable: python.ok,
    manimAvailable: manim.ok,
    latexAvailable: latex.ok,
    ffmpegVersion: ffmpeg.firstLine,
    manimVersion: manim.firstLine,
  };
}
