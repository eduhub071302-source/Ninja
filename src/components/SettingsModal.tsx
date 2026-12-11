import React, { useEffect, useState } from 'react';
import {
  ACTION_META,
  createDefaultKeybinds,
  formatKeyCodeLabel,
  GameAction,
  KeybindConfig,
  rebindAction,
} from '../game/keybinds';

interface SettingsModalProps {
  keybinds: KeybindConfig;
  onChange: (next: KeybindConfig) => void;
  onClose: () => void;
}

const GROUPS: Array<'Movement' | 'Combat' | 'Weapons'> = ['Movement', 'Combat', 'Weapons'];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  keybinds,
  onChange,
  onClose,
}) => {
  const [capturingAction, setCapturingAction] = useState<GameAction | null>(null);

  useEffect(() => {
    if (!capturingAction) {
      const handleEsc = (e: KeyboardEvent) => {
        if (e.code === 'Escape') {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener('keydown', handleEsc);
      return () => window.removeEventListener('keydown', handleEsc);
    }

    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setCapturingAction(null);
        return;
      }
      onChange(rebindAction(keybinds, capturingAction, e.code));
      setCapturingAction(null);
    };

    const handleMouse = (e: MouseEvent) => {
      // Allow binding Right-Click (Mouse2) directly; ignore clicks on modal buttons so users can cancel
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button')) return;
      if (e.button === 0 || e.button === 2) {
        e.preventDefault();
        e.stopPropagation();
        const code = e.button === 0 ? 'Mouse0' : 'Mouse2';
        onChange(rebindAction(keybinds, capturingAction, code));
        setCapturingAction(null);
      }
    };

    window.addEventListener('keydown', handleKey, true);
    const timer = window.setTimeout(() => {
      window.addEventListener('mousedown', handleMouse, true);
    }, 0);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('mousedown', handleMouse, true);
    };
  }, [capturingAction, keybinds, onChange, onClose]);

  const handleToggleLeftClick = () => {
    setCapturingAction(null);
    onChange({
      ...keybinds,
      leftClickAttack: !keybinds.leftClickAttack,
    });
  };

  const handleReset = () => {
    setCapturingAction(null);
    onChange(createDefaultKeybinds());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/78 flex items-center justify-center p-3 sm:p-6"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        data-testid="settings-modal"
        className="w-full max-w-2xl max-h-[88vh] bg-[#0b0d12] border border-white/18 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/12 bg-[#080a0e]">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-mono-num uppercase tracking-[0.2em] text-[#ef4444]">
              PC Controls & Keybinds
            </span>
            <h2
              id="settings-modal-title"
              className="font-display text-xl sm:text-2xl font-bold tracking-wider text-white"
            >
              Control Settings
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close control settings"
            data-testid="btn-settings-close"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center bg-[#121620] border border-white/15 text-[#cbd5e1] hover:text-white hover:border-white/40 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-5">
          {/* Mouse Left-Click Attack Toggle */}
          <div className="flex items-center justify-between gap-4 p-3.5 bg-[#0f131b] border border-white/12">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs sm:text-sm font-semibold text-white tracking-wide">
                Left-Click to Attack
              </span>
              <span className="text-[11px] text-[#94a3b8]">
                Click anywhere on the arena to strike or fire toward your cursor.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={keybinds.leftClickAttack}
              data-testid="toggle-left-click-attack"
              onClick={handleToggleLeftClick}
              className={`px-4 py-2 min-w-[78px] text-[11px] font-mono-num font-bold uppercase tracking-widest border transition-colors cursor-pointer ${
                keybinds.leftClickAttack
                  ? 'bg-[#dc2626] border-[#f87171]/60 text-white'
                  : 'bg-[#141820] border-white/20 text-[#94a3b8]'
              }`}
            >
              {keybinds.leftClickAttack ? 'ON' : 'OFF'}
            </button>
          </div>

          {capturingAction && (
            <div className="px-3.5 py-2 bg-[#1c0d10] border border-[#dc2626] text-xs font-mono-num text-[#fecaca]">
              Listening for new key for{' '}
              <strong>
                {ACTION_META.find((m) => m.action === capturingAction)?.label}
              </strong>{' '}
              — press any keyboard key or click outside buttons (Esc to cancel).
            </div>
          )}

          {/* Action Groups */}
          {GROUPS.map((group) => {
            const items = ACTION_META.filter((m) => m.group === group);
            return (
              <div key={group} className="flex flex-col gap-2">
                <h3 className="text-[11px] font-mono-num uppercase tracking-[0.18em] text-[#94a3b8] border-b border-white/10 pb-1">
                  {group}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {items.map((item) => {
                    const isListening = capturingAction === item.action;
                    const code = keybinds.bindings[item.action];
                    return (
                      <div
                        key={item.action}
                        className="flex items-center justify-between gap-2 px-3 py-2 bg-[#0e1118] border border-white/10"
                      >
                        <span className="text-xs text-[#e2e8f0] leading-tight">
                          {item.label}
                        </span>
                        <button
                          type="button"
                          data-testid={`rebind-${item.action}`}
                          onClick={() =>
                            setCapturingAction(isListening ? null : item.action)
                          }
                          className={`px-3 py-1.5 min-w-[84px] text-center text-[11px] font-mono-num font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                            isListening
                              ? 'bg-[#dc2626] border-white text-white'
                              : 'bg-[#151a24] border-white/20 text-[#f8fafc] hover:border-[#ef4444]'
                          }`}
                        >
                          {isListening ? 'Press Key...' : formatKeyCodeLabel(code)}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-white/12 bg-[#080a0e]">
          <button
            type="button"
            data-testid="btn-settings-reset"
            onClick={handleReset}
            className="px-4 py-2 bg-[#121620] hover:bg-[#1a202e] border border-white/15 text-[#cbd5e1] text-xs font-semibold uppercase tracking-[0.14em] transition-colors cursor-pointer"
          >
            Reset Defaults
          </button>
          <button
            type="button"
            data-testid="btn-settings-done"
            onClick={onClose}
            className="px-6 py-2 bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-[0.16em] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
