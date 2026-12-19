import React from 'react';
import { Music, Smartphone, Volume2, VolumeX, X, Crosshair } from 'lucide-react';
import { GameSettings } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04060d]/85 backdrop-blur-md safe-top safe-bottom safe-x">
      <div className="w-full max-w-md rounded-2xl border border-[#00f5d4]/30 bg-[#070d1c]/95 p-6 flex flex-col gap-5 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black tracking-wider text-white">SETTINGS</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-700/70 text-slate-300 hover:border-[#00f5d4]/60 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Music Volume & Toggle */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Music className="w-4 h-4 text-[#00f5d4]" />
              <span>Synthwave Music</span>
            </label>
            <button
              type="button"
              onClick={() => onChange({ musicMuted: !settings.musicMuted })}
              className={`min-h-[38px] px-3 rounded-lg font-mono-tab text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                settings.musicMuted
                  ? 'border-slate-700 text-slate-500 bg-slate-900'
                  : 'border-[#00f5d4]/60 text-[#00f5d4] bg-[#00f5d4]/10'
              }`}
            >
              {settings.musicMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{settings.musicMuted ? 'OFF' : `${Math.round(settings.musicVolume * 100)}%`}</span>
            </button>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.musicVolume}
            onChange={(e) => onChange({ musicVolume: Number(e.target.value), musicMuted: false })}
            className="w-full accent-[#00f5d4] cursor-pointer"
          />
        </div>

        {/* SFX Volume & Toggle */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-200">
              <Volume2 className="w-4 h-4 text-[#ffbe0b]" />
              <span>Sound Effects</span>
            </label>
            <button
              type="button"
              onClick={() => onChange({ sfxMuted: !settings.sfxMuted })}
              className={`min-h-[38px] px-3 rounded-lg font-mono-tab text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                settings.sfxMuted
                  ? 'border-slate-700 text-slate-500 bg-slate-900'
                  : 'border-[#ffbe0b]/60 text-[#ffbe0b] bg-[#ffbe0b]/10'
              }`}
            >
              {settings.sfxMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{settings.sfxMuted ? 'OFF' : `${Math.round(settings.sfxVolume * 100)}%`}</span>
            </button>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.sfxVolume}
            onChange={(e) => onChange({ sfxVolume: Number(e.target.value), sfxMuted: false })}
            className="w-full accent-[#ffbe0b] cursor-pointer"
          />
        </div>

        {/* Haptic Feedback Toggle */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Smartphone className="w-4 h-4 text-[#38bdf8]" />
            <span>Haptic Vibration</span>
          </div>
          <button
            type="button"
            onClick={() => onChange({ haptics: !settings.haptics })}
            className={`min-h-[40px] min-w-[74px] rounded-lg font-mono-tab text-xs font-bold border cursor-pointer ${
              settings.haptics
                ? 'border-[#38bdf8]/60 text-[#38bdf8] bg-[#38bdf8]/15'
                : 'border-slate-700 text-slate-500 bg-slate-900'
            }`}
          >
            {settings.haptics ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Desktop Auto-Fire Toggle */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <Crosshair className="w-4 h-4 text-[#c084fc]" />
            <span>PC Auto-Fire</span>
          </div>
          <button
            type="button"
            onClick={() => onChange({ autoFireDesktop: !settings.autoFireDesktop })}
            className={`min-h-[40px] min-w-[74px] rounded-lg font-mono-tab text-xs font-bold border cursor-pointer ${
              settings.autoFireDesktop
                ? 'border-[#c084fc]/60 text-[#c084fc] bg-[#c084fc]/15'
                : 'border-slate-700 text-slate-500 bg-slate-900'
            }`}
          >
            {settings.autoFireDesktop ? 'ON' : 'OFF'}
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[48px] w-full rounded-xl bg-[#00f5d4] text-[#041216] font-extrabold text-sm tracking-widest uppercase hover:bg-[#4fffe6] cursor-pointer mt-1"
        >
          Done
        </button>
      </div>
    </div>
  );
};
