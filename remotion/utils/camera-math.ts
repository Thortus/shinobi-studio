import { ZoomRegion, SpeedRegion } from '@/lib/types/edit';

export interface CameraState {
  scale: number;
  translateXPercent: number; // -50..50
  translateYPercent: number; // -50..50
  zoomProgress: number; // 0..1 (1 = fully zoomed in)
  velocity: number; // 0..1 for optional motion blur
  activeZoom: ZoomRegion | null;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutExpo(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c === 1 ? 1 : 1 - Math.pow(2, -10 * c);
}

function getTransitionFrames(easing: ZoomRegion['easing'], fps: number): number {
  if (easing === 'snappy') return Math.max(6, Math.round(fps * 0.28));
  if (easing === 'ultra') return Math.max(10, Math.round(fps * 0.55));
  return Math.max(8, Math.round(fps * 0.42)); // smooth
}

function applyCurve(t: number, easing: ZoomRegion['easing']): number {
  if (easing === 'snappy') return easeOutExpo(t);
  return easeInOutCubic(t);
}

/**
 * Deterministic virtual camera computation for any frame.
 * Shared identically by Remotion <MainComposition /> and the client MP4/GIF exporter.
 * Supports normal zoom (1.2x-2.5x) and Ultra Zoom (3x-6x) with smart edge clamping.
 */
export function computeCameraState(
  frame: number,
  zooms: ZoomRegion[] | undefined,
  fps = 30
): CameraState {
  if (!zooms || zooms.length === 0) {
    return {
      scale: 1,
      translateXPercent: 0,
      translateYPercent: 0,
      zoomProgress: 0,
      velocity: 0,
      activeZoom: null,
    };
  }

  let bestScale = 1;
  let bestX = 50;
  let bestY = 50;
  let bestProgress = 0;
  let bestVelocity = 0;
  let activeZoom: ZoomRegion | null = null;

  for (const z of zooms) {
    const trans = getTransitionFrames(z.easing, fps);
    const totalLen = Math.max(1, z.endFrame - z.startFrame);
    const effTrans = Math.min(trans, Math.floor(totalLen / 2));

    if (frame < z.startFrame || frame > z.endFrame) continue;

    let rawP = 1;
    let vel = 0;

    if (effTrans > 0 && frame < z.startFrame + effTrans) {
      const t = (frame - z.startFrame) / effTrans;
      rawP = applyCurve(t, z.easing);
      vel = Math.sin(t * Math.PI);
    } else if (effTrans > 0 && frame > z.endFrame - effTrans) {
      const t = (z.endFrame - frame) / effTrans;
      rawP = applyCurve(t, z.easing);
      vel = Math.sin(t * Math.PI);
    }

    const clampedTargetScale = Math.max(1, Math.min(6, z.scale || 1));
    const currentScale = 1 + (clampedTargetScale - 1) * rawP;

    if (currentScale > bestScale) {
      bestScale = currentScale;
      bestX = Math.max(0, Math.min(100, z.x ?? 50));
      bestY = Math.max(0, Math.min(100, z.y ?? 50));
      bestProgress = rawP;
      bestVelocity = z.motionBlur ? vel : 0;
      activeZoom = z;
    }
  }

  if (bestScale <= 1.0001) {
    return {
      scale: 1,
      translateXPercent: 0,
      translateYPercent: 0,
      zoomProgress: 0,
      velocity: 0,
      activeZoom: null,
    };
  }

  // Desired offset to center focal point (bestX, bestY)
  // In CSS transform: scale(S) translate(tx%, ty%) with transform-origin: center
  // To bring point (fx, fy) to center (50, 50): tx = 50 - fx, clamped so edges never leave frame.
  const maxShift = ((bestScale - 1) / (2 * bestScale)) * 100;
  const rawTx = (50 - bestX) * bestProgress;
  const rawTy = (50 - bestY) * bestProgress;

  const translateXPercent = Math.max(-maxShift, Math.min(maxShift, rawTx));
  const translateYPercent = Math.max(-maxShift, Math.min(maxShift, rawTy));

  return {
    scale: bestScale,
    translateXPercent,
    translateYPercent,
    zoomProgress: bestProgress,
    velocity: bestVelocity,
    activeZoom,
  };
}

export function getPlaybackRateAtFrame(
  frame: number,
  speedRegions: SpeedRegion[] | undefined
): number {
  if (!speedRegions || speedRegions.length === 0) return 1;
  for (const r of speedRegions) {
    if (frame >= r.startFrame && frame <= r.endFrame) {
      return r.rate || 1;
    }
  }
  return 1;
}
