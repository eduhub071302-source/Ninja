export type GameAction =
  | 'moveLeft'
  | 'moveRight'
  | 'jump'
  | 'climbUp'
  | 'sneak'
  | 'attack'
  | 'dodge'
  | 'hide'
  | 'grab'
  | 'slot1'
  | 'slot2'
  | 'slot3'
  | 'slot4'
  | 'slot5'
  | 'pause';

export interface KeybindConfig {
  leftClickAttack: boolean;
  bindings: Record<GameAction, string>;
}

export const KEYBIND_STORAGE_KEY = 'kage_shadow_keybinds_v1';

export const ACTION_META: Array<{ action: GameAction; label: string; group: 'Movement' | 'Combat' | 'Weapons' }> = [
  { action: 'moveLeft', label: 'Move Left', group: 'Movement' },
  { action: 'moveRight', label: 'Move Right', group: 'Movement' },
  { action: 'jump', label: 'Jump / Wall-Jump / Vault', group: 'Movement' },
  { action: 'climbUp', label: 'Climb Up / Grab Rope', group: 'Movement' },
  { action: 'sneak', label: 'Sneak / Drop / Land Kick', group: 'Movement' },
  { action: 'attack', label: 'Attack (Primary)', group: 'Combat' },
  { action: 'dodge', label: 'Dodge / Blade Parry', group: 'Combat' },
  { action: 'hide', label: 'Hide in Shadows', group: 'Combat' },
  { action: 'grab', label: 'Grab Weapon / Activate', group: 'Combat' },
  { action: 'pause', label: 'Pause / Menu', group: 'Combat' },
  { action: 'slot1', label: 'Weapon Slot 1 (Martial)', group: 'Weapons' },
  { action: 'slot2', label: 'Weapon Slot 2 (Knives)', group: 'Weapons' },
  { action: 'slot3', label: 'Weapon Slot 3 (Katanas)', group: 'Weapons' },
  { action: 'slot4', label: 'Weapon Slot 4 (Thrown)', group: 'Weapons' },
  { action: 'slot5', label: 'Weapon Slot 5 (Firearms)', group: 'Weapons' },
];

export const DEFAULT_KEYBINDS: KeybindConfig = {
  leftClickAttack: true,
  bindings: {
    moveLeft: 'KeyA',
    moveRight: 'KeyD',
    jump: 'Space',
    climbUp: 'KeyW',
    sneak: 'KeyS',
    attack: 'KeyJ',
    dodge: 'KeyQ',
    hide: 'KeyH',
    grab: 'KeyE',
    slot1: 'Digit1',
    slot2: 'Digit2',
    slot3: 'Digit3',
    slot4: 'Digit4',
    slot5: 'Digit5',
    pause: 'KeyP',
  },
};

export function createDefaultKeybinds(): KeybindConfig {
  return {
    leftClickAttack: DEFAULT_KEYBINDS.leftClickAttack,
    bindings: { ...DEFAULT_KEYBINDS.bindings },
  };
}

/**
 * Pure update helper that assigns a key code to an action and cleanly swaps if another action owned it.
 */
export function rebindAction(
  config: KeybindConfig,
  action: GameAction,
  newCode: string
): KeybindConfig {
  const nextBindings = { ...config.bindings };
  const previousCode = nextBindings[action];

  for (const key of Object.keys(nextBindings) as GameAction[]) {
    if (key !== action && nextBindings[key] === newCode) {
      nextBindings[key] = previousCode;
    }
  }
  nextBindings[action] = newCode;

  return {
    ...config,
    bindings: nextBindings,
  };
}

/**
 * Resolves a browser KeyboardEvent.code (or Mouse0/Mouse2) to matching GameAction(s),
 * preserving arrow keys & Escape as universal secondary fallbacks unless explicitly rebound.
 */
export function resolveActionForCode(
  config: KeybindConfig,
  code: string
): GameAction | null {
  for (const key of Object.keys(config.bindings) as GameAction[]) {
    if (config.bindings[key] === code) {
      return key;
    }
  }
  // Built-in ergonomic secondary keys if not explicitly bound elsewhere
  if (code === 'ArrowLeft') return 'moveLeft';
  if (code === 'ArrowRight') return 'moveRight';
  if (code === 'ArrowUp') return 'climbUp';
  if (code === 'ArrowDown') return 'sneak';
  if (code === 'Escape') return 'pause';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'hide';
  return null;
}

export function formatKeyCodeLabel(code: string): string {
  if (code === 'Mouse0') return 'L-Click';
  if (code === 'Mouse2') return 'R-Click';
  if (code === 'Space') return 'Space';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Arrow')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'Escape') return 'Esc';
  return code;
}

export function loadKeybinds(): KeybindConfig {
  try {
    const raw = window.localStorage.getItem(KEYBIND_STORAGE_KEY);
    if (!raw) return createDefaultKeybinds();
    const parsed = JSON.parse(raw) as Partial<KeybindConfig>;
    return {
      leftClickAttack:
        typeof parsed.leftClickAttack === 'boolean'
          ? parsed.leftClickAttack
          : DEFAULT_KEYBINDS.leftClickAttack,
      bindings: {
        ...DEFAULT_KEYBINDS.bindings,
        ...(parsed.bindings ?? {}),
      },
    };
  } catch {
    return createDefaultKeybinds();
  }
}

export function saveKeybinds(config: KeybindConfig): void {
  try {
    window.localStorage.setItem(KEYBIND_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}
