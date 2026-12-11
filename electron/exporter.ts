import { app } from 'electron';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { ExportRequest, ExportResult } from '../src/types/ipc';
import type { TimelineClip } from '../src/types/project';

function resolveAssetFilePath(filePath: string): string {
  if (filePath.startsWith('stock/') || filePath.startsWith('audio/')) {
    const pubPath = path.join(app.getAppPath(), 'public', filePath);
    if (fs.existsSync(pubPath)) return pubPath;
    return path.join(app.getAppPath(), 'dist', filePath);
  }
  return filePath;
}

let activeExport: { proc: ChildProcess; canceled: boolean } | null = null;

function evenDim(n: number): number {
  const rounded = Math.round(n);
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

function computeTargetResolution(
  srcW: number,
  srcH: number,
  preset: ExportRequest['preset']
): { width: number; height: number } {
  if (preset === 'hq_1080p') {
    return { width: evenDim(srcW), height: evenDim(srcH) };
  }
  // draft_720p: scale shorter/longer dimension proportionally
  const scale = Math.min(1280 / Math.max(srcW, srcH), 720 / Math.min(srcW, srcH), 1);
  return {
    width: evenDim(srcW * scale),
    height: evenDim(srcH * scale),
  };
}

export async function exportProjectToMp4(
  req: ExportRequest,
  onProgress: (percent: number, message: string) => void
): Promise<ExportResult> {
  await cancelExport();

  const { project, outputPath, preset, transparentOverlay = false } = req;
  const { width, height } = computeTargetResolution(
    project.settings.width,
    project.settings.height,
    preset
  );
  const fps = project.settings.fps || 30;

  // Gather clips bottom-to-top
  const visualClips: TimelineClip[] = [];
  const textClips: TimelineClip[] = [];
  const audioClips: TimelineClip[] = [];

  const reversedTracks = [...project.trackOrder].reverse();
  for (const tid of reversedTracks) {
    const track = project.tracks[tid];
    if (!track) continue;
    for (const cid of track.clipIds) {
      const clip = project.clips[cid];
      if (!clip || clip.disabled) continue;
      const includeVisualTrack = transparentOverlay
        ? track.kind === 'overlay'
        : track.kind !== 'audio';
      if (!track.hidden && includeVisualTrack) {
        if (
          (clip.kind === 'video' || clip.kind === 'image') &&
          clip.assetId &&
          project.assets[clip.assetId]
        ) {
          visualClips.push(clip);
        } else if (clip.kind === 'manim' && clip.manim?.outputPath) {
          visualClips.push(clip);
        } else if (clip.kind === 'text') {
          textClips.push(clip);
        }
      }
      if (!track.muted && !clip.audio.muted) {
        if (clip.kind === 'audio' && clip.assetId && project.assets[clip.assetId]) {
          audioClips.push(clip);
        } else if (
          clip.kind === 'video' &&
          clip.assetId &&
          project.assets[clip.assetId]?.hasAudio
        ) {
          audioClips.push(clip);
        }
      }
    }
  }

  let totalDuration = 1;
  for (const c of [...visualClips, ...textClips, ...audioClips]) {
    totalDuration = Math.max(totalDuration, c.startTime + c.duration);
  }

  const args: string[] = ['-y', '-progress', 'pipe:1'];
  const filterParts: string[] = [];

  // Base canvas: transparent RGBA when transparentOverlay is enabled, else solid color (+ optional grid)
  if (transparentOverlay) {
    filterParts.push(
      `color=c=black@0.0:s=${width}x${height}:d=${totalDuration.toFixed(3)}:r=${fps},format=rgba[base0]`
    );
  } else {
    const rawBg = (project.settings.backgroundColor || '#000000').trim();
    const safeBg = /^#[0-9a-fA-F]{6}$/.test(rawBg) ? `0x${rawBg.slice(1)}` : 'black';
    if (project.settings.canvasTheme === 'grid') {
      filterParts.push(
        `color=c=${safeBg}:s=${width}x${height}:d=${totalDuration.toFixed(3)}:r=${fps},drawgrid=width=64:height=64:thickness=1:color=white@0.12[base0]`
      );
    } else {
      filterParts.push(
        `color=c=${safeBg}:s=${width}x${height}:d=${totalDuration.toFixed(3)}:r=${fps}[base0]`
      );
    }
  }

  let inputIdx = 0;
  let lastVideoLabel = 'base0';

  for (let i = 0; i < visualClips.length; i++) {
    const clip = visualClips[i];
    const filePath =
      clip.kind === 'manim'
        ? clip.manim!.outputPath!
        : resolveAssetFilePath(project.assets[clip.assetId!]!.filePath);

    if (clip.kind === 'image') {
      args.push('-loop', '1', '-t', clip.duration.toFixed(3), '-i', filePath);
    } else if (clip.kind === 'manim' && filePath.toLowerCase().endsWith('.webm')) {
      // Explicit libvpx-vp9 decoder preserves alpha channel
      args.push('-c:v', 'libvpx-vp9', '-i', filePath);
    } else {
      args.push('-i', filePath);
    }

    const scaleRatioX = clip.transform.scaleX;
    const scaleRatioY = clip.transform.scaleY;
    const scaledW = evenDim(Math.max(16, width * scaleRatioX));
    const scaledH = evenDim(Math.max(16, height * scaleRatioY));
    const opacity = Math.min(1, Math.max(0, clip.transform.opacity));

    const prepLabel = `vprep${i}`;
    const outLabel = `vout${i}`;

    const speed = Math.max(0.25, Math.min(4, clip.speed || 1));
    const trimFilter =
      clip.kind === 'image'
        ? `setpts=PTS-STARTPTS+${clip.startTime.toFixed(3)}/TB`
        : `trim=start=${clip.sourceIn.toFixed(3)}:duration=${(clip.duration * speed).toFixed(3)},setpts=(PTS-STARTPTS)/${speed.toFixed(3)}+${clip.startTime.toFixed(3)}/TB`;

    const allTransitions = Object.values(project.transitions ?? {});
    const fadeFilters: string[] = [];
    let visibleStart = clip.startTime;
    let visibleEnd = clip.startTime + clip.duration;
    const ox = Math.round(clip.transform.x);
    const oy = Math.round(clip.transform.y);
    const rotDeg = clip.transform.rotation || 0;
    const rotRad = ((rotDeg * Math.PI) / 180).toFixed(6);

    const buildKfTimeExpr = (
      kfs: Array<{ time: number; value: number }> | undefined,
      fallback: number
    ): string => {
      if (!kfs || kfs.length === 0) return fallback.toFixed(3);
      const sorted = [...kfs].sort((a, b) => a.time - b.time);
      if (sorted.length === 1) return sorted[0].value.toFixed(3);
      let expr = sorted[sorted.length - 1].value.toFixed(3);
      for (let k = sorted.length - 2; k >= 0; k--) {
        const k1 = sorted[k];
        const k2 = sorted[k + 1];
        const t1 = (clip.startTime + k1.time).toFixed(3);
        const t2 = (clip.startTime + k2.time).toFixed(3);
        const span = Math.max(0.001, k2.time - k1.time).toFixed(3);
        const dv = (k2.value - k1.value).toFixed(3);
        const seg = `(${k1.value.toFixed(3)}+(${dv})*((t-${t1})/${span}))`;
        if (k === 0) {
          expr = `if(lt(t,${t1}),${k1.value.toFixed(3)},if(lt(t,${t2}),${seg},${expr}))`;
        } else {
          expr = `if(lt(t,${t2}),${seg},${expr})`;
        }
      }
      return expr;
    };

    const oxExpr = buildKfTimeExpr(clip.keyframes?.x, ox);
    const oyExpr = buildKfTimeExpr(clip.keyframes?.y, oy);
    let overlayX = `(W-w)/2+(${oxExpr})`;
    let overlayY = `(H-h)/2+(${oyExpr})`;
    const slideDist = Math.round(width * 0.35);

    for (const tr of allTransitions) {
      const trSt = tr.startTime.toFixed(3);
      const trEn = (tr.startTime + tr.duration).toFixed(3);
      const trDur = Math.max(0.05, tr.duration).toFixed(3);

      if (tr.rightClipId === clip.id) {
        if (tr.renderedMorphPath) {
          visibleStart = Math.max(visibleStart, tr.startTime + tr.duration);
        } else if (tr.kind === 'slide_left') {
          overlayX = `if(between(t,${trSt},${trEn}),(W-w)/2+(${oxExpr})+((1-(t-${trSt})/${trDur})*${slideDist}),${overlayX})`;
        } else if (tr.kind === 'slide_right') {
          overlayX = `if(between(t,${trSt},${trEn}),(W-w)/2+(${oxExpr})-((1-(t-${trSt})/${trDur})*${slideDist}),${overlayX})`;
        } else if (tr.kind === 'slide_up') {
          overlayY = `if(between(t,${trSt},${trEn}),(H-h)/2+(${oyExpr})+((1-(t-${trSt})/${trDur})*${slideDist}),${overlayY})`;
        } else if (tr.kind === 'slide_down') {
          overlayY = `if(between(t,${trSt},${trEn}),(H-h)/2+(${oyExpr})-((1-(t-${trSt})/${trDur})*${slideDist}),${overlayY})`;
        } else {
          if (tr.kind === 'blur_dissolve') {
            fadeFilters.push(`boxblur=luma_radius=8:enable='between(t,${trSt},${trEn})'`);
          }
          fadeFilters.push(`fade=t=in:st=${trSt}:d=${trDur}:alpha=1`);
        }
      }
      if (tr.leftClipId === clip.id) {
        if (tr.renderedMorphPath) {
          visibleEnd = Math.min(visibleEnd, tr.startTime);
        } else if (tr.kind === 'slide_left') {
          overlayX = `if(between(t,${trSt},${trEn}),(W-w)/2+(${oxExpr})-(((t-${trSt})/${trDur})*${slideDist}),${overlayX})`;
        } else if (tr.kind === 'slide_right') {
          overlayX = `if(between(t,${trSt},${trEn}),(W-w)/2+(${oxExpr})+(((t-${trSt})/${trDur})*${slideDist}),${overlayX})`;
        } else if (tr.kind === 'slide_up') {
          overlayY = `if(between(t,${trSt},${trEn}),(H-h)/2+(${oyExpr})-(((t-${trSt})/${trDur})*${slideDist}),${overlayY})`;
        } else if (tr.kind === 'slide_down') {
          overlayY = `if(between(t,${trSt},${trEn}),(H-h)/2+(${oyExpr})+(((t-${trSt})/${trDur})*${slideDist}),${overlayY})`;
        } else {
          if (tr.kind === 'blur_dissolve') {
            fadeFilters.push(`boxblur=luma_radius=8:enable='between(t,${trSt},${trEn})'`);
          }
          fadeFilters.push(`fade=t=out:st=${trSt}:d=${trDur}:alpha=1`);
        }
      }
    }
    const fadeChain = fadeFilters.length > 0 ? `,${fadeFilters.join(',')}` : '';
    const rotateChain =
      Math.abs(rotDeg) > 0.05
        ? `,rotate=${rotRad}:ow=rotw(${rotRad}):oh=roth(${rotRad}):c=none`
        : '';

    filterParts.push(
      `[${inputIdx}:v]${trimFilter},scale=${scaledW}:${scaledH}:force_original_aspect_ratio=decrease,format=rgba${rotateChain},colorchannelmixer=aa=${opacity.toFixed(2)}${fadeChain}[${prepLabel}]`
    );

    const enableStart = visibleStart.toFixed(3);
    const endTime = Math.max(visibleStart, visibleEnd).toFixed(3);

    const overlayFmt = transparentOverlay ? ':format=rgb' : '';
    filterParts.push(
      `[${lastVideoLabel}][${prepLabel}]overlay=x='${overlayX}':y='${overlayY}':enable='between(t,${enableStart},${endTime})':eof_action=pass${overlayFmt}[${outLabel}]`
    );

    lastVideoLabel = outLabel;
    inputIdx++;
  }

  // Overlay any rendered Manim morph transitions
  const morphTransitions = Object.values(project.transitions ?? {}).filter(
    (tr) =>
      Boolean(tr.renderedMorphPath) &&
      (!transparentOverlay || project.tracks[tr.trackId]?.kind === 'overlay')
  );
  for (let m = 0; m < morphTransitions.length; m++) {
    const tr = morphTransitions[m];
    args.push('-c:v', 'libvpx-vp9', '-i', tr.renderedMorphPath!);
    const mPrep = `mprep${m}`;
    const mOut = `mout${m}`;
    const endT = (tr.startTime + tr.duration).toFixed(3);
    filterParts.push(
      `[${inputIdx}:v]setpts=PTS-STARTPTS+${tr.startTime.toFixed(3)}/TB,scale=${width}:${height}:force_original_aspect_ratio=decrease,format=rgba[${mPrep}]`
    );
    const overlayFmt = transparentOverlay ? ':format=rgb' : '';
    filterParts.push(
      `[${lastVideoLabel}][${mPrep}]overlay=x=(W-w)/2:y=(H-h)/2:enable='between(t,${tr.startTime.toFixed(3)},${endT})':eof_action=pass${overlayFmt}[${mOut}]`
    );
    lastVideoLabel = mOut;
    inputIdx++;
  }

  // Render Text Overlay clips via FFmpeg drawtext
  for (let tIdx = 0; tIdx < textClips.length; tIdx++) {
    const clip = textClips[tIdx];
    const tx = clip.textOverlay;
    const rawText = (tx?.text ?? clip.name)
      .replace(/\\/g, '\\\\')
      .replace(/:/g, '\\:')
      .replace(/'/g, "\\'");
    const fontSize = Math.round((tx?.fontSize ?? 56) * (height / 1080) * clip.transform.scaleY);
    const fontColor = tx?.color ?? '#ffffff';
    const ox = Math.round(clip.transform.x);
    const oy = Math.round(clip.transform.y);
    const endT = (clip.startTime + clip.duration).toFixed(3);
    const outLabel = `tout${tIdx}`;

    const boxPart = tx?.bgEnabled
      ? `:box=1:boxcolor=${tx.bgColor || '#000000'}@${(tx.bgOpacity ?? 0.65).toFixed(2)}:boxborderw=14`
      : '';
    const borderPart =
      tx?.outlineEnabled ?? true ? ':borderw=2:bordercolor=black@0.85' : '';

    filterParts.push(
      `[${lastVideoLabel}]drawtext=text='${rawText}':fontsize=${Math.max(12, fontSize)}:fontcolor=${fontColor}${boxPart}${borderPart}:x=(w-text_w)/2+(${ox}):y=(h-text_h)/2+(${oy}):enable='between(t,${clip.startTime.toFixed(3)},${endT})'[${outLabel}]`
    );
    lastVideoLabel = outLabel;
  }

  const voiceIntervals = project.settings.autoDucking
    ? audioClips
        .filter(
          (c) =>
            c.trackId === 'track_a1' || c.name.toLowerCase().includes('voiceover')
        )
        .map((c) => ({
          start: c.startTime,
          end: c.startTime + c.duration,
        }))
    : [];
  const duckLevel = Math.max(
    0.05,
    Math.min(1, project.settings.duckingLevel ?? 0.25)
  );

  const audioLabels: string[] = [];
  for (let i = 0; i < audioClips.length; i++) {
    const clip = audioClips[i];
    const filePath = resolveAssetFilePath(project.assets[clip.assetId!]!.filePath);
    args.push('-i', filePath);

    const aLabel = `aprep${i}`;
    const delayMs = Math.max(0, Math.round(clip.startTime * 1000));
    const vol = Math.max(0, Math.min(2, clip.audio.volume));
    const fadeIn = Math.max(0, Math.min(clip.duration / 2, clip.audio.fadeIn || 0));
    const fadeOut = Math.max(0, Math.min(clip.duration / 2, clip.audio.fadeOut || 0));
    const afadeParts: string[] = [];
    if (fadeIn > 0.02) {
      afadeParts.push(`afade=t=in:st=0:d=${fadeIn.toFixed(3)}`);
    }
    if (fadeOut > 0.02) {
      afadeParts.push(
        `afade=t=out:st=${Math.max(0, clip.duration - fadeOut).toFixed(3)}:d=${fadeOut.toFixed(3)}`
      );
    }
    const afadeChain = afadeParts.length > 0 ? `,${afadeParts.join(',')}` : '';

    const isVoClip =
      clip.trackId === 'track_a1' || clip.name.toLowerCase().includes('voiceover');
    let volumeFilter = `volume=${vol.toFixed(2)}`;
    if (!isVoClip && voiceIntervals.length > 0) {
      // Evaluate in timeline time after adelay? Or apply ducking in local clip time:
      // timeline_t = clip.startTime + t
      const localConds = voiceIntervals
        .map((iv) => {
          const lStart = Math.max(0, iv.start - clip.startTime);
          const lEnd = Math.min(clip.duration, iv.end - clip.startTime);
          if (lEnd <= lStart) return null;
          return `between(t,${lStart.toFixed(3)},${lEnd.toFixed(3)})`;
        })
        .filter((x): x is string => Boolean(x));
      if (localConds.length > 0) {
        volumeFilter = `volume='${vol.toFixed(2)}*if(${localConds.join('+')},${duckLevel.toFixed(2)},1)':eval=frame`;
      }
    }

    filterParts.push(
      `[${inputIdx}:a]atrim=start=${clip.sourceIn.toFixed(3)}:duration=${clip.duration.toFixed(3)},asetpts=PTS-STARTPTS,${volumeFilter}${afadeChain},adelay=${delayMs}|${delayMs}[${aLabel}]`
    );
    audioLabels.push(`[${aLabel}]`);
    inputIdx++;
  }

  let hasAudioOutput = false;
  if (audioLabels.length === 1) {
    filterParts.push(`${audioLabels[0]}anull[aout]`);
    hasAudioOutput = true;
  } else if (audioLabels.length > 1) {
    filterParts.push(
      `${audioLabels.join('')}amix=inputs=${audioLabels.length}:normalize=0[aout]`
    );
    hasAudioOutput = true;
  }

  args.push('-filter_complex', filterParts.join(';'));
  args.push('-map', `[${lastVideoLabel}]`);
  if (hasAudioOutput) {
    if (transparentOverlay) {
      args.push('-map', '[aout]', '-c:a', 'libopus', '-b:a', '192k');
    } else {
      args.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '192k');
    }
  }

  if (transparentOverlay) {
    args.push(
      '-c:v',
      'libvpx-vp9',
      '-pix_fmt',
      'yuva420p',
      '-auto-alt-ref',
      '0',
      '-crf',
      preset === 'draft_720p' ? '28' : '18',
      '-b:v',
      '0',
      '-deadline',
      'good',
      '-cpu-used',
      preset === 'draft_720p' ? '4' : '2',
      '-t',
      totalDuration.toFixed(3),
      outputPath
    );
  } else {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      preset === 'draft_720p' ? 'veryfast' : 'medium',
      '-crf',
      preset === 'draft_720p' ? '23' : '18',
      '-pix_fmt',
      'yuv420p',
      '-t',
      totalDuration.toFixed(3),
      outputPath
    );
  }

  onProgress(5, 'Starting FFmpeg export...');

  return new Promise<ExportResult>((resolve) => {
    let stderrLog = '';
    const proc = spawn('ffmpeg', args, { windowsHide: true });
    const job = { proc, canceled: false };
    activeExport = job;

    proc.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf-8');
      const match = text.match(/out_time_ms=(\d+)/);
      if (match) {
        const outSec = Number(match[1]) / 1_000_000;
        const pct = Math.min(99, Math.max(5, Math.round((outSec / totalDuration) * 100)));
        onProgress(pct, `Encoding video (${pct}%)...`);
      }
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderrLog += chunk.toString('utf-8');
    });

    proc.on('error', (err) => {
      activeExport = null;
      resolve({ success: false, error: err.message });
    });

    proc.on('close', (code) => {
      activeExport = null;
      if (job.canceled) {
        resolve({ success: false, canceled: true });
        return;
      }
      if (code !== 0) {
        const tail = stderrLog.trim().split(/\r?\n/).slice(-4).join(' ');
        resolve({ success: false, error: tail || `FFmpeg exited with code ${code}` });
        return;
      }
      onProgress(100, 'Export complete!');
      resolve({ success: true, outputPath });
    });
  });
}

export async function cancelExport(): Promise<void> {
  if (activeExport) {
    activeExport.canceled = true;
    activeExport.proc.kill('SIGTERM');
    activeExport = null;
  }
}
