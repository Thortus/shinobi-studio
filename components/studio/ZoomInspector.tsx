'use client';

import { ZoomRegion, ClickEffect } from '@/lib/types/edit';
import { ZoomIn, Sparkles, Crosshair, Trash2, MousePointerClick } from 'lucide-react';

interface ZoomInspectorProps {
  zooms: ZoomRegion[];
  clickEffects: ClickEffect[];
  selectedZoomId: string | null;
  currentFrame: number;
  pickTargetMode: 'zoom' | 'click' | null;
  onSetPickTargetMode: (mode: 'zoom' | 'click' | null) => void;
  onAddZoom: (scale: number) => void;
  onSelectZoom: (id: string) => void;
  onUpdateZoom: (id: string, updates: Partial<ZoomRegion>) => void;
  onRemoveZoom: (id: string) => void;
  onAddClickEffect: (style: ClickEffect['style']) => void;
  onRemoveClickEffect: (id: string) => void;
}

export function ZoomInspector({
  zooms,
  clickEffects,
  selectedZoomId,
  pickTargetMode,
  onSetPickTargetMode,
  onAddZoom,
  onSelectZoom,
  onUpdateZoom,
  onRemoveZoom,
  onAddClickEffect,
  onRemoveClickEffect,
}: ZoomInspectorProps) {
  const selected = zooms.find((z) => z.id === selectedZoomId) || zooms[0] || null;

  return (
    <div className="flex flex-col gap-5 text-xs">
      {/* Quick Add Zoom / Ultra Zoom */}
      <div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
          Add Zoom at Playhead
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAddZoom(1.8)}
            className="py-2.5 px-3 rounded-xl bg-[#0B090C] hover:bg-[#1D1720] border border-white/15 hover:border-[#A52A3A]/60 text-white font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5 text-[#A52A3A]" />
            Smooth 1.8x
          </button>
          <button
            type="button"
            onClick={() => onAddZoom(4.2)}
            className="py-2.5 px-3 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] text-white font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-[#A52A3A]/20 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ultra 4.2x
          </button>
        </div>
      </div>

      {/* Selected Zoom Editor */}
      {selected && (
        <div className="bg-[#0B090C] border border-white/10 rounded-2xl p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-white">
              Active Zoom ({selected.scale.toFixed(1)}x)
            </span>
            <button
              type="button"
              aria-label="Delete active zoom"
              onClick={() => onRemoveZoom(selected.id)}
              className="text-rose-400 hover:text-rose-300 p-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onSetPickTargetMode(pickTargetMode === 'zoom' ? null : 'zoom')}
            className={`w-full py-2 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              pickTargetMode === 'zoom'
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-[#141016] border-white/10 text-white hover:border-sky-400/50'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            {pickTargetMode === 'zoom'
              ? 'Click on Video Preview Now…'
              : `Pick Focal Point (X:${selected.x}% Y:${selected.y}%)`}
          </button>

          <div>
            <div className="flex justify-between text-[#9E95A6] mb-1">
              <span>Zoom Scale (3x+ = Ultra Zoom)</span>
              <span className="font-mono text-white font-bold">{selected.scale.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={1.2}
              max={6.0}
              step={0.1}
              value={selected.scale}
              onChange={(e) => onUpdateZoom(selected.id, { scale: Number(e.target.value) })}
              className="w-full studio-range"
            />
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(['smooth', 'snappy', 'ultra'] as const).map((ease) => (
              <button
                key={ease}
                type="button"
                onClick={() => onUpdateZoom(selected.id, { easing: ease })}
                className={`py-1.5 rounded-lg border capitalize font-medium cursor-pointer ${
                  selected.easing === ease
                    ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                    : 'bg-[#141016] border-white/10 text-[#9E95A6]'
                }`}
              >
                {ease}
              </button>
            ))}
          </div>

          <label className="flex items-center justify-between text-[#9E95A6] cursor-pointer">
            <span>Subtle Motion Blur</span>
            <input
              type="checkbox"
              checked={Boolean(selected.motionBlur)}
              onChange={(e) => onUpdateZoom(selected.id, { motionBlur: e.target.checked })}
              className="accent-[#A52A3A]"
            />
          </label>
        </div>
      )}

      {/* List of Zooms */}
      {zooms.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {zooms.map((z, i) => (
            <button
              key={z.id}
              type="button"
              onClick={() => onSelectZoom(z.id)}
              className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left cursor-pointer ${
                selected?.id === z.id
                  ? 'bg-sky-500/15 border-sky-400/50 text-white'
                  : 'bg-[#0B090C] border-white/[0.06] text-[#9E95A6]'
              }`}
            >
              <span className="font-medium">
                #{i + 1} · {z.scale.toFixed(1)}x {z.scale >= 3 ? '(Ultra)' : ''}
              </span>
              <span className="font-mono text-[10px]">
                {(z.startFrame / 30).toFixed(1)}s–{(z.endFrame / 30).toFixed(1)}s
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Click Effects Section */}
      <div className="pt-4 border-t border-white/[0.08]">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1.5 mb-2">
          <MousePointerClick className="w-3.5 h-3.5 text-[#A52A3A]" />
          Click Effects
        </span>

        <div className="grid grid-cols-3 gap-1.5 mb-2">
          {(['ripple', 'ring', 'spotlight'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onAddClickEffect(st)}
              className="py-2 rounded-xl bg-[#0B090C] hover:bg-[#1D1720] border border-white/15 hover:border-[#A52A3A]/60 text-white font-semibold capitalize transition cursor-pointer"
            >
              + {st}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onSetPickTargetMode(pickTargetMode === 'click' ? null : 'click')}
          className={`w-full py-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            pickTargetMode === 'click'
              ? 'bg-[#A52A3A] border-[#A52A3A] text-white'
              : 'bg-[#0B090C] border-white/15 text-white hover:border-[#A52A3A]/60'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          {pickTargetMode === 'click'
            ? 'Click on Video Preview to Place Effect…'
            : 'Click on Video to Place Click Effect'}
        </button>

        {clickEffects.length > 0 && (
          <div className="mt-2.5 flex flex-col gap-1">
            {clickEffects.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#0B090C] border border-white/[0.06]"
              >
                <span className="capitalize text-white">
                  {c.style} @ {(c.frame / 30).toFixed(1)}s
                </span>
                <button
                  type="button"
                  aria-label="Delete click effect"
                  onClick={() => onRemoveClickEffect(c.id)}
                  className="text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
