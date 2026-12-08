'use client';

import { useState, useEffect, use, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { StudioShell } from '@/components/layout/StudioShell';
import { RemotionPlayer } from '@/components/remotion/RemotionPlayer';
import { ManualTimeline } from '@/components/studio/ManualTimeline';
import { FrameInspector } from '@/components/studio/FrameInspector';
import { ZoomInspector } from '@/components/studio/ZoomInspector';
import { ExportModal } from '@/components/studio/ExportModal';
import { ThumbnailPicker } from '@/components/studio/ThumbnailPicker';
import { loadAllLocalMeta } from '@/lib/storage/video-meta';
import { PlayerRef } from '@remotion/player';
import {
  EditProps,
  Overlay,
  ClipSegment,
  ZoomRegion,
  ClickEffect,
  SpeedRegion,
  Chapter,
  RecordingMarker,
  BrandPreset,
  DEFAULT_CANVAS_STYLE,
  DEFAULT_CROP,
  DEFAULT_WEBCAM_TRACK,
  DEFAULT_AUDIO_PROFILE,
  DEFAULT_CAPTION_STYLE,
  normalizeEditProps,
} from '@/lib/types/edit';
import {
  BUILTIN_BRAND_PRESETS,
  loadLocalBrandPresets,
  saveLocalBrandPreset,
} from '@/lib/presets/wallpapers';
import { detectSoundSegments } from '@/lib/audio-analysis';
import Link from 'next/link';
import {
  Save,
  Download,
  Frame,
  ZoomIn,
  Camera,
  Layers,
  Mic,
  Bookmark,
  Sparkles,
  Type,
  Square,
  ArrowRight,
  EyeOff,
  Gauge,
  Upload,
  Check,
  ExternalLink,
  Trash2,
  Captions,
  Undo2,
  Redo2,
  Keyboard,
} from 'lucide-react';

type InspectorTab = 'frame' | 'zoom' | 'webcam' | 'overlays' | 'audio' | 'share';

interface VideoRecord {
  id: string;
  title: string;
  video_url: string;
  webcam_url?: string | null;
  duration?: number;
  markers?: RecordingMarker[];
  edit_props?: Partial<EditProps> | null;
  cta_label?: string | null;
  cta_url?: string | null;
  thumbnail_url?: string | null;
}

interface EditorSnapshot {
  clips: ClipSegment[];
  overlays: Overlay[];
  zooms: ZoomRegion[];
  clickEffects: ClickEffect[];
  speedRegions: SpeedRegion[];
}

export default function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [video, setVideo] = useState<VideoRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<InspectorTab>('frame');
  const [videoDuration, setVideoDuration] = useState(30);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [pickTargetMode, setPickTargetMode] = useState<'zoom' | 'click' | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [selectedZoomId, setSelectedZoomId] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [scriptForCaptions, setScriptForCaptions] = useState('');
  const [audioStatusMsg, setAudioStatusMsg] = useState('');
  const [editorToast, setEditorToast] = useState<string | null>(null);
  const [brandPresets, setBrandPresets] = useState<BrandPreset[]>(BUILTIN_BRAND_PRESETS);

  const notifyEditor = (msg: string) => {
    setEditorToast(msg);
    window.setTimeout(() => setEditorToast(null), 3200);
  };

  // Core EditProps state
  const [clips, setClips] = useState<ClipSegment[]>([]);
  const [overlays, setOverlays] = useState<Overlay[]>([]);
  const [canvasStyle, setCanvasStyle] = useState(DEFAULT_CANVAS_STYLE);
  const [crop, setCrop] = useState(DEFAULT_CROP);
  const [zooms, setZooms] = useState<ZoomRegion[]>([]);
  const [clickEffects, setClickEffects] = useState<ClickEffect[]>([]);
  const [speedRegions, setSpeedRegions] = useState<SpeedRegion[]>([]);
  const [webcamTrack, setWebcamTrack] = useState(DEFAULT_WEBCAM_TRACK);
  const [audioProfile, setAudioProfile] = useState(DEFAULT_AUDIO_PROFILE);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [bgMusicUrl, setBgMusicUrl] = useState<string | null>(null);
  const [bgMusicVolume, setBgMusicVolume] = useState<number>(0.18);
  const [uploadingMusic, setUploadingMusic] = useState(false);
  const [captions, setCaptions] = useState<EditProps['captions']>([]);
  const [captionStyle, setCaptionStyle] = useState(DEFAULT_CAPTION_STYLE);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [ctaLabel, setCtaLabel] = useState('Book a Free Strategy Call');
  const [ctaUrl, setCtaUrl] = useState('https://calendly.com/drcabrerap/30min');
  const [thumbnailUrl, setThumbnailUrl] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Undo / Redo history stack
  const [undoStack, setUndoStack] = useState<EditorSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<EditorSnapshot[]>([]);

  const pushHistory = () => {
    const snap: EditorSnapshot = {
      clips: [...clips],
      overlays: [...overlays],
      zooms: [...zooms],
      clickEffects: [...clickEffects],
      speedRegions: [...speedRegions],
    };
    setUndoStack((prev) => [...prev.slice(-29), snap]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevSnap = undoStack[undoStack.length - 1];
    const currentSnap: EditorSnapshot = {
      clips: [...clips],
      overlays: [...overlays],
      zooms: [...zooms],
      clickEffects: [...clickEffects],
      speedRegions: [...speedRegions],
    };
    setRedoStack((r) => [...r.slice(-29), currentSnap]);
    setUndoStack((u) => u.slice(0, -1));
    setClips(prevSnap.clips);
    setOverlays(prevSnap.overlays);
    setZooms(prevSnap.zooms);
    setClickEffects(prevSnap.clickEffects);
    setSpeedRegions(prevSnap.speedRegions);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextSnap = redoStack[redoStack.length - 1];
    const currentSnap: EditorSnapshot = {
      clips: [...clips],
      overlays: [...overlays],
      zooms: [...zooms],
      clickEffects: [...clickEffects],
      speedRegions: [...speedRegions],
    };
    setUndoStack((u) => [...u.slice(-29), currentSnap]);
    setRedoStack((r) => r.slice(0, -1));
    setClips(nextSnap.clips);
    setOverlays(nextSnap.overlays);
    setZooms(nextSnap.zooms);
    setClickEffects(nextSnap.clickEffects);
    setSpeedRegions(nextSnap.speedRegions);
  };

  const playerRef = useRef<PlayerRef>(null);

  useEffect(() => {
    const custom = loadLocalBrandPresets();
    if (custom.length > 0) {
      setBrandPresets([...custom, ...BUILTIN_BRAND_PRESETS]);
    }
  }, []);

  // Load video & latest saved edit state via unified /api/videos/[id]
  useEffect(() => {
    const load = async () => {
      const res = await fetch(`/api/videos/${id}`);
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const record = (await res.json()) as VideoRecord;
      setVideo(record);
      const dur = record.duration && record.duration > 0 ? record.duration : 30;
      setVideoDuration(dur);

      const savedProps: Partial<EditProps> | null = record.edit_props || null;

      const norm = normalizeEditProps({
        ...(savedProps || {}),
        videoUrl: record.video_url,
        videoDurationInFrames: Math.round(dur * 30),
      });

      setClips(
        norm.clips && norm.clips.length > 0
          ? norm.clips
          : [{ startFrame: 0, endFrame: norm.videoDurationInFrames, durationInFrames: norm.videoDurationInFrames }]
      );
      setOverlays(norm.overlays);
      setCanvasStyle(norm.canvasStyle!);
      setCrop(norm.crop!);

      // Auto-populate Zooms (normal + 3s-hold Ultra Zoom) & Click Effects from recording markers if none saved yet
      if (norm.zooms && norm.zooms.length > 0) {
        setZooms(norm.zooms);
        setClickEffects(norm.clickEffects || []);
      } else if (Array.isArray(record.markers) && record.markers.length > 0) {
        const zoomMarkers = record.markers.filter((m) => m.type === 'zoom');
        const autoZooms: ZoomRegion[] = zoomMarkers.map((m, idx) => {
          const start = Math.max(0, Math.round(m.timeSec * 30) - 8);
          const durFrames = Math.round((m.durationSec ?? (m.mode === 'ultra' ? 3.5 : 2.4)) * 30);
          const scale = m.scale ?? (m.mode === 'ultra' ? 4.5 : 2.0);
          return {
            id: `marker-zoom-${idx}-${Date.now()}`,
            startFrame: start,
            endFrame: Math.min(norm.videoDurationInFrames, start + Math.max(30, durFrames)),
            scale,
            x: m.x ?? 50,
            y: m.y ?? 50,
            easing: scale >= 3 ? 'ultra' : 'smooth',
            motionBlur: true,
          };
        });
        const autoClicks: ClickEffect[] = zoomMarkers.map((m, idx) => ({
          id: `marker-click-${idx}-${Date.now()}`,
          frame: Math.max(0, Math.round(m.timeSec * 30)),
          x: m.x ?? 50,
          y: m.y ?? 50,
          style: m.mode === 'ultra' ? 'spotlight' : 'ripple',
          color: m.mode === 'ultra' ? '#D946EF' : '#A52A3A',
          sound: true,
        }));
        setZooms(autoZooms);
        setClickEffects(norm.clickEffects && norm.clickEffects.length > 0 ? norm.clickEffects : autoClicks);
      } else {
        setClickEffects(norm.clickEffects || []);
      }
      setSpeedRegions(norm.speedRegions || []);
      setWebcamTrack({
        ...norm.webcamTrack!,
        url: norm.webcamTrack?.url || record.webcam_url || null,
      });
      setAudioProfile(norm.audioProfile!);
      setAudioUrl(norm.audioUrl ?? null);
      setBgMusicUrl(norm.bgMusicUrl ?? null);
      setBgMusicVolume(norm.bgMusicVolume ?? 0.18);
      setCaptions(norm.captions || []);
      setCaptionStyle(norm.captionStyle!);
      setChapters(norm.chapters || []);
      setCtaLabel(record.cta_label || norm.ctaLabel || 'Book a Free Strategy Call');
      setCtaUrl(record.cta_url || norm.ctaUrl || 'https://calendly.com/drcabrerap/30min');
      const localMeta = loadAllLocalMeta()[record.id];
      setThumbnailUrl(record.thumbnail_url || localMeta?.thumbnail_url || null);
      setLoading(false);
    };

    load();
  }, [id]);

  // Listen for live Chrome Extension click-event imports via postMessage
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'SHINOBI_IMPORT_CLICKS' && Array.isArray(e.data.events)) {
        importClickEvents(e.data.events);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoDuration]);

  const totalDurationInFrames = useMemo(() => {
    if (clips.length > 0) {
      return Math.max(30, clips.reduce((acc, c) => acc + Math.max(1, c.durationInFrames), 0));
    }
    return Math.max(30, Math.round(videoDuration * 30));
  }, [clips, videoDuration]);

  const editProps: EditProps = useMemo(
    () => ({
      videoUrl: video?.video_url || '',
      overlays,
      audioUrl,
      audioStartFrame: 0,
      bgMusicUrl,
      bgMusicVolume,
      videoDurationInFrames: totalDurationInFrames,
      clips,
      canvasStyle,
      crop,
      zooms,
      clickEffects,
      speedRegions,
      webcamTrack,
      audioProfile,
      captions,
      captionStyle,
      chapters,
      ctaLabel,
      ctaUrl,
    }),
    [
      video?.video_url,
      overlays,
      audioUrl,
      bgMusicUrl,
      bgMusicVolume,
      totalDurationInFrames,
      clips,
      canvasStyle,
      crop,
      zooms,
      clickEffects,
      speedRegions,
      webcamTrack,
      audioProfile,
      captions,
      captionStyle,
      chapters,
      ctaLabel,
      ctaUrl,
    ]
  );

  const importClickEvents = (events: { timeSec: number; x: number; y: number }[]) => {
    const maxF = totalDurationInFrames;
    const newClicks: ClickEffect[] = events.map((ev, i) => ({
      id: `ext-click-${Date.now()}-${i}`,
      frame: Math.max(0, Math.min(maxF - 10, Math.round(ev.timeSec * 30))),
      x: ev.x,
      y: ev.y,
      style: 'ripple',
      color: '#A52A3A',
      sound: true,
    }));
    const newZooms: ZoomRegion[] = events.map((ev, i) => {
      const start = Math.max(0, Math.round(ev.timeSec * 30) - 8);
      return {
        id: `ext-zoom-${Date.now()}-${i}`,
        startFrame: start,
        endFrame: Math.min(maxF, start + 75),
        scale: 2.2,
        x: ev.x,
        y: ev.y,
        easing: 'smooth',
        motionBlur: true,
      };
    });
    setClickEffects((prev) => [...prev, ...newClicks]);
    setZooms((prev) => [...prev, ...newZooms]);
  };

  const handleSave = async () => {
    if (!video) return;
    setIsSaving(true);
    try {
      await fetch(`/api/videos/${video.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          edit_props: editProps,
          cta_label: ctaLabel,
          cta_url: ctaUrl,
        }),
      });

      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSeek = (frame: number) => {
    setCurrentFrame(frame);
    playerRef.current?.seekTo(frame);
  };

  const handleSplitClip = (frame: number) => {
    const idx = clips.findIndex((c) => frame > c.startFrame + 10 && frame < c.endFrame - 10);
    if (idx === -1) return;
    pushHistory();
    const target = clips[idx];
    const first: ClipSegment = {
      startFrame: target.startFrame,
      endFrame: frame,
      durationInFrames: frame - target.startFrame,
    };
    const second: ClipSegment = {
      startFrame: frame,
      endFrame: target.endFrame,
      durationInFrames: target.endFrame - frame,
    };
    const next = [...clips];
    next.splice(idx, 1, first, second);
    setClips(next);
  };

  const handleAutoRemoveSilences = async () => {
    if (!video?.video_url) return;
    setIsAnalyzing(true);
    try {
      const segments = await detectSoundSegments(video.video_url, undefined, -40, 0.4, 0.6);
      if (segments.length > 0) {
        const mapped: ClipSegment[] = segments.map((s) => {
          const startFrame = Math.max(0, Math.round(s.start * 30));
          const endFrame = Math.max(startFrame + 1, Math.round(s.end * 30));
          return {
            startFrame,
            endFrame,
            durationInFrames: endFrame - startFrame,
          };
        });
        setClips(mapped);
      }
    } catch (e) {
      console.error('Silence removal failed:', e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAddZoom = (scale: number) => {
    pushHistory();
    const start = Math.max(0, currentFrame);
    const end = Math.min(totalDurationInFrames, start + 90);
    const z: ZoomRegion = {
      id: `zoom-${Date.now()}`,
      startFrame: start,
      endFrame: Math.max(start + 20, end),
      scale,
      x: 50,
      y: 50,
      easing: scale >= 3 ? 'ultra' : 'smooth',
      motionBlur: true,
    };
    setZooms((prev) => [...prev, z]);
    setSelectedZoomId(z.id);
    setPickTargetMode('zoom');
  };

  const handleAddClickEffect = (style: ClickEffect['style']) => {
    pushHistory();
    const ce: ClickEffect = {
      id: `click-${Date.now()}`,
      frame: currentFrame,
      x: 50,
      y: 50,
      style,
      color: '#A52A3A',
      sound: true,
    };
    setClickEffects((prev) => [...prev, ce]);
  };

  const handlePickPoint = (xPct: number, yPct: number) => {
    if (pickTargetMode === 'zoom') {
      const targetId = selectedZoomId || zooms[zooms.length - 1]?.id;
      if (targetId) {
        let targetZoom: ZoomRegion | undefined;
        setZooms((prev) =>
          prev.map((z) => {
            if (z.id === targetId) {
              targetZoom = { ...z, x: xPct, y: yPct };
              return targetZoom;
            }
            return z;
          })
        );
        // Immediately seek to peak zoom (+16 frames inside the zoom region) so the user SEES the zoom instantly!
        const existing = zooms.find((z) => z.id === targetId);
        if (existing) {
          const peakFrame = Math.min(
            existing.endFrame - 2,
            existing.startFrame + Math.min(18, Math.floor((existing.endFrame - existing.startFrame) / 2))
          );
          handleSeek(peakFrame);
        }
      }
      setPickTargetMode(null);
    } else if (pickTargetMode === 'click') {
      pushHistory();
      const ce: ClickEffect = {
        id: `click-${Date.now()}`,
        frame: currentFrame,
        x: xPct,
        y: yPct,
        style: 'ripple',
        color: '#A52A3A',
        sound: true,
      };
      setClickEffects((prev) => [...prev, ce]);
      setPickTargetMode(null);
    }
  };

  const handleUploadBgMusic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !video) return;
    setUploadingMusic(true);
    setAudioStatusMsg('Uploading background audio…');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'mp3';
      const signRes = await fetch('/api/sign-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: `${video.title}-bgm`, ext }),
      });
      if (!signRes.ok) {
        // Fallback to instant local ObjectURL if storage upload fails
        const localUrl = URL.createObjectURL(file);
        setBgMusicUrl(localUrl);
        setAudioStatusMsg('Background audio loaded locally (ready to preview & export).');
        return;
      }
      const { fileName, token, publicUrl } = await signRes.json();
      const { error } = await supabase.storage
        .from('videos')
        .uploadToSignedUrl(fileName, token, file, { contentType: file.type || 'audio/mpeg' });
      if (error) throw new Error(error.message);
      setBgMusicUrl(publicUrl);
      setAudioStatusMsg('Background music uploaded and linked!');
    } catch (err) {
      setAudioStatusMsg(err instanceof Error ? err.message : 'Background audio upload failed');
    } finally {
      setUploadingMusic(false);
    }
  };

  const handleAddOverlay = (type: Overlay['type']) => {
    pushHistory();
    const ov: Overlay = {
      id: `ov-${Date.now()}`,
      type,
      src: type === 'text' ? 'Key Highlight' : type === 'arrow' ? 'Look here' : '',
      startFrame: currentFrame,
      duration: 90,
      x: 50,
      y: 50,
      width: type === 'blur' || type === 'box' ? 24 : undefined,
      height: type === 'blur' || type === 'box' ? 12 : undefined,
      scale: 1,
      color: '#A52A3A',
      blurAmount: 18,
      animation: 'pop-in',
    };
    setOverlays((prev) => [...prev, ov]);
  };

  const handleAddSpeed = (rate: SpeedRegion['rate']) => {
    pushHistory();
    const sr: SpeedRegion = {
      id: `speed-${Date.now()}`,
      startFrame: currentFrame,
      endFrame: Math.min(totalDurationInFrames, currentFrame + 120),
      rate,
    };
    setSpeedRegions((prev) => [...prev, sr]);
  };

  const handleGenerateCaptions = async () => {
    if (!video) return;
    setIsTranscribing(true);
    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoUrl: video.video_url,
          scriptText: scriptForCaptions,
          durationSec: videoDuration,
          fps: 30,
        }),
      });
      const data = await res.json();
      if (Array.isArray(data.words) && data.words.length > 0) {
        setCaptions(data.words);
        setCaptionStyle((prev) => ({ ...prev, enabled: true }));
        notifyEditor(`Synced ${data.words.length} caption words!`);
      } else if (data.message) {
        setAudioStatusMsg(data.message);
        notifyEditor(data.message);
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleStudioAiVoice = async () => {
    if (!video) return;
    setAudioStatusMsg('Checking Studio Voice Mastering…');
    const res = await fetch('/api/enhance-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoUrl: video.video_url }),
    });
    const data = await res.json();
    if (data.audioDataUrl) {
      setAudioUrl(data.audioDataUrl);
      setAudioProfile((p) => ({ ...p, preset: 'studio-ai' }));
      setAudioStatusMsg('Studio AI Voice applied!');
      notifyEditor('Studio AI Voice applied!');
    } else {
      const msg = data.message || 'Broadcast Mastering active.';
      setAudioStatusMsg(msg);
      notifyEditor(msg);
    }
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.events)) {
          importClickEvents(parsed.events);
        }
      } catch {
        // invalid json
      }
    };
    reader.readAsText(file);
  };

  // Editor Keyboard Shortcuts (Space, S, Z, Shift+Z, C, Arrows, Cmd+Z/Shift+Z, Cmd+S)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape' && showShortcuts) {
        e.preventDefault();
        setShowShortcuts(false);
        return;
      }
      if (exportOpen) return; // Never trigger editor hotkeys or stack modals while ExportModal is open

      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (meta && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        playerRef.current?.toggle();
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSplitClip(currentFrame);
      } else if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleAddZoom(e.shiftKey ? 4.2 : 1.8);
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleAddClickEffect('ripple');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(Math.min(totalDurationInFrames, currentFrame + (e.shiftKey ? 1 : 15)));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(Math.max(0, currentFrame - (e.shiftKey ? 1 : 15)));
      } else if (e.key === '?') {
        setShowShortcuts((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentFrame, totalDurationInFrames, clips, zooms, overlays, clickEffects, speedRegions, undoStack, redoStack, exportOpen, showShortcuts]);

  if (loading) {
    return (
      <StudioShell fullWidth>
        <div className="flex-1 flex items-center justify-center">
          <div className="w-8 h-8 border-2 border-[#A52A3A]/30 border-t-[#A52A3A] rounded-full animate-spin" />
        </div>
      </StudioShell>
    );
  }

  if (!video) {
    return (
      <StudioShell>
        <div className="max-w-lg mx-auto py-24 text-center">
          <h1 className="text-xl font-bold text-white mb-2">Recording not found</h1>
          <Link href="/dashboard" className="text-sm text-[#A52A3A] hover:underline">
            Return to Dashboard
          </Link>
        </div>
      </StudioShell>
    );
  }

  const TABS: { id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'frame', label: 'Frame', icon: Frame },
    { id: 'zoom', label: 'Zoom', icon: ZoomIn },
    { id: 'webcam', label: 'Cam', icon: Camera },
    { id: 'overlays', label: 'Tools', icon: Layers },
    { id: 'audio', label: 'Audio', icon: Mic },
    { id: 'share', label: 'Loom', icon: Bookmark },
  ];

  return (
    <StudioShell
      fullWidth
      rightSlot={
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden md:flex items-center gap-1 bg-[#141016] p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              aria-label="Undo"
              className="p-1.5 rounded-lg text-[#9E95A6] hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              title="Undo (Cmd+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              aria-label="Redo"
              className="p-1.5 rounded-lg text-[#9E95A6] hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer"
              title="Redo (Cmd+Shift+Z)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setExportOpen(false);
                setShowShortcuts((v) => !v);
              }}
              aria-label="Keyboard shortcuts"
              className="p-1.5 rounded-lg text-[#9E95A6] hover:text-white hover:bg-white/10 cursor-pointer"
              title="Keyboard Shortcuts (?)"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#141016] hover:bg-[#1D1720] border border-white/10 text-xs text-[#9E95A6] hover:text-white cursor-pointer transition whitespace-nowrap">
            <Upload className="w-3.5 h-3.5" />
            Import Clicks
            <input type="file" accept="application/json" onChange={handleImportJsonFile} className="hidden" />
          </label>

          <a
            href={`/v/${video.id}`}
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#141016] hover:bg-[#1D1720] border border-white/10 text-xs text-white transition whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#9E95A6]" />
            Share
          </a>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#1D1720] hover:bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {savedToast ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" /> Saved
              </>
            ) : (
              <>
                <Save className="w-3.5 h-3.5" /> {isSaving ? 'Saving…' : 'Save'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowShortcuts(false);
              setExportOpen(true);
            }}
            className="px-3 sm:px-4 py-1.5 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-[#A52A3A]/25 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Export MP4 / GIF</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      }
    >
      <div className="flex-1 flex flex-col-reverse lg:flex-row gap-4 p-3 sm:p-4 max-w-[1680px] w-full mx-auto min-w-0">
        {/* LEFT INSPECTOR SIDEBAR (renders below preview on mobile for instant video visibility) */}
        <aside className="w-full lg:w-[340px] shrink-0 bg-[#141016] border border-white/[0.08] rounded-3xl flex flex-col overflow-hidden lg:max-h-[82vh]">
          <div className="grid grid-cols-6 border-b border-white/[0.08] bg-[#0B090C]/60 p-1.5 gap-1">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center py-2 rounded-xl text-[10px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[#A52A3A] text-white shadow'
                      : 'text-[#9E95A6] hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 mb-0.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="p-4 overflow-y-auto flex-1">
            {activeTab === 'frame' && (
              <FrameInspector
                canvasStyle={canvasStyle}
                crop={crop}
                brandPresets={brandPresets}
                panMode={panMode}
                onTogglePanMode={() => {
                  setPickTargetMode(null);
                  setPanMode((v) => !v);
                }}
                onChangeStyle={(u) => setCanvasStyle((prev) => ({ ...prev, ...u }))}
                onChangeCrop={(u) => setCrop((prev) => ({ ...prev, ...u }))}
                onApplyPreset={(preset) => {
                  setCanvasStyle(preset.canvasStyle);
                  if (preset.webcamTrack) {
                    setWebcamTrack((prev) => ({ ...prev, ...preset.webcamTrack }));
                  }
                  if (preset.audioProfile) {
                    setAudioProfile((prev) => ({ ...prev, ...preset.audioProfile }));
                  }
                }}
                onSavePreset={(name) => {
                  const next = saveLocalBrandPreset({
                    id: `custom-${Date.now()}`,
                    name,
                    canvasStyle,
                    webcamTrack,
                    audioProfile,
                    ctaLabel,
                    ctaUrl,
                  });
                  setBrandPresets([...next, ...BUILTIN_BRAND_PRESETS]);
                }}
              />
            )}

            {activeTab === 'zoom' && (
              <ZoomInspector
                zooms={zooms}
                clickEffects={clickEffects}
                selectedZoomId={selectedZoomId}
                currentFrame={currentFrame}
                pickTargetMode={pickTargetMode}
                onSetPickTargetMode={setPickTargetMode}
                onAddZoom={handleAddZoom}
                onSelectZoom={setSelectedZoomId}
                onUpdateZoom={(zid, updates) =>
                  setZooms((prev) => prev.map((z) => (z.id === zid ? { ...z, ...updates } : z)))
                }
                onRemoveZoom={(zid) => setZooms((prev) => prev.filter((z) => z.id !== zid))}
                onAddClickEffect={handleAddClickEffect}
                onRemoveClickEffect={(cid) =>
                  setClickEffects((prev) => prev.filter((c) => c.id !== cid))
                }
              />
            )}

            {activeTab === 'webcam' && (
              <div className="flex flex-col gap-4 text-xs">
                {!webcamTrack.url ? (
                  <div className="p-4 rounded-2xl bg-[#0B090C] border border-white/10 text-[#9E95A6]">
                    No separate webcam track attached to this recording. Record with{' '}
                    <strong className="text-white">Multi-Track Webcam</strong> enabled in `/record` to move, resize, and zoom-react your webcam bubble here.
                  </div>
                ) : (
                  <>
                    <label className="flex items-center justify-between text-white font-semibold cursor-pointer">
                      <span>Show Webcam Overlay</span>
                      <input
                        type="checkbox"
                        checked={webcamTrack.enabled}
                        onChange={(e) =>
                          setWebcamTrack((prev) => ({ ...prev, enabled: e.target.checked }))
                        }
                        className="accent-[#A52A3A]"
                      />
                    </label>

                    <div>
                      <span className="text-[#9E95A6] block mb-1.5">Corner Position</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['bottom-right', 'bottom-left', 'top-right', 'top-left'] as const).map(
                          (pos) => (
                            <button
                              key={pos}
                              type="button"
                              onClick={() => setWebcamTrack((prev) => ({ ...prev, position: pos }))}
                              className={`py-2 rounded-xl border capitalize cursor-pointer ${
                                webcamTrack.position === pos
                                  ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                                  : 'bg-[#0B090C] border-white/10 text-[#9E95A6]'
                              }`}
                            >
                              {pos.replace('-', ' ')}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[#9E95A6] mb-1">
                        <span>Bubble Size</span>
                        <span className="font-mono text-white">{webcamTrack.size}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={36}
                        value={webcamTrack.size}
                        onChange={(e) =>
                          setWebcamTrack((prev) => ({ ...prev, size: Number(e.target.value) }))
                        }
                        className="w-full studio-range"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[#9E95A6] mb-1">
                        <span>Roundness (50% = Circle)</span>
                        <span className="font-mono text-white">{webcamTrack.roundness}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        value={webcamTrack.roundness}
                        onChange={(e) =>
                          setWebcamTrack((prev) => ({ ...prev, roundness: Number(e.target.value) }))
                        }
                        className="w-full studio-range"
                      />
                    </div>

                    <label className="flex items-center justify-between text-white cursor-pointer">
                      <span>Mirror Webcam</span>
                      <input
                        type="checkbox"
                        checked={webcamTrack.mirror}
                        onChange={(e) =>
                          setWebcamTrack((prev) => ({ ...prev, mirror: e.target.checked }))
                        }
                        className="accent-[#A52A3A]"
                      />
                    </label>

                    <label className="flex items-center justify-between text-white cursor-pointer">
                      <span>React to Zooms (Auto-shrink)</span>
                      <input
                        type="checkbox"
                        checked={webcamTrack.reactToZoom}
                        onChange={(e) =>
                          setWebcamTrack((prev) => ({ ...prev, reactToZoom: e.target.checked }))
                        }
                        className="accent-[#A52A3A]"
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {activeTab === 'overlays' && (
              <div className="flex flex-col gap-5 text-xs">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
                    Add Annotations &amp; Privacy Blur
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleAddOverlay('text')}
                      className="py-2.5 rounded-xl bg-[#0B090C] hover:bg-white/10 border border-white/10 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Type className="w-3.5 h-3.5 text-[#A52A3A]" /> Text
                    </button>
                    <button
                      onClick={() => handleAddOverlay('arrow')}
                      className="py-2.5 rounded-xl bg-[#0B090C] hover:bg-white/10 border border-white/10 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5 text-[#A52A3A]" /> Arrow
                    </button>
                    <button
                      onClick={() => handleAddOverlay('box')}
                      className="py-2.5 rounded-xl bg-[#0B090C] hover:bg-white/10 border border-white/10 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 text-amber-400" /> Highlight Box
                    </button>
                    <button
                      onClick={() => handleAddOverlay('blur')}
                      className="py-2.5 rounded-xl bg-[#0B090C] hover:bg-white/10 border border-white/10 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5 text-sky-400" /> Privacy Blur
                    </button>
                  </div>
                </div>

                {overlays.length > 0 && (
                  <div className="flex flex-col gap-2">
                    {overlays.map((ov) => (
                      <div
                        key={ov.id}
                        className="p-3 rounded-xl bg-[#0B090C] border border-white/10 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="uppercase font-mono text-[10px] text-[#A52A3A] font-bold">
                            {ov.type}
                          </span>
                          <button
                            onClick={() => setOverlays((prev) => prev.filter((o) => o.id !== ov.id))}
                            className="text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                        {(ov.type === 'text' || ov.type === 'arrow') && (
                          <input
                            type="text"
                            value={ov.src}
                            onChange={(e) =>
                              setOverlays((prev) =>
                                prev.map((o) => (o.id === ov.id ? { ...o, src: e.target.value } : o))
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg bg-[#141016] border border-white/10 text-white"
                          />
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[10px] text-[#9E95A6]">
                            X: {ov.x}%
                            <input
                              type="range"
                              min={5}
                              max={95}
                              value={ov.x}
                              onChange={(e) =>
                                setOverlays((prev) =>
                                  prev.map((o) =>
                                    o.id === ov.id ? { ...o, x: Number(e.target.value) } : o
                                  )
                                )
                              }
                              className="w-full studio-range"
                            />
                          </label>
                          <label className="text-[10px] text-[#9E95A6]">
                            Y: {ov.y}%
                            <input
                              type="range"
                              min={5}
                              max={95}
                              value={ov.y}
                              onChange={(e) =>
                                setOverlays((prev) =>
                                  prev.map((o) =>
                                    o.id === ov.id ? { ...o, y: Number(e.target.value) } : o
                                  )
                                )
                              }
                              className="w-full studio-range"
                            />
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Speed Ramps */}
                <div className="pt-4 border-t border-white/[0.08]">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1.5 mb-2">
                    <Gauge className="w-3.5 h-3.5" />
                    Speed Ramps at Playhead
                  </span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {([0.5, 1.5, 2, 3, 4] as const).map((rate) => (
                      <button
                        key={rate}
                        onClick={() => handleAddSpeed(rate)}
                        className="py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-200 font-mono font-bold cursor-pointer"
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Auto Silence Cut */}
                <div className="pt-4 border-t border-white/[0.08]">
                  <button
                    onClick={handleAutoRemoveSilences}
                    disabled={isAnalyzing}
                    className="w-full py-2.5 rounded-xl bg-[#1D1720] hover:bg-white/10 border border-white/10 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#A52A3A]" />
                    {isAnalyzing ? 'Analyzing Silences…' : 'Auto-Cut Dead Silences'}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'audio' && (
              <div className="flex flex-col gap-5 text-xs">
                {/* Audio Quality Status Badge */}
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-300 block">
                      Audio Quality
                    </span>
                    <span className="text-xs font-semibold text-white capitalize">
                      {audioProfile.preset} · {audioProfile.normalizeLufs ? '-14 LUFS Mastered' : 'Unnormalized'}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200">
                    48kHz
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
                    Mastering Profile (Applied on Export)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['raw', 'broadcast', 'podcast'] as const).map((p) => (
                      <button
                        key={p}
                        onClick={() => setAudioProfile((prev) => ({ ...prev, preset: p }))}
                        className={`py-2 rounded-xl border capitalize font-semibold cursor-pointer ${
                          audioProfile.preset === p
                            ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                            : 'bg-[#0B090C] border-white/10 text-[#9E95A6]'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between text-white cursor-pointer">
                  <span>Normalize to -14 LUFS</span>
                  <input
                    type="checkbox"
                    checked={audioProfile.normalizeLufs}
                    onChange={(e) =>
                      setAudioProfile((prev) => ({ ...prev, normalizeLufs: e.target.checked }))
                    }
                    className="accent-[#A52A3A]"
                  />
                </label>

                <button
                  onClick={handleStudioAiVoice}
                  className="w-full py-2.5 rounded-xl bg-[#A52A3A]/20 hover:bg-[#A52A3A]/30 border border-[#A52A3A]/50 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#A52A3A]" />
                  Run Studio AI Voice Isolation
                </button>

                {audioStatusMsg && (
                  <p className="text-[11px] text-[#9E95A6] bg-[#0B090C] p-3 rounded-xl border border-white/10">
                    {audioStatusMsg}
                  </p>
                )}

                {/* Background Music Bed */}
                <div className="pt-4 border-t border-white/[0.08] flex flex-col gap-2.5">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6]">
                    Background Music / Audio Bed
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 py-2 px-3 rounded-xl bg-[#0B090C] hover:bg-white/10 border border-white/10 text-white font-semibold text-center cursor-pointer">
                      {uploadingMusic
                        ? 'Uploading…'
                        : bgMusicUrl
                          ? 'Replace Background Audio'
                          : '+ Upload MP3 / WAV'}
                      <input
                        type="file"
                        accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg"
                        onChange={handleUploadBgMusic}
                        className="hidden"
                      />
                    </label>
                    {bgMusicUrl && (
                      <button
                        type="button"
                        onClick={() => setBgMusicUrl(null)}
                        className="p-2 rounded-xl bg-rose-500/15 text-rose-300 cursor-pointer"
                        title="Remove background music"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {bgMusicUrl && (
                    <div>
                      <div className="flex justify-between text-[11px] text-[#9E95A6] mb-1">
                        <span>Background Music Volume</span>
                        <span className="font-mono text-white">{Math.round(bgMusicVolume * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bgMusicVolume}
                        onChange={(e) => setBgMusicVolume(Number(e.target.value))}
                        className="w-full studio-range"
                      />
                    </div>
                  )}
                </div>

                {/* Word-Synced Captions */}
                <div className="pt-4 border-t border-white/[0.08] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1.5">
                      <Captions className="w-3.5 h-3.5 text-[#A52A3A]" />
                      Word-Synced Captions
                    </span>
                    <input
                      type="checkbox"
                      checked={captionStyle.enabled}
                      onChange={(e) =>
                        setCaptionStyle((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="accent-[#A52A3A]"
                    />
                  </div>

                  <textarea
                    value={scriptForCaptions}
                    onChange={(e) => setScriptForCaptions(e.target.value)}
                    rows={3}
                    placeholder="Optional script text (or leave empty to auto-transcribe with Whisper API)…"
                    className="w-full p-2.5 rounded-xl bg-[#0B090C] border border-white/10 text-white placeholder-[#9E95A6]/50 resize-none"
                  />

                  <button
                    onClick={handleGenerateCaptions}
                    disabled={isTranscribing}
                    className="w-full py-2 rounded-xl bg-[#1D1720] hover:bg-white/10 border border-white/10 text-white font-semibold cursor-pointer"
                  >
                    {isTranscribing
                      ? 'Generating Captions…'
                      : `Generate Captions (${captions?.length || 0} words)`}
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'share' && (
              <div className="flex flex-col gap-5 text-xs">
                <ThumbnailPicker
                  videoId={video.id}
                  videoUrl={video.video_url}
                  title={video.title}
                  currentFrame={currentFrame}
                  currentThumbnailUrl={thumbnailUrl}
                  onThumbnailSaved={setThumbnailUrl}
                />

                <div className="pt-4 border-t border-white/[0.08]">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
                    Share Page CTA Button (/v/{video.id.slice(0, 6)}…)
                  </span>
                  <input
                    type="text"
                    value={ctaLabel}
                    onChange={(e) => setCtaLabel(e.target.value)}
                    placeholder="CTA Button Label"
                    className="w-full px-3 py-2 rounded-xl bg-[#0B090C] border border-white/10 text-white mb-2"
                  />
                  <input
                    type="url"
                    value={ctaUrl}
                    onChange={(e) => setCtaUrl(e.target.value)}
                    placeholder="https://calendly.com/..."
                    className="w-full px-3 py-2 rounded-xl bg-[#0B090C] border border-white/10 text-white"
                  />
                </div>

                <div className="pt-4 border-t border-white/[0.08]">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6]">
                      Clickable Chapters
                    </span>
                    <button
                      onClick={() =>
                        setChapters((prev) => [
                          ...prev,
                          {
                            id: `ch-${Date.now()}`,
                            title: `Chapter ${prev.length + 1}`,
                            frame: currentFrame,
                          },
                        ])
                      }
                      className="text-[11px] font-semibold text-[#A52A3A] hover:underline cursor-pointer"
                    >
                      + Add at Playhead
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {chapters.map((ch) => (
                      <div key={ch.id} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={ch.title}
                          onChange={(e) =>
                            setChapters((prev) =>
                              prev.map((c) => (c.id === ch.id ? { ...c, title: e.target.value } : c))
                            )
                          }
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0B090C] border border-white/10 text-white"
                        />
                        <span className="font-mono text-[10px] text-[#9E95A6]">
                          {Math.floor(ch.frame / 30)}s
                        </span>
                        <button
                          onClick={() => setChapters((prev) => prev.filter((c) => c.id !== ch.id))}
                          className="text-rose-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* CENTER STAGE + BOTTOM TIMELINE */}
        <div className="flex-1 flex flex-col gap-4 min-w-0">
          <div className="bg-[#141016] border border-white/[0.08] rounded-3xl p-4 flex flex-col items-center justify-center">
            <div className="w-full flex items-center justify-between mb-3 px-1">
              <h1 className="text-sm font-bold text-white truncate">{video.title}</h1>
              <span className="text-[11px] font-mono text-[#9E95A6]">
                {canvasStyle.aspectRatio} · {canvasStyle.mode === 'full-bleed' ? 'Full-Bleed' : 'Styled'}
              </span>
            </div>
            <RemotionPlayer
              props={editProps}
              playerRef={playerRef}
              onFrameUpdate={setCurrentFrame}
              pickTargetMode={pickTargetMode}
              onPickPoint={handlePickPoint}
              panMode={panMode}
              onPanDelta={(dx, dy) =>
                setCanvasStyle((prev) => ({
                  ...prev,
                  panX: Math.max(-50, Math.min(50, (prev.panX ?? 0) + dx)),
                  panY: Math.max(-50, Math.min(50, (prev.panY ?? 0) + dy)),
                }))
              }
              showZoomPins={activeTab === 'zoom'}
              selectedZoomId={selectedZoomId}
              onSelectZoomPin={(zid) => {
                setSelectedZoomId(zid);
                const found = zooms.find((z) => z.id === zid);
                if (found) {
                  handleSeek(Math.min(found.endFrame - 2, found.startFrame + 16));
                }
              }}
            />
          </div>

          <ManualTimeline
            durationInFrames={totalDurationInFrames}
            clips={clips}
            zooms={zooms}
            clickEffects={clickEffects}
            speedRegions={speedRegions}
            overlays={overlays}
            selectedZoomId={selectedZoomId}
            currentFrame={currentFrame}
            onSeek={handleSeek}
            onSplit={handleSplitClip}
            onRemove={(idx) => setClips((prev) => prev.filter((_, i) => i !== idx))}
            onUpdateClip={(idx, updates) =>
              setClips((prev) => prev.map((c, i) => (i === idx ? { ...c, ...updates } : c)))
            }
            onAddZoomQuick={(scale) => {
              setActiveTab('zoom');
              handleAddZoom(scale);
            }}
            onSelectZoom={(zid) => {
              setSelectedZoomId(zid);
              setActiveTab('zoom');
              const found = zooms.find((z) => z.id === zid);
              if (found) {
                handleSeek(Math.min(found.endFrame - 2, found.startFrame + 16));
              }
            }}
            onUpdateZoom={(zid, updates) =>
              setZooms((prev) => prev.map((z) => (z.id === zid ? { ...z, ...updates } : z)))
            }
            onRemoveZoom={(zid) => setZooms((prev) => prev.filter((z) => z.id !== zid))}
            onRemoveClick={(cid) =>
              setClickEffects((prev) => prev.filter((c) => c.id !== cid))
            }
            onRemoveSpeed={(sid) =>
              setSpeedRegions((prev) => prev.filter((s) => s.id !== sid))
            }
          />
        </div>
      </div>

      <ExportModal
        open={exportOpen}
        title={video.title}
        props={editProps}
        onClose={() => setExportOpen(false)}
      />

      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div
          onClick={() => setShowShortcuts(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#141016] border border-white/15 rounded-3xl p-6 shadow-2xl"
          >
            <h3 className="text-sm font-bold text-white mb-4 flex items-center gap-2">
              <Keyboard className="w-4 h-4 text-[#A52A3A]" />
              Studio Keyboard Shortcuts
            </h3>
            <div className="flex flex-col gap-2.5 text-xs">
              {[
                ['Space', 'Play / Pause'],
                ['S', 'Split clip at playhead'],
                ['Z / Shift+Z', 'Add Smooth Zoom / Ultra Zoom 4.2x'],
                ['C', 'Add Click Effect at playhead'],
                ['← / →', 'Seek ±0.5s (Shift = ±1 frame)'],
                ['Cmd+Z / Cmd+Shift+Z', 'Undo / Redo'],
                ['Cmd+S', 'Save project'],
                ['?', 'Toggle this shortcuts panel'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-4">
                  <span className="text-[#9E95A6]">{desc}</span>
                  <kbd className="px-2 py-1 rounded-lg bg-[#0B090C] border border-white/10 font-mono text-[11px] text-white shrink-0">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {editorToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#141016] border border-[#A52A3A]/50 text-white px-4 py-3 rounded-2xl shadow-2xl text-xs font-medium max-w-sm"
        >
          {editorToast}
        </div>
      )}
    </StudioShell>
  );
}
