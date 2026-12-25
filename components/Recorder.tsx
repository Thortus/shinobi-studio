'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { StudioShell } from '@/components/layout/StudioShell';
import { AudioMeter } from '@/components/recorder/AudioMeter';
import { SceneSwitcher, ObsScene } from '@/components/recorder/SceneSwitcher';
import { createStudioMicChain, MicChainHandle, MicPreset } from '@/lib/audio/mic-chain';
import {
  BackgroundMode,
  drawSegmentedWebcamFrame,
  getWebcamSegmenter,
} from '@/lib/video/webcam-segmentation';
import { openFloatingTeleprompter } from '@/lib/video/pip-teleprompter';
import { RecordingMarker } from '@/lib/types/edit';
import { supabase } from '@/lib/supabase';
import {
  Circle,
  Square,
  ZoomIn,
  Eye,
  EyeOff,
  Play,
  Pause,
  Sliders,
  Sparkles,
  CheckCircle2,
  Copy,
  Check,
  Wand2,
  Layers,
  Mic,
  FileText,
  Bookmark,
} from 'lucide-react';

function createVTT(text: string): Blob {
  const words = text.split(/\s+/).filter(Boolean);
  let vtt = 'WEBVTT\n\n';
  let t = 0;
  for (let i = 0; i < words.length; i += 5) {
    const chunk = words.slice(i, i + 5).join(' ');
    const start = new Date(t * 1000).toISOString().substring(11, 23);
    t += 3;
    const end = new Date(t * 1000).toISOString().substring(11, 23);
    vtt += `${start} --> ${end}\n${chunk}\n\n`;
  }
  return new Blob([vtt], { type: 'text/vtt' });
}

function pickBestMimeType(): string {
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4D401E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function extFromMime(mimeType: string): 'mp4' | 'webm' {
  return mimeType.toLowerCase().includes('mp4') ? 'mp4' : 'webm';
}

function createHiddenVideoElement(stream: MediaStream): HTMLVideoElement {
  const el = document.createElement('video');
  el.srcObject = stream;
  el.muted = true;
  el.playsInline = true;
  el.autoplay = true;
  el.setAttribute('aria-hidden', 'true');
  el.style.position = 'fixed';
  el.style.top = '0';
  el.style.left = '0';
  el.style.width = '1px';
  el.style.height = '1px';
  el.style.opacity = '0.001';
  el.style.pointerEvents = 'none';
  el.style.zIndex = '-1';
  document.body.appendChild(el);
  return el;
}

function disposeHiddenVideoElement(el: HTMLVideoElement | null) {
  if (!el) return;
  try {
    el.pause();
    el.srcObject = null;
    el.remove();
  } catch {
    // Ignore cleanup errors
  }
}

export default function Recorder() {
  const [title, setTitle] = useState('');
  const [scene, setScene] = useState<ObsScene>('combo');
  const sceneRef = useRef<ObsScene>('combo');
  const [camPosition, setCamPosition] = useState<
    'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
  >('bottom-right');
  const camPosRef = useRef(camPosition);
  const [camCustomPos, setCamCustomPos] = useState<{ x: number; y: number } | null>(null);
  const camCustomPosRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingCamRef = useRef(false);
  const [camShape, setCamShape] = useState<'circle' | 'rect'>('circle');
  const camShapeRef = useRef(camShape);
  const [bgMode, setBgMode] = useState<BackgroundMode>('none');
  const bgModeRef = useRef<BackgroundMode>('none');
  const [camZoom, setCamZoom] = useState(1.25);
  const camZoomRef = useRef(1.25);
  const [camOffsetY, setCamOffsetY] = useState(0);
  const camOffsetYRef = useRef(0);
  const [camSoftLight, setCamSoftLight] = useState(true);
  const camSoftLightRef = useRef(true);
  const [multiTrack, setMultiTrack] = useState(false);
  const [highBitrate, setHighBitrate] = useState(true);

  // Audio controls
  const [micPreset, setMicPreset] = useState<MicPreset>('broadcast');
  const [noiseGateDb, setNoiseGateDb] = useState(-62);
  const [meter, setMeter] = useState({ db: -60, normalized: 0, clipping: false, gateOpen: false });

  // Teleprompter
  const [script, setScript] = useState('');
  const [integratePrompter, setIntegratePrompter] = useState(true);
  const [showPrompter, setShowPrompter] = useState(false);
  const [prompterVisible, setPrompterVisible] = useState(true);
  const [prompterSpeed, setPrompterSpeed] = useState(0.8);
  const [prompterFontSize, setPrompterFontSize] = useState(32);
  const [prompterPaused, setPrompterPaused] = useState(false);
  const prompterRef = useRef<HTMLDivElement>(null);

  // Recording state
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const lastSpaceTapRef = useRef<number>(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [countdown, setCountdown] = useState<number | 'GO!' | null>(null);
  const [markers, setMarkers] = useState<RecordingMarker[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [createdVideoId, setCreatedVideoId] = useState<string | null>(null);
  const [shareLink, setShareLink] = useState('');
  const [copied, setCopied] = useState(false);
  const [localBlobUrl, setLocalBlobUrl] = useState<string | null>(null);
  const [localBlobExt, setLocalBlobExt] = useState<'mp4' | 'webm'>('mp4');
  const [errorMsg, setErrorMsg] = useState('');
  const [extensionReady, setExtensionReady] = useState(false);
  const pendingExtResolverRef = useRef<((events: RecordingMarker[]) => void) | null>(null);

  // Refs for streams & recorders
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micChainRef = useRef<MicChainHandle | null>(null);
  const mainRecorderRef = useRef<MediaRecorder | null>(null);
  const webcamRecorderRef = useRef<MediaRecorder | null>(null);
  const mainChunksRef = useRef<Blob[]>([]);
  const webcamChunksRef = useRef<Blob[]>([]);
  const animFrameRef = useRef<number | null>(null);
  const recordStartTimeRef = useRef<number>(0);
  const markersRef = useRef<RecordingMarker[]>([]);
  const segmenterRef = useRef<Awaited<ReturnType<typeof getWebcamSegmenter>>>(null);
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);
  useEffect(() => {
    camPosRef.current = camPosition;
  }, [camPosition]);
  useEffect(() => {
    camCustomPosRef.current = camCustomPos;
  }, [camCustomPos]);
  useEffect(() => {
    camShapeRef.current = camShape;
  }, [camShape]);
  useEffect(() => {
    camZoomRef.current = camZoom;
  }, [camZoom]);
  useEffect(() => {
    camOffsetYRef.current = camOffsetY;
  }, [camOffsetY]);
  useEffect(() => {
    camSoftLightRef.current = camSoftLight;
  }, [camSoftLight]);
  useEffect(() => {
    bgModeRef.current = bgMode;
    if (bgMode === 'blur' || bgMode === 'transparent') {
      getWebcamSegmenter().then((seg) => {
        segmenterRef.current = seg;
      });
    }
  }, [bgMode]);

  useEffect(() => {
    micChainRef.current?.setPreset(micPreset);
  }, [micPreset]);

  useEffect(() => {
    micChainRef.current?.setNoiseGateDb(noiseGateDb);
  }, [noiseGateDb]);

  // Auto-detect & communicate with ShinobiRise Auto-Zoom Chrome Extension
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window || !e.data) return;
      if (e.data.type === 'SHINOBI_EXTENSION_READY') {
        setExtensionReady(true);
      } else if (e.data.type === 'SHINOBI_RECORD_EVENTS') {
        const evs = Array.isArray(e.data.events) ? (e.data.events as RecordingMarker[]) : [];
        if (pendingExtResolverRef.current) {
          pendingExtResolverRef.current(evs);
          pendingExtResolverRef.current = null;
        }
      }
    };
    window.addEventListener('message', onMsg);
    window.postMessage({ type: 'SHINOBI_EXTENSION_PING' }, '*');
    return () => window.removeEventListener('message', onMsg);
  }, []);

  // Initialize live mic monitor + camera preview on mount
  useEffect(() => {
    let active = true;
    let meterInterval: number | null = null;

    const initDevices = async () => {
      try {
        const mic = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: false,
          },
        });
        if (!active) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }
        micStreamRef.current = mic;
        const chain = createStudioMicChain(mic, { preset: micPreset, noiseGateDb });
        micChainRef.current = chain;

        meterInterval = window.setInterval(() => {
          if (micChainRef.current) {
            setMeter(micChainRef.current.getMeterLevel());
          }
        }, 60);
      } catch {
        // User may not have granted mic yet
      }

      try {
        const cam = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        });
        if (!active) {
          cam.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = cam;
        disposeHiddenVideoElement(cameraVideoRef.current);
        const camEl = createHiddenVideoElement(cam);
        await camEl.play().catch(() => {});
        cameraVideoRef.current = camEl;
      } catch {
        // Camera optional
      }
    };

    initDevices();

    // Scratch canvases for segmentation
    scratchCanvasRef.current = document.createElement('canvas');
    maskCanvasRef.current = document.createElement('canvas');

    return () => {
      active = false;
      if (meterInterval) window.clearInterval(meterInterval);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      micChainRef.current?.dispose();
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      disposeHiddenVideoElement(screenVideoRef.current);
      disposeHiddenVideoElement(cameraVideoRef.current);
      screenVideoRef.current = null;
      cameraVideoRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live compositor loop (draws OBS scene preview & recording canvas)
  useEffect(() => {
    const draw = () => {
      const canvas = previewCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          ctx.fillStyle = '#0B090C';
          ctx.fillRect(0, 0, W, H);

          const screenVid = screenVideoRef.current;
          const camVid = cameraVideoRef.current;
          const hasScreen = screenVid && screenVid.readyState >= 2;
          const hasCam = camVid && camVid.readyState >= 2;
          const currentScene = sceneRef.current;

          const framing = {
            zoom: camZoomRef.current,
            offsetY: camOffsetYRef.current,
            softLight: camSoftLightRef.current,
          };

          if (currentScene === 'camera') {
            if (hasCam) {
              drawSegmentedWebcamFrame(
                ctx,
                camVid,
                0,
                0,
                W,
                H,
                bgModeRef.current,
                segmenterRef.current,
                scratchCanvasRef.current!,
                maskCanvasRef.current!,
                true,
                framing
              );
            }
          } else if (currentScene === 'split') {
            if (hasScreen) {
              ctx.drawImage(screenVid, 0, 0, W * 0.65, H);
            } else {
              ctx.fillStyle = '#141016';
              ctx.fillRect(0, 0, W * 0.65, H);
            }
            if (hasCam) {
              drawSegmentedWebcamFrame(
                ctx,
                camVid,
                W * 0.65,
                0,
                W * 0.35,
                H,
                bgModeRef.current,
                segmenterRef.current,
                scratchCanvasRef.current!,
                maskCanvasRef.current!,
                true,
                framing
              );
            }
          } else {
            // 'screen' or 'combo'
            if (hasScreen) {
              ctx.drawImage(screenVid, 0, 0, W, H);
            } else {
              // Standby studio backdrop
              const grad = ctx.createLinearGradient(0, 0, W, H);
              grad.addColorStop(0, '#141016');
              grad.addColorStop(1, '#1A0B12');
              ctx.fillStyle = grad;
              ctx.fillRect(0, 0, W, H);
              ctx.fillStyle = 'rgba(255,255,255,0.28)';
              ctx.font = '600 32px sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('Click "Start Recording" to select your screen or window', W / 2, H / 2);
            }

            // Draw webcam bubble in combo mode
            if (currentScene === 'combo' && hasCam) {
              const bubbleSize = Math.round(W * 0.19);
              const bh = camShapeRef.current === 'circle' ? bubbleSize : Math.round(bubbleSize * 0.68);
              const pad = 36;
              let bx = W - bubbleSize - pad;
              let by = H - bh - pad;
              if (camCustomPosRef.current) {
                bx = Math.max(0, Math.min(W - bubbleSize, Math.round(camCustomPosRef.current.x * W - bubbleSize / 2)));
                by = Math.max(0, Math.min(H - bh, Math.round(camCustomPosRef.current.y * H - bh / 2)));
              } else {
                if (camPosRef.current === 'bottom-left') bx = pad;
                if (camPosRef.current === 'top-left') {
                  bx = pad;
                  by = pad;
                }
                if (camPosRef.current === 'top-right') {
                  bx = W - bubbleSize - pad;
                  by = pad;
                }
              }

              ctx.save();
              if (bgModeRef.current !== 'transparent') {
                ctx.beginPath();
                if (camShapeRef.current === 'circle') {
                  ctx.arc(bx + bubbleSize / 2, by + bh / 2, bubbleSize / 2, 0, Math.PI * 2);
                } else {
                  ctx.roundRect(bx, by, bubbleSize, bh, 22);
                }
                ctx.clip();
              }
              drawSegmentedWebcamFrame(
                ctx,
                camVid,
                bx,
                by,
                bubbleSize,
                bh,
                bgModeRef.current,
                segmenterRef.current,
                scratchCanvasRef.current!,
                maskCanvasRef.current!,
                true,
                framing
              );
              ctx.restore();

              // Sleek studio border ring
              if (bgModeRef.current !== 'transparent') {
                ctx.save();
                ctx.strokeStyle = 'rgba(255,255,255,0.22)';
                ctx.lineWidth = 4;
                ctx.beginPath();
                if (camShapeRef.current === 'circle') {
                  ctx.arc(bx + bubbleSize / 2, by + bh / 2, bubbleSize / 2 - 2, 0, Math.PI * 2);
                } else {
                  ctx.roundRect(bx + 2, by + 2, bubbleSize - 4, bh - 4, 22);
                }
                ctx.stroke();
                ctx.restore();
              }
            }
          }
        }
      }
    };

    // Drive compositor at 30fps via a dedicated Web Worker so Chrome NEVER freezes
    // canvas recording when the user switches to another tab or application.
    let worker: Worker | null = null;
    let workerUrl: string | null = null;
    let fallbackRafId: number | null = null;

    try {
      const workerCode = `
        let timer = null;
        self.onmessage = (e) => {
          if (e.data === 'start') {
            if (timer) clearInterval(timer);
            timer = setInterval(() => self.postMessage(0), 1000 / 30);
          } else if (e.data === 'stop') {
            if (timer) { clearInterval(timer); timer = null; }
          }
        };
      `;
      workerUrl = URL.createObjectURL(new Blob([workerCode], { type: 'application/javascript' }));
      worker = new Worker(workerUrl);
      worker.onmessage = () => draw();
      worker.postMessage('start');
      draw();
    } catch {
      const loop = () => {
        draw();
        fallbackRafId = requestAnimationFrame(loop);
        animFrameRef.current = fallbackRafId;
      };
      fallbackRafId = requestAnimationFrame(loop);
      animFrameRef.current = fallbackRafId;
    }

    return () => {
      if (worker) {
        worker.postMessage('stop');
        worker.terminate();
      }
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      if (fallbackRafId) cancelAnimationFrame(fallbackRafId);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, []);

  // Elapsed timer during recording (pauses cleanly when recording is paused)
  useEffect(() => {
    if (!isRecording || isPaused) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording, isPaused]);

  // Teleprompter auto-scroll
  useEffect(() => {
    let raf: number;
    let last = performance.now();
    const step = (now: number) => {
      const dt = now - last;
      last = now;
      if (isRecording && showPrompter && !prompterPaused && prompterVisible && prompterRef.current) {
        prompterRef.current.scrollTop += prompterSpeed * dt * 0.03;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [isRecording, showPrompter, prompterPaused, prompterVisible, prompterSpeed]);

  const addZoomMarker = useCallback(() => {
    if (!isRecording) return;
    const timeSec = Math.max(0, (Date.now() - recordStartTimeRef.current) / 1000);
    const marker: RecordingMarker = { timeSec: Number(timeSec.toFixed(2)), type: 'zoom', x: 50, y: 50 };
    markersRef.current = [...markersRef.current, marker];
    setMarkers(markersRef.current);
  }, [isRecording]);

  const togglePauseRecording = useCallback(() => {
    const mainRec = mainRecorderRef.current;
    if (!mainRec) return;
    if (mainRec.state === 'recording') {
      mainRec.pause();
      if (webcamRecorderRef.current?.state === 'recording') webcamRecorderRef.current.pause();
      isPausedRef.current = true;
      setIsPaused(true);
    } else if (mainRec.state === 'paused') {
      mainRec.resume();
      if (webcamRecorderRef.current?.state === 'paused') webcamRecorderRef.current.resume();
      isPausedRef.current = false;
      setIsPaused(false);
    }
  }, []);

  // OBS Scene, Zoom Marker & Spacebar Pause / Double-Space Stop Hotkeys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space' && isRecording) {
        e.preventDefault();
        const now = Date.now();
        if (now - lastSpaceTapRef.current < 420) {
          // Double-Space -> Stop & Save recording!
          lastSpaceTapRef.current = 0;
          stopRecording();
        } else {
          // Single-Space -> Pause / Resume recording!
          lastSpaceTapRef.current = now;
          togglePauseRecording();
        }
        return;
      }

      const k = e.key.toLowerCase();
      if (k === '1') setScene('screen');
      else if (k === '2') setScene('combo');
      else if (k === '3') setScene('split');
      else if (k === '4') setScene('camera');
      else if (k === 'c') {
        setScene((prev) => (prev === 'camera' ? 'combo' : 'camera'));
      } else if (k === 's') {
        setScene((prev) => (prev === 'screen' ? 'combo' : 'screen'));
      } else if (k === 'b') {
        setScene((prev) => (prev === 'split' ? 'combo' : 'split'));
      } else if (k === 'z' && isRecording) {
        addZoomMarker();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRecording, addZoomMarker, togglePauseRecording]);

  const uploadBlob = async (blob: Blob, ext: string, labelTitle: string) => {
    // 1. Try Supabase signed upload first
    try {
      const signRes = await fetch('/api/sign-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: labelTitle, ext }),
      });
      if (signRes.ok) {
        const { fileName, token, publicUrl } = await signRes.json();
        const cleanMime =
          ext === 'vtt' ? 'text/vtt' : ext === 'mp4' ? 'video/mp4' : 'video/webm';
        const { error } = await supabase.storage
          .from('videos')
          .uploadToSignedUrl(fileName, token, blob, {
            contentType: cleanMime,
            upsert: false,
          });
        if (!error) return { fileName, publicUrl };
      }
    } catch {
      // Fall through to local disk upload when Supabase is paused/offline
    }

    // 2. Automatic local-first fallback (/api/local-upload -> public/uploads/)
    const form = new FormData();
    form.append('file', blob, `recording.${ext}`);
    form.append('title', labelTitle);
    form.append('ext', ext);
    const localRes = await fetch('/api/local-upload', {
      method: 'POST',
      body: form,
    });
    if (!localRes.ok) {
      const errBody = await localRes.json().catch(() => ({}));
      throw new Error(errBody.error || 'Upload failed');
    }
    return (await localRes.json()) as { fileName: string; publicUrl: string };
  };

  const selectScreenStream = async (): Promise<MediaStream> => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      throw new Error(
        'Screen capture is not supported in this embedded browser. Open http://localhost:3000/record in Chrome, Arc, or Safari.'
      );
    }

    // Try high-res video first (without display audio, which throws "Not supported" on macOS/Safari/some Chromium builds)
    try {
      return await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 3840 },
          height: { ideal: 2160 },
          frameRate: { ideal: 60 },
        },
        audio: false,
      });
    } catch (firstErr) {
      // If user explicitly cancelled the picker, rethrow immediately
      if (firstErr instanceof DOMException && firstErr.name === 'NotAllowedError') {
        throw firstErr;
      }
      // Fallback to simplest universal getDisplayMedia({ video: true })
      try {
        return await navigator.mediaDevices.getDisplayMedia({ video: true });
      } catch (secondErr) {
        if (secondErr instanceof DOMException && secondErr.name === 'NotSupportedError') {
          throw new Error(
            'This browser/webview does not support screen capture (NotSupportedError). Open http://localhost:3000/record in Chrome, Arc, or Safari.'
          );
        }
        throw secondErr;
      }
    }
  };

  const previewScreen = async () => {
    setErrorMsg('');
    try {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      const display = await selectScreenStream();
      screenStreamRef.current = display;
      disposeHiddenVideoElement(screenVideoRef.current);
      const sVid = createHiddenVideoElement(display);
      await sVid.play();
      screenVideoRef.current = sVid;

      display.getVideoTracks()[0]?.addEventListener('ended', () => {
        screenStreamRef.current = null;
        disposeHiddenVideoElement(screenVideoRef.current);
        screenVideoRef.current = null;
        if (mainRecorderRef.current?.state === 'recording') {
          stopRecording();
        }
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not capture screen');
    }
  };

  const startRecording = async () => {
    setErrorMsg('');
    setCreatedVideoId(null);
    setShareLink('');
    markersRef.current = [];
    setMarkers([]);

    try {
      // Request display media if scene needs screen and we don't already have a live preview stream
      if (scene !== 'camera' && (!screenStreamRef.current || !screenStreamRef.current.active)) {
        const display = await selectScreenStream();
        screenStreamRef.current = display;
        disposeHiddenVideoElement(screenVideoRef.current);
        const sVid = createHiddenVideoElement(display);
        await sVid.play();
        screenVideoRef.current = sVid;

        display.getVideoTracks()[0]?.addEventListener('ended', () => {
          stopRecording();
        });
      }

      // Clean 3-2-1 countdown, then completely hide overlay & wait 250ms BEFORE starting recorder
      // so neither the countdown nor "GO!" ever appear in the recorded video
      for (const step of [3, 2, 1] as const) {
        setCountdown(step);
        await new Promise((r) => setTimeout(r, 700));
      }
      setCountdown(null);
      await new Promise((r) => setTimeout(r, 260));

      // Build main recording stream
      // If multiTrack is enabled and scene is combo, record clean screen track + separate webcam track!
      const useCleanScreenTrack = multiTrack && scene === 'combo' && screenStreamRef.current;
      const baseVideoTrack = useCleanScreenTrack
        ? screenStreamRef.current!.getVideoTracks()[0]
        : previewCanvasRef.current!.captureStream(30).getVideoTracks()[0];

      const mainStream = new MediaStream([baseVideoTrack]);

      // Attach processed Studio Mic audio
      const processedAudioTrack = micChainRef.current?.outputStream.getAudioTracks()[0];
      if (processedAudioTrack) {
        mainStream.addTrack(processedAudioTrack);
      } else if (micStreamRef.current?.getAudioTracks()[0]) {
        mainStream.addTrack(micStreamRef.current.getAudioTracks()[0]);
      }

      const mimeType = pickBestMimeType();
      const bitrate = highBitrate ? 16_000_000 : 8_000_000;

      mainChunksRef.current = [];
      const mainRec = new MediaRecorder(mainStream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: bitrate,
        audioBitsPerSecond: 192_000,
      });
      mainRec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) mainChunksRef.current.push(e.data);
      };
      mainRecorderRef.current = mainRec;

      // Optional separate webcam track for Recordly-style decoupled post-editing
      webcamChunksRef.current = [];
      if (useCleanScreenTrack && cameraStreamRef.current) {
        const camRec = new MediaRecorder(cameraStreamRef.current, {
          ...(mimeType ? { mimeType } : {}),
          videoBitsPerSecond: 4_000_000,
        });
        camRec.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) webcamChunksRef.current.push(e.data);
        };
        webcamRecorderRef.current = camRec;
        camRec.start(1000);
      } else {
        webcamRecorderRef.current = null;
      }

      mainRec.start(1000);
      recordStartTimeRef.current = Date.now();
      setElapsedSec(0);
      isPausedRef.current = false;
      setIsPaused(false);
      setIsRecording(true);
      window.postMessage({ type: 'SHINOBI_RECORD_START' }, '*');
      if (integratePrompter && script.trim()) setShowPrompter(true);
    } catch (err) {
      setCountdown(null);
      setErrorMsg(err instanceof Error ? err.message : 'Could not start recording');
    }
  };

  const stopRecording = () => {
    const mainRec = mainRecorderRef.current;
    if (!mainRec || mainRec.state === 'inactive') return;

    setIsRecording(false);
    isPausedRef.current = false;
    setIsPaused(false);
    setShowPrompter(false);
    const totalDurationSec = Math.max(1, elapsedSec || Math.round((Date.now() - recordStartTimeRef.current) / 1000));

    const finishUpload = async () => {
      setUploading(true);
      setUploadStage('Collecting auto-zoom clicks…');
      try {
        // Pull captured clicks & 3s-hold ultra-zooms automatically from Chrome Extension (if installed)
        const extEvents = await new Promise<RecordingMarker[]>((resolve) => {
          const timer = window.setTimeout(() => {
            pendingExtResolverRef.current = null;
            resolve([]);
          }, 450);
          pendingExtResolverRef.current = (evs) => {
            window.clearTimeout(timer);
            resolve(evs);
          };
          window.postMessage({ type: 'SHINOBI_RECORD_STOP' }, '*');
        });

        const mergedMarkers = [...markersRef.current, ...extEvents].sort(
          (a, b) => a.timeSec - b.timeSec
        );
        markersRef.current = mergedMarkers;
        setMarkers(mergedMarkers);

        setUploadStage('Finalizing recording…');
        const mainMime = mainRec.mimeType || 'video/webm';
        const mainExt = extFromMime(mainMime);
        const mainBlob = new Blob(mainChunksRef.current, { type: mainMime });
        if (mainBlob.size === 0) throw new Error('Empty recording buffer');

        const blobUrl = URL.createObjectURL(mainBlob);
        setLocalBlobUrl(blobUrl);
        setLocalBlobExt(mainExt);

        const finalTitle = title.trim() || `Studio Recording ${new Date().toLocaleDateString()}`;
        setUploadStage('Saving main video track…');
        const mainUpload = await uploadBlob(mainBlob, mainExt, finalTitle);

        let webcamFileName: string | undefined;
        let webcamPublicUrl: string | undefined;
        if (webcamChunksRef.current.length > 0) {
          setUploadStage('Saving decoupled webcam track…');
          const camMime = webcamRecorderRef.current?.mimeType || mainMime;
          const camExt = extFromMime(camMime);
          const camBlob = new Blob(webcamChunksRef.current, { type: camMime });
          if (camBlob.size > 0) {
            const camUpload = await uploadBlob(camBlob, camExt, `${finalTitle}-webcam`);
            webcamFileName = camUpload.fileName;
            webcamPublicUrl = camUpload.publicUrl;
          }
        }

        if (script.trim()) {
          setUploadStage('Saving script captions…');
          const vttBlob = createVTT(script.trim());
          await uploadBlob(vttBlob, 'vtt', `${finalTitle}-vtt`).catch(() => {});
        }

        setUploadStage('Saving project to Studio…');
        const saveRes = await fetch('/api/save-video', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: finalTitle,
            fileName: mainUpload.fileName,
            publicUrl: mainUpload.publicUrl,
            webcamFileName,
            webcamPublicUrl,
            duration: totalDurationSec,
            markers: markersRef.current,
          }),
        });
        if (!saveRes.ok) throw new Error('Failed to save video metadata');
        const saved = await saveRes.json();

        setCreatedVideoId(saved.id);
        setShareLink(`${window.location.origin}/v/${saved.id}`);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setUploading(false);
        setUploadStage('');
        screenStreamRef.current?.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
        disposeHiddenVideoElement(screenVideoRef.current);
        screenVideoRef.current = null;
      }
    };

    const camRec = webcamRecorderRef.current;
    mainRec.onstop = () => {
      if (camRec && camRec.state !== 'inactive') {
        camRec.onstop = () => finishUpload();
        camRec.stop();
      } else {
        finishUpload();
      }
    };
    mainRec.stop();
  };

  const formatTimer = (s: number) => {
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`;
  };

  return (
    <StudioShell
      fullWidth
      rightSlot={
        isRecording ? (
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-mono font-bold">
              <span className={`w-2 h-2 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-rose-500 animate-pulse'}`} />
              {isPaused ? 'PAUSED' : 'REC'} {formatTimer(elapsedSec)}
            </span>
            <button
              onClick={addZoomMarker}
              className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              title="Press Z while recording"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              Mark Zoom (Z) · {markers.length}
            </button>
          </div>
        ) : null
      }
    >
      {/* Countdown Overlay */}
      {countdown !== null && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center">
          <div className="text-8xl font-black tracking-tight text-white animate-pulse">
            {countdown}
          </div>
        </div>
      )}

      {/* Floating Native Teleprompter (Fixed crisp white text in both Light & Dark mode + Always-On-Top PiP button) */}
      {showPrompter && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 w-full max-w-3xl px-4 z-40 flex flex-col items-center gap-3">
          <div
            className="backdrop-blur-xl rounded-full px-5 py-2.5 flex flex-wrap items-center justify-center gap-4 shadow-2xl"
            style={{ backgroundColor: 'rgba(14, 11, 18, 0.96)', border: '1px solid rgba(255,255,255,0.18)', color: '#FFFFFF' }}
          >
            <button
              onClick={() => setPrompterVisible((v) => !v)}
              className="p-2 rounded-full cursor-pointer"
              style={{ backgroundColor: 'rgba(255,255,255,0.12)', color: '#FFFFFF' }}
              title="Hide/Show text"
            >
              {prompterVisible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setPrompterPaused((p) => !p)}
              className="p-2 rounded-full cursor-pointer"
              style={{ backgroundColor: '#A52A3A', color: '#FFFFFF' }}
              title="Play / Pause scroll"
            >
              {prompterPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase" style={{ color: '#C7BFD0' }}>
                Speed
              </span>
              <input
                type="range"
                min="0.2"
                max="3.0"
                step="0.1"
                value={prompterSpeed}
                onChange={(e) => setPrompterSpeed(parseFloat(e.target.value))}
                className="w-24 studio-range"
              />
              <span className="text-xs font-mono font-bold w-8" style={{ color: '#FFFFFF' }}>
                {prompterSpeed.toFixed(1)}x
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase" style={{ color: '#C7BFD0' }}>
                Size
              </span>
              <input
                type="range"
                min="20"
                max="52"
                step="2"
                value={prompterFontSize}
                onChange={(e) => setPrompterFontSize(parseInt(e.target.value, 10))}
                className="w-16 studio-range"
              />
            </div>
            <button
              type="button"
              onClick={async () => {
                await openFloatingTeleprompter(script, prompterSpeed);
                setShowPrompter(false);
              }}
              className="px-3 py-1.5 rounded-full text-[11px] font-semibold cursor-pointer"
              style={{ backgroundColor: '#A52A3A', color: '#FFFFFF' }}
              title="Float always-on-top over Instagram, PDF, Word, etc. (never recorded when sharing a Tab/Window)"
            >
              Float Over Apps (PiP)
            </button>
          </div>

          {prompterVisible && (
            <div
              className="w-full h-[32vh] backdrop-blur-md rounded-3xl overflow-hidden shadow-2xl"
              style={{ backgroundColor: 'rgba(11, 9, 12, 0.92)', border: '1px solid rgba(255,255,255,0.18)' }}
            >
              {script.trim() ? (
                <div
                  ref={prompterRef}
                  className="h-full overflow-y-auto p-8 pb-[25vh] text-center font-semibold leading-relaxed scrollbar-hide"
                  style={{ fontSize: `${prompterFontSize}px`, color: '#FFFFFF' }}
                >
                  {script.split('\n').map((line, i) => (
                    <p key={i} className="mb-6" style={{ color: '#FFFFFF' }}>
                      {line || '\u00A0'}
                    </p>
                  ))}
                </div>
              ) : (
                <div className="h-full p-6 flex flex-col justify-center gap-3">
                  <p className="text-xs font-mono uppercase tracking-wider text-center" style={{ color: '#C7BFD0' }}>
                    Paste your script here to start reading
                  </p>
                  <textarea
                    value={script}
                    onChange={(e) => setScript(e.target.value)}
                    rows={4}
                    placeholder="Type or paste your teleprompter script…"
                    className="w-full p-4 rounded-2xl text-base resize-none focus:outline-none"
                    style={{
                      backgroundColor: '#141016',
                      border: '1px solid rgba(255,255,255,0.18)',
                      color: '#FFFFFF',
                    }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div className="max-w-7xl w-full mx-auto px-5 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: OBS Live Monitor + Scene Switcher + Record Controls */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={isRecording}
              placeholder="Recording title (e.g. Q4 Brand Audit — ShinobiRise)"
              className="flex-1 px-4 py-3 rounded-2xl bg-[#141016] border border-white/[0.08] text-white placeholder-[#9E95A6]/60 text-sm font-medium focus:outline-none focus:border-[#A52A3A] transition"
            />
          </div>

          {/* Live 16:9 Scene Monitor (Drag webcam bubble freely anywhere in Combo mode!) */}
          <div
            className="relative aspect-video w-full rounded-3xl overflow-hidden bg-black border border-white/10 shadow-2xl select-none"
            onMouseDown={(e) => {
              if (scene !== 'combo') return;
              const rect = e.currentTarget.getBoundingClientRect();
              isDraggingCamRef.current = true;
              const x = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
              const y = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / rect.height));
              setCamCustomPos({ x, y });
            }}
            onMouseMove={(e) => {
              if (!isDraggingCamRef.current || scene !== 'combo') return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = Math.max(0.08, Math.min(0.92, (e.clientX - rect.left) / rect.width));
              const y = Math.max(0.08, Math.min(0.92, (e.clientY - rect.top) / rect.height));
              setCamCustomPos({ x, y });
            }}
            onMouseUp={() => {
              isDraggingCamRef.current = false;
            }}
            onMouseLeave={() => {
              isDraggingCamRef.current = false;
            }}
          >
            <canvas
              ref={previewCanvasRef}
              width={1920}
              height={1080}
              className={`w-full h-full object-contain ${scene === 'combo' ? 'cursor-grab active:cursor-grabbing' : ''}`}
            />
            {scene === 'combo' && (
              <span className="pointer-events-none absolute bottom-3 left-4 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur border border-white/10 text-[10px] font-mono text-white/75">
                Drag anywhere on preview to move camera
              </span>
            )}
            <div className="absolute top-4 left-4 flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur border border-white/10 text-[10px] font-mono uppercase tracking-wider text-white">
                {scene.toUpperCase()}
              </span>
              {multiTrack && scene === 'combo' && (
                <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 backdrop-blur border border-sky-500/30 text-[10px] font-mono uppercase tracking-wider text-sky-300">
                  Multi-track Active
                </span>
              )}
              {highBitrate && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 backdrop-blur border border-emerald-500/30 text-[10px] font-mono uppercase tracking-wider text-emerald-300">
                  4K Ultra-Zoom Ready
                </span>
              )}
              {extensionReady && (
                <span className="px-2.5 py-1 rounded-lg bg-fuchsia-500/20 backdrop-blur border border-fuchsia-400/40 text-[10px] font-mono uppercase tracking-wider text-fuchsia-200">
                  Auto-Zoom Extension Active
                </span>
              )}
            </div>
          </div>

          {/* OBS Scene Switcher */}
          <div className="bg-[#141016] border border-white/[0.08] rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-2">
                <Layers className="w-3.5 h-3.5 text-[#A52A3A]" />
                OBS Live Scenes
              </span>
              <span className="text-[11px] text-[#9E95A6]">
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono">C</kbd> Cam Full ↔ Bubble ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono">S</kbd> Screen Only ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono">B</kbd> Split ·{' '}
                <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-white font-mono">Z</kbd> Zoom
              </span>
            </div>
            <SceneSwitcher scene={scene} onChange={setScene} />
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#141016] border border-white/[0.08] rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              {!isRecording ? (
                <>
                  <button
                    onClick={startRecording}
                    disabled={uploading}
                    className="px-6 py-3.5 rounded-2xl bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-40 text-white font-semibold text-sm flex items-center gap-2.5 shadow-lg shadow-[#A52A3A]/25 transition cursor-pointer"
                  >
                    <Circle className="w-4 h-4 fill-current" />
                    Start Recording
                  </button>
                  {scene !== 'camera' && (
                    <button
                      type="button"
                      onClick={previewScreen}
                      disabled={uploading}
                      className="px-4 py-3.5 rounded-2xl bg-[#1D1720] hover:bg-white/10 border border-white/10 text-white font-semibold text-xs flex items-center gap-2 transition cursor-pointer"
                    >
                      Select Screen
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={togglePauseRecording}
                    className="px-4 py-3.5 rounded-2xl bg-[#1D1720] hover:bg-white/10 border border-white/15 text-white font-semibold text-xs flex items-center gap-2 transition cursor-pointer"
                    title="Press Space once to Pause/Resume"
                  >
                    {isPaused ? <Play className="w-4 h-4 text-[#A52A3A]" /> : <Pause className="w-4 h-4 text-[#A52A3A]" />}
                    {isPaused ? 'Resume (Space)' : 'Pause (Space)'}
                  </button>
                  <button
                    onClick={stopRecording}
                    className="px-6 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm flex items-center gap-2.5 shadow-lg shadow-rose-600/30 transition cursor-pointer"
                    title="Double-tap Space to Stop & Save"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    Stop &amp; Save ({formatTimer(elapsedSec)})
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowPrompter((prev) => !prev);
                  setPrompterVisible(true);
                }}
                className={`px-4 py-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                  showPrompter
                    ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                    : 'bg-[#1D1720] hover:bg-white/10 border-white/10 text-white'
                }`}
              >
                <FileText className="w-4 h-4 text-[#A52A3A]" />
                {showPrompter ? 'Hide Teleprompter' : 'Teleprompter'}
              </button>

              {isRecording && (
                <>
                  <button
                    type="button"
                    onClick={() => setScene((prev) => (prev === 'camera' ? 'combo' : 'camera'))}
                    className={`px-4 py-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                      scene === 'camera'
                        ? 'bg-[#A52A3A] border-[#A52A3A] text-white'
                        : 'bg-[#1D1720] hover:bg-white/10 border-white/10 text-white'
                    }`}
                    title="Press C to toggle Camera Fullscreen ↔ Screen + Bubble"
                  >
                    {scene === 'camera' ? 'Back to Screen + Cam (C)' : 'Cam Fullscreen (C)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setScene((prev) => (prev === 'screen' ? 'combo' : 'screen'))}
                    className={`px-4 py-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 transition cursor-pointer ${
                      scene === 'screen'
                        ? 'bg-[#A52A3A] border-[#A52A3A] text-white'
                        : 'bg-[#1D1720] hover:bg-white/10 border-white/10 text-white'
                    }`}
                    title="Press S to toggle Screen Only ↔ Screen + Bubble"
                  >
                    {scene === 'screen' ? 'Show Cam Bubble (S)' : 'Screen Only (S)'}
                  </button>

                  <button
                    onClick={addZoomMarker}
                    className="px-4 py-3.5 rounded-2xl bg-[#1D1720] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-2 cursor-pointer"
                  >
                    <Bookmark className="w-4 h-4 text-[#A52A3A]" />
                    Zoom Marker ({markers.length})
                  </button>
                </>
              )}
            </div>

            {uploading && (
              <div className="flex items-center gap-2.5 text-xs text-amber-300 font-medium">
                <div className="w-4 h-4 border-2 border-amber-400/30 border-t-amber-400 rounded-full animate-spin" />
                {uploadStage}
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs">
              {errorMsg}
            </div>
          )}

          {/* Post-Recording Success Banner */}
          {createdVideoId && (
            <div className="p-5 rounded-3xl bg-emerald-500/10 border border-emerald-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold text-white">Recording saved to ShinobiRise Studio!</h3>
                  <p className="text-xs text-emerald-200/80">
                    {markers.length > 0
                      ? `${markers.length} zoom markers captured — ready to polish in the Studio Editor.`
                      : 'Open in Studio to add Recordly frames, Ultra Zooms, Click Effects & 4K MP4 export.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(shareLink);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="px-3.5 py-2.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
                <Link
                  href={`/edit/${createdVideoId}`}
                  className="px-4 py-2.5 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-[#A52A3A]/20"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Open in Studio
                </Link>
              </div>
            </div>
          )}

          {localBlobUrl && !uploading && (
            <div className="bg-[#141016] border border-white/[0.08] rounded-3xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Instant Local Playback Preview</span>
                <a
                  href={localBlobUrl}
                  download={`${title || 'shinobi-recording'}.${localBlobExt}`}
                  className="text-sky-400 hover:underline font-medium"
                >
                  Download raw .{localBlobExt} backup
                </a>
              </div>
              <video
                src={localBlobUrl}
                controls
                className="w-full aspect-video rounded-2xl bg-black border border-white/10"
              />
            </div>
          )}
        </div>

        {/* RIGHT: Studio Audio Mixer, Webcam Background Removal & Teleprompter */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Audio Chain Card */}
          <div className="bg-[#141016] border border-white/[0.08] rounded-3xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-2">
                <Mic className="w-3.5 h-3.5 text-[#A52A3A]" />
                Studio Mic Chain
              </h2>
              <span className="text-[10px] font-mono text-emerald-400">HPF · EQ · COMP · LIM</span>
            </div>

            <AudioMeter {...meter} />

            <div className="grid grid-cols-3 gap-1.5">
              {(['raw', 'broadcast', 'podcast'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setMicPreset(p)}
                  className={`py-2 rounded-xl text-xs font-semibold capitalize border transition cursor-pointer ${
                    micPreset === p
                      ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                      : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6] hover:text-white'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-[#9E95A6] mb-1">
                <span>Noise Gate Threshold</span>
                <span className="font-mono text-white">{noiseGateDb} dB</span>
              </div>
              <input
                type="range"
                min={-75}
                max={-24}
                step={1}
                value={noiseGateDb}
                onChange={(e) => setNoiseGateDb(Number(e.target.value))}
                className="w-full studio-range"
              />
            </div>
          </div>

          {/* Camera & Multi-Track Card */}
          <div className="bg-[#141016] border border-white/[0.08] rounded-3xl p-5 flex flex-col gap-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-[#A52A3A]" />
              Camera &amp; Capture
            </h2>

            <div>
              <span className="text-[11px] text-[#9E95A6] block mb-2">Webcam Background</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'none', label: 'Normal' },
                    { id: 'blur', label: 'AI Blur' },
                    { id: 'transparent', label: 'Remove BG' },
                    { id: 'chroma', label: 'Green Screen' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBgMode(opt.id)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                      bgMode === opt.id
                        ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                        : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[11px] text-[#9E95A6] block mb-1.5">Position</span>
                <select
                  value={camPosition}
                  onChange={(e) => {
                    setCamCustomPos(null);
                    setCamPosition(
                      e.target.value as 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'
                    );
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B090C] border border-white/10 text-xs text-white"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                </select>
              </div>
              <div>
                <span className="text-[11px] text-[#9E95A6] block mb-1.5">Shape</span>
                <select
                  value={camShape}
                  onChange={(e) => setCamShape(e.target.value as 'circle' | 'rect')}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B090C] border border-white/10 text-xs text-white"
                >
                  <option value="circle">Circle</option>
                  <option value="rect">Rounded Rect</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-[#9E95A6] mb-1">
                  <span>Face Zoom</span>
                  <span className="font-mono text-white">{camZoom.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.05}
                  value={camZoom}
                  onChange={(e) => setCamZoom(Number(e.target.value))}
                  className="w-full studio-range"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[#9E95A6] mb-1">
                  <span>Vertical Frame</span>
                  <span className="font-mono text-white">{Math.round(camOffsetY * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={-0.25}
                  max={0.25}
                  step={0.02}
                  value={camOffsetY}
                  onChange={(e) => setCamOffsetY(Number(e.target.value))}
                  className="w-full studio-range"
                />
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 text-xs text-[#F5F2F7] cursor-pointer">
              <span>
                <span className="font-semibold block">Studio Soft Light</span>
                <span className="text-[11px] text-[#9E95A6]">Subtle brightness &amp; contrast polish</span>
              </span>
              <input
                type="checkbox"
                checked={camSoftLight}
                onChange={(e) => setCamSoftLight(e.target.checked)}
                className="w-4 h-4 accent-[#A52A3A]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-[#F5F2F7] cursor-pointer pt-1">
              <span>
                <span className="font-semibold block">Multi-Track Webcam</span>
                <span className="text-[11px] text-[#9E95A6]">Move &amp; zoom-react bubble after recording</span>
              </span>
              <input
                type="checkbox"
                checked={multiTrack}
                onChange={(e) => setMultiTrack(e.target.checked)}
                disabled={isRecording}
                className="w-4 h-4 accent-[#A52A3A]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs text-[#F5F2F7] cursor-pointer">
              <span>
                <span className="font-semibold block">Ultra-Zoom High Bitrate (16 Mbps)</span>
                <span className="text-[11px] text-[#9E95A6]">Keeps 4x–6x zooms razor sharp</span>
              </span>
              <input
                type="checkbox"
                checked={highBitrate}
                onChange={(e) => setHighBitrate(e.target.checked)}
                disabled={isRecording}
                className="w-4 h-4 accent-[#A52A3A]"
              />
            </label>
          </div>

          {/* Teleprompter Card */}
          <div className="bg-[#141016] border border-white/[0.08] rounded-3xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-[#A52A3A]" />
                Teleprompter Script
              </h2>
              <label className="flex items-center gap-1.5 text-[11px] text-[#9E95A6] cursor-pointer">
                <input
                  type="checkbox"
                  checked={integratePrompter}
                  onChange={(e) => setIntegratePrompter(e.target.checked)}
                  className="accent-[#A52A3A]"
                />
                Auto-open
              </label>
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={4}
              placeholder="Paste your talking points or audit script here…"
              className="w-full p-3 rounded-2xl bg-[#0B090C] border border-white/10 text-xs text-white placeholder-[#9E95A6]/50 focus:outline-none focus:border-[#A52A3A] resize-none"
            />
            {script.trim() && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="flex items-center gap-1.5 text-[11px] text-[#9E95A6]">
                  <Sparkles className="w-3.5 h-3.5 text-[#A52A3A]" />
                  Auto-generates VTT captions
                </span>
                <button
                  type="button"
                  onClick={() => openFloatingTeleprompter(script, prompterSpeed)}
                  className="px-3 py-1.5 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Float Over Apps (PiP)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </StudioShell>
  );
}
