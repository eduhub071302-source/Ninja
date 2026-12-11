import React, { useEffect, useRef, useState } from 'react';
import { HUDSnapshot, WeaponCategory } from '../game/types';
import { WeaponSvgIcon } from './WeaponIcons';

interface HUDProps {
  hud: HUDSnapshot;
  onSelectCategory: (category: WeaponCategory) => void;
  onJoystickChange: (x: number, y: number) => void;
  onJumpChange: (down: boolean) => void;
  onAttack: () => void;
  onDodge: () => void;
  onSneakChange: (down: boolean) => void;
  onHideChange: (down: boolean) => void;
  onGrab: () => void;
  onTogglePause: () => void;
  onOpenSettings: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  hud,
  onSelectCategory,
  onJoystickChange,
  onJumpChange,
  onAttack,
  onDodge,
  onSneakChange,
  onHideChange,
  onGrab,
  onTogglePause,
  onOpenSettings,
  onRestart,
  onToggleMute,
}) => {
  // Delayed trailing damage ghost HP bar
  const [ghostHp, setGhostHp] = useState(hud.hp);
  useEffect(() => {
    if (hud.hp < ghostHp) {
      const t = window.setTimeout(() => setGhostHp(hud.hp), 280);
      return () => window.clearTimeout(t);
    }
    setGhostHp(hud.hp);
  }, [hud.hp, ghostHp]);

  // Virtual Joystick state (left-bottom)
  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const joyPointerId = useRef<number | null>(null);
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const [joyActive, setJoyActive] = useState(false);

  const [sneakPressed, setSneakPressed] = useState(false);
  const [hidePressed, setHidePressed] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [attackFlash, setAttackFlash] = useState(false);
  const [dodgeFlash, setDodgeFlash] = useState(false);

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const el = joyBaseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.36;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const nx = dist > 2 ? Math.cos(ang) * clampedDist : 0;
    const ny = dist > 2 ? Math.sin(ang) * clampedDist : 0;
    setJoyOffset({ x: nx, y: ny });
    const normX = Math.max(-1, Math.min(1, nx / maxR));
    const normY = Math.max(-1, Math.min(1, ny / maxR));
    onJoystickChange(
      Math.abs(normX) < 0.14 ? 0 : normX,
      Math.abs(normY) < 0.28 ? 0 : normY
    );
  };

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    joyPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setJoyActive(true);
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateJoystickFromClient(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== e.pointerId) return;
    e.preventDefault();
    joyPointerId.current = null;
    setJoyActive(false);
    setJoyOffset({ x: 0, y: 0 });
    onJoystickChange(0, 0);
  };

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / hud.maxHp) * 100));
  const equippedSlot = hud.weaponSlots.find((w) => w.equipped);
  const grabShortLabel = hud.nearbyPickup
    ? hud.nearbyPickup.kind === 'ammo_pack'
      ? 'AMMO!'
      : hud.nearbyPickup.kind === 'med_scroll'
      ? 'HEAL!'
      : 'GRAB!'
    : 'GRAB';

  return (
    <div
      className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-2.5 sm:p-4"
      data-testid="game-hud"
    >
      {/* TOP PERIMETER CLUSTER */}
      <div className="flex flex-col gap-1.5 sm:gap-2">
        <div className="flex items-start justify-between gap-2">
          {/* Top-Left: Expanded 250 HP Vitality Bar + Stage + Stealth Status */}
          <div className="flex flex-col gap-1.5 min-w-[180px] sm:min-w-[264px]">
            <div className="flex items-baseline justify-between gap-3 hud-text-stroke">
              <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#cbd5e1]">
                Stage {hud.stageNumber}/8 · {hud.stageTitle}
              </span>
            </div>

            {/* Larger Vitality Bar (250 Max HP) with segment ticks & delayed ghost damage trail */}
            <div className="relative h-4 w-full bg-[#090b10]/92 border border-white/20 overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-[#f87171]/60 transition-[width] duration-300"
                style={{ width: `${ghostPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-[#dc2626] transition-[width] duration-100"
                style={{ width: `${hpPct}%` }}
              />
              {/* 50-HP segment divider ticks */}
              <div className="absolute inset-0 flex pointer-events-none">
                <div className="flex-1 border-r border-black/35" />
                <div className="flex-1 border-r border-black/35" />
                <div className="flex-1 border-r border-black/35" />
                <div className="flex-1 border-r border-black/35" />
                <div className="flex-1" />
              </div>
              <div className="relative z-10 flex items-center justify-between px-1.5 h-full text-[10px] font-mono-num font-bold text-white leading-none">
                <span>HP</span>
                <span data-testid="hud-hp">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
            </div>

            {/* Clean unboxed telemetry line */}
            <div className="flex items-center gap-2 sm:gap-2.5 text-[11px] font-mono-num text-[#cbd5e1] hud-text-stroke">
              <span>
                SCORE <strong className="text-white" data-testid="hud-score">{hud.score}</strong>
              </span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span>
                FOES <strong className="text-white">{hud.kills}/{hud.totalEnemies}</strong>
              </span>
              <span aria-hidden="true" className="text-white/30">·</span>
              <span
                className={
                  hud.stealthState === 'HIDDEN'
                    ? 'text-[#f8fafc] font-bold'
                    : hud.stealthState === 'SNEAK'
                    ? 'text-[#cbd5e1] font-semibold'
                    : 'text-[#94a3b8]'
                }
                data-testid="hud-stealth"
              >
                {hud.stealthState}
              </span>
              {hud.moveStateLabel && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-[#facc15] font-bold" data-testid="hud-movemode">
                    {hud.moveStateLabel}
                  </span>
                </>
              )}
              {hud.combo > 1 && (
                <>
                  <span aria-hidden="true" className="text-white/30">·</span>
                  <span className="text-[#ef4444] font-bold">{hud.combo}x</span>
                </>
              )}
            </div>
          </div>

          {/* Top-Center: Progress / Boss Bar (only compact strip) */}
          <div className="hidden md:flex flex-col items-center gap-1 pt-0.5 min-w-[180px]">
            {hud.bossBar ? (
              <div className="w-56">
                <div className="flex justify-between text-[10px] font-semibold tracking-wider uppercase text-[#fca5a5] hud-text-stroke mb-0.5">
                  <span>{hud.bossBar.name}</span>
                  <span className="font-mono-num">{hud.bossBar.hp}</span>
                </div>
                <div className="h-2.5 w-full bg-[#090b10]/90 border border-[#dc2626]/55">
                  <div
                    className="h-full bg-[#dc2626] transition-[width] duration-100"
                    style={{ width: `${Math.max(0, (hud.bossBar.hp / hud.bossBar.maxHp) * 100)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="w-40">
                <div className="flex justify-between text-[10px] font-mono-num text-[#94a3b8] hud-text-stroke mb-0.5">
                  <span>GATE</span>
                  <span>{hud.progressPct}%</span>
                </div>
                <div className="h-1 w-full bg-white/15">
                  <div
                    className="h-full bg-[#e5e7eb] transition-[width] duration-150"
                    style={{ width: `${hud.progressPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Top-Right: Compact Square SVG Utility Buttons */}
          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              title="Mute (M)"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#090b10]/85 border border-white/15 text-[#e5e7eb] hover:border-white/40 hover:text-white active:scale-95 transition-transform"
            >
              {hud.muted ? (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M23 9l-6 6M17 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5z" />
                  <path d="M15.5 8.5a5 5 0 010 7M19 5a9 9 0 010 14" />
                </svg>
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Restart stage"
              title="Restart (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#090b10]/85 border border-white/15 text-[#e5e7eb] hover:border-white/40 hover:text-white active:scale-95 transition-transform"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Controls and keybind settings"
              title="Controls & Keybinds"
              data-testid="btn-settings"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#090b10]/85 border border-white/15 text-[#e5e7eb] hover:border-white/40 hover:text-white active:scale-95 transition-transform"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 01-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause game"
              title="Pause (P / Esc)"
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              className="w-9 h-9 flex items-center justify-center bg-[#090b10]/85 border border-white/15 text-[#e5e7eb] hover:border-white/40 hover:text-white active:scale-95 transition-transform"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" />
                <rect x="14" y="5" width="4" height="14" />
              </svg>
            </button>
          </div>
        </div>

        {/* BELOW-TOP FREE FIRE-STYLE 5-CATEGORY WEAPON SELECTOR BAR (Tap equipped slot to switch variant!) */}
        <div className="flex flex-col items-center gap-1 mt-0.5">
          <div
            className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 bg-[#07090d]/84 border border-white/12 p-1"
            role="toolbar"
            aria-label="Weapon selector"
            data-testid="weapon-bar"
          >
            {hud.weaponSlots.map((slot) => {
              const isEquipped = slot.equipped;
              const isLocked = !slot.unlocked;
              const hasVariants = slot.variantCount > 1;
              return (
                <button
                  key={slot.category}
                  type="button"
                  tabIndex={-1}
                  disabled={isLocked}
                  aria-label={`Select ${slot.name}${hasVariants ? ` (${slot.variantIndex} of ${slot.variantCount}, press again to switch)` : ''}${isLocked ? ' (Locked — grab on ground)' : ''}`}
                  aria-pressed={isEquipped}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectCategory(slot.category);
                  }}
                  className={`relative flex flex-col items-center justify-between px-1.5 sm:px-3 py-1 min-w-[60px] sm:min-w-[88px] h-[46px] sm:h-[50px] border transition-colors ${
                    isEquipped
                      ? 'bg-[#1a0d10]/95 border-[#dc2626] text-white'
                      : isLocked
                      ? 'bg-[#090b0f]/50 border-white/6 text-white/25 cursor-not-allowed'
                      : 'bg-[#0c0f15]/85 border-white/15 text-[#cbd5e1] hover:border-white/35 hover:text-white'
                  }`}
                >
                  <div className="w-full flex items-center justify-between text-[9px] font-mono-num leading-none">
                    <span className={isEquipped ? 'text-[#f87171]' : 'text-white/45'}>
                      {slot.slot}
                      {hasVariants ? `·${slot.variantIndex}/${slot.variantCount}` : ''}
                    </span>
                    <span className={slot.ammo === 0 && !isLocked ? 'text-[#ef4444] font-bold' : 'text-white/70'}>
                      {isLocked ? 'LOCK' : slot.ammo === null ? '∞' : slot.ammo}
                    </span>
                  </div>
                  <WeaponSvgIcon weaponId={slot.activeId} className="w-6 h-4 sm:w-7 sm:h-4" />
                  <span className="text-[8.5px] sm:text-[9px] font-semibold tracking-wide whitespace-nowrap leading-none">
                    {slot.shortName}
                  </span>
                </button>
              );
            })}
          </div>
          {equippedSlot && (
            <div className="text-[10px] font-mono-num text-[#cbd5e1]/85 hud-text-stroke flex items-center gap-2">
              <span>
                {equippedSlot.name} · {equippedSlot.role}
              </span>
              {equippedSlot.variantCount > 1 && (
                <span className="text-[#f87171]">[Tap {equippedSlot.slot} to swap]</span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM TOUCH & ON-SCREEN CONTROLS */}
      <div className="flex items-end justify-between w-full pb-1 sm:pb-2 px-0.5 sm:px-2">
        {/* LEFT SIDE BOTTOM: Virtual Movement Joystick */}
        <div className="pointer-events-auto flex flex-col items-center gap-1.5">
          <div
            ref={joyBaseRef}
            role="slider"
            aria-label="Movement joystick"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(joyOffset.x * 2)}
            tabIndex={-1}
            data-testid="virtual-joystick"
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className={`touch-control relative w-[92px] h-[92px] sm:w-[116px] sm:h-[116px] rounded-full border flex items-center justify-center transition-colors ${
              joyActive
                ? 'bg-[#0e1118]/85 border-[#dc2626]/75'
                : 'bg-[#090b10]/74 border-white/22'
            }`}
          >
            <span className="absolute left-2.5 text-[10px] text-white/35 pointer-events-none">◀</span>
            <span className="absolute right-2.5 text-[10px] text-white/35 pointer-events-none">▶</span>
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full border border-white/10 pointer-events-none" />

            {/* Movable Thumb Nub */}
            <div
              className={`absolute w-10 h-10 sm:w-11 sm:h-11 rounded-full border-2 pointer-events-none flex items-center justify-center ${
                joyActive
                  ? 'bg-[#1c1013] border-[#dc2626]'
                  : 'bg-[#141820] border-white/45'
              }`}
              style={{
                transform: `translate3d(${joyOffset.x}px, ${joyOffset.y}px, 0)`,
              }}
            >
              <div className="w-2.5 h-2.5 rounded-full bg-[#e5e7eb]/70" />
            </div>
          </div>
          <span className="text-[10px] font-mono-num tracking-widest text-white/45 hud-text-stroke">
            MOVE
          </span>
        </div>

        {/* RIGHT SIDE BOTTOM: 6-Button Ergonomic Arc (GRAB, HIDE, JUMP / SNEAK, DODGE-PARRY, ATTACK) */}
        <div className="pointer-events-auto relative w-[220px] h-[144px] sm:w-[264px] sm:h-[166px]">
          {/* GRAB Button (Top-Left — pulses crimson when weapon/ammo/heal is at feet!) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.nearbyPickup ? hud.nearbyPickup.label : 'Grab weapon or supply'}
            data-testid="btn-grab"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              onGrab();
            }}
            className={`touch-control absolute left-[4px] sm:left-[6px] top-[8px] sm:top-[10px] w-[46px] h-[46px] sm:w-[54px] sm:h-[54px] rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-92 ${
              hud.nearbyPickup
                ? 'bg-[#2a0e12]/95 border-[#ef4444] text-white scale-105'
                : 'bg-[#090b10]/76 border-white/20 text-[#cbd5e1] hover:border-white/40'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 4v10M8 10l4 4 4-4M5 19h14" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-[8px] sm:text-[8.5px] font-bold tracking-wider leading-none">
              {grabShortLabel}
            </span>
          </button>

          {/* HIDE Button (Top-Center — lights up inside shadow cover) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Hide in shadows"
            data-testid="btn-hide"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              setHidePressed(true);
              onHideChange(true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              setHidePressed(false);
              onHideChange(false);
            }}
            onPointerLeave={() => {
              if (hidePressed) {
                setHidePressed(false);
                onHideChange(false);
              }
            }}
            onPointerCancel={() => {
              setHidePressed(false);
              onHideChange(false);
            }}
            className={`touch-control absolute left-[76px] sm:left-[92px] top-0 w-[46px] h-[46px] sm:w-[54px] sm:h-[54px] rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-92 ${
              hidePressed || hud.stealthState === 'HIDDEN'
                ? 'bg-[#1a1f2b]/95 border-white text-white'
                : hud.inShadowCover
                ? 'bg-[#11151f]/90 border-white/55 text-white'
                : 'bg-[#090b10]/76 border-white/20 text-[#cbd5e1] hover:border-white/40'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z" />
              <path d="M4 4l16 16" strokeLinecap="round" />
            </svg>
            <span className="text-[8px] sm:text-[8.5px] font-bold tracking-wider leading-none">HIDE</span>
          </button>

          {/* JUMP / DOUBLE-FLIP Button (Top-Right) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Jump and double flip"
            data-testid="btn-jump"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              setJumpPressed(true);
              onJumpChange(true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              setJumpPressed(false);
              onJumpChange(false);
            }}
            onPointerLeave={() => {
              if (jumpPressed) {
                setJumpPressed(false);
                onJumpChange(false);
              }
            }}
            onPointerCancel={() => {
              setJumpPressed(false);
              onJumpChange(false);
            }}
            className={`touch-control absolute right-[4px] sm:right-[6px] top-0 w-[54px] h-[54px] sm:w-[64px] sm:h-[64px] rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-92 ${
              jumpPressed
                ? 'bg-[#181d27]/95 border-white text-white'
                : 'bg-[#0a0d13]/82 border-white/28 text-[#f1f5f9] hover:border-white/50'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 19V5M6 11l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-[8.5px] sm:text-[9px] font-bold tracking-wider leading-none">JUMP</span>
          </button>

          {/* SNEAK / LAND-KICK Button (Bottom-Left) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Sneak, crouch, or air land kick"
            data-testid="btn-sneak"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              setSneakPressed(true);
              onSneakChange(true);
            }}
            onPointerUp={(e) => {
              e.preventDefault();
              setSneakPressed(false);
              onSneakChange(false);
            }}
            onPointerLeave={() => {
              if (sneakPressed) {
                setSneakPressed(false);
                onSneakChange(false);
              }
            }}
            onPointerCancel={() => {
              setSneakPressed(false);
              onSneakChange(false);
            }}
            className={`touch-control absolute left-0 bottom-[6px] sm:bottom-[8px] w-[48px] h-[48px] sm:w-[56px] sm:h-[56px] rounded-full border flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-92 ${
              sneakPressed || hud.stealthState === 'SNEAK'
                ? 'bg-[#1a1f2b]/95 border-white text-white'
                : 'bg-[#090b10]/76 border-white/20 text-[#cbd5e1] hover:border-white/40'
            }`}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M6 13l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="text-[8px] sm:text-[8.5px] font-bold tracking-wider leading-none">SNEAK</span>
          </button>

          {/* DODGE / BLADE PARRY Button (Bottom-Center — deflects enemy attacks with Knife/Katana!) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.canParryWithEquipped ? 'Blade parry and dodge enemy attack' : 'Shadow dodge enemy attack'}
            data-testid="btn-dodge"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              setDodgeFlash(true);
              onDodge();
              window.setTimeout(() => setDodgeFlash(false), 160);
            }}
            className={`touch-control absolute left-[66px] sm:left-[80px] bottom-[4px] w-[52px] h-[52px] sm:w-[60px] sm:h-[60px] rounded-full border-2 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-92 ${
              !hud.dodgeReady
                ? 'bg-[#090b10]/55 border-white/15 text-white/35'
                : dodgeFlash
                ? 'bg-[#e5e7eb] border-white text-[#060709]'
                : hud.canParryWithEquipped
                ? 'bg-[#1b1710]/92 border-[#fbbf24] text-[#fef3c7] hover:bg-[#272015]'
                : 'bg-[#0f131b]/88 border-white/45 text-white hover:border-white/75'
            }`}
          >
            {hud.canParryWithEquipped ? (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
                <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h12M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M3 8h4M3 16h4" strokeLinecap="round" />
              </svg>
            )}
            <span className="text-[8px] sm:text-[8.5px] font-bold tracking-wider leading-none">
              {hud.canParryWithEquipped ? 'PARRY' : 'DODGE'}
            </span>
          </button>

          {/* ATTACK Primary Button (Bottom-Right, larger crimson focus) */}
          <button
            type="button"
            tabIndex={-1}
            aria-label="Attack with equipped weapon"
            data-testid="btn-attack"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.blur();
              setAttackFlash(true);
              onAttack();
              window.setTimeout(() => setAttackFlash(false), 120);
            }}
            className={`touch-control absolute right-[4px] bottom-0 w-[66px] h-[66px] sm:w-[76px] sm:h-[76px] rounded-full border-2 flex flex-col items-center justify-center gap-0.5 transition-transform active:scale-92 ${
              attackFlash
                ? 'bg-[#dc2626] border-white text-white'
                : 'bg-[#1c0c10]/90 border-[#dc2626] text-white hover:bg-[#2a1117]'
            }`}
          >
            <WeaponSvgIcon weaponId={hud.equippedWeapon} className="w-6 h-5 sm:w-7 sm:h-5" />
            <span className="text-[9.5px] sm:text-[10px] font-bold tracking-widest leading-none">ATTACK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
