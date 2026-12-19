import React from 'react';
import { Flame, Pause, Shield, Wind, Zap } from 'lucide-react';
import { HUDSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HUDSnapshot;
  onPause: () => void;
  onDash: () => void;
  onOverdrive: () => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({ hud, onPause, onDash, onOverdrive }) => {
  const hpFrac = Math.max(0, Math.min(1, hud.hp / Math.max(1, hud.maxHp)));
  const xpFrac = Math.max(0, Math.min(1, hud.xp / Math.max(1, hud.xpToNext)));
  const odReady = hud.overdriveCharge >= 100 && !hud.overdriveActive;

  // Circular SVG dash sweep math
  const dashR = 26;
  const dashCirc = 2 * Math.PI * dashR;
  const dashOffset = dashCirc * (1 - hud.dashCooldownFrac);

  // Overdrive circular fill math
  const odR = 30;
  const odCirc = 2 * Math.PI * odR;
  const odFrac = hud.overdriveActive ? hud.overdriveTimeLeft / 5.0 : hud.overdriveCharge / 100;
  const odOffset = odCirc * (1 - Math.max(0, Math.min(1, odFrac)));

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-top safe-bottom safe-x">
      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: HP & Shield */}
        <div className="flex flex-col gap-1.5 min-w-[138px] sm:min-w-[196px]">
          <div className="flex items-baseline justify-between text-[10px] sm:text-[11px] font-mono-tab font-semibold text-slate-300">
            <span>HULL</span>
            <span>{hud.hp}/{hud.maxHp}</span>
          </div>
          <div className="h-2.5 w-full bg-slate-950/85 border border-slate-700/70 rounded-sm overflow-hidden">
            <div
              className="h-full origin-left transition-transform duration-75"
              style={{
                transform: `scaleX(${hpFrac})`,
                background:
                  hpFrac <= 0.3
                    ? 'linear-gradient(90deg, #ff2a6d, #ff6b35)'
                    : hpFrac <= 0.6
                      ? 'linear-gradient(90deg, #f59e0b, #ffbe0b)'
                      : 'linear-gradient(90deg, #10b981, #00f5d4)',
              }}
            />
          </div>

          {/* Shield Bars */}
          <div className="flex items-center gap-1.5 mt-0.5">
            <Shield className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
            <div className="flex items-center gap-1 flex-1">
              {Array.from({ length: hud.maxShield }).map((_, idx) => (
                <div
                  key={idx}
                  className={`h-1.5 flex-1 rounded-xs border transition-colors ${
                    idx < hud.shield
                      ? 'bg-[#38bdf8] border-[#e0f2fe] shadow-[0_0_8px_rgba(56,189,248,0.8)]'
                      : 'bg-slate-950/75 border-[#38bdf8]/35'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono-tab text-[10px] text-[#38bdf8] font-bold">
              {hud.shield}/{hud.maxShield}
            </span>
          </div>
        </div>

        {/* Top-Center: Wave & Segmented Boss Health Bar */}
        <div className="flex flex-col items-center gap-1 flex-1 max-w-[340px] px-1">
          <div className="flex items-baseline gap-2 font-mono-tab text-xs sm:text-sm font-bold tracking-wider">
            <span className="text-[#00f5d4]">WAVE {hud.wave}</span>
            {!hud.boss && (
              <>
                <span className="text-slate-600" aria-hidden="true">·</span>
                <span className="text-[11px] text-slate-400">{hud.enemiesRemaining} LEFT</span>
              </>
            )}
          </div>

          {hud.boss && (
            <div className="w-full flex flex-col gap-1">
              <div className="flex items-baseline justify-between font-mono-tab text-[10px] font-bold tracking-wider">
                <span className={hud.boss.phase === 2 ? 'text-[#ff6b35]' : 'text-[#ff2a6d]'}>
                  {hud.boss.name} {hud.boss.phase === 2 ? '· RAGE' : ''}
                </span>
                <span className="text-slate-200">{hud.boss.hp.toLocaleString()}</span>
              </div>
              <div className="relative h-3 w-full bg-slate-950/90 border border-[#ff2a6d]/65 rounded-xs overflow-hidden shadow-[0_0_14px_rgba(255,42,109,0.3)]">
                <div
                  className="h-full origin-left transition-transform duration-75"
                  style={{
                    transform: `scaleX(${Math.max(0, Math.min(1, hud.boss.hp / hud.boss.maxHp))})`,
                    background:
                      hud.boss.phase === 2
                        ? 'linear-gradient(90deg, #ff1e56, #ff6b35, #ffbe0b)'
                        : 'linear-gradient(90deg, #ff1e56, #ff2a6d)',
                  }}
                />
                {/* Phase segment markers (25%, 50%, 75%) */}
                <div className="absolute inset-y-0 left-1/4 w-px bg-black/70" />
                <div className="absolute inset-y-0 left-1/2 w-[2px] bg-[#ffbe0b]/85" />
                <div className="absolute inset-y-0 left-3/4 w-px bg-black/70" />
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Score / Combo / Shards / Pause */}
        <div className="flex items-start gap-2 sm:gap-3">
          <div className="flex flex-col items-end font-mono-tab leading-tight">
            <span className="text-sm sm:text-lg font-extrabold text-white">
              {hud.score.toLocaleString()}
            </span>
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-bold mt-0.5">
              {hud.combo > 1 && (
                <span className="text-[#ffbe0b]" style={{ textShadow: '0 0 8px rgba(255,190,11,0.6)' }}>
                  {hud.combo}x
                </span>
              )}
              <span className="flex items-center gap-0.5 text-[#ffbe0b]">
                <Zap className="w-3 h-3 fill-[#ffbe0b]/40" />
                {hud.runShards}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onPause}
            aria-label="Pause"
            className="pointer-events-auto min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700/70 bg-slate-950/75 text-slate-200 hover:border-[#00f5d4]/60 hover:text-[#00f5d4] active:scale-95 transition-all cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* BOTTOM AREA: Ergonomic Right Thumb Buttons + Full-Width XP Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-end justify-between gap-2">
          {/* Active Perks compact text strip */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 max-w-[55%] text-[10px] font-mono-tab font-semibold">
            {hud.activePerks.slice(0, 5).map((perk) => (
              <span key={perk.id} style={{ color: perk.color }} className="opacity-90">
                {perk.name} {perk.level > 1 ? `Lv.${perk.level}` : ''}
              </span>
            ))}
          </div>

          {/* Right-side Ergonomic Thumb Buttons (Dash & Overdrive) */}
          <div className="flex items-center gap-3 pointer-events-auto pb-1">
            {/* Overdrive Button */}
            <button
              type="button"
              onTouchStart={(e) => { e.stopPropagation(); onOverdrive(); }}
              onClick={onOverdrive}
              aria-label="Activate Overdrive"
              className={`relative w-[68px] h-[68px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-90 cursor-pointer ${
                odReady
                  ? 'bg-[#ffbe0b]/25 border-[#ffbe0b] text-[#ffbe0b] overdrive-ready'
                  : hud.overdriveActive
                    ? 'bg-[#00f5d4]/25 border-[#00f5d4] text-[#00f5d4]'
                    : 'bg-slate-950/75 border-slate-700/80 text-slate-400'
              }`}
            >
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 68 68">
                <circle
                  cx="34"
                  cy="34"
                  r={odR}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="3.5"
                />
                <circle
                  cx="34"
                  cy="34"
                  r={odR}
                  fill="none"
                  stroke={hud.overdriveActive ? '#00f5d4' : '#ffbe0b'}
                  strokeWidth="3.5"
                  strokeDasharray={odCirc}
                  strokeDashoffset={odOffset}
                  strokeLinecap="round"
                />
              </svg>
              <Flame className="w-5 h-5" />
              <span className="font-mono-tab text-[9px] font-extrabold tracking-wider mt-0.5">
                {hud.overdriveActive
                  ? `${hud.overdriveTimeLeft.toFixed(1)}s`
                  : odReady
                    ? 'READY'
                    : `${Math.floor(hud.overdriveCharge)}%`}
              </span>
            </button>

            {/* Dash Button with Circular Cooldown Sweep */}
            <button
              type="button"
              onTouchStart={(e) => { e.stopPropagation(); onDash(); }}
              onClick={onDash}
              aria-label="Dash"
              className={`relative w-[60px] h-[60px] rounded-full flex flex-col items-center justify-center border-2 transition-transform active:scale-90 cursor-pointer ${
                hud.dashCooldownFrac <= 0
                  ? 'bg-[#00f5d4]/20 border-[#00f5d4] text-[#00f5d4] shadow-[0_0_16px_rgba(0,245,212,0.35)]'
                  : 'bg-slate-950/75 border-slate-700/80 text-slate-400'
              }`}
            >
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 60 60">
                <circle
                  cx="30"
                  cy="30"
                  r={dashR}
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="3"
                />
                <circle
                  cx="30"
                  cy="30"
                  r={dashR}
                  fill="none"
                  stroke="#00f5d4"
                  strokeWidth="3"
                  strokeDasharray={dashCirc}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                />
              </svg>
              <Wind className="w-5 h-5" />
              <span className="font-mono-tab text-[9px] font-extrabold tracking-wider mt-0.5">
                {hud.dashCooldownFrac <= 0 ? 'DASH' : `${hud.dashCooldownSec.toFixed(1)}`}
              </span>
            </button>
          </div>
        </div>

        {/* Bottom XP Progress Bar */}
        <div className="flex items-center gap-2.5">
          <span className="font-mono-tab text-[11px] font-extrabold text-[#38bdf8] whitespace-nowrap">
            LV {hud.level}
          </span>
          <div className="h-2 flex-1 bg-slate-950/90 border border-[#38bdf8]/40 rounded-full overflow-hidden">
            <div
              className="h-full origin-left transition-transform duration-100"
              style={{
                transform: `scaleX(${xpFrac})`,
                background: 'linear-gradient(90deg, #0ea5e9, #00f5d4)',
                boxShadow: '0 0 12px rgba(56,189,248,0.65)',
              }}
            />
          </div>
          <span className="font-mono-tab text-[10px] text-slate-400 whitespace-nowrap">
            {hud.xp}/{hud.xpToNext} XP
          </span>
        </div>
      </div>
    </div>
  );
};
