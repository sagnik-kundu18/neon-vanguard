import React from 'react';
import { Home, Play, RotateCcw, Settings } from 'lucide-react';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  onResume,
  onRestart,
  onSettings,
  onMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060d]/78 backdrop-blur-sm safe-top safe-bottom safe-x">
      <div className="w-full max-w-sm rounded-2xl border border-[#00f5d4]/35 bg-[#070d1c]/95 p-7 flex flex-col items-center gap-5 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="text-center">
          <div className="font-mono-tab text-[11px] font-bold tracking-[0.22em] text-[#00f5d4] uppercase">
            Run Suspended
          </div>
          <h2 className="text-3xl font-black tracking-wider text-white mt-1">PAUSED</h2>
        </div>

        <div className="flex flex-col gap-2.5 w-full">
          <button
            type="button"
            onClick={onResume}
            className="min-h-[48px] w-full rounded-xl bg-[#00f5d4] text-[#041216] font-extrabold text-sm tracking-[0.12em] uppercase flex items-center justify-center gap-2 hover:bg-[#4fffe6] cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="min-h-[46px] w-full rounded-xl border border-slate-700 text-slate-200 font-bold text-xs tracking-widest uppercase flex items-center justify-center gap-2 hover:border-[#00f5d4]/50 hover:text-[#00f5d4] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Restart Run</span>
          </button>

          <button
            type="button"
            onClick={onSettings}
            className="min-h-[46px] w-full rounded-xl border border-slate-700 text-slate-200 font-bold text-xs tracking-widest uppercase flex items-center justify-center gap-2 hover:border-[#00f5d4]/50 hover:text-[#00f5d4] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={onMenu}
            className="min-h-[46px] w-full rounded-xl border border-slate-800 text-slate-400 font-bold text-xs tracking-widest uppercase flex items-center justify-center gap-2 hover:text-white cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>
        </div>
      </div>
    </div>
  );
};
