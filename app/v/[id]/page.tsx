'use client';

import { useEffect, useState, use, useRef } from 'react';
import { Player, PlayerRef } from '@remotion/player';
import { MainComposition } from '@/remotion/MainComposition';
import {
  EditProps,
  getAspectDimensions,
  normalizeEditProps,
} from '@/lib/types/edit';
import {
  Sparkles,
  ArrowRight,
  Eye,
  Clock,
  Bookmark,
  Share2,
  Check,
  Download,
  AlertCircle,
} from 'lucide-react';

interface SharedVideo {
  id: string;
  title: string;
  video_url: string;
  webcam_url?: string | null;
  views?: number;
  duration?: number;
  created_at: string;
  edit_props?: Partial<EditProps> | null;
  cta_label?: string | null;
  cta_url?: string | null;
}

const EMOJIS = ['🔥', '👏', '🤯', '❤️', '🙌'];

function needsRemotionComposition(video: SharedVideo, editProps: EditProps): boolean {
  const saved = video.edit_props;
  if (editProps.webcamTrack?.enabled && editProps.webcamTrack?.url) return true;
  if (!saved) return false;
  if ((editProps.zooms?.length ?? 0) > 0) return true;
  if ((editProps.overlays?.length ?? 0) > 0) return true;
  if ((editProps.clickEffects?.length ?? 0) > 0) return true;
  if ((editProps.speedRegions?.length ?? 0) > 0) return true;
  if ((editProps.clips?.length ?? 0) > 0) return true;
  if (editProps.captionStyle?.enabled && (editProps.captions?.length ?? 0) > 0) return true;
  if (editProps.audioUrl || editProps.bgMusicUrl) return true;
  if (
    editProps.crop &&
    (editProps.crop.top > 0 ||
      editProps.crop.right > 0 ||
      editProps.crop.bottom > 0 ||
      editProps.crop.left > 0)
  ) {
    return true;
  }
  if (saved.canvasStyle) return true;
  return false;
}

export default function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [video, setVideo] = useState<SharedVideo | null>(null);
  const [editProps, setEditProps] = useState<EditProps | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  const [floating, setFloating] = useState<{ id: number; emoji: string }[]>([]);
  const playerRef = useRef<PlayerRef>(null);
  const nativeVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const load = async () => {
      const res = await fetch(`/api/videos/${id}`);
      if (!res.ok) {
        setLoading(false);
        return;
      }
      const record = (await res.json()) as SharedVideo;
      setVideo(record);
      setPlaybackError(false);

      // Increment view count via dedicated public view endpoint
      fetch(`/api/videos/${id}/view`, {
        method: 'POST',
      }).catch(() => {});

      const savedProps: Partial<EditProps> | null = record.edit_props || null;

      const durFrames = Math.max(30, Math.round((record.duration || 30) * 30));
      const normalized = normalizeEditProps({
        ...(savedProps || {}),
        videoUrl: record.video_url,
        videoDurationInFrames: savedProps?.videoDurationInFrames || durFrames,
      });
      if (!normalized.webcamTrack?.url && record.webcam_url) {
        normalized.webcamTrack = { ...normalized.webcamTrack!, url: record.webcam_url };
      }

      setEditProps(normalized);
      setLoading(false);
    };

    load();
  }, [id]);

  const handleReact = (emoji: string) => {
    const fid = Date.now() + Math.random();
    setFloating((prev) => [...prev, { id: fid, emoji }]);
    setTimeout(() => {
      setFloating((prev) => prev.filter((item) => item.id !== fid));
    }, 1200);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B090C] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#A52A3A]/30 border-t-[#A52A3A] rounded-full animate-spin" />
      </div>
    );
  }

  if (!video || !editProps) {
    return (
      <div className="min-h-screen bg-[#0B090C] text-white flex items-center justify-center p-6">
        <p className="text-sm text-[#9E95A6]">This video is unavailable.</p>
      </div>
    );
  }

  const ratio = editProps.canvasStyle?.aspectRatio ?? '16:9';
  const { width, height } = getAspectDimensions(ratio);
  const aspectClass =
    ratio === '9:16'
      ? 'h-[72vh] aspect-[9/16] mx-auto'
      : ratio === '1:1'
        ? 'h-[68vh] aspect-square mx-auto'
        : ratio === '4:5'
          ? 'h-[70vh] aspect-[4/5] mx-auto'
          : 'w-full aspect-video';

  const useRemotion = needsRemotionComposition(video, editProps);
  const ctaLabel = video.cta_label || editProps.ctaLabel || 'Book a Free Strategy Call';
  const ctaUrl = video.cta_url || editProps.ctaUrl || 'https://calendly.com/drcabrerap/30min';

  const seekToFrame = (frame: number) => {
    if (useRemotion) {
      playerRef.current?.seekTo(frame);
    } else if (nativeVideoRef.current) {
      nativeVideoRef.current.currentTime = frame / 30;
      nativeVideoRef.current.play().catch(() => {});
    }
  };

  return (
    <div className="min-h-screen bg-[#0B090C] text-[#F5F2F7] flex flex-col">
      {/* Clean Branded Header */}
      <header className="h-16 border-b border-white/[0.08] bg-[#0B090C]/90 backdrop-blur-xl px-6 flex items-center justify-between">
        <a href="https://shinobirise.com" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#A52A3A] to-[#591522] flex items-center justify-center border border-white/15">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <span className="font-bold text-sm tracking-tight text-white">ShinobiRise Studio</span>
        </a>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="px-3.5 py-2 rounded-xl bg-[#141016] hover:bg-[#1D1720] border border-white/10 text-xs font-medium text-white flex items-center gap-1.5 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            {copied ? 'Link Copied' : 'Share'}
          </button>

          <a
            href={ctaUrl}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-[#A52A3A]/20 transition"
          >
            {ctaLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-5 py-8 flex-1 flex flex-col gap-6">
        {/* Video Stage */}
        <div className="relative bg-[#141016] border border-white/[0.08] rounded-3xl p-3 sm:p-4 shadow-2xl">
          <div className={`relative ${aspectClass} rounded-2xl overflow-hidden bg-black`}>
            {playbackError ? (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 p-6 text-center bg-[#0B090C]">
                <AlertCircle className="w-8 h-8 text-[#A52A3A]" />
                <p className="text-sm font-semibold text-white">
                  This browser could not play this video format directly.
                </p>
                <p className="text-xs text-[#9E95A6] max-w-md">
                  Try opening the link in Chrome or download the video file below to watch it.
                </p>
                <a
                  href={video.video_url}
                  download={`${video.title || 'shinobi-video'}`}
                  className="mt-1 px-4 py-2 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Video
                </a>
              </div>
            ) : useRemotion ? (
              <Player
                ref={playerRef}
                // @ts-ignore — Remotion LooseComponentType
                component={MainComposition}
                inputProps={editProps}
                durationInFrames={editProps.videoDurationInFrames}
                fps={30}
                compositionWidth={width}
                compositionHeight={height}
                style={{ width: '100%', height: '100%' }}
                controls
              />
            ) : (
              <video
                ref={nativeVideoRef}
                src={video.video_url}
                controls
                playsInline
                preload="metadata"
                onError={() => setPlaybackError(true)}
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>

          {/* Floating Emoji Reactions */}
          <div className="pointer-events-none absolute bottom-10 right-10 flex gap-2">
            {floating.map((f) => (
              <span key={f.id} className="text-3xl animate-bounce">
                {f.emoji}
              </span>
            ))}
          </div>
        </div>

        {/* Info + Reactions + Chapters */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-[#141016] border border-white/[0.08] rounded-3xl p-6 flex flex-col gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">{video.title}</h1>
              <div className="flex items-center gap-4 text-xs text-[#9E95A6] mt-2">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5" /> {(video.views || 0) + 1} views
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(video.created_at).toLocaleDateString()}
                </span>
              </div>
            </div>

            {/* Reaction Bar */}
            <div className="flex items-center gap-2 pt-3 border-t border-white/[0.08]">
              <span className="text-xs text-[#9E95A6] mr-2">React:</span>
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => handleReact(emoji)}
                  className="w-10 h-10 rounded-xl bg-[#0B090C] hover:bg-[#1D1720] border border-white/10 text-lg hover:scale-110 transition cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {/* Chapters & Primary CTA Card */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            {editProps.chapters && editProps.chapters.length > 0 && (
              <div className="bg-[#141016] border border-white/[0.08] rounded-3xl p-5">
                <h2 className="text-xs font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1.5 mb-3">
                  <Bookmark className="w-3.5 h-3.5 text-[#A52A3A]" />
                  Chapters
                </h2>
                <div className="flex flex-col gap-1.5">
                  {editProps.chapters.map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => seekToFrame(ch.frame)}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#0B090C] hover:bg-[#1D1720] border border-white/[0.06] text-xs text-white cursor-pointer"
                    >
                      <span className="truncate">{ch.title}</span>
                      <span className="font-mono text-[10px] text-[#A52A3A]">
                        {Math.floor(ch.frame / 30)}s
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <a
              href={ctaUrl}
              target="_blank"
              rel="noreferrer"
              className="p-6 rounded-3xl bg-gradient-to-br from-[#A52A3A] to-[#591522] border border-white/15 shadow-xl flex items-center justify-between gap-4 hover:brightness-110 transition"
            >
              <div>
                <span className="text-[10px] font-mono uppercase tracking-widest text-white/75 block mb-1">
                  Next Step
                </span>
                <span className="text-base font-bold text-white">{ctaLabel}</span>
              </div>
              <ArrowRight className="w-5 h-5 text-white shrink-0" />
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
