export type OverlayType = 'image' | 'text' | 'arrow' | 'box' | 'blur';

export interface Overlay {
  id: string;
  type: OverlayType;
  src: string; // URL for image, text content for text, label for arrow/box
  startFrame: number;
  duration: number;
  x: number; // 0-100 %
  y: number; // 0-100 %
  width?: number; // 0-100 % (used for box / blur)
  height?: number; // 0-100 % (used for box / blur)
  scale: number;
  rotation?: number;
  opacity?: number;
  color?: string;
  blurAmount?: number; // px for blur privacy blocks
  animation?: 'slide-in' | 'fade-in' | 'pop-in' | 'none';
}

export interface ClipSegment {
  startFrame: number;
  endFrame: number;
  durationInFrames: number;
}

export type AspectRatioPreset = '16:9' | '9:16' | '1:1' | '4:5';

export interface CanvasStyle {
  mode: 'styled' | 'full-bleed';
  backgroundType: 'solid' | 'gradient' | 'wallpaper' | 'image';
  backgroundValue: string; // CSS color, linear-gradient, wallpaper id, or image URL
  backgroundBlur: number; // 0-40 px
  padding: number; // 0-18 % of frame
  borderRadius: number; // 0-48 px
  shadow: number; // 0-100 intensity
  aspectRatio: AspectRatioPreset;
  panX?: number; // -50 to 50 % horizontal framing offset
  panY?: number; // -50 to 50 % vertical framing offset
  frameScale?: number; // 1.0 to 3.0 base framing zoom
}

export interface CropConfig {
  top: number; // 0-40 %
  right: number; // 0-40 %
  bottom: number; // 0-40 %
  left: number; // 0-40 %
}

export interface ZoomRegion {
  id: string;
  startFrame: number;
  endFrame: number;
  scale: number; // 1.2 to 6.0 (3.0+ is Ultra Zoom)
  x: number; // focal point 0-100 %
  y: number; // focal point 0-100 %
  easing: 'smooth' | 'snappy' | 'ultra';
  motionBlur?: boolean;
}

export interface ClickEffect {
  id: string;
  frame: number;
  x: number; // 0-100 %
  y: number; // 0-100 %
  style: 'ripple' | 'ring' | 'spotlight';
  color?: string;
  sound?: boolean;
}

export interface SpeedRegion {
  id: string;
  startFrame: number;
  endFrame: number;
  rate: 0.5 | 1.5 | 2 | 3 | 4;
}

export interface WebcamTrack {
  url?: string | null;
  enabled: boolean;
  position: 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left' | 'custom';
  x?: number; // 0-100 % when custom
  y?: number; // 0-100 % when custom
  size: number; // 10-40 % of width
  roundness: number; // 0-50 % (50 = circle)
  mirror: boolean;
  shadow: boolean;
  reactToZoom: boolean;
  zoomScale: number; // e.g. 0.72 when zoomed in
  backgroundRemoval?: 'none' | 'blur' | 'transparent';
}

export interface AudioProfile {
  preset: 'raw' | 'broadcast' | 'podcast' | 'studio-ai';
  noiseSuppression: boolean;
  noiseGateDb: number; // e.g. -48
  normalizeLufs: boolean;
  volume: number; // 0-2
  enhancedUrl?: string | null;
}

export interface CaptionWord {
  text: string;
  startFrame: number;
  endFrame: number;
}

export interface CaptionStyle {
  enabled: boolean;
  position: 'bottom' | 'center' | 'top';
  fontSize: number;
  highlightColor: string;
}

export interface Chapter {
  id: string;
  title: string;
  frame: number;
}

export interface RecordingMarker {
  timeSec: number;
  type: 'zoom' | 'click' | 'chapter';
  mode?: 'normal' | 'ultra';
  scale?: number;
  durationSec?: number;
  x?: number;
  y?: number;
  label?: string;
}

export interface BrandPreset {
  id: string;
  name: string;
  canvasStyle: CanvasStyle;
  webcamTrack?: Partial<WebcamTrack>;
  audioProfile?: Partial<AudioProfile>;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface EditProps {
  videoUrl: string;
  overlays: Overlay[];
  audioUrl?: string | null;
  audioStartFrame?: number;
  bgMusicUrl?: string | null;
  bgMusicVolume?: number; // 0..1 background music bed (does not mute main voice)
  videoDurationInFrames: number;
  clips?: ClipSegment[];
  canvasStyle?: CanvasStyle;
  crop?: CropConfig;
  zooms?: ZoomRegion[];
  clickEffects?: ClickEffect[];
  speedRegions?: SpeedRegion[];
  webcamTrack?: WebcamTrack;
  audioProfile?: AudioProfile;
  captions?: CaptionWord[];
  captionStyle?: CaptionStyle;
  chapters?: Chapter[];
  ctaLabel?: string;
  ctaUrl?: string;
  brandPresetId?: string;
}

export const DEFAULT_CANVAS_STYLE: CanvasStyle = {
  mode: 'styled',
  backgroundType: 'gradient',
  backgroundValue: 'linear-gradient(135deg, #1A0B12 0%, #4A1424 48%, #0E0B14 100%)',
  backgroundBlur: 0,
  padding: 7,
  borderRadius: 20,
  shadow: 65,
  aspectRatio: '16:9',
  panX: 0,
  panY: 0,
  frameScale: 1,
};

export const DEFAULT_CROP: CropConfig = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

export const DEFAULT_WEBCAM_TRACK: WebcamTrack = {
  url: null,
  enabled: true,
  position: 'bottom-right',
  size: 18,
  roundness: 50,
  mirror: true,
  shadow: true,
  reactToZoom: true,
  zoomScale: 0.72,
  backgroundRemoval: 'none',
};

export const DEFAULT_AUDIO_PROFILE: AudioProfile = {
  preset: 'broadcast',
  noiseSuppression: true,
  noiseGateDb: -48,
  normalizeLufs: true,
  volume: 1,
  enhancedUrl: null,
};

export const DEFAULT_CAPTION_STYLE: CaptionStyle = {
  enabled: false,
  position: 'bottom',
  fontSize: 42,
  highlightColor: '#A52A3A',
};

export function getAspectDimensions(ratio: AspectRatioPreset = '16:9'): { width: number; height: number } {
  switch (ratio) {
    case '9:16':
      return { width: 1080, height: 1920 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '4:5':
      return { width: 1080, height: 1350 };
    case '16:9':
    default:
      return { width: 1920, height: 1080 };
  }
}

export function normalizeEditProps(raw: Partial<EditProps> & { videoUrl: string; videoDurationInFrames: number }): EditProps {
  return {
    videoUrl: raw.videoUrl,
    videoDurationInFrames: Math.max(1, Math.round(raw.videoDurationInFrames || 30)),
    overlays: Array.isArray(raw.overlays) ? raw.overlays : [],
    audioUrl: raw.audioUrl ?? null,
    audioStartFrame: raw.audioStartFrame ?? 0,
    bgMusicUrl: raw.bgMusicUrl ?? null,
    bgMusicVolume: raw.bgMusicVolume ?? 0.18,
    clips: Array.isArray(raw.clips) ? raw.clips : [],
    canvasStyle: {
      ...DEFAULT_CANVAS_STYLE,
      ...(raw.canvasStyle || {}),
    },
    crop: {
      ...DEFAULT_CROP,
      ...(raw.crop || {}),
    },
    zooms: Array.isArray(raw.zooms) ? raw.zooms : [],
    clickEffects: Array.isArray(raw.clickEffects) ? raw.clickEffects : [],
    speedRegions: Array.isArray(raw.speedRegions) ? raw.speedRegions : [],
    webcamTrack: {
      ...DEFAULT_WEBCAM_TRACK,
      ...(raw.webcamTrack || {}),
    },
    audioProfile: {
      ...DEFAULT_AUDIO_PROFILE,
      ...(raw.audioProfile || {}),
    },
    captions: Array.isArray(raw.captions) ? raw.captions : [],
    captionStyle: {
      ...DEFAULT_CAPTION_STYLE,
      ...(raw.captionStyle || {}),
    },
    chapters: Array.isArray(raw.chapters) ? raw.chapters : [],
    ctaLabel: raw.ctaLabel ?? 'Book a Free Strategy Call',
    ctaUrl: raw.ctaUrl ?? 'https://calendly.com/drcabrerap/30min',
    brandPresetId: raw.brandPresetId,
  };
}
