'use client';

import React, { useRef, useEffect, useState } from 'react';
import {
  ClipSegment,
  ZoomRegion,
  ClickEffect,
  SpeedRegion,
  Overlay,
} from '@/lib/types/edit';
import { Scissors, Trash2, ZoomIn, MousePointerClick, Gauge, Layers } from 'lucide-react';

interface ManualTimelineProps {
  durationInFrames: number;
  clips: ClipSegment[];
  zooms?: ZoomRegion[];
  clickEffects?: ClickEffect[];
  speedRegions?: SpeedRegion[];
  overlays?: Overlay[];
  selectedZoomId?: string | null;
  currentFrame: number;
  onSeek: (frame: number) => void;
  onSplit: (frame: number) => void;
  onRemove: (index: number) => void;
  onUpdateClip: (index: number, updates: Partial<ClipSegment>) => void;
  onSelectZoom?: (id: string) => void;
  onAddZoomQuick?: (scale: number) => void;
  onUpdateZoom?: (id: string, updates: Partial<ZoomRegion>) => void;
  onRemoveZoom?: (id: string) => void;
  onRemoveClick?: (id: string) => void;
  onRemoveSpeed?: (id: string) => void;
}

export function ManualTimeline({
  durationInFrames,
  clips,
  zooms = [],
  clickEffects = [],
  speedRegions = [],
  overlays = [],
  selectedZoomId,
  currentFrame,
  onSeek,
  onSplit,
  onRemove,
  onUpdateClip,
  onSelectZoom,
  onAddZoomQuick,
  onUpdateZoom,
  onRemoveZoom,
  onRemoveClick,
  onRemoveSpeed,
}: ManualTimelineProps) {
  const safeDuration = Math.max(1, durationInFrames);
  const [dragInfo, setDragInfo] = useState<{
    track: 'clip' | 'zoom';
    idx: number;
    zoomId?: string;
    type: 'left' | 'right' | 'move';
    initialX: number;
    initialStart: number;
    initialEnd: number;
    moved: boolean;
  } | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const canSplit = clips.some(
    (c) => currentFrame > c.startFrame + 10 && currentFrame < c.endFrame - 10
  );

  const seekFromClientX = (clientX: number) => {
    if (!timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const frame = Math.round((x / Math.max(1, rect.width)) * safeDuration);
    onSeek(Math.max(0, Math.min(frame, safeDuration - 1)));
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!dragInfo || !timelineRef.current) return;
    const rect = timelineRef.current.getBoundingClientRect();
    const deltaX = e.clientX - dragInfo.initialX;
    if (Math.abs(deltaX) > 3 && !dragInfo.moved) {
      setDragInfo((prev) => (prev ? { ...prev, moved: true } : null));
    }
    const deltaFrames = Math.round((deltaX / rect.width) * safeDuration);

    if (dragInfo.track === 'clip') {
      const clip = clips[dragInfo.idx];
      if (!clip) return;

      if (dragInfo.type === 'left') {
        const newStart = Math.max(0, Math.min(dragInfo.initialStart + deltaFrames, clip.endFrame - 10));
        onUpdateClip(dragInfo.idx, { startFrame: newStart, durationInFrames: clip.endFrame - newStart });
      } else if (dragInfo.type === 'right') {
        const newEnd = Math.max(clip.startFrame + 10, Math.min(dragInfo.initialEnd + deltaFrames, safeDuration));
        onUpdateClip(dragInfo.idx, { endFrame: newEnd, durationInFrames: newEnd - clip.startFrame });
      } else {
        const len = dragInfo.initialEnd - dragInfo.initialStart;
        let newStart = Math.max(0, dragInfo.initialStart + deltaFrames);
        let newEnd = newStart + len;
        if (newEnd > safeDuration) {
          newEnd = safeDuration;
          newStart = Math.max(0, newEnd - len);
        }
        onUpdateClip(dragInfo.idx, { startFrame: newStart, endFrame: newEnd });
      }
    } else if (dragInfo.track === 'zoom' && dragInfo.zoomId && onUpdateZoom) {
      const z = zooms.find((item) => item.id === dragInfo.zoomId);
      if (!z) return;

      if (dragInfo.type === 'left') {
        const newStart = Math.max(0, Math.min(dragInfo.initialStart + deltaFrames, z.endFrame - 15));
        onUpdateZoom(z.id, { startFrame: newStart });
      } else if (dragInfo.type === 'right') {
        const newEnd = Math.max(z.startFrame + 15, Math.min(dragInfo.initialEnd + deltaFrames, safeDuration));
        onUpdateZoom(z.id, { endFrame: newEnd });
      } else {
        const len = dragInfo.initialEnd - dragInfo.initialStart;
        let newStart = Math.max(0, dragInfo.initialStart + deltaFrames);
        let newEnd = newStart + len;
        if (newEnd > safeDuration) {
          newEnd = safeDuration;
          newStart = Math.max(0, newEnd - len);
        }
        onUpdateZoom(z.id, { startFrame: newStart, endFrame: newEnd });
      }
    }
  };

  useEffect(() => {
    if (!dragInfo) return;
    const onUp = (e: MouseEvent) => {
      // If user clicked a clip/zoom without dragging, scrub playhead to clicked position!
      if (!dragInfo.moved) {
        seekFromClientX(e.clientX);
      }
      setDragInfo(null);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragInfo, clips, zooms, safeDuration]);

  const handleTimelineClick = (e: React.MouseEvent) => {
    if (dragInfo) return;
    seekFromClientX(e.clientX);
  };

  const pct = (f: number) => `${Math.max(0, Math.min(100, (f / safeDuration) * 100))}%`;
  const widthPct = (start: number, end: number) =>
    `${Math.max(1.2, Math.min(100, ((end - start) / safeDuration) * 100))}%`;

  const fmt = (f: number) => {
    const sec = Math.floor(f / 30);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="w-full bg-[#141016] border border-white/[0.08] rounded-3xl p-4 sm:p-5 select-none shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-[#A52A3A]/15 border border-[#A52A3A]/30 rounded-xl">
            <Scissors className="w-4 h-4 text-[#A52A3A]" />
          </div>
          <div>
            <h3 className="text-white font-bold text-xs sm:text-sm tracking-tight">
              Multi-Track Studio Timeline
            </h3>
            <p className="text-[#9E95A6] text-[10px]">
              Click anywhere to scrub · Drag edges to trim clips &amp; zooms · Split at playhead
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="px-3 py-1.5 bg-[#0B090C] rounded-xl border border-white/10 font-mono text-xs text-white">
            <span className="text-[#A52A3A] font-bold">{fmt(currentFrame)}</span>
            <span className="text-[#9E95A6]"> / {fmt(safeDuration)}</span>
          </div>
          {onAddZoomQuick && (
            <>
              <button
                onClick={() => onAddZoomQuick(1.8)}
                className="bg-[#0B090C] hover:bg-[#1D1720] border border-white/15 hover:border-[#A52A3A]/60 text-white px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
                title="Add Smooth Zoom at Playhead (Z)"
              >
                <ZoomIn className="w-3.5 h-3.5 text-[#A52A3A]" />
                + Zoom 1.8x
              </button>
              <button
                onClick={() => onAddZoomQuick(4.2)}
                className="bg-[#0B090C] hover:bg-[#1D1720] border border-white/15 hover:border-[#A52A3A]/60 text-white px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1 cursor-pointer"
                title="Add Ultra Zoom at Playhead (Shift+Z)"
              >
                <ZoomIn className="w-3.5 h-3.5 text-[#A52A3A]" />
                + Ultra 4.2x
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onSplit(currentFrame)}
            disabled={!canSplit}
            title={
              canSplit
                ? 'Split clip at playhead (S)'
                : 'Move the playhead inside a clip (past frame 0) to split'
            }
            className="bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-40 disabled:cursor-not-allowed text-white px-3.5 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            Split Clip
          </button>
        </div>
      </div>

      {/* Multi-track lanes container */}
      <div
        ref={timelineRef}
        onMouseDown={handleTimelineClick}
        onClick={handleTimelineClick}
        className="relative bg-[#0B090C] rounded-2xl border border-white/[0.08] overflow-hidden cursor-crosshair flex flex-col divide-y divide-white/[0.05]"
      >
        {/* Lane 1: Video Clips */}
        <div className="relative h-14 flex items-center">
          <span className="absolute left-2.5 top-1.5 z-10 text-[9px] font-mono uppercase tracking-wider text-[#9E95A6]/70 pointer-events-none">
            Video Clips ({clips.length})
          </span>
          {clips.map((clip, idx) => (
            <div
              key={`clip-${idx}-${clip.startFrame}`}
              className="absolute top-5 bottom-1.5 bg-[#A52A3A]/25 border border-[#A52A3A]/60 rounded-lg group/clip hover:bg-[#A52A3A]/35 cursor-move"
              style={{ left: pct(clip.startFrame), width: widthPct(clip.startFrame, clip.endFrame) }}
              onMouseDown={(e) => {
                e.stopPropagation();
                setDragInfo({
                  track: 'clip',
                  idx,
                  type: 'move',
                  initialX: e.clientX,
                  initialStart: clip.startFrame,
                  initialEnd: clip.endFrame,
                  moved: false,
                });
              }}
            >
              <div
                className="absolute left-0 top-0 bottom-0 w-2 bg-[#A52A3A] rounded-l-lg cursor-ew-resize"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragInfo({
                    track: 'clip',
                    idx,
                    type: 'left',
                    initialX: e.clientX,
                    initialStart: clip.startFrame,
                    initialEnd: clip.endFrame,
                    moved: false,
                  });
                }}
              />
              <div
                className="absolute right-0 top-0 bottom-0 w-2 bg-[#A52A3A] rounded-r-lg cursor-ew-resize"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragInfo({
                    track: 'clip',
                    idx,
                    type: 'right',
                    initialX: e.clientX,
                    initialStart: clip.startFrame,
                    initialEnd: clip.endFrame,
                    moved: false,
                  });
                }}
              />
              {clips.length > 1 && (
                <button
                  type="button"
                  aria-label={`Remove clip ${idx + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(idx);
                  }}
                  className="absolute top-0.5 right-3 hidden group-hover/clip:flex w-4 h-4 bg-rose-600 text-white rounded items-center justify-center z-20 cursor-pointer"
                >
                  <Trash2 className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Lane 2: Zooms & Ultra Zooms */}
        <div className="relative h-12 flex items-center">
          <span className="absolute left-2.5 top-1 z-10 text-[9px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1 pointer-events-none">
            <ZoomIn className="w-2.5 h-2.5 text-[#A52A3A]" /> Zooms ({zooms.length})
          </span>
          {zooms.map((z, idx) => {
            const isUltra = z.scale >= 3;
            const isSelected = selectedZoomId === z.id;
            return (
              <div
                key={z.id}
                className={`absolute top-4 bottom-1.5 rounded-lg border group/zoom cursor-move flex items-center justify-center px-2 ${
                  isUltra
                    ? 'bg-[#A52A3A] border-[#C03547]'
                    : 'bg-[#732C3F]/85 border-[#A52A3A]'
                } ${isSelected ? 'ring-2 ring-[#A52A3A]/60' : ''}`}
                style={{ left: pct(z.startFrame), width: widthPct(z.startFrame, z.endFrame) }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onSelectZoom?.(z.id);
                  setDragInfo({
                    track: 'zoom',
                    idx,
                    zoomId: z.id,
                    type: 'move',
                    initialX: e.clientX,
                    initialStart: z.startFrame,
                    initialEnd: z.endFrame,
                    moved: false,
                  });
                }}
              >
                <span className="text-[10px] font-mono font-bold text-white truncate pointer-events-none">
                  {z.scale.toFixed(1)}x {isUltra ? 'ULTRA' : ''}
                </span>
                <div
                  className="absolute left-0 top-0 bottom-0 w-1.5 bg-white/50 rounded-l cursor-ew-resize"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setDragInfo({
                      track: 'zoom',
                      idx,
                      zoomId: z.id,
                      type: 'left',
                      initialX: e.clientX,
                      initialStart: z.startFrame,
                      initialEnd: z.endFrame,
                      moved: false,
                    });
                  }}
                />
                <div
                  className="absolute right-0 top-0 bottom-0 w-1.5 bg-white/50 rounded-r cursor-ew-resize"
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    setDragInfo({
                      track: 'zoom',
                      idx,
                      zoomId: z.id,
                      type: 'right',
                      initialX: e.clientX,
                      initialStart: z.startFrame,
                      initialEnd: z.endFrame,
                      moved: false,
                    });
                  }}
                />
                {onRemoveZoom && (
                  <button
                    type="button"
                    aria-label={`Remove zoom ${idx + 1}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveZoom(z.id);
                    }}
                    className="absolute -top-1 right-2 hidden group-hover/zoom:flex w-4 h-4 bg-rose-600 text-white rounded items-center justify-center z-20 cursor-pointer"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Lane 3: Click Effects + Speed Ramps + Overlays */}
        <div className="relative h-11 flex items-center">
          <span className="absolute left-2.5 top-1 z-10 text-[9px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-3 pointer-events-none">
            <span className="inline-flex items-center gap-1">
              <MousePointerClick className="w-2.5 h-2.5 text-[#A52A3A]" /> Clicks ({clickEffects.length})
            </span>
            <span className="inline-flex items-center gap-1">
              <Gauge className="w-2.5 h-2.5 text-[#A52A3A]" /> Speed ({speedRegions.length})
            </span>
            <span className="inline-flex items-center gap-1">
              <Layers className="w-2.5 h-2.5 text-[#A52A3A]" /> Overlays ({overlays.length})
            </span>
          </span>

          {/* Speed Regions */}
          {speedRegions.map((sr) => (
            <div
              key={sr.id}
              className="absolute top-4 bottom-1.5 rounded bg-[#732C3F]/25 border border-[#A52A3A]/60 group/sp flex items-center justify-center"
              style={{ left: pct(sr.startFrame), width: widthPct(sr.startFrame, sr.endFrame) }}
            >
              <span className="text-[9px] font-mono font-bold text-[#A52A3A]">{sr.rate}x</span>
              {onRemoveSpeed && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveSpeed(sr.id);
                  }}
                  className="absolute -top-1 right-0.5 hidden group-hover/sp:flex w-3.5 h-3.5 bg-rose-600 text-white rounded items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-2 h-2" />
                </button>
              )}
            </div>
          ))}

          {/* Overlays */}
          {overlays.map((ov) => (
            <div
              key={ov.id}
              className="absolute bottom-1 h-2 rounded-full bg-[#732C3F]"
              style={{
                left: pct(ov.startFrame),
                width: widthPct(ov.startFrame, ov.startFrame + ov.duration),
              }}
              title={`${ov.type}: ${ov.src}`}
            />
          ))}

          {/* Click Effects Pins */}
          {clickEffects.map((ce) => (
            <button
              key={ce.id}
              onClick={(e) => {
                e.stopPropagation();
                onSeek(ce.frame);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onRemoveClick?.(ce.id);
              }}
              style={{ left: pct(ce.frame) }}
              title={`Click (${ce.style}) @ ${fmt(ce.frame)} — Double click to delete`}
              className="absolute top-4 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#A52A3A] border-2 border-white shadow hover:scale-125 transition z-20 cursor-pointer"
            />
          ))}
        </div>

        {/* Playhead */}
        <div
          className="absolute top-0 bottom-0 w-0.5 bg-[#E11D48] shadow-[0_0_12px_rgba(225,29,72,0.8)] z-30 pointer-events-none"
          style={{ left: pct(currentFrame) }}
        >
          <div className="w-3 h-3 -ml-[5px] bg-[#E11D48] rounded-b-md" />
        </div>
      </div>
    </div>
  );
}
