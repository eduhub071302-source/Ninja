export type GamePhase = 'title' | 'playing' | 'paused' | 'stage_clear' | 'gameover';

export type WeaponCategory = 'martial' | 'knife' | 'katana' | 'thrown' | 'gun';

export type WeaponId =
  | 'knuckles'
  | 'nunchaku'
  | 'knives'
  | 'kunai_blade'
  | 'katana'
  | 'odachi'
  | 'shuriken'
  | 'kunai_bomb'
  | 'gun'
  | 'shotgun';

export type AttackStyle =
  | 'melee_combo'
  | 'whirl_flurry'
  | 'dual_flurry'
  | 'thrust_lunge'
  | 'katana_arc'
  | 'heavy_cleave'
  | 'thrown_spread'
  | 'arc_explosive'
  | 'ballistic'
  | 'scatter_shot';

export interface WeaponDef {
  id: WeaponId;
  category: WeaponCategory;
  slot: number; // 1..5 category slot
  name: string;
  shortName: string;
  role: string;
  style: AttackStyle;
  damage: number;
  finisherDamage: number;
  range: number;
  windup: number;
  active: number;
  recovery: number;
  hitstop: number;
  knockback: number;
  stealthMultiplier: number;
  breaksShield: boolean;
  canDeflect: boolean; // knives & katanas deflect enemy attacks on Dodge!
  isRanged: boolean;
  isSilent: boolean;
  projectileSpeed: number;
  projectileCount: number;
  projectileGravity: number;
  explosiveRadius?: number;
  ammoPerPickup: number | null; // null = infinite
  maxAmmo: number | null;
  accentColor: string;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'solid' | 'oneway' | 'collapsing' | 'moving' | 'wall' | 'gate' | 'bridge_lift';
  // For moving platforms
  moveAxis?: 'x' | 'y';
  moveRange?: number;
  moveSpeed?: number;
  baseX?: number;
  baseY?: number;
  dx?: number;
  dy?: number;
  // For climbable wall grip indicator
  climbable?: boolean;
  // For IQ switch-linked gates & retractable bridges
  gateId?: string;
  isOpen?: boolean;
  openOffset?: number; // current smooth slide progress (0..1)
  // Runtime collapsing state
  collapseState?: 'idle' | 'shaking' | 'fallen';
  collapseTimer?: number;
}

export interface HangBar {
  id: string;
  x: number;
  y: number;
  w: number;
}

export interface SwingRope {
  id: string;
  pivotX: number;
  pivotY: number;
  length: number;
  angle: number;
  angularVel: number;
}

export interface PushCrate {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  grounded: boolean;
}

export interface IQSwitch {
  id: string;
  kind: 'pressure_plate' | 'bell_target' | 'wall_lever';
  x: number;
  y: number;
  w: number;
  h: number;
  targetGateId: string;
  activated: boolean;
  holdRequired?: boolean; // true for pressure plates that need weight (crate or player)
  hintText?: string;
}

export interface Checkpoint {
  id: string;
  x: number;
  y: number;
  activated: boolean;
}

export interface Hazard {
  id: string;
  kind: 'spikes' | 'pendulum' | 'low_beam' | 'flame_jet';
  x: number;
  y: number;
  w: number;
  h: number;
  pivotX?: number;
  pivotY?: number;
  length?: number;
  maxAngle?: number;
  speed?: number;
  phase?: number;
  bladeRadius?: number;
  cyclePeriod?: number; // for timed flame_jet IQ obstacles
  activeRatio?: number;
  damage: number;
}

export interface ShadowZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'bamboo' | 'pillar' | 'shrine';
}

export type PickupKind = 'weapon' | 'ammo_pack' | 'med_scroll';

export interface GroundPickup {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  grounded?: boolean;
  weaponId?: WeaponId;
  ammoAmount: number | null;
  healAmount?: number;
  collected: boolean;
  bobPhase: number;
}

export type EnemyKind = 'ronin' | 'shield' | 'marksman' | 'assassin' | 'boss';

export type EnemyAIState =
  | 'patrol'
  | 'alert'
  | 'chase'
  | 'retreat'
  | 'telegraph'
  | 'attack'
  | 'stagger'
  | 'recover'
  | 'ko';

export interface VerletNode {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
}

export interface EnemyEntity {
  id: string;
  kind: EnemyKind;
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  grounded: boolean;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  patrolMinX: number;
  patrolMaxX: number;
  state: EnemyAIState;
  stateTimer: number;
  attackCooldown: number;
  hitFlash: number;
  hasDealtDamage: boolean;
  walkCycle: number;
  koTimer: number;
  koRotation: number;
  sightTargetX: number;
  sightTargetY: number;
  isBoss?: boolean;
  // Human biomechanics & exact Verlet cloth chains
  landingCompression: number;
  jumpCooldown: number;
  scarfNodes: VerletNode[];
  cloakNodes: VerletNode[];
}

export interface Projectile {
  id: string;
  fromPlayer: boolean;
  weaponId: WeaponId | 'enemy_bolt';
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  gravity: number;
  damage: number;
  life: number;
  maxLife: number;
  breaksShield: boolean;
  explosiveRadius?: number;
  rotation: number;
}

export interface MuzzleFlash {
  x: number;
  y: number;
  facing: 1 | -1;
  weaponId: WeaponId;
  life: number;
  maxLife: number;
  scale: number;
}

export interface ShellCasing {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

export interface SlashArc {
  x: number;
  y: number;
  facing: 1 | -1;
  weaponId: WeaponId;
  comboStep: number;
  timer: number;
  duration: number;
  range: number;
  isStealthCrit: boolean;
  isKick?: boolean;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: 1 | -1;
  crouched: boolean;
  rotation: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface LevelConfig {
  index: number; // 0-based
  stageNumber: number; // 1-based
  title: string;
  subtitle: string;
  difficultyLabel: string;
  length: number;
  moonXRatio: number;
  moonScale: number;
  mistTint: string;
  accentTint: string;
  spawnX: number;
  spawnY: number;
  exitX: number;
  exitY: number;
  platforms: Platform[];
  hangBars: HangBar[];
  ropes: SwingRope[];
  crates: PushCrate[];
  switches: IQSwitch[];
  checkpoints: Checkpoint[];
  hazards: Hazard[];
  shadowZones: ShadowZone[];
  pickups: GroundPickup[];
  enemies: Array<{
    kind: EnemyKind;
    name: string;
    x: number;
    y: number;
    patrolMinX: number;
    patrolMaxX: number;
    hp: number;
    isBoss?: boolean;
  }>;
}

export type PlayerMoveMode =
  | 'normal'
  | 'wall_climb'
  | 'ledge_hang'
  | 'bar_hang'
  | 'rope_swing'
  | 'land_roll';

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  standingH: number;
  crouchH: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  grounded: boolean;
  standingPlatformId: string | null;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  attackBufferTimer: number;
  dodgeBufferTimer: number;
  sneaking: boolean;
  hiding: boolean;
  inShadowZone: boolean;
  visibility: number; // 0 = completely hidden, 1 = fully visible
  invulnTimer: number;
  hitFlash: number;
  // Enhanced realistic traversal & climbing/hanging physics
  moveMode: PlayerMoveMode;
  climbWallId: string | null;
  climbWallSide: -1 | 1; // -1 = wall is to left, 1 = wall is to right
  climbCycle: number;
  ledgeGrabX: number;
  ledgeGrabY: number;
  ledgeGrabCooldown: number;
  hangBarId: string | null;
  hangSwingAngle: number;
  hangSwingVel: number;
  ropeId: string | null;
  ropeGrabCooldown: number;
  rollTimer: number;
  // Dodge & Blade Deflect state
  dodgeTimer: number;
  dodgeCooldown: number;
  deflectFlashTimer: number;
  // Aerial acrobatics & Land Kick / Slide Kick
  airFlipAngle: number;
  isAirFlipping: boolean;
  isDiveKicking: boolean;
  isSlideKicking: boolean;
  slideKickTimer: number;
  // Attack state machine
  attackPhase: 'idle' | 'windup' | 'active' | 'recovery';
  attackTimer: number;
  attackWeapon: WeaponId;
  comboStep: number;
  comboResetTimer: number;
  attackHitIds: string[];
  grabAnimTimer: number;
  // Animation, human biomechanics & exact Verlet cloth physics
  walkDistance: number;
  landingCompression: number; // 0..1 knee-absorb crouch impulse on landing
  jumpTakeoffTimer: number; // brief push-off leg extension window after jump
  scaleX: number;
  scaleY: number;
  scarfNodes: VerletNode[];
  headbandNodes: VerletNode[];
  beltNodes: VerletNode[];
  haoriNodes: VerletNode[];
  // Arsenal
  equippedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  ammo: Record<WeaponId, number | null>;
}

export interface InputState {
  moveX: number; // -1 to 1 (joystick or keys)
  climbY: number; // -1 up, 1 down
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  jumpJustReleased: boolean;
  attackHeld: boolean;
  attackJustPressed: boolean;
  dodgeJustPressed: boolean;
  sneakHeld: boolean;
  hideHeld: boolean;
  grabJustPressed: boolean;
}

export interface HUDWeaponSlot {
  category: WeaponCategory;
  slot: number;
  activeId: WeaponId;
  name: string;
  shortName: string;
  role: string;
  unlocked: boolean;
  equipped: boolean;
  ammo: number | null;
  variantCount: number;
  variantIndex: number; // 1-based index of currently selected variant in unlocked list
  canDeflect: boolean;
}

export interface HUDSnapshot {
  phase: GamePhase;
  stageIndex: number;
  stageNumber: number;
  stageTitle: string;
  difficultyLabel: string;
  hp: number;
  maxHp: number;
  score: number;
  bestScore: number;
  kills: number;
  totalEnemies: number;
  combo: number;
  progressPct: number;
  stealthState: 'VISIBLE' | 'SNEAK' | 'HIDDEN';
  moveStateLabel: string; // e.g. 'CLIMB' | 'HANG' | 'SWING' | ''
  inShadowCover: boolean;
  equippedWeapon: WeaponId;
  canParryWithEquipped: boolean;
  dodgeReady: boolean;
  weaponSlots: HUDWeaponSlot[];
  nearbyPickup: {
    id: string;
    kind: PickupKind;
    weaponId?: WeaponId;
    label: string;
  } | null;
  bossBar: {
    name: string;
    hp: number;
    maxHp: number;
  } | null;
  muted: boolean;
  elapsedTime: number;
  damageTaken: number;
  highestUnlockedStage: number;
  defeatReason: string;
  levelClearedAll: boolean;
}
