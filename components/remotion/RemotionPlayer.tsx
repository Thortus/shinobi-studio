'use client';

import React, { useRef, useEffect } from 'react';
import { Player, PlayerRef } from '@remotion/player';
import { MainComposition } from '../../remotion/MainComposition';
import { EditProps, getAspectDimensions } from '../../lib/types/edit';
import { Crosshair } from 'lucide-react';

export const RemotionPlayer: React.FC<{
  props: EditProps;
  playerRef?: React.RefObject<PlayerRef | null>;
  onFrameUpdate?: (frame: number) => void;
  pickTargetMode?: 'zoom' | 'click' | null;
  onPickPoint?: (xPct: number, yPct: number) => void;
  showZoomPins?: boolean;
  selectedZoomId?: string | null;
  onSelectZoomPin?: (id: string) => void;
  panMode?: boolean;
  onPanDelta?: (dxPct: number, dyPct: number) => void;
}> = ({
  props,
  playerRef,
  onFrameUpdate,
  pickTargetMode,
  onPickPoint,
  showZoomPins = false,
  selectedZoomId,
  onSelectZoomPin,
  panMode = false,
  onPanDelta,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const durationInFrames =
    props.videoDurationInFrames && props.videoDurationInFrames > 0
      ? props.videoDurationInFrames
      : null;

  const ratio = props.canvasStyle?.aspectRatio ?? '16:9';
  const { width: compWidth, height: compHeight } = getAspectDimensions(ratio);

  const playerKey = durationInFrames
    ? `${props.videoUrl}-${Math.round(durationInFrames / 30)}-${ratio}`
    : null;

  // Properly subscribe to Remotion Player v4 'frameupdate' events (throttled ~12Hz to prevent audio/UI stutter)
  useEffect(() => {
    const player = playerRef?.current;
    if (!player || !onFrameUpdate) return;
    let lastEmit = 0;
    const handler = (e: { detail: { frame: number } }) => {
      const now = performance.now();
      if (now - lastEmit >= 80) {
        lastEmit = now;
        onFrameUpdate(e.detail.frame);
      }
    };
    player.addEventListener('frameupdate', handler);
    return () => {
      player.removeEventListener('frameupdate', handler);
    };
  }, [playerRef, onFrameUpdate, playerKey]);

  const aspectClass =
    ratio === '9:16'
      ? 'h-[60vh] aspect-[9/16] mx-auto'
      : ratio === '1:1'
        ? 'h-[56vh] aspect-square mx-auto'
        : ratio === '4:5'
          ? 'h-[58vh] aspect-[4/5] mx-auto'
          : 'w-full aspect-video';

  if (!durationInFrames || !props.videoUrl) {
    return (
      <div className="w-full aspect-video bg-[#0B090C] rounded-3xl overflow-hidden shadow-2xl border border-white/10 flex flex-col items-center justify-center gap-4">
        <div className="w-10 h-10 border-4 border-[#A52A3A]/30 border-t-[#A52A3A] rounded-full animate-spin" />
        <p className="text-[#9E95A6] text-xs uppercase tracking-widest font-mono">
          Detecting video duration…
        </p>
      </div>
    );
  }

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pickTargetMode || !onPickPoint || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    onPickPoint(Number(xPct.toFixed(1)), Number(yPct.toFixed(1)));
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${aspectClass} bg-black rounded-3xl overflow-hidden shadow-2xl border ${
        pickTargetMode ? 'border-sky-400 ring-2 ring-sky-400/30' : 'border-white/10'
      }`}
    >
      <Player
        key={playerKey}
        ref={playerRef}
        // @ts-ignore — Remotion's LooseComponentType doesn't accept typed props; runtime is correct
        component={MainComposition}
        inputProps={props}
        durationInFrames={durationInFrames}
        fps={30}
        compositionWidth={compWidth}
        compositionHeight={compHeight}
        style={{
          width: '100%',
          height: '100%',
        }}
        controls={!pickTargetMode}
        loop
      />

      {/* Visual Zoom Target Pins so user can see where every Zoom / Ultra Zoom is placed */}
      {showZoomPins && !pickTargetMode && props.zooms && props.zooms.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-20">
          {props.zooms.map((z, idx) => {
            const isSelected = selectedZoomId === z.id;
            const isUltra = z.scale >= 3;
            return (
              <button
                key={z.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectZoomPin?.(z.id);
                }}
                style={{ left: `${z.x}%`, top: `${z.y}%` }}
                className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shadow-lg border transition cursor-pointer ${
                  isUltra
                    ? 'bg-fuchsia-600/90 border-fuchsia-300 text-white'
                    : 'bg-sky-600/90 border-sky-300 text-white'
                } ${isSelected ? 'scale-110 ring-2 ring-white' : 'opacity-80 hover:opacity-100'}`}
                title={`Zoom #${idx + 1} (${z.scale.toFixed(1)}x) at ${(z.startFrame / 30).toFixed(1)}s`}
              >
                #{idx + 1} {z.scale.toFixed(1)}x
              </button>
            );
          })}
        </div>
      )}

      {/* Interactive Pan / Reposition Overlay (drag screen freely to frame what gets rendered) */}
      {panMode && !pickTargetMode && (
        <div
          onMouseDown={(e) => {
            dragStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onMouseMove={(e) => {
            if (!dragStartRef.current || !containerRef.current || !onPanDelta) return;
            const rect = containerRef.current.getBoundingClientRect();
            const dx = ((e.clientX - dragStartRef.current.x) / rect.width) * 100;
            const dy = ((e.clientY - dragStartRef.current.y) / rect.height) * 100;
            dragStartRef.current = { x: e.clientX, y: e.clientY };
            onPanDelta(dx, dy);
          }}
          onMouseUp={() => {
            dragStartRef.current = null;
          }}
          onMouseLeave={() => {
            dragStartRef.current = null;
          }}
          className="absolute inset-0 z-30 cursor-grab active:cursor-grabbing bg-black/5 flex items-start justify-center pt-3 select-none"
        >
          <div className="px-3.5 py-1.5 rounded-full bg-[#0B090C]/90 border border-[#A52A3A] text-white text-xs font-semibold shadow-xl pointer-events-none">
            Drag video to reposition framing
          </div>
        </div>
      )}

      {/* Interactive Focal Point Picker Overlay */}
      {pickTargetMode && (
        <div
          onClick={handleStageClick}
          className="absolute inset-0 z-30 cursor-crosshair bg-sky-500/5 flex items-start justify-center pt-4"
        >
          <div className="px-4 py-2 rounded-full bg-[#0B090C]/90 border border-sky-400/50 text-sky-300 text-xs font-semibold flex items-center gap-2 shadow-xl">
            <Crosshair className="w-4 h-4" />
            Click anywhere on the video to set {pickTargetMode === 'zoom' ? 'Zoom / Ultra Zoom' : 'Click Effect'} target
          </div>
        </div>
      )}
    </div>
  );
};
