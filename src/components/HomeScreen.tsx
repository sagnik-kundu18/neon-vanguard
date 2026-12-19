import React from 'react';
import { Crosshair, Play, Settings, Shield, Wrench, Zap } from 'lucide-react';
import { WEAPONS } from '../game/config';
import { SaveData } from '../game/types';

interface HomeScreenProps {
  save: SaveData;
  onPlay: () => void;
  onOpenArmory: () => void;
  onOpenSettings: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  save,
  onPlay,
  onOpenArmory,
  onOpenSettings,
}) => {
  const equipped = WEAPONS[save.equippedWeapon];
  const claimableCount = save.missions.filter((m) => !m.claimed && m.progress >= m.target).length;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between safe-top safe-bottom safe-x pointer-events-none">
      {/* Top Bar: High Score, Best Wave, Neon Shards */}
      <div className="flex items-center justify-between gap-4 pt-1 pointer-events-auto">
        <div className="flex items-baseline gap-4 font-mono-tab text-xs sm:text-sm text-slate-400">
          <span>
            BEST <strong className="text-slate-100 ml-1">{save.highScore.toLocaleString()}</strong>
          </span>
          <span className="hidden sm:inline" aria-hidden="true">·</span>
          <span className="hidden sm:inline">
            WAVE <strong className="text-[#00f5d4] ml-1">{save.bestWave}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 font-mono-tab text-sm font-bold text-[#ffbe0b]">
            <Zap className="w-4 h-4 fill-[#ffbe0b]/30" />
            <span>{save.shards.toLocaleString()}</span>
            <span className="text-[11px] font-semibold tracking-wider text-slate-400 hidden sm:inline">SHARDS</span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-700/70 bg-slate-950/75 text-slate-200 hover:border-[#00f5d4]/60 hover:text-[#00f5d4] transition-colors cursor-pointer"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Center Hero Title & Primary Actions */}
      <div className="flex flex-col items-center text-center gap-6 my-auto px-2 pointer-events-auto">
        <div className="flex flex-col items-center gap-2">
          <div className="font-mono-tab text-[11px] sm:text-xs font-semibold tracking-[0.26em] text-[#00f5d4] uppercase">
            Roguelike Twin-Stick Arena
          </div>
          <h1
            className="text-4xl sm:text-6xl font-black tracking-wider text-white leading-[1.02]"
            style={{ textShadow: '0 0 28px rgba(0,245,212,0.52), 0 0 56px rgba(0,245,212,0.2)', textWrap: 'balance' }}
          >
            NEON VANGUARD
            <span className="block text-xl sm:text-3xl tracking-[0.22em] text-[#ffbe0b] mt-1.5" style={{ textShadow: '0 0 20px rgba(255,190,11,0.55)' }}>
              OVERDRIVE
            </span>
          </h1>
        </div>

        {/* Equipped Loadout Readout */}
        <div className="flex items-center gap-2.5 text-xs font-mono-tab text-slate-300">
          <Crosshair className="w-3.5 h-3.5" style={{ color: equipped.color }} />
          <span>Equipped:</span>
          <strong style={{ color: equipped.color }}>{equipped.name}</strong>
        </div>

        {/* Primary CTA Buttons (Large mobile-first touch targets >= 48px) */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full max-w-md justify-center">
          <button
            type="button"
            onClick={onPlay}
            className="min-h-[52px] px-10 flex items-center justify-center gap-2.5 rounded-xl bg-[#00f5d4] text-[#041216] font-extrabold text-base tracking-[0.14em] uppercase shadow-[0_0_28px_rgba(0,245,212,0.45)] hover:bg-[#4fffe6] active:scale-[0.98] transition-all cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Play</span>
          </button>

          <button
            type="button"
            onClick={onOpenArmory}
            className="relative min-h-[52px] px-7 flex items-center justify-center gap-2 rounded-xl border border-[#ffbe0b]/50 bg-slate-950/80 text-[#ffbe0b] font-bold text-sm tracking-[0.12em] uppercase hover:bg-[#ffbe0b]/10 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Wrench className="w-4 h-4" />
            <span>Armory</span>
            {claimableCount > 0 && (
              <span className="ml-1 font-mono-tab text-[11px] font-extrabold text-[#041216] bg-[#ffbe0b] rounded-full px-1.5 py-0.5 leading-none">
                +{claimableCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Bottom Controls Hint (Adaptive Mobile / Desktop) */}
      <div className="flex flex-col items-center gap-2 pb-1 text-[11px] sm:text-xs font-mono-tab text-slate-400">
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span>Touch: Left Move · Right Aim &amp; Fire</span>
          </span>
          <span className="hidden sm:inline text-slate-600" aria-hidden="true">|</span>
          <span className="hidden sm:inline">PC: WASD · Mouse · Space Dash · E Overdrive</span>
        </div>
      </div>
    </div>
  );
};
