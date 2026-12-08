'use client';

import { supabase } from '@/lib/supabase';
import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { StudioShell } from '@/components/layout/StudioShell';
import {
  addCustomFolder,
  loadAllLocalMeta,
  loadCustomFolders,
  persistVideoMeta,
} from '@/lib/storage/video-meta';
import {
  Plus,
  Sliders,
  ExternalLink,
  Wand2,
  Trash2,
  Calendar,
  Eye,
  Film,
  Search,
  Copy,
  Check,
  Clock,
  Folder,
  FolderPlus,
  Tag,
  X,
} from 'lucide-react';

interface VideoRow {
  id: string;
  title: string;
  video_url: string;
  webcam_url?: string | null;
  thumbnail_url?: string | null;
  folder?: string | null;
  tags?: string[] | null;
  views?: number;
  duration?: number;
  is_enhanced?: boolean;
  created_at: string;
}

function formatDuration(sec?: number) {
  if (!sec || !isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export default function Dashboard() {
  const [videos, setVideos] = useState<VideoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [folders, setFolders] = useState<string[]>([]);
  const [activeFolder, setActiveFolder] = useState<string>('All');
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [tagDraftByVideo, setTagDraftByVideo] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; actionLabel?: string; onAction?: () => void } | null>(null);

  const showToast = (message: string, actionLabel?: string, onAction?: () => void) => {
    setToast({ message, actionLabel, onAction });
    window.setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    setFolders(loadCustomFolders());
    const localMeta = loadAllLocalMeta();

    fetch('/api/videos')
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        const rows = ((data as VideoRow[]) || []).map((v) => {
          const lm = localMeta[v.id];
          return {
            ...v,
            folder: v.folder || lm?.folder || 'General',
            tags: Array.isArray(v.tags) && v.tags.length > 0 ? v.tags : lm?.tags || [],
            thumbnail_url: v.thumbnail_url || lm?.thumbnail_url || null,
          };
        });
        setVideos(rows);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    videos.forEach((v) => (v.tags || []).forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [videos]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return videos.filter((v) => {
      if (activeFolder !== 'All' && (v.folder || 'General') !== activeFolder) return false;
      if (activeTag && !(v.tags || []).includes(activeTag)) return false;
      if (q) {
        const inTitle = v.title?.toLowerCase().includes(q);
        const inTags = (v.tags || []).some((t) => t.toLowerCase().includes(q));
        if (!inTitle && !inTags) return false;
      }
      return true;
    });
  }, [videos, query, activeFolder, activeTag]);

  const totalViews = useMemo(
    () => videos.reduce((acc, v) => acc + (v.views || 0), 0),
    [videos]
  );

  const handleCopyLink = (id: string) => {
    const url = `${window.location.origin}/v/${id}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    showToast('Share link copied to clipboard!');
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleChangeFolder = async (videoId: string, folder: string) => {
    setVideos((prev) => prev.map((v) => (v.id === videoId ? { ...v, folder } : v)));
    await persistVideoMeta(videoId, { folder });
  };

  const handleAddTag = async (video: VideoRow) => {
    const draft = (tagDraftByVideo[video.id] || '').trim();
    if (!draft) return;
    const nextTags = Array.from(new Set([...(video.tags || []), draft]));
    setVideos((prev) => prev.map((v) => (v.id === video.id ? { ...v, tags: nextTags } : v)));
    setTagDraftByVideo((prev) => ({ ...prev, [video.id]: '' }));
    await persistVideoMeta(video.id, { tags: nextTags });
  };

  const handleRemoveTag = async (video: VideoRow, tag: string) => {
    const nextTags = (video.tags || []).filter((t) => t !== tag);
    setVideos((prev) => prev.map((v) => (v.id === video.id ? { ...v, tags: nextTags } : v)));
    await persistVideoMeta(video.id, { tags: nextTags });
  };

  const handleCreateFolder = () => {
    const created = newFolderName.trim();
    if (!created) return;
    const next = addCustomFolder(created);
    setFolders(next);
    setNewFolderName('');
    setShowNewFolder(false);
    showToast(`Folder "${created}" created`, 'Open folder', () => setActiveFolder(created));
  };

  const handleDelete = async (video: VideoRow) => {
    if (!confirm('Delete this recording permanently? This removes the video, webcam, thumbnail, and frees Supabase storage.')) return;

    await fetch(`/api/videos/${video.id}`, { method: 'DELETE' });
    setVideos((prev) => prev.filter((v) => v.id !== video.id));
  };

  return (
    <StudioShell
      rightSlot={
        <Link
          href="/record"
          className="bg-[#A52A3A] hover:bg-[#C03547] text-white px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-[#A52A3A]/20 transition-all"
        >
          <Plus className="w-3.5 h-3.5" />
          New Recording
        </Link>
      }
    >
      <div className="max-w-7xl w-full mx-auto px-6 py-8">
        {/* Hero header + quick stats */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-[#A52A3A] mb-2">
              Workspace Library
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-white">
              Your Recordings &amp; Audits
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="bg-[#141016] border border-white/[0.08] rounded-2xl px-4 py-2.5 flex items-center gap-3">
              <Film className="w-4 h-4 text-[#A52A3A]" />
              <div>
                <div className="text-sm font-bold text-white leading-none">
                  {loading ? <span className="inline-block w-6 h-3.5 rounded bg-white/10 animate-pulse" /> : videos.length}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#9E95A6] mt-0.5">Videos</div>
              </div>
            </div>
            <div className="bg-[#141016] border border-white/[0.08] rounded-2xl px-4 py-2.5 flex items-center gap-3">
              <Eye className="w-4 h-4 text-sky-400" />
              <div>
                <div className="text-sm font-bold text-white leading-none">
                  {loading ? <span className="inline-block w-8 h-3.5 rounded bg-white/10 animate-pulse" /> : totalViews}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-[#9E95A6] mt-0.5">Total Views</div>
              </div>
            </div>
            <Link
              href="/enhance"
              className="bg-[#141016] hover:bg-[#1D1720] border border-white/[0.08] text-white px-4 py-2.5 rounded-2xl text-xs font-medium flex items-center gap-2 transition-all"
            >
              <Sliders className="w-3.5 h-3.5 text-[#A52A3A]" />
              Audio Lab
            </Link>
          </div>
        </div>

        {/* Folders + Client Tags + Search Toolbar */}
        <div className="flex flex-col gap-3 mb-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setActiveFolder('All')}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                  activeFolder === 'All'
                    ? 'bg-[#A52A3A] border-[#A52A3A] text-white'
                    : 'bg-[#141016] border-white/[0.08] text-[#9E95A6] hover:text-white'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                All ({videos.length})
              </button>

              {folders.map((folder) => {
                const count = videos.filter((v) => (v.folder || 'General') === folder).length;
                const active = activeFolder === folder;
                return (
                  <button
                    key={folder}
                    onClick={() => setActiveFolder(folder)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                      active
                        ? 'bg-[#A52A3A] border-[#A52A3A] text-white'
                        : 'bg-[#141016] border-white/[0.08] text-[#9E95A6] hover:text-white'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5" />
                    {folder} ({count})
                  </button>
                );
              })}

              {showNewFolder ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder()}
                    placeholder="Client / folder name…"
                    autoFocus
                    className="px-3 py-1.5 rounded-xl bg-[#141016] border border-[#A52A3A] text-xs text-white w-40 focus:outline-none"
                  />
                  <button
                    onClick={handleCreateFolder}
                    className="px-3 py-1.5 rounded-xl bg-[#A52A3A] text-white text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewFolder(false)}
                    aria-label="Cancel new folder"
                    className="p-1.5 text-[#9E95A6] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setShowNewFolder(true)}
                  className="px-3 py-2 rounded-xl text-xs font-medium bg-[#141016] hover:bg-[#1D1720] border border-dashed border-white/15 text-[#9E95A6] hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  New Folder
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#9E95A6] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search title or client tag…"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#141016] border border-white/[0.08] text-xs text-white placeholder-[#9E95A6]/60 focus:outline-none focus:border-[#A52A3A] transition"
              />
            </div>
          </div>

          {/* Client Tags Filter Bar */}
          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1 mr-1">
                <Tag className="w-3 h-3" /> Client Tags:
              </span>
              {activeTag && (
                <button
                  onClick={() => setActiveTag(null)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] text-white flex items-center gap-1 cursor-pointer"
                >
                  Clear <X className="w-3 h-3" />
                </button>
              )}
              {allTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setActiveTag(activeTag === tag ? null : tag)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                    activeTag === tag
                      ? 'bg-[#A52A3A] border-[#A52A3A] text-white'
                      : 'bg-[#141016] border-white/[0.08] text-[#9E95A6] hover:text-white'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Videos List */}
        {loading ? (
          <div className="grid gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-28 rounded-2xl bg-[#141016] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 px-6 bg-[#141016] rounded-3xl border border-dashed border-white/10">
            <div className="w-14 h-14 rounded-2xl bg-[#1D1720] border border-white/10 flex items-center justify-center mx-auto mb-4">
              <Film className="w-6 h-6 text-[#9E95A6]" />
            </div>
            <h2 className="text-lg font-semibold text-white mb-1">
              {query || activeFolder !== 'All' || activeTag
                ? 'No matching recordings'
                : 'No recordings yet'}
            </h2>
            <p className="text-sm text-[#9E95A6] mb-6">
              {query || activeFolder !== 'All' || activeTag
                ? 'Try clearing your folder, tag, or search filters.'
                : 'Start your first screen + camera recording with OBS scenes and Studio Audio.'}
            </p>
            {!query && activeFolder === 'All' && !activeTag && (
              <Link
                href="/record"
                className="inline-flex items-center gap-2 bg-[#A52A3A] hover:bg-[#C03547] text-white px-6 py-3 rounded-2xl text-sm font-semibold transition-all shadow-lg shadow-[#A52A3A]/20"
              >
                <Plus className="w-4 h-4" />
                Record New Video
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-4">
            {filtered.map((v) => (
              <div
                key={v.id}
                className="group flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#141016] hover:bg-[#19141C] rounded-2xl p-4 sm:p-5 border border-white/[0.08] hover:border-white/[0.15] transition-all"
              >
                {/* Thumbnail + Metadata */}
                <div className="flex items-start sm:items-center gap-4 flex-1 min-w-0">
                  <Link
                    href={`/edit/${v.id}`}
                    className="relative w-36 sm:w-44 aspect-video rounded-xl overflow-hidden bg-[#0B090C] border border-white/10 shrink-0 flex items-center justify-center group/thumb"
                  >
                    {v.thumbnail_url ? (
                      <img
                        src={v.thumbnail_url}
                        alt={v.title}
                        className="w-full h-full object-cover group-hover/thumb:scale-105 transition duration-300"
                      />
                    ) : v.video_url ? (
                      <video
                        src={`${v.video_url}#t=1.0`}
                        muted
                        playsInline
                        preload="metadata"
                        onMouseEnter={(e) => {
                          e.currentTarget.play().catch(() => {});
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.pause();
                          e.currentTarget.currentTime = 1.0;
                        }}
                        className="w-full h-full object-cover group-hover/thumb:scale-105 transition duration-300"
                      />
                    ) : (
                      <Film className="w-6 h-6 text-[#9E95A6]/40" />
                    )}
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-white">
                      {formatDuration(v.duration)}
                    </span>
                  </Link>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <h3 className="text-base font-semibold text-white truncate">{v.title}</h3>
                      {v.webcam_url && (
                        <span className="shrink-0 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/20">
                          Multi-track
                        </span>
                      )}
                      {v.is_enhanced && (
                        <span className="shrink-0 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/20">
                          Studio Audio
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#9E95A6] mb-2.5">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(v.created_at).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatDuration(v.duration)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" />
                        {v.views || 0} views
                      </span>

                      <select
                        value={v.folder || 'General'}
                        onChange={(e) => handleChangeFolder(v.id, e.target.value)}
                        className="px-2 py-0.5 rounded-lg bg-[#0B090C] border border-white/10 text-[11px] text-white cursor-pointer"
                        title="Move to folder"
                      >
                        {folders.map((f) => (
                          <option key={f} value={f}>
                            📁 {f}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Client Tags Row */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(v.tags || []).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#A52A3A]/15 border border-[#A52A3A]/30 text-[11px] text-white"
                        >
                          #{tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(v, tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="hover:text-rose-300 cursor-pointer"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </span>
                      ))}
                      <input
                        type="text"
                        value={tagDraftByVideo[v.id] || ''}
                        onChange={(e) =>
                          setTagDraftByVideo((prev) => ({ ...prev, [v.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddTag(v);
                          }
                        }}
                        placeholder="+ client tag (Enter)"
                        className="px-2 py-0.5 rounded-md bg-[#0B090C] border border-white/10 text-[11px] text-white placeholder-[#9E95A6]/50 w-32 focus:outline-none focus:border-[#A52A3A]"
                      />
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCopyLink(v.id)}
                    className="px-3 py-2 rounded-xl bg-[#1D1720] hover:bg-white/10 border border-white/[0.08] text-xs font-medium text-[#F5F2F7] flex items-center gap-1.5 transition cursor-pointer"
                    title="Copy share link"
                  >
                    {copiedId === v.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#9E95A6]" />
                        Share
                      </>
                    )}
                  </button>

                  <a
                    href={`/v/${v.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 rounded-xl bg-[#1D1720] hover:bg-white/10 border border-white/[0.08] text-xs font-medium text-[#F5F2F7] flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#9E95A6]" />
                    View
                  </a>

                  <Link
                    href={`/edit/${v.id}`}
                    className="px-4 py-2 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-[#A52A3A]/20 transition"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Open Studio
                  </Link>

                  <button
                    type="button"
                    onClick={() => handleDelete(v)}
                    aria-label={`Delete ${v.title}`}
                    className="p-2 rounded-xl text-[#9E95A6] hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition cursor-pointer"
                    title="Delete recording"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#141016] border border-[#A52A3A]/50 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-3 text-xs font-medium"
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={() => {
                toast.onAction?.();
                setToast(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#A52A3A] text-white font-semibold cursor-pointer"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </StudioShell>
  );
}
