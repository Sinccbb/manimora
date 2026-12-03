import type {
  AnimatableProperty,
  EasingType,
  Keyframe,
  TimelineClip,
  TransformState,
} from '../types/project';

export function applyEasing(t: number, easing: EasingType): number {
  const clamped = Math.min(1, Math.max(0, t));
  switch (easing) {
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) * (1 - clamped);
    case 'ease-in-out':
      return clamped < 0.5
        ? 2 * clamped * clamped
        : 1 - Math.pow(-2 * clamped + 2, 2) / 2;
    case 'linear':
    default:
      return clamped;
  }
}

export function interpolateKeyframes(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  fallbackValue: number
): number {
  if (!keyframes || keyframes.length === 0) return fallbackValue;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);

  if (localTime <= sorted[0].time) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (localTime >= last.time) return last.value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const k1 = sorted[i];
    const k2 = sorted[i + 1];
    if (localTime >= k1.time && localTime <= k2.time) {
      const span = k2.time - k1.time;
      if (span <= 0) return k2.value;
      const progress = (localTime - k1.time) / span;
      const eased = applyEasing(progress, k2.easing);
      return k1.value + (k2.value - k1.value) * eased;
    }
  }
  return fallbackValue;
}

export function evaluateClipTransformAtTime(
  clip: TimelineClip,
  localTime: number
): TransformState {
  const kf = clip.keyframes;
  return {
    x: interpolateKeyframes(kf.x, localTime, clip.transform.x),
    y: interpolateKeyframes(kf.y, localTime, clip.transform.y),
    scaleX: interpolateKeyframes(kf.scaleX, localTime, clip.transform.scaleX),
    scaleY: interpolateKeyframes(kf.scaleY, localTime, clip.transform.scaleY),
    rotation: interpolateKeyframes(kf.rotation, localTime, clip.transform.rotation),
    opacity: interpolateKeyframes(kf.opacity, localTime, clip.transform.opacity),
  };
}

export function evaluateClipVolumeAtTime(
  clip: TimelineClip,
  localTime: number
): number {
  if (clip.audio.muted) return 0;
  let vol = interpolateKeyframes(
    clip.keyframes.volume,
    localTime,
    clip.audio.volume
  );

  if (clip.audio.fadeIn > 0 && localTime < clip.audio.fadeIn) {
    vol *= Math.max(0, localTime / clip.audio.fadeIn);
  }
  const timeRemaining = clip.duration - localTime;
  if (clip.audio.fadeOut > 0 && timeRemaining < clip.audio.fadeOut) {
    vol *= Math.max(0, timeRemaining / clip.audio.fadeOut);
  }
  return Math.max(0, Math.min(2, vol));
}

export function hasKeyframeNear(
  keyframes: Keyframe[] | undefined,
  localTime: number,
  tolerance = 0.08
): Keyframe | undefined {
  if (!keyframes) return undefined;
  return keyframes.find((k) => Math.abs(k.time - localTime) <= tolerance);
}

export function getPropertyBaseValue(
  clip: TimelineClip,
  prop: AnimatableProperty
): number {
  if (prop === 'volume') return clip.audio.volume;
  return clip.transform[prop];
}
