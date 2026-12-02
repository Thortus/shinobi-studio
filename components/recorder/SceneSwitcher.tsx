'use client';

import { Monitor, PictureInPicture2, Columns2, Camera } from 'lucide-react';

export type ObsScene = 'screen' | 'combo' | 'split' | 'camera';

interface SceneSwitcherProps {
  scene: ObsScene;
  onChange: (scene: ObsScene) => void;
  disabled?: boolean;
}

const SCENES: { id: ObsScene; label: string; keyHint: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'screen', label: 'Screen', keyHint: '1', icon: Monitor },
  { id: 'combo', label: 'Screen + Cam', keyHint: '2', icon: PictureInPicture2 },
  { id: 'split', label: 'Split 50/50', keyHint: '3', icon: Columns2 },
  { id: 'camera', label: 'Camera Full', keyHint: '4', icon: Camera },
];

export function SceneSwitcher({ scene, onChange, disabled }: SceneSwitcherProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
      {SCENES.map((item) => {
        const Icon = item.icon;
        const active = scene === item.id;
        return (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onChange(item.id)}
            className={`relative flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
              active
                ? 'bg-[#A52A3A]/20 border-[#A52A3A] text-white shadow-sm shadow-[#A52A3A]/20'
                : 'bg-[#0B090C] border-white/[0.08] text-[#9E95A6] hover:text-white hover:border-white/20'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{item.label}</span>
            <span className="hidden md:inline-flex items-center justify-center w-4 h-4 rounded bg-white/10 text-[9px] font-mono text-[#9E95A6]">
              {item.keyHint}
            </span>
          </button>
        );
      })}
    </div>
  );
}
