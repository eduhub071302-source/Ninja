import React, { useState } from 'react';
import { HUDSnapshot } from '../game/types';
import { LEVELS } from '../game/levels';
import { TitleEmblemSvg } from './WeaponIcons';

interface OverlaysProps {
  hud: HUDSnapshot;
  onStartStage: (stageIndex: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onNextStage: () => void;
  onReturnTitle: () => void;
  onOpenSettings: () => void;
}

export const Overlays: React.FC<OverlaysProps> = ({
  hud,
  onStartStage,
  onResume,
  onRestart,
  onNextStage,
  onReturnTitle,
  onOpenSettings,
}) => {
  const [selectedStage, setSelectedStage] = useState(hud.stageIndex);

  if (hud.phase === 'title') {
    const activeStageIdx = Math.min(selectedStage, hud.highestUnlockedStage);
    return (
      <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-5 sm:p-9">
        {/* Upper-left calm negative space: SVG Title Lockup + 8-Stage Card Selector + Start CTA */}
        <div className="pointer-events-auto max-w-2xl flex flex-col items-start gap-4 sm:gap-5 mt-1 sm:mt-4">
          <TitleEmblemSvg />

          {/* 8 Progressive Stage Cards (2x4 grid) */}
          <div className="w-full flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] font-mono-num tracking-[0.16em] uppercase text-[#94a3b8] hud-text-stroke">
              <span>Select Stage ({LEVELS.length} Trials)</span>
              {hud.bestScore > 0 && <span>Best {hud.bestScore}</span>}
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 w-full" data-testid="stage-grid">
              {LEVELS.map((lvl, idx) => {
                const locked = idx > hud.highestUnlockedStage;
                const isSelected = idx === activeStageIdx;
                return (
                  <button
                    key={lvl.index}
                    type="button"
                    disabled={locked}
                    aria-label={`Stage ${lvl.stageNumber}: ${lvl.title} (${lvl.difficultyLabel})${locked ? ' Locked' : ''}`}
                    onClick={() => setSelectedStage(idx)}
                    className={`flex flex-col items-start justify-between px-2 py-1.5 sm:px-2.5 sm:py-2 border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#1a0d10]/92 border-[#dc2626] text-white'
                        : locked
                        ? 'bg-[#07090d]/65 border-white/8 text-white/30 cursor-not-allowed'
                        : 'bg-[#090b10]/82 border-white/15 text-[#cbd5e1] hover:border-white/40 hover:text-white'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[10px] font-mono-num">
                      <span>0{lvl.stageNumber}</span>
                      {locked && <span aria-hidden="true">×</span>}
                    </div>
                    <span className="text-[10.5px] sm:text-[11px] font-semibold leading-tight mt-1 line-clamp-1">
                      {lvl.title}
                    </span>
                    <span className="text-[8.5px] sm:text-[9px] font-mono-num uppercase tracking-wider text-white/50 mt-0.5">
                      {lvl.difficultyLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Start CTA + Keybind Settings */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStartStage(activeStageIdx);
              }}
              className="px-8 py-3 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-sm font-semibold tracking-[0.18em] uppercase border border-[#f87171]/40 transition-colors cursor-pointer"
            >
              Start Stage {activeStageIdx + 1}
            </button>
            <button
              type="button"
              data-testid="btn-title-settings"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="px-5 py-3 bg-[#090b10]/85 hover:bg-[#141822] text-[#e5e7eb] text-xs font-semibold tracking-[0.16em] uppercase border border-white/20 hover:border-white/45 transition-colors cursor-pointer"
            >
              Controls
            </button>
          </div>
        </div>

        {/* Single flat borderless control-hint line at bottom safe margin */}
        <div className="text-[10.5px] sm:text-xs font-mono-num text-[#cbd5e1]/80 hud-text-stroke tracking-wide">
          L-Click or J Attack · A/D Move · W/Space Climb, Hang &amp; Jump · Q Dodge/Parry · S Sneak/Land Kick · H Hide · E Grab · 1-5 Weapons · Controls to Rebind
        </div>
      </div>
    );
  }

  if (hud.phase === 'paused') {
    return (
      <div className="fixed inset-0 z-40 bg-black/68 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pause-title"
          className="w-full max-w-sm bg-[#0b0d12] border border-white/15 p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-mono-num uppercase tracking-[0.2em] text-[#94a3b8]">
              Stage {hud.stageNumber} · {hud.stageTitle}
            </span>
            <h2 id="pause-title" className="font-display text-2xl font-bold tracking-wider text-white">
              Paused
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3 border-y border-white/10 py-3">
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Score</div>
              <div className="text-lg font-mono-num font-bold text-white">{hud.score}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Foes Defeated</div>
              <div className="text-lg font-mono-num font-bold text-white">
                {hud.kills}/{hud.totalEnemies}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-2.5 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              data-testid="btn-pause-settings"
              onClick={onOpenSettings}
              className="w-full py-2.5 bg-[#121620] hover:bg-[#1a202e] text-[#f8fafc] border border-white/15 text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Controls &amp; Keybinds
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 bg-[#121620] hover:bg-[#1a202e] text-[#e5e7eb] border border-white/15 text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Restart Stage
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2.5 text-[#94a3b8] hover:text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Title Screen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'stage_clear') {
    const mins = Math.floor(hud.elapsedTime / 60);
    const secs = Math.floor(hud.elapsedTime % 60);
    const timeFormatted = `${mins}:${secs < 10 ? '0' : ''}${secs}`;

    return (
      <div className="fixed inset-0 z-40 bg-black/72 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="victory-title"
          className="w-full max-w-md bg-[#0b0d12] border border-[#dc2626]/60 p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-mono-num uppercase tracking-[0.2em] text-[#ef4444]">
              Stage {hud.stageNumber} Cleared · {hud.difficultyLabel}
            </span>
            <h2 id="victory-title" className="font-display text-2xl sm:text-3xl font-bold tracking-wider text-white">
              {hud.levelClearedAll ? 'Eclipse Mastered' : hud.stageTitle}
            </h2>
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-white/10 py-3.5">
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Score</div>
              <div className="text-lg font-mono-num font-bold text-white">{hud.score}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Clear Time</div>
              <div className="text-lg font-mono-num font-bold text-white">{timeFormatted}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Damage Taken</div>
              <div className="text-lg font-mono-num font-bold text-white">{hud.damageTaken}</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onNextStage}
              className="flex-1 py-3 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              {hud.levelClearedAll ? 'Play Again' : `Next Stage (${hud.stageNumber + 1})`}
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-5 py-3 bg-[#121620] hover:bg-[#1a202e] text-[#cbd5e1] border border-white/15 text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Stages
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover') {
    return (
      <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="defeat-title"
          className="w-full max-w-md bg-[#0b0d12] border border-white/20 p-6 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-mono-num uppercase tracking-[0.2em] text-[#ef4444]">
              Fallen in Shadow
            </span>
            <h2 id="defeat-title" className="font-display text-2xl sm:text-3xl font-bold tracking-wider text-white">
              Defeat
            </h2>
            {hud.defeatReason && (
              <p className="text-xs text-[#94a3b8] mt-1">{hud.defeatReason}</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 border-y border-white/10 py-3.5">
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Progress</div>
              <div className="text-lg font-mono-num font-bold text-white">{hud.progressPct}%</div>
            </div>
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Score</div>
              <div className="text-lg font-mono-num font-bold text-white">{hud.score}</div>
            </div>
            <div>
              <div className="text-[10px] font-mono-num uppercase text-[#94a3b8]">Best</div>
              <div className="text-lg font-mono-num font-bold text-white">{hud.bestScore}</div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="flex-1 py-3 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-5 py-3 bg-[#121620] hover:bg-[#1a202e] text-[#cbd5e1] border border-white/15 text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
            >
              Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
