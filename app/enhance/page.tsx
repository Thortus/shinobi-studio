'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { StudioShell } from '@/components/layout/StudioShell';
import { Sliders, CheckCircle2, Sparkles, Volume2, Wand2 } from 'lucide-react';

interface VideoItem {
  id: string;
  title: string;
  video_url: string;
  is_enhanced?: boolean;
  edit_props?: Record<string, unknown> | null;
  created_at: string;
}

type AudioTonePreset = 'broadcast' | 'podcast' | 'crisp';

interface LiveDspNodes {
  ctx: AudioContext;
  dryGain: GainNode;
  wetGain: GainNode;
  highpass: BiquadFilterNode;
  lowMid: BiquadFilterNode;
  warmth: BiquadFilterNode;
  presence: BiquadFilterNode;
  air: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  makeup: GainNode;
}

const PRESET_CONFIG: Record<
  AudioTonePreset,
  {
    label: string;
    desc: string;
    hpf: number;
    scoopGain: number;
    warmthGain: number;
    presenceGain: number;
    airGain: number;
    compThreshold: number;
    compRatio: number;
    makeup: number;
  }
> = {
  broadcast: {
    label: 'Broadcast Clean',
    desc: 'Balanced radio voice, removes room echo & rumble',
    hpf: 95,
    scoopGain: -4.0,
    warmthGain: 1.5,
    presenceGain: 3.0,
    airGain: 1.5,
    compThreshold: -22,
    compRatio: 4,
    makeup: 1.7,
  },
  podcast: {
    label: 'Deep Podcast Voice',
    desc: 'Rich low-end warmth + tight vocal compression',
    hpf: 75,
    scoopGain: -5.0,
    warmthGain: 5.5,
    presenceGain: 3.5,
    airGain: 1.0,
    compThreshold: -26,
    compRatio: 5.5,
    makeup: 2.0,
  },
  crisp: {
    label: 'Crisp Studio Air',
    desc: 'Ultra-clear articulation & sparkle for tutorials',
    hpf: 115,
    scoopGain: -3.5,
    warmthGain: 0.0,
    presenceGain: 5.0,
    airGain: 4.5,
    compThreshold: -20,
    compRatio: 3.5,
    makeup: 1.65,
  },
};

export default function EnhancePage() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [previewEnhanced, setPreviewEnhanced] = useState(false);
  const [preset, setPreset] = useState<AudioTonePreset>('broadcast');
  const videoRef = useRef<HTMLVideoElement>(null);
  const dspRef = useRef<LiveDspNodes | null>(null);

  useEffect(() => {
    fetchVideos();
    return () => {
      dspRef.current?.ctx.close().catch(() => {});
    };
  }, []);

  const fetchVideos = async () => {
    try {
      const res = await fetch('/api/videos');
      const data = res.ok ? await res.json() : [];
      setVideos((data as VideoItem[]) || []);
    } finally {
      setLoading(false);
    }
  };

  // Update live DSP parameters IMMEDIATELY whenever preset or previewEnhanced changes!
  const applyDspSettings = (nodes: LiveDspNodes, activePreset: AudioTonePreset, enabled: boolean) => {
    const cfg = PRESET_CONFIG[activePreset];
    const now = nodes.ctx.currentTime;
    nodes.highpass.frequency.setTargetAtTime(cfg.hpf, now, 0.02);
    nodes.lowMid.gain.setTargetAtTime(cfg.scoopGain, now, 0.02);
    nodes.warmth.gain.setTargetAtTime(cfg.warmthGain, now, 0.02);
    nodes.presence.gain.setTargetAtTime(cfg.presenceGain, now, 0.02);
    nodes.air.gain.setTargetAtTime(cfg.airGain, now, 0.02);
    nodes.compressor.threshold.setTargetAtTime(cfg.compThreshold, now, 0.02);
    nodes.compressor.ratio.setTargetAtTime(cfg.compRatio, now, 0.02);
    nodes.makeup.gain.setTargetAtTime(cfg.makeup, now, 0.02);

    // True Dry/Wet A/B bypass (never mutes video when bypassing!)
    nodes.dryGain.gain.setTargetAtTime(enabled ? 0 : 1, now, 0.02);
    nodes.wetGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.02);
  };

  useEffect(() => {
    if (dspRef.current) {
      applyDspSettings(dspRef.current, preset, previewEnhanced);
    }
  }, [preset, previewEnhanced]);

  const ensureDspGraph = () => {
    if (dspRef.current) return dspRef.current;
    if (!videoRef.current) return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(videoRef.current);

    // Dry path (original untouched audio)
    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;
    source.connect(dryGain);
    dryGain.connect(ctx.destination);

    // Wet path (Studio Mastering chain)
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';

    const lowMid = ctx.createBiquadFilter();
    lowMid.type = 'peaking';
    lowMid.frequency.value = 420;
    lowMid.Q.value = 1.4;

    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowshelf';
    warmth.frequency.value = 180;

    const presence = ctx.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3600;
    presence.Q.value = 1.1;

    const air = ctx.createBiquadFilter();
    air.type = 'highshelf';
    air.frequency.value = 9500;

    const compressor = ctx.createDynamicsCompressor();
    compressor.knee.value = 12;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.12;

    const makeup = ctx.createGain();

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -1.2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.05;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0;

    source.connect(highpass);
    highpass.connect(lowMid);
    lowMid.connect(warmth);
    warmth.connect(presence);
    presence.connect(air);
    air.connect(compressor);
    compressor.connect(makeup);
    makeup.connect(limiter);
    limiter.connect(wetGain);
    wetGain.connect(ctx.destination);

    const nodes: LiveDspNodes = {
      ctx,
      dryGain,
      wetGain,
      highpass,
      lowMid,
      warmth,
      presence,
      air,
      compressor,
      makeup,
    };
    dspRef.current = nodes;
    return nodes;
  };

  const togglePreview = async () => {
    const nodes = ensureDspGraph();
    if (!nodes || !videoRef.current) return;
    await nodes.ctx.resume();
    const next = !previewEnhanced;
    setPreviewEnhanced(next);
    applyDspSettings(nodes, preset, next);
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
    }
  };

  const selectTone = async (nextPreset: AudioTonePreset) => {
    setPreset(nextPreset);
    const nodes = ensureDspGraph();
    if (nodes) {
      await nodes.ctx.resume();
      setPreviewEnhanced(true);
      applyDspSettings(nodes, nextPreset, true);
    }
  };

  const applyEnhancement = async () => {
    if (!selectedVideo) return;
    setIsEnhancing(true);

    const mappedProfilePreset = preset === 'podcast' ? 'podcast' : 'broadcast';
    const existingProps = (selectedVideo.edit_props || {}) as Record<string, unknown>;
    const existingAudio = (existingProps.audioProfile || {}) as Record<string, unknown>;

    const res = await fetch(`/api/videos/${selectedVideo.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        is_enhanced: true,
        edit_props: {
          ...existingProps,
          audioProfile: {
            ...existingAudio,
            preset: mappedProfilePreset,
            normalizeLufs: true,
          },
        },
      }),
    });

    if (res.ok) {
      setSelectedVideo({ ...selectedVideo, is_enhanced: true });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
      fetchVideos();
    }

    setIsEnhancing(false);
  };

  return (
    <StudioShell>
      <div className="max-w-7xl w-full mx-auto px-6 py-10">
        <div className="mb-8">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#A52A3A] mb-2">
            Broadcast Mastering
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <Sliders className="w-7 h-7 text-[#A52A3A]" />
            Audio Enhancement Lab
          </h1>
          <p className="text-sm text-[#9E95A6] mt-1">
            Audition live A/B tones in real time (Dry vs. Mastered) and save the profile directly to your Studio video.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Video list */}
          <div className="lg:col-span-4 bg-[#141016] border border-white/[0.08] rounded-3xl p-5 max-h-[70vh] overflow-y-auto">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#9E95A6] mb-4">
              Select a Recording
            </h2>
            {loading ? (
              <p className="text-sm text-[#9E95A6] animate-pulse">Loading videos…</p>
            ) : (
              <div className="flex flex-col gap-2">
                {videos.map((v) => {
                  const active = selectedVideo?.id === v.id;
                  return (
                    <button
                      key={v.id}
                      onClick={() => {
                        dspRef.current?.ctx.close().catch(() => {});
                        dspRef.current = null;
                        setPreviewEnhanced(false);
                        setSelectedVideo(v);
                      }}
                      className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#A52A3A]/15 border-[#A52A3A] text-white'
                          : 'bg-[#0B090C]/60 border-white/[0.06] text-[#9E95A6] hover:text-white hover:border-white/15'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm truncate text-white">{v.title}</span>
                        {v.is_enhanced && (
                          <CheckCircle2 className="w-4 h-4 text-[#A52A3A] shrink-0" />
                        )}
                      </div>
                      <span className="text-[11px] text-[#9E95A6] block mt-1">
                        {new Date(v.created_at).toLocaleDateString()}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Preview & Controls */}
          <div className="lg:col-span-8 bg-[#141016] border border-white/[0.08] rounded-3xl p-6 flex flex-col justify-between">
            {selectedVideo ? (
              <>
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h2 className="text-lg font-semibold text-white truncate">
                      {selectedVideo.title}
                    </h2>
                    <Link
                      href={`/edit/${selectedVideo.id}`}
                      className="text-xs font-medium text-[#A52A3A] hover:text-[#C03547] inline-flex items-center gap-1.5"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      Open in Full Studio Editor
                    </Link>
                  </div>

                  <div className="aspect-video rounded-2xl overflow-hidden bg-black border border-white/10 mb-5">
                    <video
                      key={selectedVideo.id}
                      ref={videoRef}
                      src={selectedVideo.video_url}
                      crossOrigin="anonymous"
                      controls
                      className="w-full h-full object-contain"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-5">
                    {(Object.keys(PRESET_CONFIG) as AudioTonePreset[]).map((p) => {
                      const cfg = PRESET_CONFIG[p];
                      const active = preset === p && previewEnhanced;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => selectTone(p)}
                          className={`p-3.5 rounded-2xl text-left border transition cursor-pointer ${
                            active
                              ? 'bg-[#A52A3A] border-[#A52A3A] text-white shadow'
                              : preset === p
                                ? 'bg-[#A52A3A]/15 border-[#A52A3A] text-white'
                                : 'bg-[#0B090C] border-white/10 text-[#9E95A6] hover:text-white'
                          }`}
                        >
                          <div className="text-xs font-bold">{cfg.label}</div>
                          <div className="text-[10px] opacity-80 mt-0.5">{cfg.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={togglePreview}
                    className={`px-5 py-3 rounded-xl text-xs font-semibold flex items-center gap-2 border transition cursor-pointer ${
                      previewEnhanced
                        ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                        : 'bg-[#1D1720] hover:bg-white/10 border-white/10 text-white'
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-[#A52A3A]" />
                    {previewEnhanced
                      ? `Live Tone Active: ${PRESET_CONFIG[preset].label} (Click for Original)`
                      : 'A/B Compare: Hear Enhanced Tone'}
                  </button>

                  <button
                    type="button"
                    onClick={applyEnhancement}
                    disabled={isEnhancing}
                    className="px-6 py-3 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-[#A52A3A]/20 transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    {isEnhancing
                      ? 'Saving Audio Profile…'
                      : savedNotice
                        ? 'Saved to Video & Export!'
                        : 'Apply Tone to Video'}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 text-[#9E95A6]">
                <Sliders className="w-10 h-10 mb-3 opacity-40" />
                <p className="text-sm">Select a recording on the left to audition and master its audio.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </StudioShell>
  );
}
