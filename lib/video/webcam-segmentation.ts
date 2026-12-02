'use client';

export type BackgroundMode = 'none' | 'blur' | 'transparent' | 'chroma';

export interface WebcamFramingOptions {
  zoom?: number; // 1.0 to 2.0 (default 1.25 for natural portrait framing)
  offsetY?: number; // -0.3 to 0.3 vertical shift
  softLight?: boolean; // subtle studio contrast/brightness lift
}

interface SegmenterInstance {
  segmentForVideo: (
    video: HTMLVideoElement,
    timestampMs: number
  ) => { categoryMask?: { getAsUint8Array: () => Uint8Array; width: number; height: number } };
  close?: () => void;
}

let cachedSegmenter: SegmenterInstance | null = null;
let loadingPromise: Promise<SegmenterInstance | null> | null = null;

/**
 * Lazily loads MediaPipe Selfie Segmenter at runtime from CDN without bundling npm packages.
 * Falls back gracefully to null if offline or WebGL unavailable.
 */
export async function getWebcamSegmenter(): Promise<SegmenterInstance | null> {
  if (cachedSegmenter) return cachedSegmenter;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const dynamicImport = new Function('u', 'return import(u)') as (u: string) => Promise<{
        FilesetResolver: {
          forVisionTasks: (wasmPath: string) => Promise<unknown>;
        };
        ImageSegmenter: {
          createFromOptions: (fileset: unknown, opts: Record<string, unknown>) => Promise<SegmenterInstance>;
        };
      }>;
      const vision = await dynamicImport(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/vision_bundle.mjs'
      );
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm'
      );
      const segmenter = await vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        outputCategoryMask: true,
      });
      cachedSegmenter = segmenter;
      return cachedSegmenter;
    } catch {
      return null;
    }
  })();

  return loadingPromise;
}

/**
 * Computes true object-fit: cover source crop rectangle so webcam NEVER stretches or squashes,
 * with optional natural face zoom and vertical framing offset.
 */
function getCoverCrop(
  video: HTMLVideoElement,
  dw: number,
  dh: number,
  zoom = 1.2,
  offsetY = 0
) {
  const vw = video.videoWidth || 1280;
  const vh = video.videoHeight || 720;
  const targetRatio = dw / Math.max(1, dh);
  const videoRatio = vw / Math.max(1, vh);

  let baseSw = vw;
  let baseSh = vh;
  if (videoRatio > targetRatio) {
    // Video is wider than target (e.g. 16:9 video in 1:1 circle) -> crop left & right
    baseSw = vh * targetRatio;
  } else {
    // Video is taller than target -> crop top & bottom
    baseSh = vw / targetRatio;
  }

  const safeZoom = Math.max(1, Math.min(2.2, zoom));
  const sw = baseSw / safeZoom;
  const sh = baseSh / safeZoom;

  const sx = Math.max(0, Math.min(vw - sw, (vw - sw) / 2));
  const rawSy = (vh - sh) / 2 + offsetY * vh;
  const sy = Math.max(0, Math.min(vh - sh, rawSy));

  return { sx, sy, sw, sh };
}

/**
 * Renders webcam video frame onto target canvas with true aspect-ratio cover crop,
 * natural face framing zoom, and optional AI background cutout/blur or green-screen chroma key.
 */
export function drawSegmentedWebcamFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mode: BackgroundMode,
  segmenter: SegmenterInstance | null,
  scratchCanvas: HTMLCanvasElement,
  maskCanvas: HTMLCanvasElement,
  mirror: boolean,
  framing: WebcamFramingOptions = {}
) {
  const zoom = framing.zoom ?? 1.2;
  const offsetY = framing.offsetY ?? 0;
  const filterStr = framing.softLight ? 'brightness(1.06) contrast(1.05) saturate(1.06)' : 'none';

  const drawCover = (target: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, extraFilter?: string) => {
    const { sx, sy, sw, sh } = getCoverCrop(video, w, h, zoom, offsetY);
    target.save();
    if (extraFilter) {
      target.filter = extraFilter;
    } else if (filterStr !== 'none') {
      target.filter = filterStr;
    }
    if (mirror) {
      target.translate(x + w, y);
      target.scale(-1, 1);
      target.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
    } else {
      target.drawImage(video, sx, sy, sw, sh, x, y, w, h);
    }
    target.restore();
  };

  if (mode === 'none' || video.readyState < 2) {
    drawCover(ctx, dx, dy, dw, dh);
    return;
  }

  // Pure offline Chroma Key (Green screen removal, OBS-style)
  if (mode === 'chroma') {
    if (scratchCanvas.width !== dw || scratchCanvas.height !== dh) {
      scratchCanvas.width = dw;
      scratchCanvas.height = dh;
    }
    const sCtx = scratchCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) {
      drawCover(ctx, dx, dy, dw, dh);
      return;
    }
    sCtx.clearRect(0, 0, dw, dh);
    drawCover(sCtx, 0, 0, dw, dh);
    const frame = sCtx.getImageData(0, 0, dw, dh);
    const d = frame.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (g > 110 && g > r * 1.25 && g > b * 1.25) {
        d[i + 3] = 0;
      }
    }
    sCtx.putImageData(frame, 0, 0);
    ctx.drawImage(scratchCanvas, dx, dy, dw, dh);
    return;
  }

  // AI Selfie Segmentation (blur or transparent cutout)
  if (!segmenter) {
    if (mode === 'blur') {
      drawCover(ctx, dx, dy, dw, dh, 'blur(10px)');
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(dx + dw / 2, dy + dh * 0.54, dw * 0.36, dh * 0.44, 0, 0, Math.PI * 2);
      ctx.clip();
      drawCover(ctx, dx, dy, dw, dh);
      ctx.restore();
      return;
    }
    drawCover(ctx, dx, dy, dw, dh);
    return;
  }

  try {
    const result = segmenter.segmentForVideo(video, performance.now());
    const mask = result.categoryMask;
    if (!mask) {
      drawCover(ctx, dx, dy, dw, dh);
      return;
    }

    const mw = mask.width;
    const mh = mask.height;
    if (maskCanvas.width !== mw || maskCanvas.height !== mh) {
      maskCanvas.width = mw;
      maskCanvas.height = mh;
    }
    if (scratchCanvas.width !== dw || scratchCanvas.height !== dh) {
      scratchCanvas.width = dw;
      scratchCanvas.height = dh;
    }

    const maskCtx = maskCanvas.getContext('2d');
    const scratchCtx = scratchCanvas.getContext('2d');
    if (!maskCtx || !scratchCtx) return;

    const maskImg = maskCtx.createImageData(mw, mh);
    const arr = mask.getAsUint8Array();
    for (let i = 0; i < arr.length; i++) {
      const isPerson = arr[i] > 0;
      const p = i * 4;
      maskImg.data[p] = 255;
      maskImg.data[p + 1] = 255;
      maskImg.data[p + 2] = 255;
      maskImg.data[p + 3] = isPerson ? 255 : 0;
    }
    maskCtx.putImageData(maskImg, 0, 0);

    const { sx, sy, sw, sh } = getCoverCrop(video, dw, dh, zoom, offsetY);
    const maskSx = (sx / Math.max(1, video.videoWidth)) * mw;
    const maskSy = (sy / Math.max(1, video.videoHeight)) * mh;
    const maskSw = (sw / Math.max(1, video.videoWidth)) * mw;
    const maskSh = (sh / Math.max(1, video.videoHeight)) * mh;

    scratchCtx.clearRect(0, 0, dw, dh);
    drawCover(scratchCtx, 0, 0, dw, dh);
    scratchCtx.save();
    scratchCtx.globalCompositeOperation = 'destination-in';
    if (mirror) {
      scratchCtx.translate(dw, 0);
      scratchCtx.scale(-1, 1);
    }
    scratchCtx.drawImage(maskCanvas, maskSx, maskSy, maskSw, maskSh, 0, 0, dw, dh);
    scratchCtx.restore();

    if (mode === 'blur') {
      drawCover(ctx, dx, dy, dw, dh, 'blur(14px)');
    }

    ctx.drawImage(scratchCanvas, dx, dy, dw, dh);
  } catch {
    drawCover(ctx, dx, dy, dw, dh);
  }
}
