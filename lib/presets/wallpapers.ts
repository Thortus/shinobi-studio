import { BrandPreset, DEFAULT_AUDIO_PROFILE, DEFAULT_CANVAS_STYLE, DEFAULT_WEBCAM_TRACK } from '@/lib/types/edit';

export interface WallpaperOption {
  id: string;
  name: string;
  type: 'gradient' | 'solid';
  value: string;
}

export const STUDIO_WALLPAPERS: WallpaperOption[] = [
  {
    id: 'shinobi-crimson',
    name: 'Shinobi Crimson',
    type: 'gradient',
    value: 'linear-gradient(135deg, #1A0B12 0%, #591522 48%, #0E0B14 100%)',
  },
  {
    id: 'obsidian-velvet',
    name: 'Obsidian Velvet',
    type: 'gradient',
    value: 'radial-gradient(circle at 20% 20%, #3A1624 0%, #120D16 55%, #070609 100%)',
  },
  {
    id: 'midnight-aurora',
    name: 'Midnight Aurora',
    type: 'gradient',
    value: 'linear-gradient(135deg, #0F172A 0%, #312E81 50%, #020617 100%)',
  },
  {
    id: 'rose-gold-dusk',
    name: 'Rose Gold Dusk',
    type: 'gradient',
    value: 'linear-gradient(135deg, #2D121D 0%, #8E2D45 45%, #D97757 100%)',
  },
  {
    id: 'emerald-carbon',
    name: 'Emerald Carbon',
    type: 'gradient',
    value: 'linear-gradient(135deg, #052E16 0%, #0F172A 55%, #09090B 100%)',
  },
  {
    id: 'clean-slate',
    name: 'Clean Slate',
    type: 'gradient',
    value: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)',
  },
  {
    id: 'champagne-noir',
    name: 'Champagne Noir',
    type: 'gradient',
    value: 'linear-gradient(135deg, #1C1917 0%, #44403C 50%, #0C0A09 100%)',
  },
  {
    id: 'pure-black',
    name: 'Pure Studio Black',
    type: 'solid',
    value: '#050507',
  },
];

export const BUILTIN_BRAND_PRESETS: BrandPreset[] = [
  {
    id: 'shinobi-signature',
    name: 'ShinobiRise Signature (16:9)',
    canvasStyle: {
      ...DEFAULT_CANVAS_STYLE,
      mode: 'styled',
      backgroundType: 'gradient',
      backgroundValue: STUDIO_WALLPAPERS[0].value,
      padding: 7,
      borderRadius: 22,
      shadow: 70,
      aspectRatio: '16:9',
    },
    webcamTrack: {
      ...DEFAULT_WEBCAM_TRACK,
      position: 'bottom-right',
      roundness: 50,
      reactToZoom: true,
    },
    audioProfile: {
      ...DEFAULT_AUDIO_PROFILE,
      preset: 'broadcast',
      normalizeLufs: true,
    },
    ctaLabel: 'Book a Free Strategy Call',
    ctaUrl: 'https://calendly.com/drcabrerap/30min',
  },
  {
    id: 'shinobi-reels-vertical',
    name: 'ShinobiRise Reels / Shorts (9:16)',
    canvasStyle: {
      ...DEFAULT_CANVAS_STYLE,
      mode: 'styled',
      backgroundType: 'gradient',
      backgroundValue: STUDIO_WALLPAPERS[1].value,
      padding: 5,
      borderRadius: 24,
      shadow: 60,
      aspectRatio: '9:16',
    },
    webcamTrack: {
      ...DEFAULT_WEBCAM_TRACK,
      position: 'top-right',
      size: 26,
      roundness: 50,
      reactToZoom: true,
    },
    audioProfile: {
      ...DEFAULT_AUDIO_PROFILE,
      preset: 'podcast',
      normalizeLufs: true,
    },
  },
  {
    id: 'full-bleed-zoom',
    name: 'Full-Bleed Screen (No Background + Zooms)',
    canvasStyle: {
      ...DEFAULT_CANVAS_STYLE,
      mode: 'full-bleed',
      padding: 0,
      borderRadius: 0,
      shadow: 0,
      aspectRatio: '16:9',
    },
    webcamTrack: {
      ...DEFAULT_WEBCAM_TRACK,
      position: 'bottom-right',
      size: 16,
      roundness: 50,
      reactToZoom: true,
    },
    audioProfile: {
      ...DEFAULT_AUDIO_PROFILE,
      preset: 'broadcast',
    },
  },
];

const LOCAL_PRESETS_KEY = 'shinobi_brand_presets_v1';

export function loadLocalBrandPresets(): BrandPreset[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalBrandPreset(preset: BrandPreset): BrandPreset[] {
  const existing = loadLocalBrandPresets().filter((p) => p.id !== preset.id);
  const next = [preset, ...existing];
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LOCAL_PRESETS_KEY, JSON.stringify(next));
  }
  return next;
}
