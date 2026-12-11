import { useCallback, useEffect, useRef, useState } from 'react';
import { ShadowGameEngine } from './game/engine';
import { HUDSnapshot, WeaponCategory } from './game/types';
import { CATEGORY_ORDER, CATEGORY_WEAPONS, WEAPONS } from './game/weapons';
import { LEVELS } from './game/levels';
import {
  KeybindConfig,
  loadKeybinds,
  resolveActionForCode,
  saveKeybinds,
} from './game/keybinds';
import { HUD } from './components/HUD';
import { Overlays } from './components/Overlays';
import { SettingsModal } from './components/SettingsModal';

function createInitialHUD(): HUDSnapshot {
  return {
    phase: 'title',
    stageIndex: 0,
    stageNumber: 1,
    stageTitle: LEVELS[0].title,
    difficultyLabel: LEVELS[0].difficultyLabel,
    hp: 250,
    maxHp: 250,
    score: 0,
    bestScore: 0,
    kills: 0,
    totalEnemies: LEVELS[0].enemies.length,
    combo: 0,
    progressPct: 0,
    stealthState: 'VISIBLE',
    moveStateLabel: '',
    inShadowCover: false,
    equippedWeapon: 'knuckles',
    canParryWithEquipped: false,
    dodgeReady: true,
    weaponSlots: CATEGORY_ORDER.map((category) => {
      const baseId = CATEGORY_WEAPONS[category][0];
      const def = WEAPONS[baseId];
      return {
        category,
        slot: def.slot,
        activeId: baseId,
        name: def.name,
        shortName: def.shortName,
        role: def.role,
        unlocked: baseId === 'knuckles',
        equipped: baseId === 'knuckles',
        ammo: def.ammoPerPickup === null ? null : 0,
        variantCount: baseId === 'knuckles' ? 1 : 0,
        variantIndex: baseId === 'knuckles' ? 1 : 0,
        canDeflect: def.canDeflect,
      };
    }),
    nearbyPickup: null,
    bossBar: null,
    muted: false,
    elapsedTime: 0,
    damageTaken: 0,
    highestUnlockedStage: 0,
    defeatReason: '',
    levelClearedAll: false,
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ShadowGameEngine | null>(null);
  const [hud, setHud] = useState<HUDSnapshot>(createInitialHUD);
  const [keybinds, setKeybinds] = useState<KeybindConfig>(() => loadKeybinds());
  const [settingsOpen, setSettingsOpen] = useState(false);

  const hudPhaseRef = useRef(hud.phase);
  hudPhaseRef.current = hud.phase;
  const settingsOpenRef = useRef(settingsOpen);
  settingsOpenRef.current = settingsOpen;
  const keybindsRef = useRef(keybinds);
  keybindsRef.current = keybinds;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new ShadowGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engine.setKeybinds(keybindsRef.current);
    engineRef.current = engine;
    engine.start();

    // Support ?autostart=1 for automated testing and direct launch
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startStage(0, false);
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (settingsOpenRef.current) return;

      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
        e.preventDefault();
      }

      const phase = hudPhaseRef.current;

      if (phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engine.startStage(0, false);
        return;
      }

      const mappedAction = resolveActionForCode(keybindsRef.current, e.code);
      if (mappedAction === 'pause' && (phase === 'playing' || phase === 'paused')) {
        e.preventDefault();
        engine.togglePause();
        return;
      }

      if (e.code === 'KeyM' && !mappedAction) {
        engine.toggleMute();
        return;
      }

      if (e.code === 'KeyR' && !mappedAction && phase === 'playing') {
        engine.restartCurrentStage();
        return;
      }

      if (phase === 'playing') {
        engine.setKeyState(e.code, true);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (settingsOpenRef.current) return;
      engine.setKeyState(e.code, false);
    };

    const handleBlurOrHide = () => {
      engine.clearAllInputs();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlurOrHide);
    document.addEventListener('visibilitychange', handleBlurOrHide);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlurOrHide);
      document.removeEventListener('visibilitychange', handleBlurOrHide);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleUpdateKeybinds = useCallback((next: KeybindConfig) => {
    setKeybinds(next);
    saveKeybinds(next);
    engineRef.current?.setKeybinds(next);
  }, []);

  const handleOpenSettings = useCallback(() => {
    engineRef.current?.clearAllInputs();
    if (hudPhaseRef.current === 'playing') {
      engineRef.current?.togglePause();
    }
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    setSettingsOpen(false);
    canvasRef.current?.focus();
  }, []);

  const handleStartStage = useCallback((idx: number) => {
    engineRef.current?.startStage(idx, false);
    canvasRef.current?.focus();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.togglePause();
    canvasRef.current?.focus();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartCurrentStage();
    canvasRef.current?.focus();
  }, []);

  const handleNextStage = useCallback(() => {
    engineRef.current?.nextStage();
    canvasRef.current?.focus();
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleSelectCategory = useCallback((category: WeaponCategory) => {
    engineRef.current?.selectCategorySlot(category);
  }, []);

  const handleJoystickChange = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystickVector(x, y);
  }, []);

  const handleJumpChange = useCallback((down: boolean) => {
    engineRef.current?.triggerJump(down);
  }, []);

  const handleAttack = useCallback(() => {
    engineRef.current?.triggerAttack();
  }, []);

  const handleDodge = useCallback(() => {
    engineRef.current?.triggerDodge();
  }, []);

  const handleSneakChange = useCallback((down: boolean) => {
    engineRef.current?.setTouchSneak(down);
  }, []);

  const handleHideChange = useCallback((down: boolean) => {
    engineRef.current?.setTouchHide(down);
  }, []);

  const handleGrab = useCallback(() => {
    engineRef.current?.triggerGrab();
  }, []);

  const handleTogglePause = useCallback(() => {
    engineRef.current?.togglePause();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#060709]">
      {/* Isolated Canvas mount sibling so HUD updates never re-initialize the game loop */}
      <div className="absolute inset-0">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          data-testid="game-canvas"
          onMouseDown={(e) => {
            if (hudPhaseRef.current === 'playing' && !settingsOpenRef.current) {
              engineRef.current?.handleCanvasPointerAction(e.button, e.clientX);
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
          className="block w-full h-full outline-none touch-control cursor-crosshair"
        />
      </div>

      {/* Active Gameplay HUD */}
      {hud.phase === 'playing' && (
        <HUD
          hud={hud}
          onSelectCategory={handleSelectCategory}
          onJoystickChange={handleJoystickChange}
          onJumpChange={handleJumpChange}
          onAttack={handleAttack}
          onDodge={handleDodge}
          onSneakChange={handleSneakChange}
          onHideChange={handleHideChange}
          onGrab={handleGrab}
          onTogglePause={handleTogglePause}
          onOpenSettings={handleOpenSettings}
          onRestart={handleRestart}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Title, Pause, Stage Clear & Game Over Overlays */}
      <Overlays
        hud={hud}
        onStartStage={handleStartStage}
        onResume={handleResume}
        onRestart={handleRestart}
        onNextStage={handleNextStage}
        onReturnTitle={handleReturnTitle}
        onOpenSettings={handleOpenSettings}
      />

      {/* PC Controls & Keybind Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          keybinds={keybinds}
          onChange={handleUpdateKeybinds}
          onClose={handleCloseSettings}
        />
      )}
    </main>
  );
}
