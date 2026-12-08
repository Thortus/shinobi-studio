'use client';

import { useState, useEffect } from 'react';
import { EditProps } from '@/lib/types/edit';
import {
  exportCompositionClient,
  ExportFormat,
  ExportResolution,
} from '@/lib/export/client-exporter';
import { X, Download, Film, Sparkles, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface ExportModalProps {
  open: boolean;
  title: string;
  props: EditProps;
  onClose: () => void;
}

export function ExportModal({ open, title, props, onClose }: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [resolution, setResolution] = useState<ExportResolution>('1080p');
  const [fps, setFps] = useState(30);
  const [gifLoop, setGifLoop] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [doneUrl, setDoneUrl] = useState<string | null>(null);
  const [doneExt, setDoneExt] = useState<string>('mp4');
  const [error, setError] = useState('');

  // Dismiss on Escape when not actively exporting
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !exporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, exporting, onClose]);

  // Warn before leaving tab while a browser export is in progress
  useEffect(() => {
    if (!exporting) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [exporting]);

  if (!open) return null;

  const handleExport = async () => {
    setExporting(true);
    setError('');
    setDoneUrl(null);
    setProgress(2);

    try {
      const result = await exportCompositionClient(props, {
        format,
        resolution,
        fps,
        gifLoop,
        onProgress: (pct, st) => {
          setProgress(pct);
          setStage(st);
        },
      });

      const url = URL.createObjectURL(result.blob);
      setDoneUrl(url);
      setDoneExt(result.ext);

      const a = document.createElement('a');
      a.href = url;
      const slug = (title || 'shinobi-studio').replace(/[^a-zA-Z0-9-_]+/g, '-').toLowerCase();
      a.download = `${slug}-${format === 'gif' ? 'loop' : resolution}.${result.ext}`;
      a.click();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={() => {
        if (!exporting) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#141016] border border-white/15 rounded-3xl p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#A52A3A]/20 border border-[#A52A3A]/40 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4 text-[#A52A3A]" />
            </div>
            <div className="min-w-0">
              <h2 id="export-modal-title" className="text-base font-bold text-white truncate">
                Export Master Video
              </h2>
              <p className="text-[11px] text-[#9E95A6]">
                Includes Recordly frame, Ultra Zooms, Click Effects &amp; Broadcast Audio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            aria-label="Close export modal"
            title="Close (Esc)"
            className="p-2 rounded-xl bg-[#0B090C] border border-white/10 text-[#9E95A6] hover:text-white hover:border-[#A52A3A]/50 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format selector */}
        <div className="mb-5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
            Format
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: 'mp4', label: 'MP4 Video', sub: 'H.264 + Mastered Audio' },
                { id: 'gif', label: 'GIF Loop', sub: 'Email / Proposals' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                disabled={exporting}
                onClick={() => setFormat(f.id)}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  format === f.id
                    ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                    : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6]'
                }`}
              >
                <div className="text-xs font-bold text-white">{f.label}</div>
                <div className="text-[10px] opacity-75">{f.sub}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Resolution selector for MP4 */}
        {format === 'mp4' && (
          <div className="mb-5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
              Resolution
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: '1080p', label: '1080p HD', sub: 'Fast · 12 Mbps' },
                  { id: '4k', label: '4K Pro', sub: '2160p · 24 Mbps' },
                  { id: '8k', label: '8K Ultra', sub: 'Upscale · 45 Mbps' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  disabled={exporting}
                  onClick={() => setResolution(r.id)}
                  className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                    resolution === r.id
                      ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                      : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6]'
                  }`}
                >
                  <div className="text-xs font-bold text-white">{r.label}</div>
                  <div className="text-[10px] opacity-75">{r.sub}</div>
                </button>
              ))}
            </div>

            {resolution === '8k' && (
              <div className="mt-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-[11px] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  8K renders crisp 8K overlays/frames and upscales your screen recording. Requires high RAM and takes longer to encode.
                </span>
              </div>
            )}
          </div>
        )}

        {/* FPS & GIF options */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#9E95A6]">Frame Rate:</span>
            {(format === 'gif' ? [10, 12, 15] : [30, 60]).map((rate) => (
              <button
                key={rate}
                type="button"
                disabled={exporting}
                onClick={() => setFps(rate)}
                className={`px-3 py-1 rounded-lg text-xs font-mono border cursor-pointer ${
                  fps === rate
                    ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                    : 'bg-[#0B090C] border-white/10 text-[#9E95A6]'
                }`}
              >
                {rate} fps
              </button>
            ))}
          </div>

          {format === 'gif' && (
            <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
              <input
                type="checkbox"
                checked={gifLoop}
                onChange={(e) => setGifLoop(e.target.checked)}
                className="accent-[#A52A3A]"
              />
              Infinite Loop
            </label>
          )}
        </div>

        {/* Progress Bar */}
        {exporting && (
          <div className="mb-5">
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[#9E95A6]">{stage}</span>
              <span className="font-mono text-white font-bold">{progress}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#A52A3A] transition-all duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="text-[11px] text-[#9E95A6] mt-2">
              Keep this tab open until export completes.
            </p>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {doneUrl && !exporting && (
          <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              Export ready (.{doneExt})
            </span>
            <a
              href={doneUrl}
              download={`shinobi-export.${doneExt}`}
              className="underline font-semibold text-white"
            >
              Download again
            </a>
          </div>
        )}

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={exporting}
            className="px-5 py-3.5 rounded-2xl bg-[#0B090C] hover:bg-[#1D1720] disabled:opacity-40 border border-white/15 text-white font-semibold text-sm transition cursor-pointer"
          >
            {doneUrl ? 'Done' : 'Close'}
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex-1 py-3.5 rounded-2xl bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-[#A52A3A]/25 transition cursor-pointer"
          >
            {exporting ? (
              <>
                <Sparkles className="w-4 h-4 animate-spin" />
                Exporting…
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Export {format === 'gif' ? 'GIF Loop' : `${resolution.toUpperCase()} MP4`}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
