export function formatTimecode(seconds: number, fps = 30): string {
  const clamped = Math.max(0, seconds);
  const totalFrames = Math.floor(clamped * fps);
  const frames = totalFrames % fps;
  const totalSeconds = Math.floor(clamped);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60) % 60;
  const hrs = Math.floor(totalSeconds / 3600);

  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
  }
  return `${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

export function formatDurationShort(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function snapTime(
  targetTime: number,
  snapTargets: number[],
  thresholdSeconds: number
): number {
  let closest = targetTime;
  let minDiff = thresholdSeconds;

  for (const t of snapTargets) {
    const diff = Math.abs(targetTime - t);
    if (diff < minDiff) {
      minDiff = diff;
      closest = t;
    }
  }
  return Math.max(0, closest);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
