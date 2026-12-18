import React from 'react';
import { Volume2, VolumeX, Monitor, Gamepad2 } from 'lucide-react';

interface SettingsPanelProps {
  muted: boolean;
  crtScanlines: boolean;
  onToggleMute: () => void;
  onToggleCrt: () => void;
  onClose?: () => void;
  onLeaveMatch?: () => void;
}

const CONTROL_BINDINGS = [
  { action: 'Move Left / Right', keys: 'A / D  or  Left / Right Arrows' },
  { action: 'Jump / Extra Air Jumps', keys: 'W / Space / Up Arrow' },
  { action: 'Fast Fall', keys: 'S / Down Arrow' },
  { action: 'Standard Punch (1 Dmg + Knockback)', keys: 'Left Click  or  J' },
  { action: 'Place Destructible Block', keys: 'Right Click  or  K / B' },
  { action: 'Charge & Throw Bomb', keys: 'Hold Shift  or  G' },
  { action: 'Cast Class Ability', keys: 'Q  or  L' },
  { action: 'Spin Rune Shrine (2 Shards)', keys: 'E  or  F' },
  { action: 'Open In-Game Settings', keys: 'Escape' },
];

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  muted,
  crtScanlines,
  onToggleMute,
  onToggleCrt,
  onClose,
  onLeaveMatch,
}) => {
  return (
    <div className="retro-panel p-6 space-y-6 max-w-2xl w-full mx-auto">
      <div className="flex items-center justify-between gap-4 border-b-2 border-[#2C354D] pb-4">
        <div className="flex items-center gap-2.5">
          <Gamepad2 className="w-5 h-5 text-[#FFB000]" />
          <h2 className="text-xl font-bold text-[#F4F1DE]">SETTINGS & CONTROLS</h2>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="retro-btn px-4 py-1.5 text-xs font-bold bg-[#FFB000] text-[#0B0D14] hover:bg-[#FFC947] cursor-pointer whitespace-nowrap shrink-0"
          >
            Resume
          </button>
        )}
      </div>

      {/* Audio & Display Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          onClick={onToggleMute}
          className="retro-btn flex items-center justify-between px-4 py-3 bg-[#1B2133] hover:bg-[#232B42] text-left cursor-pointer"
        >
          <div>
            <div className="text-xs font-bold text-[#F4F1DE]">Arcade Sound FX</div>
            <div className="text-[11px] text-slate-400">
              {muted ? 'Muted' : 'Enabled'}
            </div>
          </div>
          {muted ? (
            <VolumeX className="w-5 h-5 text-[#FF3D5A]" />
          ) : (
            <Volume2 className="w-5 h-5 text-[#00E676]" />
          )}
        </button>

        <button
          onClick={onToggleCrt}
          className="retro-btn flex items-center justify-between px-4 py-3 bg-[#1B2133] hover:bg-[#232B42] text-left cursor-pointer"
        >
          <div>
            <div className="text-xs font-bold text-[#F4F1DE]">CRT Scanlines</div>
            <div className="text-[11px] text-slate-400">
              {crtScanlines ? 'Active' : 'Off'}
            </div>
          </div>
          <Monitor className={`w-5 h-5 ${crtScanlines ? 'text-[#00E5FF]' : 'text-slate-500'}`} />
        </button>
      </div>

      {/* Controls Reference */}
      <div>
        <h3 className="text-sm font-bold text-[#00E5FF] mb-3">CONTROLS</h3>
        <div className="border-2 border-[#2C354D] bg-[#0B0D14] divide-y divide-[#1E2638]">
          {CONTROL_BINDINGS.map((row) => (
            <div
              key={row.action}
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="text-slate-200">{row.action}</span>
              <span className="font-mono-nums font-bold text-[#FFB000]">{row.keys}</span>
            </div>
          ))}
        </div>
      </div>

      {onLeaveMatch && (
        <div className="pt-2 border-t-2 border-[#2C354D] flex justify-end">
          <button
            onClick={onLeaveMatch}
            className="retro-btn px-4 py-2 text-xs font-bold bg-[#FF3D5A] text-white hover:bg-[#FF5770] cursor-pointer whitespace-nowrap shrink-0"
          >
            Leave Match
          </button>
        </div>
      )}
    </div>
  );
};
