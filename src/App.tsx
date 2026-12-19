import { useEffect, useRef, useState } from 'react';
import { ArmoryScreen } from './components/ArmoryScreen';
import { GameHUD } from './components/GameHUD';
import { HomeScreen } from './components/HomeScreen';
import { PauseModal } from './components/PauseModal';
import { PerkModal } from './components/PerkModal';
import { SettingsModal } from './components/SettingsModal';
import { SummaryScreen } from './components/SummaryScreen';
import { NeonVanguardEngine } from './game/Engine';
import {
  GameScreen,
  GameSettings,
  HUDSnapshot,
  MissionId,
  PerkId,
  RunSummary,
  SaveData,
  StatUpgradeId,
  WeaponId,
} from './game/types';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<NeonVanguardEngine | null>(null);

  const [hud, setHud] = useState<HUDSnapshot | null>(null);
  const [save, setSave] = useState<SaveData | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [armoryOpen, setArmoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new NeonVanguardEngine(canvas, {
      onHUD: (snapshot) => setHud(snapshot),
      onRunEnd: (runSummary) => setSummary(runSummary),
      onSaveChanged: (nextSave) => setSave(nextSave),
    });
    engineRef.current = engine;
    setSave(engine.save.getData());

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handlePlay = () => {
    setArmoryOpen(false);
    setSettingsOpen(false);
    setSummary(null);
    engineRef.current?.startRun();
  };

  const handlePause = () => {
    engineRef.current?.togglePause();
  };

  const handleMenu = () => {
    setArmoryOpen(false);
    setSettingsOpen(false);
    setSummary(null);
    engineRef.current?.returnToMenu();
    if (engineRef.current) setSave(engineRef.current.save.getData());
  };

  const handleWeaponAction = (id: WeaponId) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.unlock();
    const res = engine.save.purchaseOrEquipWeapon(id);
    if (res.ok) {
      engine.audio.playUiClick();
      setSave(res.data);
    }
  };

  const handleUpgradeStat = (id: StatUpgradeId) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.unlock();
    const res = engine.save.upgradeStat(id);
    if (res.ok) {
      engine.audio.playPickup('shard');
      setSave(res.data);
    }
  };

  const handleClaimMission = (id: MissionId) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.unlock();
    const res = engine.save.claimMission(id);
    if (res.ok) {
      engine.audio.playLevelUp();
      setSave(res.data);
    }
  };

  const handleSettingsChange = (partial: Partial<GameSettings>) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.unlock();
    const next = engine.save.updateSettings(partial);
    engine.refreshSettings();
    setSave(next);
  };

  const handleSelectPerk = (id: PerkId) => {
    engineRef.current?.selectPerk(id);
  };

  const screen = hud?.screen ?? GameScreen.MENU;
  const cursorClass =
    screen === GameScreen.PLAYING && !hud?.isTouchDevice ? 'cursor-none' : 'cursor-default';

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#04060d]">
      <canvas
        ref={canvasRef}
        className={`block w-full h-full ${cursorClass}`}
        aria-label="Neon Vanguard Overdrive Arena"
      />

      {/* Home Screen */}
      {screen === GameScreen.MENU && save && !armoryOpen && !settingsOpen && (
        <HomeScreen
          save={save}
          onPlay={handlePlay}
          onOpenArmory={() => {
            engineRef.current?.audio.unlock();
            engineRef.current?.audio.playUiClick();
            setArmoryOpen(true);
          }}
          onOpenSettings={() => {
            engineRef.current?.audio.unlock();
            engineRef.current?.audio.playUiClick();
            setSettingsOpen(true);
          }}
        />
      )}

      {/* Active Gameplay HUD */}
      {(screen === GameScreen.PLAYING || screen === GameScreen.PAUSED || screen === GameScreen.LEVEL_UP) && hud && (
        <GameHUD
          hud={hud}
          onPause={handlePause}
          onDash={() => engineRef.current?.triggerDash()}
          onOverdrive={() => engineRef.current?.triggerOverdrive()}
        />
      )}

      {/* Roguelike Level-Up Perk Cards */}
      {screen === GameScreen.LEVEL_UP && hud && (
        <PerkModal
          level={hud.level}
          choices={hud.perkChoices}
          onSelect={handleSelectPerk}
        />
      )}

      {/* Pause Modal */}
      {screen === GameScreen.PAUSED && !settingsOpen && (
        <PauseModal
          onResume={handlePause}
          onRestart={handlePlay}
          onSettings={() => setSettingsOpen(true)}
          onMenu={handleMenu}
        />
      )}

      {/* Run Summary Screen */}
      {screen === GameScreen.GAME_OVER && summary && !armoryOpen && (
        <SummaryScreen
          summary={summary}
          onRetry={handlePlay}
          onArmory={() => setArmoryOpen(true)}
          onMenu={handleMenu}
        />
      )}

      {/* Armory / Hangar Overlay */}
      {armoryOpen && save && (
        <ArmoryScreen
          save={save}
          onClose={() => setArmoryOpen(false)}
          onWeaponAction={handleWeaponAction}
          onUpgradeStat={handleUpgradeStat}
          onClaimMission={handleClaimMission}
        />
      )}

      {/* Settings Overlay */}
      {settingsOpen && save && (
        <SettingsModal
          settings={save.settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
