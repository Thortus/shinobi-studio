'use client';

import { EditProps, getAspectDimensions, normalizeEditProps } from '@/lib/types/edit';
import { computeCameraState, getPlaybackRateAtFrame } from '@/remotion/utils/camera-math';
import { SimpleGifEncoder } from './gif-encoder';

export type ExportFormat = 'mp4' | 'gif';
export type ExportResolution = '1080p' | '4k' | '8k';

export interface ExportOptions {
  format: ExportFormat;
  resolution: ExportResolution;
  fps: number;
  gifLoop?: boolean;
  onProgress?: (pct: number, stage: string) => void;
}

export interface ExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm' | 'gif';
  mimeType: string;
}

function getTargetDimensions(props: EditProps, resolution: ExportResolution): { width: number; height: number } {
  const base = getAspectDimensions(props.canvasStyle?.aspectRatio ?? '16:9');
  const scale = resolution === '8k' ? 4 : resolution === '4k' ? 2 : 1;
  return {
    width: base.width * scale,
    height: base.height * scale,
  };
}

function pickExportMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4d402a,mp4a.40.2',
    'video/mp4',
  ];
  for (const m of mp4Candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, ext: 'mp4' };
    }
  }
  const webmCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of webmCandidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, ext: 'webm' };
    }
  }
  return { mimeType: '', ext: 'webm' };
}

function parseGradientOrColor(ctx: CanvasRenderingContext2D, w: number, h: number, value: string): string | CanvasGradient {
  if (!value.includes('gradient')) return value || '#0B090C';
  const hexMatches = value.match(/#[0-9a-fA-F]{3,8}/g);
  if (!hexMatches || hexMatches.length < 2) return '#1A0B12';
  const grad = ctx.createLinearGradient(0, 0, w, h);
  hexMatches.forEach((color, idx) => {
    grad.addColorStop(idx / Math.max(1, hexMatches.length - 1), color);
  });
  return grad;
}

function drawCompositionFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  frame: number,
  fps: number,
  props: EditProps,
  mainVideo: HTMLVideoElement,
  webcamVideo: HTMLVideoElement | null
) {
  const style = props.canvasStyle!;
  const isFullBleed = style.mode === 'full-bleed';
  const padPx = isFullBleed ? 0 : Math.round((style.padding / 100) * Math.min(W, H));
  const radius = isFullBleed ? 0 : Math.round((style.borderRadius / 1080) * H);

  // 1. Background
  ctx.fillStyle = isFullBleed ? '#000000' : parseGradientOrColor(ctx, W, H, style.backgroundValue);
  ctx.fillRect(0, 0, W, H);

  // 2. Video frame stage
  const stageX = padPx;
  const stageY = padPx;
  const stageW = W - padPx * 2;
  const stageH = H - padPx * 2;

  ctx.save();
  if (!isFullBleed && style.shadow > 0) {
    ctx.shadowColor = `rgba(0,0,0,${(0.75 * style.shadow) / 100})`;
    ctx.shadowBlur = Math.round(H * 0.05);
    ctx.shadowOffsetY = Math.round(H * 0.02);
  }
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, radius);
  ctx.fillStyle = '#000000';
  ctx.fill();
  ctx.restore();

  // Clip to rounded stage
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(stageX, stageY, stageW, stageH, radius);
  ctx.clip();

  // 3. Virtual Camera (Zoom & Ultra Zoom + user Pan/Scale framing)
  const cam = computeCameraState(frame, props.zooms, fps);
  const baseFrameScale = Math.max(1, Math.min(3, style.frameScale ?? 1));
  const panX = style.panX ?? 0;
  const panY = style.panY ?? 0;
  ctx.save();
  ctx.translate(stageX + stageW / 2, stageY + stageH / 2);
  ctx.scale(cam.scale * baseFrameScale, cam.scale * baseFrameScale);
  ctx.translate(
    ((cam.translateXPercent + panX) / 100) * stageW,
    ((cam.translateYPercent + panY) / 100) * stageH
  );

  // Crop source rect
  const crop = props.crop!;
  const vw = mainVideo.videoWidth || 1920;
  const vh = mainVideo.videoHeight || 1080;
  const sx = (crop.left / 100) * vw;
  const sy = (crop.top / 100) * vh;
  const sw = Math.max(1, vw * (1 - (crop.left + crop.right) / 100));
  const sh = Math.max(1, vh * (1 - (crop.top + crop.bottom) / 100));

  ctx.drawImage(mainVideo, sx, sy, sw, sh, -stageW / 2, -stageH / 2, stageW, stageH);

  // 4. Click Effects inside camera space
  for (const ce of props.clickEffects || []) {
    const localF = frame - ce.frame;
    if (localF < 0 || localF > 22) continue;
    const p = localF / 22;
    const cx = (ce.x / 100 - 0.5) * stageW;
    const cy = (ce.y / 100 - 0.5) * stageH;
    const baseR = Math.min(stageW, stageH) * 0.032;
    const r = baseR * (0.3 + p * (ce.style === 'ripple' ? 2.2 : 1.5));
    const alpha = Math.max(0, 1 - p);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = ce.color || '#A52A3A';
    ctx.lineWidth = Math.max(2, Math.round(H * 0.004));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();

  // 5. Decoupled Webcam Bubble (with zoom reaction)
  const wc = props.webcamTrack;
  if (wc?.enabled && webcamVideo && webcamVideo.readyState >= 2) {
    const zoomFactor = wc.reactToZoom ? 1 - (1 - (wc.zoomScale ?? 0.72)) * cam.zoomProgress : 1;
    const bw = Math.round((wc.size / 100) * W * zoomFactor);
    const bh = wc.roundness >= 40 ? bw : Math.round(bw * 0.65);
    const margin = Math.round(W * 0.035);
    let bx = W - bw - margin;
    let by = H - bh - margin;
    if (wc.position === 'bottom-left') bx = margin;
    if (wc.position === 'top-left') {
      bx = margin;
      by = margin;
    }
    if (wc.position === 'top-right') {
      bx = W - bw - margin;
      by = margin;
    }
    if (wc.position === 'custom') {
      bx = Math.round(((wc.x ?? 82) / 100) * W - bw / 2);
      by = Math.round(((wc.y ?? 80) / 100) * H - bh / 2);
    }

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, (wc.roundness / 100) * Math.min(bw, bh));
    ctx.clip();
    if (wc.mirror) {
      ctx.translate(bx + bw, by);
      ctx.scale(-1, 1);
      ctx.drawImage(webcamVideo, 0, 0, bw, bh);
    } else {
      ctx.drawImage(webcamVideo, bx, by, bw, bh);
    }
    ctx.restore();
  }

  // 6. Overlays (Text, Box, Blur)
  for (const ov of props.overlays || []) {
    if (frame < ov.startFrame || frame > ov.startFrame + ov.duration) continue;
    const ox = (ov.x / 100) * W;
    const oy = (ov.y / 100) * H;
    ctx.save();
    if (ov.type === 'blur') {
      const ow = ((ov.width ?? 22) / 100) * W;
      const oh = ((ov.height ?? 10) / 100) * H;
      ctx.fillStyle = 'rgba(11,9,12,0.88)';
      ctx.beginPath();
      ctx.roundRect(ox - ow / 2, oy - oh / 2, ow, oh, 12);
      ctx.fill();
    } else if (ov.type === 'box') {
      const ow = ((ov.width ?? 24) / 100) * W;
      const oh = ((ov.height ?? 14) / 100) * H;
      ctx.strokeStyle = ov.color || '#A52A3A';
      ctx.lineWidth = Math.max(3, Math.round(H * 0.004));
      ctx.beginPath();
      ctx.roundRect(ox - ow / 2, oy - oh / 2, ow, oh, 12);
      ctx.stroke();
    } else if (ov.type === 'text' && ov.src) {
      const fontSize = Math.round((44 / 1080) * H * (ov.scale || 1));
      ctx.font = `800 ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const metrics = ctx.measureText(ov.src);
      const pw = metrics.width + fontSize * 1.1;
      const ph = fontSize * 1.6;
      ctx.fillStyle = 'rgba(11,9,12,0.75)';
      ctx.beginPath();
      ctx.roundRect(ox - pw / 2, oy - ph / 2, pw, ph, 14);
      ctx.fill();
      ctx.fillStyle = ov.color || '#FFFFFF';
      ctx.fillText(ov.src, ox, oy);
    }
    ctx.restore();
  }

  // 7. Word-synced Captions
  if (props.captionStyle?.enabled && props.captions && props.captions.length > 0) {
    const idx = props.captions.findIndex((c) => frame >= c.startFrame && frame <= c.endFrame);
    if (idx >= 0) {
      const slice = props.captions.slice(Math.max(0, idx - 2), Math.min(props.captions.length, idx + 3));
      const text = slice.map((s) => s.text).join(' ');
      const fontSize = Math.round(((props.captionStyle.fontSize || 42) / 1080) * H);
      ctx.save();
      ctx.font = `800 ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const cy =
        props.captionStyle.position === 'top'
          ? H * 0.1
          : props.captionStyle.position === 'center'
            ? H * 0.5
            : H * 0.89;
      const metrics = ctx.measureText(text);
      const bw = metrics.width + fontSize * 1.4;
      const bh = fontSize * 1.7;
      ctx.fillStyle = 'rgba(11,9,12,0.8)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - bw / 2, cy - bh / 2, bw, bh, 16);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(text, W / 2, cy);
      ctx.restore();
    }
  }
}

export async function exportCompositionClient(
  rawProps: EditProps,
  options: ExportOptions
): Promise<ExportResult> {
  const props = normalizeEditProps(rawProps);
  const { format, resolution, fps, gifLoop = true, onProgress } = options;

  onProgress?.(4, 'Loading source media…');

  const mainVideo = document.createElement('video');
  mainVideo.crossOrigin = 'anonymous';
  mainVideo.src = props.videoUrl;
  mainVideo.playsInline = true;
  mainVideo.muted = false;
  await new Promise<void>((resolve, reject) => {
    mainVideo.onloadeddata = () => resolve();
    mainVideo.onerror = () => reject(new Error('Failed to load source video for export'));
  });

  let webcamVideo: HTMLVideoElement | null = null;
  if (props.webcamTrack?.enabled && props.webcamTrack.url) {
    webcamVideo = document.createElement('video');
    webcamVideo.crossOrigin = 'anonymous';
    webcamVideo.src = props.webcamTrack.url;
    webcamVideo.muted = true;
    webcamVideo.playsInline = true;
    await new Promise<void>((resolve) => {
      webcamVideo!.onloadeddata = () => resolve();
      webcamVideo!.onerror = () => resolve();
    });
  }

  // GIF Export path (fast frame-by-frame quantized GIF89a)
  if (format === 'gif') {
    const baseDims = getAspectDimensions(props.canvasStyle?.aspectRatio ?? '16:9');
    const gifWidth = 640;
    const gifHeight = Math.round((baseDims.height / baseDims.width) * gifWidth);
    const canvas = document.createElement('canvas');
    canvas.width = gifWidth;
    canvas.height = gifHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    const encoder = new SimpleGifEncoder(gifWidth, gifHeight);
    encoder.start(gifLoop);

    const gifFps = Math.min(15, Math.max(6, fps));
    const totalSec = Math.min(20, props.videoDurationInFrames / 30); // cap GIF to 20s for browser RAM safety
    const totalFrames = Math.max(1, Math.floor(totalSec * gifFps));
    const delayCs = Math.round(100 / gifFps);

    for (let i = 0; i < totalFrames; i++) {
      const t = i / gifFps;
      mainVideo.currentTime = t;
      await new Promise<void>((r) => {
        mainVideo.onseeked = () => r();
      });
      if (webcamVideo) {
        webcamVideo.currentTime = t;
      }
      const remotionFrame = Math.round(t * 30);
      drawCompositionFrame(ctx, gifWidth, gifHeight, remotionFrame, 30, props, mainVideo, webcamVideo);
      const imgData = ctx.getImageData(0, 0, gifWidth, gifHeight);
      encoder.addFrame(imgData.data, delayCs);
      onProgress?.(Math.round(((i + 1) / totalFrames) * 95), `Encoding GIF frame ${i + 1}/${totalFrames}…`);
    }

    onProgress?.(100, 'Finalizing GIF…');
    return { blob: encoder.finish(), ext: 'gif', mimeType: 'image/gif' };
  }

  // MP4 / WebM Real-Time Mastered Export (1080p / 4K / 8K)
  const { width, height } = getTargetDimensions(props, resolution);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const canvasStream = canvas.captureStream(fps);

  // Wire Broadcast Audio Mastering chain into exported audio track
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const sourceNode = audioCtx.createMediaElementSource(mainVideo);

  const preset = props.audioProfile?.preset ?? 'broadcast';
  if (preset === 'raw') {
    sourceNode.connect(dest);
  } else {
    const hpf = audioCtx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.frequency.value = 90;
    const scoop = audioCtx.createBiquadFilter();
    scoop.type = 'peaking';
    scoop.frequency.value = 420;
    scoop.gain.value = -3.5;
    const presence = audioCtx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3800;
    presence.gain.value = preset === 'podcast' ? 3.2 : 2.2;
    const comp = audioCtx.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.ratio.value = 4;
    const lim = audioCtx.createDynamicsCompressor();
    lim.threshold.value = -1.0;
    lim.ratio.value = 20;

    sourceNode.connect(hpf);
    hpf.connect(scoop);
    scoop.connect(presence);
    presence.connect(comp);
    comp.connect(lim);
    lim.connect(dest);
  }

  const combined = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickExportMimeType();
  const bitrate = resolution === '8k' ? 45_000_000 : resolution === '4k' ? 24_000_000 : 12_000_000;
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(combined, {
    ...(mimeType ? { mimeType } : {}),
    videoBitsPerSecond: bitrate,
    audioBitsPerSecond: 192_000,
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const totalSec = props.videoDurationInFrames / 30;
  mainVideo.currentTime = 0;
  if (webcamVideo) webcamVideo.currentTime = 0;

  onProgress?.(10, `Rendering ${resolution.toUpperCase()} ${ext.toUpperCase()} with Broadcast Audio…`);

  const finished = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      audioCtx.close().catch(() => {});
      resolve(new Blob(chunks, { type: mimeType || 'video/mp4' }));
    };
  });

  recorder.start(500);
  await audioCtx.resume();
  await mainVideo.play();
  if (webcamVideo) await webcamVideo.play().catch(() => {});

  let rafId = 0;
  const pump = () => {
    const t = mainVideo.currentTime;
    const remotionFrame = Math.round(t * 30);
    const rate = getPlaybackRateAtFrame(remotionFrame, props.speedRegions);
    if (mainVideo.playbackRate !== rate) mainVideo.playbackRate = rate;

    drawCompositionFrame(ctx, width, height, remotionFrame, 30, props, mainVideo, webcamVideo);

    const pct = Math.min(98, Math.round((t / Math.max(0.1, totalSec)) * 90) + 8);
    onProgress?.(pct, `Rendering ${resolution.toUpperCase()} (${t.toFixed(1)}s / ${totalSec.toFixed(1)}s)…`);

    if (mainVideo.ended || t >= totalSec) {
      cancelAnimationFrame(rafId);
      mainVideo.pause();
      webcamVideo?.pause();
      if (recorder.state !== 'inactive') recorder.stop();
      return;
    }
    rafId = requestAnimationFrame(pump);
  };
  rafId = requestAnimationFrame(pump);

  const blob = await finished;
  onProgress?.(100, 'Export complete!');
  return { blob, ext, mimeType: mimeType || 'video/mp4' };
}
