import React from 'react';
import { Award, RotateCcw, Wrench, Zap } from 'lucide-react';
import { RunSummary } from '../game/types';

interface SummaryScreenProps {
  summary: RunSummary;
  onRetry: () => void;
  onArmory: () => void;
  onMenu: () => void;
}

export const SummaryScreen: React.FC<SummaryScreenProps> = ({
  summary,
  onRetry,
  onArmory,
  onMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#04060d]/84 backdrop-blur-sm safe-top safe-bottom safe-x">
      <div className="w-full max-w-md rounded-2xl border border-[#ff2a6d]/45 bg-[#070d1c]/95 p-6 sm:p-7 flex flex-col items-center gap-5 shadow-[0_24px_64px_rgba(0,0,0,0.8)]">
        <div className="text-center">
          <div className="font-mono-tab text-[11px] font-bold tracking-[0.22em] text-[#ff2a6d] uppercase">
            Run Complete
          </div>
          <h2 className="text-3xl font-black tracking-wider text-white mt-1">
            {summary.isNewBest ? 'NEW HIGH SCORE' : 'SECTOR LOST'}
          </h2>
          <div className="font-mono-tab text-2xl font-black text-[#00f5d4] mt-1">
            {summary.score.toLocaleString()}
          </div>
        </div>

        {/* Run Metrics */}
        <div className="grid grid-cols-2 gap-3 w-full py-3 border-y border-slate-800/90 font-mono-tab">
          <div className="flex flex-col items-center">
            <span className="text-[10px] text-slate-400 tracking-wider">WAVE REACHED</span>
            <span className="text-xl font-extrabold text-white mt-0.5">{summary.wave}</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[10px] text-slate-400 tracking-wider">DAMAGE DEALT</span>
            <span className="text-xl font-extrabold text-white mt-0.5">
              {summary.damageDealt.toLocaleString()}
            </span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[10px] text-slate-400 tracking-wider">HOSTILES</span>
            <span className="text-lg font-bold text-slate-200 mt-0.5">{summary.kills}</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-[10px] text-slate-400 tracking-wider">MAX COMBO</span>
            <span className="text-lg font-bold text-[#ffbe0b] mt-0.5">{summary.maxCombo}x</span>
          </div>
        </div>

        {/* Shards Earned */}
        <div className="flex items-center gap-2 font-mono-tab text-base font-extrabold text-[#ffbe0b]">
          <Zap className="w-5 h-5 fill-[#ffbe0b]/35" />
          <span>+{summary.shardsEarned} Neon Shards Earned</span>
        </div>

        {/* Newly Completed Missions */}
        {summary.completedMissions.length > 0 && (
          <div className="w-full rounded-xl border border-[#ffbe0b]/45 bg-[#ffbe0b]/10 p-3 flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-[#ffbe0b] uppercase">
              <Award className="w-4 h-4" />
              <span>Mission Complete — Claim in Armory</span>
            </div>
            {summary.completedMissions.map((title) => (
              <div key={title} className="text-xs text-slate-200 pl-5">
                {title}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 w-full">
          <button
            type="button"
            onClick={onRetry}
            className="flex-1 min-h-[50px] rounded-xl bg-[#00f5d4] text-[#041216] font-extrabold text-sm tracking-[0.12em] uppercase flex items-center justify-center gap-2 hover:bg-[#4fffe6] active:scale-[0.98] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={onArmory}
            className="flex-1 min-h-[50px] rounded-xl border border-[#ffbe0b]/60 bg-[#ffbe0b]/10 text-[#ffbe0b] font-bold text-sm tracking-[0.1em] uppercase flex items-center justify-center gap-2 hover:bg-[#ffbe0b]/20 active:scale-[0.98] cursor-pointer"
          >
            <Wrench className="w-4 h-4" />
            <span>Armory</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onMenu}
          className="text-xs font-mono-tab font-semibold text-slate-400 hover:text-white tracking-widest uppercase cursor-pointer"
        >
          Back to Home
        </button>
      </div>
    </div>
  );
};
