'use client';

import {
  CanvasStyle,
  CropConfig,
  AspectRatioPreset,
  BrandPreset,
} from '@/lib/types/edit';
import { STUDIO_WALLPAPERS } from '@/lib/presets/wallpapers';
import { Maximize2, Frame, Sparkles, Save, Move, RotateCcw } from 'lucide-react';
import { useState } from 'react';

interface FrameInspectorProps {
  canvasStyle: CanvasStyle;
  crop: CropConfig;
  brandPresets: BrandPreset[];
  panMode: boolean;
  onTogglePanMode: () => void;
  onChangeStyle: (updates: Partial<CanvasStyle>) => void;
  onChangeCrop: (updates: Partial<CropConfig>) => void;
  onApplyPreset: (preset: BrandPreset) => void;
  onSavePreset: (name: string) => void;
}

const ASPECTS: { id: AspectRatioPreset; label: string; sub: string }[] = [
  { id: '16:9', label: '16:9', sub: 'Loom / YT' },
  { id: '9:16', label: '9:16', sub: 'Reels / Shorts' },
  { id: '1:1', label: '1:1', sub: 'Square' },
  { id: '4:5', label: '4:5', sub: 'IG Feed' },
];

export function FrameInspector({
  canvasStyle,
  crop,
  brandPresets,
  panMode,
  onTogglePanMode,
  onChangeStyle,
  onChangeCrop,
  onApplyPreset,
  onSavePreset,
}: FrameInspectorProps) {
  const [newPresetName, setNewPresetName] = useState('');

  return (
    <div className="flex flex-col gap-5 text-xs">
      {/* Brand Presets (1-click apply) */}
      <div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] flex items-center gap-1.5 mb-2">
          <Sparkles className="w-3 h-3 text-[#A52A3A]" />
          Brand Presets
        </span>
        <div className="flex flex-col gap-1.5 mb-2.5">
          {brandPresets.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onApplyPreset(p)}
              className="w-full text-left px-3 py-2 rounded-xl bg-[#0B090C] hover:bg-[#1D1720] border border-white/[0.08] hover:border-[#A52A3A]/50 text-white font-medium transition cursor-pointer"
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="Save current style as preset…"
            className="flex-1 px-3 py-1.5 rounded-xl bg-[#0B090C] border border-white/10 text-white placeholder-[#9E95A6]/50"
          />
          <button
            type="button"
            aria-label="Save current style as preset"
            disabled={!newPresetName.trim()}
            onClick={() => {
              onSavePreset(newPresetName.trim());
              setNewPresetName('');
            }}
            className="px-3 py-1.5 rounded-xl bg-[#A52A3A] hover:bg-[#C03547] disabled:opacity-40 text-white font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Save className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Canvas Mode: Styled Frame vs Full-Bleed (No Background) */}
      <div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
          Canvas Background Mode
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeStyle({ mode: 'styled' })}
            className={`p-2.5 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              canvasStyle.mode === 'styled'
                ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6] hover:text-white'
            }`}
          >
            <Frame className="w-3.5 h-3.5" />
            Styled Frame
          </button>
          <button
            type="button"
            onClick={() => onChangeStyle({ mode: 'full-bleed' })}
            className={`p-2.5 rounded-xl border font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              canvasStyle.mode === 'full-bleed'
                ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6] hover:text-white'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            No BG (Full)
          </button>
        </div>
        {canvasStyle.mode === 'full-bleed' && (
          <p className="text-[11px] text-[#9E95A6] mt-1.5">
            Full-screen mode active — Zooms &amp; Ultra Zooms still work directly on the full screen.
          </p>
        )}
      </div>

      {/* Aspect Ratio */}
      <div>
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
          Aspect Ratio
        </span>
        <div className="grid grid-cols-4 gap-1.5">
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onChangeStyle({ aspectRatio: a.id })}
              className={`py-2 px-1 rounded-xl border text-center transition cursor-pointer ${
                canvasStyle.aspectRatio === a.id
                  ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white'
                  : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6] hover:text-white'
              }`}
            >
              <div className="font-bold text-xs">{a.label}</div>
              <div className="text-[9px] opacity-70">{a.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Wallpapers & Gradients */}
      {canvasStyle.mode === 'styled' && (
        <>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2">
              Background Wallpaper
            </span>
            <div className="grid grid-cols-4 gap-2">
              {STUDIO_WALLPAPERS.map((wp) => {
                const selected = canvasStyle.backgroundValue === wp.value;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    title={wp.name}
                    onClick={() =>
                      onChangeStyle({
                        backgroundType: wp.type,
                        backgroundValue: wp.value,
                      })
                    }
                    className={`h-10 rounded-xl border transition cursor-pointer ${
                      selected
                        ? 'border-white ring-2 ring-[#A52A3A]'
                        : 'border-white/15 hover:border-white/40'
                    }`}
                    style={{ background: wp.value }}
                  />
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-[#9E95A6] mb-1">
                <span>Frame Padding</span>
                <span className="font-mono text-white">{canvasStyle.padding}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={16}
                step={1}
                value={canvasStyle.padding}
                onChange={(e) => onChangeStyle({ padding: Number(e.target.value) })}
                className="w-full studio-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-[#9E95A6] mb-1">
                <span>Rounded Corners</span>
                <span className="font-mono text-white">{canvasStyle.borderRadius}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={44}
                step={2}
                value={canvasStyle.borderRadius}
                onChange={(e) => onChangeStyle({ borderRadius: Number(e.target.value) })}
                className="w-full studio-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-[#9E95A6] mb-1">
                <span>Drop Shadow</span>
                <span className="font-mono text-white">{canvasStyle.shadow}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={canvasStyle.shadow}
                onChange={(e) => onChangeStyle({ shadow: Number(e.target.value) })}
                className="w-full studio-range"
              />
            </div>

            <div>
              <div className="flex justify-between text-[#9E95A6] mb-1">
                <span>Background Blur</span>
                <span className="font-mono text-white">{canvasStyle.backgroundBlur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={32}
                step={2}
                value={canvasStyle.backgroundBlur}
                onChange={(e) => onChangeStyle({ backgroundBlur: Number(e.target.value) })}
                className="w-full studio-range"
              />
            </div>
          </div>
        </>
      )}

      {/* Interactive Pan & Scale (Move screen freely to choose what gets rendered) */}
      <div className="pt-3 border-t border-white/[0.08] flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6]">
            Move &amp; Reframe Video
          </span>
          <button
            type="button"
            onClick={() => onChangeStyle({ panX: 0, panY: 0, frameScale: 1 })}
            className="text-[10px] text-[#A52A3A] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
        </div>

        <button
          type="button"
          onClick={onTogglePanMode}
          className={`w-full py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            panMode
              ? 'bg-[#A52A3A] border-[#A52A3A] text-white shadow'
              : 'bg-[#0B090C] border-white/15 text-white hover:border-[#A52A3A]/60'
          }`}
        >
          <Move className="w-3.5 h-3.5" />
          {panMode ? 'Dragging Enabled (Click to Lock)' : 'Drag Screen on Preview'}
        </button>

        <div>
          <div className="flex justify-between text-[11px] text-[#9E95A6] mb-0.5">
            <span>Base Zoom</span>
            <span className="font-mono text-white">{(canvasStyle.frameScale ?? 1).toFixed(2)}x</span>
          </div>
          <input
            type="range"
            min={1}
            max={2.5}
            step={0.05}
            value={canvasStyle.frameScale ?? 1}
            onChange={(e) => onChangeStyle({ frameScale: Number(e.target.value) })}
            className="w-full studio-range"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="flex justify-between text-[11px] text-[#9E95A6] mb-0.5">
              <span>Move X</span>
              <span className="font-mono text-white">{Math.round(canvasStyle.panX ?? 0)}%</span>
            </div>
            <input
              type="range"
              min={-50}
              max={50}
              step={1}
              value={canvasStyle.panX ?? 0}
              onChange={(e) => onChangeStyle({ panX: Number(e.target.value) })}
              className="w-full studio-range"
            />
          </div>
          <div>
            <div className="flex justify-between text-[11px] text-[#9E95A6] mb-0.5">
              <span>Move Y</span>
              <span className="font-mono text-white">{Math.round(canvasStyle.panY ?? 0)}%</span>
            </div>
            <input
              type="range"
              min={-50}
              max={50}
              step={1}
              value={canvasStyle.panY ?? 0}
              onChange={(e) => onChangeStyle({ panY: Number(e.target.value) })}
              className="w-full studio-range"
            />
          </div>
        </div>
      </div>

      {/* Crop Controls */}
      <div className="pt-3 border-t border-white/[0.08]">
        <span className="text-[10px] font-mono uppercase tracking-wider text-[#9E95A6] block mb-2.5">
          Screen Crop (Hide browser bars)
        </span>
        <div className="grid grid-cols-2 gap-3">
          {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
            <div key={side}>
              <div className="flex justify-between text-[11px] text-[#9E95A6] mb-0.5 capitalize">
                <span>{side}</span>
                <span className="font-mono text-white">{crop[side]}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                value={crop[side]}
                onChange={(e) => onChangeCrop({ [side]: Number(e.target.value) })}
                className="w-full studio-range"
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
