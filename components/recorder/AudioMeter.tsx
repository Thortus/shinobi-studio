'use client';

import { Mic, MicOff, AlertTriangle } from 'lucide-react';

interface AudioMeterProps {
  db: number;
  normalized: number; // 0..1
  clipping: boolean;
  gateOpen: boolean;
  muted?: boolean;
}

export function AudioMeter({ db, normalized, clipping, gateOpen, muted }: AudioMeterProps) {
  const pct = muted ? 0 : Math.max(0, Math.min(100, Math.round(normalized * 100)));

  return (
    <div className="bg-[#0B090C] border border-white/[0.08] rounded-2xl p-3.5">
      <div className="flex items-center justify-between text-[11px] mb-2">
        <div className="flex items-center gap-2">
          {muted ? (
            <MicOff className="w-3.5 h-3.5 text-rose-400" />
          ) : (
            <Mic className={`w-3.5 h-3.5 ${gateOpen ? 'text-emerald-400' : 'text-[#9E95A6]'}`} />
          )}
          <span className="font-semibold text-white">Mic Monitor</span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
              gateOpen
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-white/5 text-[#9E95A6]'
            }`}
          >
            {muted ? 'MUTED' : gateOpen ? 'OPEN' : 'GATED'}
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono">
          {clipping && (
            <span className="inline-flex items-center gap-1 text-rose-400 text-[10px] font-bold">
              <AlertTriangle className="w-3 h-3" /> CLIP
            </span>
          )}
          <span className="text-[#9E95A6]">{muted ? '-∞ dB' : `${db} dB`}</span>
        </div>
      </div>

      {/* Segmented OBS-style VU bar */}
      <div className="relative h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${pct}%`,
            background:
              pct > 88
                ? 'linear-gradient(90deg, #10B981 0%, #F59E0B 72%, #EF4444 100%)'
                : pct > 65
                  ? 'linear-gradient(90deg, #10B981 0%, #F59E0B 100%)'
                  : '#10B981',
          }}
        />
      </div>

      <div className="flex justify-between text-[9px] font-mono text-[#9E95A6]/60 mt-1">
        <span>-60</span>
        <span>-36</span>
        <span>-18</span>
        <span>-6</span>
        <span>0 dB</span>
      </div>
    </div>
  );
}
