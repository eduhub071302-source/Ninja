import {
  Afterimage,
  Checkpoint,
  EnemyEntity,
  FloatingText,
  GamePhase,
  GroundPickup,
  HangBar,
  Hazard,
  HUDSnapshot,
  InputState,
  IQSwitch,
  LevelConfig,
  MuzzleFlash,
  Platform,
  PlayerState,
  Projectile,
  PushCrate,
  ShadowZone,
  ShellCasing,
  ShockwaveRing,
  SlashArc,
  SwingRope,
  WeaponCategory,
  WeaponId,
} from './types';
import { GROUND_Y, LEVELS, WORLD_HEIGHT } from './levels';
import { CATEGORY_ORDER, CATEGORY_WEAPONS, WEAPONS, createInitialAmmo } from './weapons';
import {
  advanceStageUnlock,
  applyPlatformCarry,
  calculateKillScore,
  canGrabPickup,
  canWeaponDeflect,
  computeDetectionRange,
  computePlayerVisibility,
  createVerletChain,
  getPendulumBladeCenter,
  getStageDifficulty,
  isFlameJetActive,
  isPressurePlateTriggered,
  resolveAttackDamage,
  resolveDodgeDefense,
  resolveWallHorizontalCollision,
  shouldDropResupply,
  stepRopePendulum,
  stepVerletCloth,
} from './rules';
import { KeybindConfig, loadKeybinds, resolveActionForCode } from './keybinds';
import { ParticlePool, ShadowRenderer } from './renderer';
import { shadowAudio } from './audio';

const STORAGE_BEST_KEY = 'kage_shadow_best_score_v2';
const STORAGE_STAGE_KEY = 'kage_shadow_highest_stage_v2';

const GRAVITY = 1520;
const RUN_SPEED = 315;
const SNEAK_SPEED = 160;
const HIDE_MOVE_SPEED = 85;
// High-range acrobatic shinobi jump & double-jump flip
const JUMP_VELOCITY = -685;
const DOUBLE_JUMP_VELOCITY = -625;
const MAX_PLAYER_HP = 250;

export class ShadowGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer = new ShadowRenderer();
  private particles = new ParticlePool(280);

  private rafId = 0;
  private lastTs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private width = 1280;
  private height = 720;

  private phase: GamePhase = 'title';
  private stageIndex = 0;
  private level: LevelConfig = LEVELS[0];
  private platforms: Platform[] = [];
  private hangBars: HangBar[] = [];
  private ropes: SwingRope[] = [];
  private crates: PushCrate[] = [];
  private switches: IQSwitch[] = [];
  private checkpoints: Checkpoint[] = [];
  private hazards: Hazard[] = [];
  private shadowZones: ShadowZone[] = [];
  private pickups: GroundPickup[] = [];
  private enemies: EnemyEntity[] = [];
  private projectiles: Projectile[] = [];
  private muzzleFlashes: MuzzleFlash[] = [];
  private shellCasings: ShellCasing[] = [];
  private shockwaveRings: ShockwaveRing[] = [];
  private slashArcs: SlashArc[] = [];
  private afterimages: Afterimage[] = [];
  private floatingTexts: FloatingText[] = [];
  private player!: PlayerState;
  private lastCheckpoint: { x: number; y: number } | null = null;
  private keybinds: KeybindConfig = loadKeybinds();

  // Remembers active variant per category slot
  private selectedCategoryVariant: Record<WeaponCategory, WeaponId> = {
    martial: 'knuckles',
    knife: 'knives',
    katana: 'katana',
    thrown: 'shuriken',
    gun: 'gun',
  };

  private time = 0;
  private hitstopTimer = 0;
  private trauma = 0;
  private cameraX = 0;
  private footstepAccum = 0;
  private climbSoundAccum = 0;
  private wasHiding = false;
  private defeatDelayTimer = 0;
  private defeatPending = false;
  private defeatReason = '';

  private score = 0;
  private bestScore = 0;
  private highestUnlockedStage = 0;
  private kills = 0;
  private combo = 0;
  private comboDecayTimer = 0;
  private elapsedTime = 0;
  private damageTaken = 0;

  private input: InputState = {
    moveX: 0,
    climbY: 0,
    jumpHeld: false,
    jumpJustPressed: false,
    jumpJustReleased: false,
    attackHeld: false,
    attackJustPressed: false,
    dodgeJustPressed: false,
    sneakHeld: false,
    hideHeld: false,
    grabJustPressed: false,
  };

  private keyMoveLeft = false;
  private keyMoveRight = false;
  private keyClimbUp = false;
  private keySneak = false;
  private keyHide = false;
  private keyJumpHeld = false;

  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSneak = false;
  private touchHide = false;
  private touchJumpHeld = false;

  private onHUDUpdate: (snapshot: HUDSnapshot) => void;
  private hudThrottleAccum = 0;
  private lastHudKey = '';

  constructor(canvas: HTMLCanvasElement, onHUDUpdate: (snapshot: HUDSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHUDUpdate = onHUDUpdate;

    this.loadPersistence();
    this.loadStage(0, true);
    this.syncBodyState();
    this.setupResizeObserver();
  }

  private loadPersistence(): void {
    try {
      const savedBest = Number(localStorage.getItem(STORAGE_BEST_KEY) || '0');
      const savedStage = Number(localStorage.getItem(STORAGE_STAGE_KEY) || '0');
      if (Number.isFinite(savedBest) && savedBest > 0) this.bestScore = savedBest;
      if (Number.isFinite(savedStage) && savedStage >= 0) {
        this.highestUnlockedStage = Math.min(LEVELS.length - 1, savedStage);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private savePersistence(): void {
    try {
      localStorage.setItem(STORAGE_BEST_KEY, String(Math.round(this.bestScore)));
      localStorage.setItem(STORAGE_STAGE_KEY, String(this.highestUnlockedStage));
    } catch {
      // Ignore storage errors
    }
  }

  private setupResizeObserver(): void {
    const updateSize = () => {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
      const h = Math.max(240, Math.floor(rect.height || window.innerHeight));
      this.width = w;
      this.height = h;
      if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
        this.canvas.width = Math.floor(w * dpr);
        this.canvas.height = Math.floor(h * dpr);
      }
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    this.resizeObserver = new ResizeObserver(updateSize);
    this.resizeObserver.observe(this.canvas);
  }

  public start(): void {
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      const rawDt = (ts - this.lastTs) / 1000;
      this.lastTs = ts;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    this.emitHUD(true);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
  }

  private syncBodyState(): void {
    const stateAttr = this.phase === 'stage_clear' ? 'gameover' : this.phase;
    document.body.dataset.state = stateAttr;
  }

  public startStage(stageIdx: number, carryWeapons = false): void {
    const prevUnlocked =
      carryWeapons && this.player ? [...this.player.unlockedWeapons] : ['knuckles' as WeaponId];
    const prevAmmo = carryWeapons && this.player ? { ...this.player.ammo } : createInitialAmmo();
    const prevEquipped = carryWeapons && this.player ? this.player.equippedWeapon : 'knuckles';

    this.stageIndex = Math.max(0, Math.min(LEVELS.length - 1, stageIdx));
    if (!carryWeapons) {
      this.score = 0;
    }
    this.loadStage(this.stageIndex, false, prevUnlocked, prevAmmo, prevEquipped);
    this.phase = 'playing';
    this.clearAllInputs();
    this.syncBodyState();
    this.emitHUD(true);
  }

  public restartCurrentStage(): void {
    this.startStage(this.stageIndex, false);
  }

  public nextStage(): void {
    if (this.stageIndex + 1 < LEVELS.length) {
      this.startStage(this.stageIndex + 1, true);
    } else {
      this.startStage(0, false);
    }
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.loadStage(this.stageIndex, true);
    this.clearAllInputs();
    this.syncBodyState();
    this.emitHUD(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.clearAllInputs();
      this.syncBodyState();
      this.emitHUD(true);
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.clearAllInputs();
      this.syncBodyState();
      this.emitHUD(true);
    }
  }

  public toggleMute(): void {
    shadowAudio.toggleMute();
    this.emitHUD(true);
  }

  /**
   * Selects a weapon category slot (1..5). If already equipped in that category
   * and multiple variants are unlocked (e.g. Pistol & Shotgun, or Katana & Odachi),
   * cycles cleanly to the next unlocked variant!
   */
  public selectCategorySlot(category: WeaponCategory): void {
    if (this.phase !== 'playing') return;
    const unlockedInCat = CATEGORY_WEAPONS[category].filter((id) =>
      this.player.unlockedWeapons.includes(id)
    );
    if (unlockedInCat.length === 0) return;

    const currentCat = WEAPONS[this.player.equippedWeapon].category;
    let chosen: WeaponId;

    if (currentCat === category && unlockedInCat.length > 1) {
      const idx = unlockedInCat.indexOf(this.player.equippedWeapon);
      chosen = unlockedInCat[(idx + 1) % unlockedInCat.length];
    } else {
      const remembered = this.selectedCategoryVariant[category];
      chosen = unlockedInCat.includes(remembered) ? remembered : unlockedInCat[0];
    }

    this.selectedCategoryVariant[category] = chosen;
    this.player.equippedWeapon = chosen;
    shadowAudio.playPickup();
    this.emitHUD(true);
  }

  public setKeybinds(config: KeybindConfig): void {
    this.keybinds = {
      leftClickAttack: config.leftClickAttack,
      bindings: { ...config.bindings },
    };
    this.clearAllInputs();
  }

  public getKeybinds(): KeybindConfig {
    return this.keybinds;
  }

  public clearAllInputs(): void {
    this.keyMoveLeft = false;
    this.keyMoveRight = false;
    this.keyClimbUp = false;
    this.keySneak = false;
    this.keyHide = false;
    this.keyJumpHeld = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSneak = false;
    this.touchHide = false;
    this.touchJumpHeld = false;
    this.input.moveX = 0;
    this.input.climbY = 0;
    this.input.jumpHeld = false;
    this.input.jumpJustPressed = false;
    this.input.jumpJustReleased = false;
    this.input.attackHeld = false;
    this.input.attackJustPressed = false;
    this.input.dodgeJustPressed = false;
    this.input.sneakHeld = false;
    this.input.hideHeld = false;
    this.input.grabJustPressed = false;
  }

  public setKeyState(code: string, down: boolean): void {
    const action = resolveActionForCode(this.keybinds, code);
    if (!action) return;

    switch (action) {
      case 'moveLeft':
        this.keyMoveLeft = down;
        break;
      case 'moveRight':
        this.keyMoveRight = down;
        break;
      case 'climbUp':
        this.keyClimbUp = down;
        // If not climbing/hanging/swinging, pressing climbUp also acts as Jump when Jump isn't separate
        if (this.player && this.player.moveMode === 'normal') {
          if (down && !this.keyJumpHeld) this.input.jumpJustPressed = true;
          else if (!down && this.keyJumpHeld) this.input.jumpJustReleased = true;
          this.keyJumpHeld = down;
        }
        break;
      case 'sneak':
        this.keySneak = down;
        break;
      case 'hide':
        this.keyHide = down;
        break;
      case 'jump':
        if (down && !this.keyJumpHeld) {
          this.input.jumpJustPressed = true;
        } else if (!down && this.keyJumpHeld) {
          this.input.jumpJustReleased = true;
        }
        this.keyJumpHeld = down;
        break;
      case 'attack':
        if (down && !this.input.attackHeld) {
          this.input.attackJustPressed = true;
        }
        this.input.attackHeld = down;
        break;
      case 'dodge':
        if (down) this.input.dodgeJustPressed = true;
        break;
      case 'grab':
        if (down) this.input.grabJustPressed = true;
        break;
      case 'slot1':
        if (down && this.phase === 'playing') this.selectCategorySlot('martial');
        break;
      case 'slot2':
        if (down && this.phase === 'playing') this.selectCategorySlot('knife');
        break;
      case 'slot3':
        if (down && this.phase === 'playing') this.selectCategorySlot('katana');
        break;
      case 'slot4':
        if (down && this.phase === 'playing') this.selectCategorySlot('thrown');
        break;
      case 'slot5':
        if (down && this.phase === 'playing') this.selectCategorySlot('gun');
        break;
      default:
        break;
    }
  }

  /**
   * PC Mouse Left-Click (and custom Mouse0 / Mouse2 keybind) handler on the game canvas!
   */
  public handleCanvasPointerAction(button: number, clientX: number): void {
    if (this.phase !== 'playing') return;
    const code = button === 0 ? 'Mouse0' : button === 2 ? 'Mouse2' : '';
    if (!code) return;

    const mapped = resolveActionForCode(this.keybinds, code);
    const shouldAttack =
      mapped === 'attack' || (button === 0 && this.keybinds.leftClickAttack && mapped === null);

    if (shouldAttack) {
      // Smoothly orient ninja toward clicked side on PC if click is clearly left/right of player
      const rect = this.canvas.getBoundingClientRect();
      const scale = this.height / WORLD_HEIGHT;
      const worldClickX = this.cameraX + (clientX - rect.left) / Math.max(0.1, scale);
      if (
        this.player.moveMode === 'normal' &&
        Math.abs(worldClickX - this.player.x) > 28
      ) {
        this.player.facing = worldClickX >= this.player.x ? 1 : -1;
      }
      this.input.attackJustPressed = true;
      return;
    }

    if (mapped) {
      this.setKeyState(code, true);
      window.setTimeout(() => this.setKeyState(code, false), 60);
    }
  }

  public setJoystickVector(x: number, y = 0): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  public setJoystickX(x: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
  }

  public triggerJump(down: boolean): void {
    if (down && !this.touchJumpHeld) {
      this.input.jumpJustPressed = true;
    } else if (!down && this.touchJumpHeld) {
      this.input.jumpJustReleased = true;
    }
    this.touchJumpHeld = down;
  }

  public triggerAttack(): void {
    this.input.attackJustPressed = true;
  }

  public triggerDodge(): void {
    this.input.dodgeJustPressed = true;
  }

  public setTouchSneak(down: boolean): void {
    this.touchSneak = down;
  }

  public setTouchHide(down: boolean): void {
    this.touchHide = down;
  }

  public triggerGrab(): void {
    this.input.grabJustPressed = true;
  }

  private loadStage(
    stageIdx: number,
    isTitlePreview: boolean,
    unlockedWeapons: WeaponId[] = ['knuckles'],
    ammo: Record<WeaponId, number | null> = createInitialAmmo(),
    equipped: WeaponId = 'knuckles'
  ): void {
    this.level = LEVELS[stageIdx] || LEVELS[0];
    this.platforms = this.level.platforms.map((p) => ({
      ...p,
      dx: 0,
      dy: 0,
      isOpen: p.isOpen ?? false,
      openOffset: p.openOffset ?? 0,
    }));
    this.hangBars = this.level.hangBars.map((hb) => ({ ...hb }));
    this.ropes = this.level.ropes.map((r) => ({ ...r }));
    this.crates = this.level.crates.map((c) => ({ ...c }));
    this.switches = this.level.switches.map((s) => ({ ...s, activated: false }));
    this.checkpoints = this.level.checkpoints.map((cp) => ({ ...cp, activated: false }));
    this.hazards = this.level.hazards.map((h) => ({ ...h }));
    this.shadowZones = this.level.shadowZones.map((z) => ({ ...z }));
    this.pickups = this.level.pickups.map((pk) => ({
      ...pk,
      collected: false,
      vx: 0,
      vy: 0,
      grounded: true,
    }));
    this.projectiles = [];
    this.muzzleFlashes = [];
    this.shellCasings = [];
    this.shockwaveRings = [];
    this.slashArcs = [];
    this.afterimages = [];
    this.floatingTexts = [];
    this.lastCheckpoint = null;
    this.particles.clear();

    const findFloorY = (x: number, approxY: number): number => {
      let bestY = GROUND_Y;
      let bestDist = Number.POSITIVE_INFINITY;
      for (const plat of this.platforms) {
        if (plat.kind === 'wall' || plat.kind === 'gate' || plat.kind === 'bridge_lift') continue;
        if (x >= plat.x - 10 && x <= plat.x + plat.w + 10) {
          // Prefer platforms at or below approxY
          if (plat.y >= approxY - 12) {
            const d = plat.y - approxY;
            if (d < bestDist) {
              bestDist = d;
              bestY = plat.y;
            }
          }
        }
      }
      return bestY;
    };

    this.enemies = this.level.enemies.map((e, idx) => {
      const h = e.isBoss ? 80 : 66;
      const floorY = findFloorY(e.x, e.y);
      const centerY = floorY - h * 0.5;
      return {
        id: `enemy_${stageIdx}_${idx}`,
        kind: e.kind,
        name: e.name,
        x: e.x,
        y: centerY,
        vx: 0,
        vy: 0,
        w: e.isBoss ? 42 : 30,
        h,
        grounded: true,
        facing: -1,
        hp: e.hp,
        maxHp: e.hp,
        patrolMinX: e.patrolMinX,
        patrolMaxX: e.patrolMaxX,
        state: 'patrol',
        stateTimer: 0.4 + idx * 0.15,
        attackCooldown: 0.5,
        hitFlash: 0,
        hasDealtDamage: false,
        walkCycle: idx * 1.2,
        koTimer: 0,
        koRotation: 0,
        sightTargetX: e.x - 100,
        sightTargetY: centerY,
        isBoss: e.isBoss,
        landingCompression: 0,
        jumpCooldown: 0.8 + (idx % 3) * 0.4,
        scarfNodes: createVerletChain(e.isBoss ? 10 : 8, e.x + 5, centerY - h * 0.28, e.isBoss ? 6.2 : 5.2, 1),
        cloakNodes: createVerletChain(e.isBoss ? 9 : 7, e.x + 6, centerY - h * 0.22, e.isBoss ? 7.2 : 5.6, 1),
      };
    });

    const sx = this.level.spawnX;
    const playerH = 64;
    const spawnFloorY = findFloorY(sx, this.level.spawnY);
    const sy = spawnFloorY - playerH * 0.5;

    this.player = {
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      w: 28,
      h: playerH,
      standingH: playerH,
      crouchH: 38,
      facing: 1,
      hp: MAX_PLAYER_HP,
      maxHp: MAX_PLAYER_HP,
      grounded: true,
      standingPlatformId: null,
      jumpsLeft: 2,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      attackBufferTimer: 0,
      dodgeBufferTimer: 0,
      sneaking: false,
      hiding: false,
      inShadowZone: false,
      visibility: 1,
      invulnTimer: 0,
      hitFlash: 0,
      moveMode: 'normal',
      climbWallId: null,
      climbWallSide: 1,
      climbCycle: 0,
      ledgeGrabX: 0,
      ledgeGrabY: 0,
      ledgeGrabCooldown: 0,
      hangBarId: null,
      hangSwingAngle: 0,
      hangSwingVel: 0,
      ropeId: null,
      ropeGrabCooldown: 0,
      rollTimer: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      deflectFlashTimer: 0,
      airFlipAngle: 0,
      isAirFlipping: false,
      isDiveKicking: false,
      isSlideKicking: false,
      slideKickTimer: 0,
      attackPhase: 'idle',
      attackTimer: 0,
      attackWeapon: equipped,
      comboStep: 0,
      comboResetTimer: 0,
      attackHitIds: [],
      grabAnimTimer: 0,
      walkDistance: 0,
      landingCompression: 0,
      jumpTakeoffTimer: 0,
      scaleX: 1,
      scaleY: 1,
      scarfNodes: createVerletChain(11, sx - 5, sy - 20, 5.4, -1),
      headbandNodes: createVerletChain(7, sx - 6, sy - 27, 4.4, -1),
      beltNodes: createVerletChain(7, sx - 4, sy + 2, 4.6, -1),
      haoriNodes: createVerletChain(6, sx - 5, sy - 4, 4.8, -1),
      equippedWeapon: unlockedWeapons.includes(equipped) ? equipped : 'knuckles',
      unlockedWeapons: [...unlockedWeapons],
      ammo: { ...ammo },
    };

    // Sync remembered category variants
    for (const cat of CATEGORY_ORDER) {
      const unlocked = CATEGORY_WEAPONS[cat].filter((id) => unlockedWeapons.includes(id));
      if (unlocked.length > 0 && !unlocked.includes(this.selectedCategoryVariant[cat])) {
        this.selectedCategoryVariant[cat] = unlocked[0];
      }
    }

    this.kills = 0;
    this.combo = 0;
    this.comboDecayTimer = 0;
    this.elapsedTime = 0;
    this.damageTaken = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.defeatDelayTimer = 0;
    this.defeatPending = false;
    this.defeatReason = '';
    this.cameraX = isTitlePreview ? 0 : Math.max(0, sx - 240);
  }

  private update(dt: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.6);
    this.particles.update(dt);

    if (this.phase === 'title') {
      this.updateScarf(dt, 1.35);
      this.cameraX = 20 + Math.sin(this.time * 0.25) * 35;
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    if (this.defeatPending) {
      this.defeatDelayTimer -= dt;
      if (this.defeatDelayTimer <= 0) {
        this.defeatPending = false;
        this.phase = 'gameover';
        this.syncBodyState();
        this.emitHUD(true);
      }
      return;
    }

    if (this.player.hitFlash > 0) this.player.hitFlash = Math.max(0, this.player.hitFlash - dt);
    if (this.player.deflectFlashTimer > 0) {
      this.player.deflectFlashTimer = Math.max(0, this.player.deflectFlashTimer - dt);
    }
    for (const e of this.enemies) {
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.elapsedTime += dt;
    this.mergeInputs();

    this.updatePlatforms(dt);
    this.updateRopes(dt);
    this.updateCrates(dt);
    this.updateSwitchesAndCheckpoints();
    this.updatePickupsPhysics(dt);
    this.updatePlayer(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateHazards(dt);
    this.updateEffects(dt);
    this.updateCamera(dt);
    this.checkExitGate();

    this.input.jumpJustPressed = false;
    this.input.jumpJustReleased = false;
    this.input.attackJustPressed = false;
    this.input.dodgeJustPressed = false;
    this.input.grabJustPressed = false;

    this.hudThrottleAccum += dt;
    if (this.hudThrottleAccum >= 0.08) {
      this.hudThrottleAccum = 0;
      this.emitHUD(false);
    }
  }

  private mergeInputs(): void {
    const keyX = (this.keyMoveRight ? 1 : 0) - (this.keyMoveLeft ? 1 : 0);
    const keyClimbY = (this.keySneak ? 1 : 0) - (this.keyClimbUp ? 1 : 0);
    this.input.moveX = Math.abs(this.touchMoveX) > 0.12 ? this.touchMoveX : keyX;
    this.input.climbY = Math.abs(this.touchMoveY) > 0.25 ? Math.sign(this.touchMoveY) : keyClimbY;
    this.input.sneakHeld = this.keySneak || this.touchSneak;
    this.input.hideHeld = this.keyHide || this.touchHide;
    this.input.jumpHeld = this.keyJumpHeld || this.touchJumpHeld;
  }

  private updatePlatforms(dt: number): void {
    for (const p of this.platforms) {
      const oldX = p.x;
      const oldY = p.y;

      if (p.kind === 'moving' && p.baseX !== undefined && p.baseY !== undefined) {
        const offset = Math.sin(this.time * (p.moveSpeed ?? 2)) * (p.moveRange ?? 60);
        if (p.moveAxis === 'x') {
          p.x = p.baseX + offset;
        } else {
          p.y = p.baseY + offset;
        }
      } else if (p.kind === 'gate' && p.baseY !== undefined) {
        const target = p.isOpen ? 1 : 0;
        const cur = p.openOffset ?? 0;
        p.openOffset = cur + (target - cur) * Math.min(1, dt * 6.5);
        p.y = p.baseY - p.openOffset * (p.h - 14);
      } else if (p.kind === 'bridge_lift') {
        const target = p.isOpen ? 1 : 0;
        const cur = p.openOffset ?? 0;
        p.openOffset = cur + (target - cur) * Math.min(1, dt * 5.2);
      } else if (p.kind === 'collapsing') {
        if (p.collapseState === 'shaking') {
          p.collapseTimer = (p.collapseTimer ?? 0) - dt;
          if ((p.collapseTimer ?? 0) <= 0) {
            p.collapseState = 'fallen';
            p.collapseTimer = 3.5;
            this.particles.burst(p.x + p.w * 0.5, p.y + 8, 12, 40, 140, '#64748b', 420);
          }
        } else if (p.collapseState === 'fallen') {
          p.collapseTimer = (p.collapseTimer ?? 0) - dt;
          if ((p.collapseTimer ?? 0) <= 0) {
            p.collapseState = 'idle';
          }
        }
      }

      p.dx = p.x - oldX;
      p.dy = p.y - oldY;
    }
  }

  private updateRopes(dt: number): void {
    for (const r of this.ropes) {
      const isPlayerOn = this.player.moveMode === 'rope_swing' && this.player.ropeId === r.id;
      const torque = isPlayerOn ? this.input.moveX * 5.2 : 0;
      const next = stepRopePendulum({
        angle: r.angle,
        angularVel: r.angularVel,
        length: r.length,
        inputTorque: torque,
        dt,
        damping: isPlayerOn ? 0.996 : 0.985,
      });
      r.angle = next.angle;
      r.angularVel = next.angularVel;
    }
  }

  private updateCrates(dt: number): void {
    for (const c of this.crates) {
      const prevFootY = c.y + c.h * 0.5;
      c.vy = Math.min(920, c.vy + GRAVITY * dt);
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vx *= Math.pow(0.76, dt * 60);
      if (Math.abs(c.vx) < 4) c.vx = 0;

      // Solid wall / closed gate blocking for crate
      for (const plat of this.platforms) {
        if (plat.kind !== 'wall' && plat.kind !== 'gate') continue;
        const wres = resolveWallHorizontalCollision({
          x: c.x,
          y: c.y,
          w: c.w,
          h: c.h,
          vx: c.vx,
          wall: plat,
        });
        if (wres.collided) {
          c.x = wres.x;
          c.vx = 0;
        }
      }

      c.grounded = false;
      const newFootY = c.y + c.h * 0.5;
      for (const plat of this.platforms) {
        if (plat.collapseState === 'fallen') continue;
        if (plat.kind === 'bridge_lift' && (plat.openOffset ?? 0) < 0.75) continue;
        if (c.x + c.w * 0.42 <= plat.x || c.x - c.w * 0.42 >= plat.x + plat.w) continue;
        if (c.vy >= 0 && prevFootY <= plat.y + 18 && newFootY >= plat.y) {
          c.y = plat.y - c.h * 0.5;
          c.vy = 0;
          c.grounded = true;
          break;
        }
      }
    }
  }

  private setGateOpenState(gateId: string, open: boolean): void {
    for (const plat of this.platforms) {
      if ((plat.kind === 'gate' || plat.kind === 'bridge_lift') && plat.gateId === gateId) {
        if (plat.isOpen !== open) {
          plat.isOpen = open;
          shadowAudio.playGateSlide();
          this.trauma = Math.min(1, this.trauma + 0.14);
          if (open) {
            this.spawnFloatingText(
              plat.x + plat.w * 0.5,
              plat.y - 18,
              plat.kind === 'bridge_lift' ? 'BRIDGE EXTENDED!' : 'GATE UNLOCKED!',
              '#fef08a',
              1.1
            );
          }
        }
      }
    }
  }

  private activateSwitch(sw: IQSwitch): void {
    if (sw.activated) return;
    sw.activated = true;
    shadowAudio.playSwitchBell();
    this.shockwaveRings.push({
      x: sw.x + sw.w * 0.5,
      y: sw.y + sw.h * 0.5,
      radius: 8,
      maxRadius: 68,
      color: '#fbbf24',
      life: 0.35,
      maxLife: 0.35,
      lineWidth: 3,
    });
    this.particles.burst(sw.x + sw.w * 0.5, sw.y + sw.h * 0.5, 16, 60, 210, '#fef08a', 120);
    this.setGateOpenState(sw.targetGateId, true);
  }

  private updateSwitchesAndCheckpoints(): void {
    const p = this.player;
    const actors = [
      { x: p.x, y: p.y, w: p.w, h: p.h },
      ...this.crates.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h })),
    ];

    for (const sw of this.switches) {
      if (sw.kind === 'pressure_plate') {
        const active = isPressurePlateTriggered({
          plateX: sw.x,
          plateY: sw.y,
          plateW: sw.w,
          actors,
        });
        if (active && !sw.activated) {
          this.activateSwitch(sw);
        } else if (!active && sw.activated && sw.holdRequired) {
          sw.activated = false;
          this.setGateOpenState(sw.targetGateId, false);
        }
      }
    }

    // Light Stone Shrine Checkpoints as player passes them!
    for (const cp of this.checkpoints) {
      if (!cp.activated && Math.abs(p.x - cp.x) < 48 && Math.abs(p.y - (cp.y - 34)) < 80) {
        cp.activated = true;
        this.lastCheckpoint = { x: cp.x, y: cp.y - p.standingH * 0.5 - 4 };
        p.hp = Math.min(p.maxHp, p.hp + 45);
        shadowAudio.playCheckpoint();
        this.particles.burst(cp.x, cp.y - 44, 18, 40, 140, '#f87171', -60);
        this.spawnFloatingText(cp.x, cp.y - 78, 'CHECKPOINT +45 HP', '#fca5a5', 1.15);
        this.emitHUD(true);
      }
    }
  }

  /**
   * Real gravity + bounce physics for dropped ammo crates & health scrolls!
   */
  private updatePickupsPhysics(dt: number): void {
    for (const pk of this.pickups) {
      if (pk.collected || pk.grounded) continue;
      pk.vy = (pk.vy ?? 0) + GRAVITY * dt;
      const prevY = pk.y;
      pk.x += (pk.vx ?? 0) * dt;
      pk.y += pk.vy * dt;
      pk.vx = (pk.vx ?? 0) * 0.96;

      for (const plat of this.platforms) {
        if (plat.collapseState === 'fallen') continue;
        if (pk.x < plat.x + 8 || pk.x > plat.x + plat.w - 8) continue;
        if (pk.vy >= 0 && prevY <= plat.y && pk.y >= plat.y - 16) {
          pk.y = plat.y - 16;
          if (Math.abs(pk.vy) > 140) {
            pk.vy = -pk.vy * 0.34;
          } else {
            pk.vy = 0;
            pk.vx = 0;
            pk.grounded = true;
          }
          break;
        }
      }
      if (pk.y > WORLD_HEIGHT + 40) {
        pk.collected = true;
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.grabAnimTimer > 0) p.grabAnimTimer = Math.max(0, p.grabAnimTimer - dt);
    if (p.dodgeTimer > 0) p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
    if (p.dodgeCooldown > 0) p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt);
    if (p.ledgeGrabCooldown > 0) p.ledgeGrabCooldown = Math.max(0, p.ledgeGrabCooldown - dt);
    if (p.ropeGrabCooldown > 0) p.ropeGrabCooldown = Math.max(0, p.ropeGrabCooldown - dt);
    if (p.jumpTakeoffTimer > 0) p.jumpTakeoffTimer = Math.max(0, p.jumpTakeoffTimer - dt);
    if (p.landingCompression > 0) p.landingCompression = Math.max(0, p.landingCompression - dt * 5.2);
    if (p.rollTimer > 0) {
      p.rollTimer -= dt;
      if (p.rollTimer <= 0 && p.moveMode === 'land_roll') {
        p.moveMode = 'normal';
      }
    }
    if (p.slideKickTimer > 0) {
      p.slideKickTimer -= dt;
      if (p.slideKickTimer <= 0) p.isSlideKicking = false;
    }
    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboStep = 0;
    }
    if (this.comboDecayTimer > 0) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) this.combo = 0;
    }

    // Handle specialized realistic ninja climbing, ledge-hanging, bar-hanging, and rope-swinging physics!
    if (p.moveMode === 'wall_climb') {
      const wall = this.platforms.find((pl) => pl.id === p.climbWallId);
      if (!wall) {
        p.moveMode = 'normal';
      } else {
        p.grounded = false;
        p.hiding = false;
        p.sneaking = false;
        p.isAirFlipping = false;
        p.airFlipAngle = 0;
        p.jumpsLeft = 1;
        p.vx = 0;
        // Up/Down wall climbing or controlled slide
        const climbSpeed = this.input.climbY < 0 ? -190 : this.input.climbY > 0 ? 200 : 28;
        p.vy = climbSpeed;
        p.y += p.vy * dt;
        if (Math.abs(climbSpeed) > 40) {
          p.climbCycle += Math.abs(climbSpeed) * dt * 0.09;
          this.climbSoundAccum += Math.abs(climbSpeed) * dt;
          if (this.climbSoundAccum > 42) {
            this.climbSoundAccum = 0;
            shadowAudio.playClimbGrip();
            this.particles.burst(p.x + p.climbWallSide * 10, p.y, 3, 20, 70, '#94a3b8', 160);
          }
        }
        // Auto-mantle over top of wall when climbing up!
        if (p.y - p.h * 0.35 <= wall.y) {
          p.moveMode = 'normal';
          p.climbWallId = null;
          p.x = wall.x + (p.climbWallSide === 1 ? 18 : wall.w - 18);
          p.y = wall.y - p.standingH * 0.5;
          p.vy = 0;
          p.grounded = true;
          p.scaleX = 1.18;
          p.scaleY = 0.84;
          shadowAudio.playClimbGrip();
          this.updateScarf(dt, 1);
          return;
        }
        // Wall-Jump away from wall!
        if (this.input.jumpJustPressed) {
          p.moveMode = 'normal';
          p.climbWallId = null;
          p.ledgeGrabCooldown = 0.22;
          p.facing = (p.climbWallSide === 1 ? -1 : 1) as 1 | -1;
          p.vx = p.facing * 395;
          p.vy = -660;
          p.jumpsLeft = 1;
          p.scaleX = 0.8;
          p.scaleY = 1.24;
          shadowAudio.playJump(true);
          this.particles.burst(p.x + p.climbWallSide * 10, p.y, 10, 50, 170, '#cbd5e1', 120);
          this.updateScarf(dt, 1);
          return;
        }
        // Push away from wall or reach bottom -> release cleanly
        const pushingAway =
          (p.climbWallSide === 1 && this.input.moveX < -0.35) ||
          (p.climbWallSide === -1 && this.input.moveX > 0.35);
        if (pushingAway || p.y + p.h * 0.5 >= wall.y + wall.h) {
          p.moveMode = 'normal';
          p.climbWallId = null;
          p.ledgeGrabCooldown = 0.18;
        }
        this.updateScarf(dt, 0.8);
        return;
      }
    } else if (p.moveMode === 'ledge_hang') {
      p.vx = 0;
      p.vy = 0;
      p.grounded = false;
      p.jumpsLeft = 2;
      // Mantle / vault up onto ledge on Jump or ClimbUp
      if (this.input.jumpJustPressed || this.input.climbY < -0.3) {
        p.moveMode = 'normal';
        p.x = p.ledgeGrabX + p.facing * 24;
        p.y = p.ledgeGrabY - p.standingH * 0.5;
        p.vy = -120;
        p.grounded = true;
        p.scaleX = 1.15;
        p.scaleY = 0.86;
        shadowAudio.playClimbGrip();
        this.particles.burst(p.x, p.ledgeGrabY, 6, 30, 90, '#94a3b8', 120);
      } else if (this.input.sneakHeld || this.input.climbY > 0.4) {
        p.moveMode = 'normal';
        p.ledgeGrabCooldown = 0.3;
        p.vy = 80;
      }
      this.updateScarf(dt, 0.8);
      return;
    } else if (p.moveMode === 'bar_hang') {
      const bar = this.hangBars.find((b) => b.id === p.hangBarId);
      if (!bar) {
        p.moveMode = 'normal';
      } else {
        p.grounded = false;
        p.jumpsLeft = 2;
        p.isAirFlipping = false;
        p.airFlipAngle = 0;
        const handSpeed = 225;
        p.vx = this.input.moveX * handSpeed;
        p.vy = 0;
        p.x += p.vx * dt;
        p.y = bar.y + p.standingH * 0.5 + 2;
        if (Math.abs(p.vx) > 20) {
          p.facing = p.vx > 0 ? 1 : -1;
          p.climbCycle += Math.abs(p.vx) * dt * 0.075;
          this.climbSoundAccum += Math.abs(p.vx) * dt;
          if (this.climbSoundAccum > 58) {
            this.climbSoundAccum = 0;
            shadowAudio.playClimbGrip();
          }
        }
        // Damped inertia sway on hanging legs!
        const targetSwing = -p.vx * 0.0018;
        p.hangSwingVel += (targetSwing - p.hangSwingAngle) * 32 * dt;
        p.hangSwingVel *= Math.pow(0.86, dt * 60);
        p.hangSwingAngle += p.hangSwingVel * dt;

        // Jump off bar or drop off ends / sneak release
        if (this.input.jumpJustPressed) {
          p.moveMode = 'normal';
          p.hangBarId = null;
          p.ledgeGrabCooldown = 0.25;
          p.vy = -595;
          p.vx = this.input.moveX * 330;
          p.jumpsLeft = 1;
          shadowAudio.playJump(false);
        } else if (this.input.sneakHeld || p.x < bar.x - 6 || p.x > bar.x + bar.w + 6) {
          p.moveMode = 'normal';
          p.hangBarId = null;
          p.ledgeGrabCooldown = 0.28;
          p.vy = 90;
        }
        this.updateScarf(dt, 1.0);
        return;
      }
    } else if (p.moveMode === 'rope_swing') {
      const rope = this.ropes.find((r) => r.id === p.ropeId);
      if (!rope) {
        p.moveMode = 'normal';
      } else {
        p.grounded = false;
        p.jumpsLeft = 2;
        p.isAirFlipping = false;
        p.airFlipAngle = 0;
        const gripDist = rope.length - 12;
        p.x = rope.pivotX + Math.sin(rope.angle) * gripDist;
        p.y = rope.pivotY + Math.cos(rope.angle) * gripDist + 16;
        if (Math.abs(this.input.moveX) > 0.2) p.facing = this.input.moveX > 0 ? 1 : -1;
        // Launch off rope with authentic tangential pendulum momentum!
        if (this.input.jumpJustPressed || this.input.sneakHeld) {
          p.moveMode = 'normal';
          p.ropeId = null;
          p.ropeGrabCooldown = 0.42;
          if (this.input.jumpJustPressed) {
            const tangVx = Math.cos(rope.angle) * rope.angularVel * gripDist * 1.45;
            p.vx = Math.max(-520, Math.min(520, tangVx + this.input.moveX * 140));
            p.vy = Math.min(-520, -Math.abs(Math.sin(rope.angle) * rope.angularVel * gripDist) - 430);
            p.jumpsLeft = 1;
            p.isAirFlipping = true;
            p.airFlipAngle = 0;
            shadowAudio.playJump(true);
            this.particles.burst(p.x, p.y, 10, 50, 160, '#e5e7eb', 80);
          } else {
            p.vy = 60;
          }
        }
        this.updateScarf(dt, 1.3);
        return;
      }
    }

    // Carry player seamlessly when standing on a moving platform!
    if (p.grounded && p.standingPlatformId) {
      const standingPlat = this.platforms.find((pl) => pl.id === p.standingPlatformId) ?? null;
      const carried = applyPlatformCarry(p.x, p.y, standingPlat);
      p.x = carried.x;
      p.y = carried.y;
    }

    // Damp squash-and-stretch
    p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
    p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);

    // Shadow cover check
    p.inShadowZone = this.shadowZones.some(
      (z) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h
    );

    const underLowBeam = this.hazards.some(
      (h) =>
        h.kind === 'low_beam' &&
        p.x + p.w * 0.45 > h.x &&
        p.x - p.w * 0.45 < h.x + h.w &&
        p.y + p.h * 0.5 > h.y + h.h &&
        p.y + p.h * 0.5 - p.standingH < h.y + h.h + 4
    );

    const wantsHide =
      this.input.hideHeld && p.grounded && p.attackPhase === 'idle' && p.dodgeTimer <= 0;
    const wantsSneak = (this.input.sneakHeld && p.grounded) || underLowBeam || p.isSlideKicking;

    if (wantsHide && !this.wasHiding) {
      shadowAudio.playHidePoof();
      this.particles.burst(p.x, p.y, 9, 30, 110, '#334155', -30);
    }
    this.wasHiding = wantsHide;

    p.hiding = wantsHide;
    p.sneaking = !wantsHide && wantsSneak;

    const targetH = p.sneaking || p.hiding || p.dodgeTimer > 0 ? p.crouchH : p.standingH;
    if (p.h !== targetH) {
      const footY = p.y + p.h * 0.5;
      p.h = targetH;
      p.y = footY - p.h * 0.5;
    }

    // Input buffers & Coyote time
    if (p.grounded) {
      p.coyoteTimer = 0.12;
      p.jumpsLeft = 2;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (this.input.jumpJustPressed) p.jumpBufferTimer = 0.14;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    if (this.input.attackJustPressed) p.attackBufferTimer = 0.14;
    else p.attackBufferTimer = Math.max(0, p.attackBufferTimer - dt);

    if (this.input.dodgeJustPressed) p.dodgeBufferTimer = 0.14;
    else p.dodgeBufferTimer = Math.max(0, p.dodgeBufferTimer - dt);

    // DODGE / BLADE PARRY execution!
    if (p.dodgeBufferTimer > 0 && p.dodgeCooldown <= 0) {
      p.dodgeBufferTimer = 0;
      p.dodgeTimer = 0.34;
      p.dodgeCooldown = 0.55;
      p.hiding = false;
      p.isDiveKicking = false;
      const dashDir = Math.abs(this.input.moveX) > 0.2 ? (this.input.moveX > 0 ? 1 : -1) : p.facing;
      p.facing = dashDir;
      p.vx = dashDir * 490;
      if (!p.grounded) p.vy = Math.min(p.vy, 60);
      p.scaleX = 1.25;
      p.scaleY = 0.78;
      shadowAudio.playDodge();

      const hasBlade = canWeaponDeflect(p.equippedWeapon);
      this.particles.burst(
        p.x,
        p.y,
        10,
        40,
        150,
        hasBlade ? '#f8fafc' : '#64748b',
        60,
        -dashDir * 80
      );
      if (hasBlade) {
        p.deflectFlashTimer = 0.28;
        this.checkActiveBladeDeflect();
      }
      this.emitHUD(true);
    }

    // Spawn sleek shadow afterimages during Dodge, Air Flip, Dive Kick, or Slide Kick
    if (
      (p.dodgeTimer > 0 || p.isAirFlipping || p.isDiveKicking || p.isSlideKicking) &&
      Math.floor(this.time * 40) % 2 === 0
    ) {
      this.afterimages.push({
        x: p.x,
        y: p.y,
        facing: p.facing,
        crouched: p.h === p.crouchH,
        rotation: p.airFlipAngle,
        life: 0.18,
        maxLife: 0.18,
        color:
          p.dodgeTimer > 0 && canWeaponDeflect(p.equippedWeapon)
            ? 'rgba(220, 38, 38, 0.38)'
            : 'rgba(148, 163, 184, 0.26)',
      });
    }

    // Horizontal movement (paused during dodge/dive/slide momentum)
    if (p.dodgeTimer <= 0 && !p.isDiveKicking && !p.isSlideKicking) {
      const maxSpeed = p.hiding ? HIDE_MOVE_SPEED : p.sneaking ? SNEAK_SPEED : RUN_SPEED;
      const accel = p.grounded ? 2500 : 1750;
      const targetVx = this.input.moveX * maxSpeed;

      if (Math.abs(targetVx) > 8) {
        p.facing = targetVx > 0 ? 1 : -1;
        const diff = targetVx - p.vx;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), accel * dt);
        p.vx += step;
      } else {
        const decel = p.grounded ? 2100 : 650;
        const step = Math.sign(p.vx) * Math.min(Math.abs(p.vx), decel * dt);
        p.vx -= step;
      }
    } else if (p.dodgeTimer > 0) {
      p.vx *= 0.94;
      if (canWeaponDeflect(p.equippedWeapon)) {
        this.checkActiveBladeDeflect();
      }
    } else if (p.isSlideKicking) {
      p.vx *= 0.96;
      this.checkKickHit(28, 72, 'SLIDE KICK!');
    }

    // Execute buffered High-Range Jump & Double-Jump Flip!
    if (p.jumpBufferTimer > 0 && !underLowBeam) {
      if (p.coyoteTimer > 0) {
        // Transfer moving platform horizontal momentum cleanly on jump-off
        const standingPlat = p.standingPlatformId
          ? this.platforms.find((pl) => pl.id === p.standingPlatformId)
          : null;
        if (standingPlat?.kind === 'moving' && standingPlat.dx) {
          p.vx += (standingPlat.dx / Math.max(dt, 0.008)) * 0.35;
        }
        p.vy = JUMP_VELOCITY;
        p.grounded = false;
        p.standingPlatformId = null;
        p.coyoteTimer = 0;
        p.jumpsLeft = 1;
        p.jumpBufferTimer = 0;
        p.hiding = false;
        p.isSlideKicking = false;
        p.jumpTakeoffTimer = 0.14;
        p.landingCompression = 0;
        p.scaleX = 0.94;
        p.scaleY = 1.07;
        shadowAudio.playJump(false);
        this.particles.burst(p.x, p.y + p.h * 0.5, 7, 45, 130, '#94a3b8', 120);
      } else if (p.jumpsLeft > 0) {
        p.vy = DOUBLE_JUMP_VELOCITY;
        p.jumpsLeft = 0;
        p.jumpBufferTimer = 0;
        p.hiding = false;
        p.isAirFlipping = true;
        p.airFlipAngle = 0;
        p.isDiveKicking = false;
        p.jumpTakeoffTimer = 0.1;
        p.scaleX = 0.95;
        p.scaleY = 1.06;
        shadowAudio.playJump(true);
        this.particles.burst(p.x, p.y + p.h * 0.5, 10, 55, 160, '#e5e7eb', 80);
      }
    }

    // Air Flip spin rotation
    if (p.isAirFlipping && !p.grounded) {
      p.airFlipAngle += p.facing * dt * Math.PI * 4.8;
      if (Math.abs(p.airFlipAngle) >= Math.PI * 2) {
        p.airFlipAngle = 0;
        p.isAirFlipping = false;
      }
    }

    // Air Dive-Kick / Land Kick trigger: press Sneak while airborne!
    if (!p.grounded && this.input.sneakHeld && !p.isDiveKicking && p.vy > -260) {
      p.isDiveKicking = true;
      p.isAirFlipping = false;
      p.airFlipAngle = 0;
      p.vx = p.facing * 430;
      p.vy = 640;
      p.attackHitIds = [];
      shadowAudio.playWeaponSwing('knuckles');
    }

    if (p.isDiveKicking) {
      this.checkKickHit(38, 66, 'LAND KICK!');
    }

    // Variable jump height cut
    if (this.input.jumpJustReleased && p.vy < -160) {
      p.vy *= 0.5;
    }

    // Grab nearby ground pickup OR pull IQ Wall Lever!
    if (this.input.grabJustPressed) {
      let pulledLever = false;
      for (const sw of this.switches) {
        if (sw.kind === 'wall_lever' && !sw.activated) {
          if (Math.hypot(p.x - (sw.x + sw.w * 0.5), p.y - (sw.y + sw.h * 0.5)) < 76) {
            this.activateSwitch(sw);
            p.grabAnimTimer = 0.22;
            pulledLever = true;
            break;
          }
        }
      }
      if (!pulledLever) this.tryGrabNearbyPickup();
    }

    // Weapon Attack / Slide Kick state machine
    this.updatePlayerAttack(dt);

    // Visibility calculation
    const attackingLoudly = p.attackPhase === 'active' && !WEAPONS[p.attackWeapon].isSilent;
    p.visibility = computePlayerVisibility({
      hiding: p.hiding,
      sneaking: p.sneaking,
      inShadowZone: p.inShadowZone,
      isAttackingLoudly: attackingLoudly,
    });

    // Foot skid dust when reversing sprint direction at high speed!
    if (p.grounded && Math.abs(p.vx) > 220 && this.input.moveX * p.vx < -40) {
      this.particles.spawn(
        p.x,
        p.y + p.h * 0.48,
        p.vx * 0.2,
        -40 - Math.random() * 40,
        2.5,
        0.25,
        '#94a3b8',
        120
      );
    }

    // Apply gravity & integrate
    const prevFootY = p.y + p.h * 0.5;
    const prevTopY = p.y - p.h * 0.5;
    const prevVy = p.vy;
    const wasGrounded = p.grounded;
    p.vy = Math.min(980, p.vy + GRAVITY * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    p.x = Math.max(24, Math.min(this.level.length - 24, p.x));

    // Resolve pushable IQ stone crate interactions (push horizontally OR jump on top!)
    for (const c of this.crates) {
      const overlapY =
        p.y + p.h * 0.46 > c.y - c.h * 0.5 + 8 && p.y - p.h * 0.46 < c.y + c.h * 0.5 - 4;
      const halfSum = p.w * 0.44 + c.w * 0.5;
      if (overlapY && Math.abs(p.x - c.x) < halfSum) {
        const pushDir = p.x < c.x ? 1 : -1;
        c.vx = pushDir * 155;
        p.x = c.x - pushDir * halfSum;
        if (Math.random() < 0.35) {
          this.particles.spawn(
            c.x - pushDir * c.w * 0.45,
            c.y + c.h * 0.46,
            -pushDir * 30,
            -25,
            2.2,
            0.28,
            '#94a3b8',
            180
          );
        }
      }
    }

    // Resolve solid normal wall & locked iron gate collisions (ZERO HP loss!) + Wall-Climb / Ledge-Hang!
    for (const plat of this.platforms) {
      if (plat.kind !== 'wall' && plat.kind !== 'gate') continue;
      const wallRes = resolveWallHorizontalCollision({
        x: p.x,
        y: p.y,
        w: p.w,
        h: p.h,
        vx: p.vx,
        wall: plat,
      });
      if (wallRes.collided) {
        p.x = wallRes.x;
        p.vx = wallRes.vx;

        // Grab climbable wall when airborne & pressing into it or pressing ClimbUp!
        if (
          plat.kind === 'wall' &&
          plat.climbable !== false &&
          !p.grounded &&
          p.ledgeGrabCooldown <= 0 &&
          p.dodgeTimer <= 0 &&
          !p.isDiveKicking &&
          (this.input.moveX * wallRes.side > 0.25 || this.input.climbY < -0.25)
        ) {
          // Near top edge -> Ledge-Hang! Otherwise -> Wall-Climb!
          if (Math.abs(p.y - p.h * 0.35 - plat.y) < 26 && p.vy >= -90) {
            p.moveMode = 'ledge_hang';
            p.ledgeGrabX = wallRes.side === 1 ? plat.x : plat.x + plat.w;
            p.ledgeGrabY = plat.y;
            p.facing = wallRes.side as 1 | -1;
            p.y = plat.y + p.h * 0.34;
            p.vx = 0;
            p.vy = 0;
            shadowAudio.playClimbGrip();
            return;
          } else if (plat.h >= 85) {
            p.moveMode = 'wall_climb';
            p.climbWallId = plat.id;
            p.climbWallSide = wallRes.side as -1 | 1;
            p.facing = wallRes.side as 1 | -1;
            p.vx = 0;
            p.vy = 0;
            shadowAudio.playClimbGrip();
            return;
          }
        }
      }
      // Block head bump against wall underside
      if (
        plat.kind === 'wall' &&
        p.vy < 0 &&
        p.x + p.w * 0.4 > plat.x &&
        p.x - p.w * 0.4 < plat.x + plat.w &&
        prevTopY >= plat.y + plat.h - 8 &&
        p.y - p.h * 0.5 < plat.y + plat.h
      ) {
        p.y = plat.y + plat.h + p.h * 0.5;
        p.vy = 0;
      }
    }

    // Grab Overhead Hang-Bars when jumping up or passing near bar!
    if (!p.grounded && p.ledgeGrabCooldown <= 0 && !p.isDiveKicking && !this.input.sneakHeld) {
      const headY = p.y - p.h * 0.5;
      for (const bar of this.hangBars) {
        if (p.x >= bar.x && p.x <= bar.x + bar.w && Math.abs(headY - bar.y) < 24 && p.vy > -420) {
          p.moveMode = 'bar_hang';
          p.hangBarId = bar.id;
          p.y = bar.y + p.standingH * 0.5 + 2;
          p.hangSwingVel = -p.vx * 0.004;
          p.vx = 0;
          p.vy = 0;
          p.isAirFlipping = false;
          p.airFlipAngle = 0;
          shadowAudio.playClimbGrip();
          this.particles.burst(p.x, bar.y, 6, 30, 80, '#cbd5e1', 100);
          return;
        }
      }
    }

    // Grab Swinging Pendulum Ropes mid-air!
    if (!p.grounded && p.ropeGrabCooldown <= 0 && !p.isDiveKicking && !this.input.sneakHeld) {
      for (const rope of this.ropes) {
        const endX = rope.pivotX + Math.sin(rope.angle) * (rope.length - 12);
        const endY = rope.pivotY + Math.cos(rope.angle) * (rope.length - 12);
        if (Math.hypot(p.x - endX, p.y - endY) < 46) {
          p.moveMode = 'rope_swing';
          p.ropeId = rope.id;
          // Transfer ninja's horizontal momentum into angular velocity of the rope!
          rope.angularVel += (p.vx / Math.max(90, rope.length)) * 0.62;
          p.vx = 0;
          p.vy = 0;
          p.isAirFlipping = false;
          p.airFlipAngle = 0;
          shadowAudio.playClimbGrip();
          this.particles.burst(endX, endY, 7, 30, 90, '#cbd5e1', 80);
          return;
        }
      }
    }

    // Resolve platform & crate landings (including top of walls and extended IQ bridges!)
    p.grounded = false;
    p.standingPlatformId = null;
    const newFootY = p.y + p.h * 0.5;
    for (const plat of this.platforms) {
      if (plat.collapseState === 'fallen') continue;
      if (plat.kind === 'gate' && plat.isOpen) continue;
      if (plat.kind === 'bridge_lift' && (plat.openOffset ?? 0) < 0.72) continue;
      if (p.x + p.w * 0.42 <= plat.x || p.x - p.w * 0.42 >= plat.x + plat.w) continue;

      if (p.vy >= 0 && prevFootY <= plat.y + 16 && newFootY >= plat.y) {
        p.y = plat.y - p.h * 0.5;
        p.vy = 0;
        p.grounded = true;
        p.standingPlatformId = plat.id;
        p.isAirFlipping = false;
        p.airFlipAngle = 0;

        if (!wasGrounded) {
          if (p.isDiveKicking) {
            p.isDiveKicking = false;
            p.scaleX = 1.38;
            p.scaleY = 0.68;
            this.trauma = Math.min(1, this.trauma + 0.36);
            shadowAudio.playHit(true, false);
            this.particles.burst(p.x, plat.y, 16, 80, 240, '#e5e7eb', 280);
            this.shockwaveRings.push({
              x: p.x,
              y: plat.y,
              radius: 14,
              maxRadius: 118,
              color: '#e5e7eb',
              life: 0.28,
              maxLife: 0.28,
              lineWidth: 3.5,
            });
            this.triggerLandKickShockwave(p.x, plat.y);
          } else if (prevVy > 650 && Math.abs(p.vx) > 90) {
            // Realistic shinobi high-fall tuck landing roll!
            p.moveMode = 'land_roll';
            p.rollTimer = 0.28;
            p.vx = p.facing * 355;
            p.landingCompression = 0.9;
            p.scaleX = 1.06;
            p.scaleY = 0.94;
            shadowAudio.playDodge();
            this.particles.burst(p.x, plat.y, 10, 40, 140, '#94a3b8', 180);
          } else {
            // Human knee-flex shock absorption instead of cartoonish rubber squash
            p.landingCompression = Math.min(1, Math.max(0.32, prevVy / 540));
            p.scaleX = 1.05;
            p.scaleY = 0.95;
            shadowAudio.playLand();
            this.particles.burst(p.x, plat.y, 6, 30, 100, '#64748b', 180);
          }
        }

        if (plat.kind === 'collapsing' && plat.collapseState === 'idle') {
          plat.collapseState = 'shaking';
          plat.collapseTimer = 0.6;
        }
        break;
      }
    }

    // Stand on top of pushable stone crates
    if (!p.grounded) {
      for (const c of this.crates) {
        const cTop = c.y - c.h * 0.5;
        if (p.x + p.w * 0.42 <= c.x - c.w * 0.5 || p.x - p.w * 0.42 >= c.x + c.w * 0.5) continue;
        if (p.vy >= 0 && prevFootY <= cTop + 14 && newFootY >= cTop) {
          p.y = cTop - p.h * 0.5;
          p.vy = 0;
          p.grounded = true;
          p.isAirFlipping = false;
          p.airFlipAngle = 0;
          break;
        }
      }
    }

    // Distance-synced footsteps
    if (p.grounded && Math.abs(p.vx) > 15 && !p.isSlideKicking && p.moveMode !== 'land_roll') {
      const dist = Math.abs(p.vx) * dt;
      p.walkDistance += dist;
      this.footstepAccum += dist;
      if (this.footstepAccum >= (p.sneaking ? 76 : 60)) {
        this.footstepAccum = 0;
        if (!p.hiding) shadowAudio.playFootstep(p.sneaking);
      }
    }

    // Abyss recovery (respawns cleanly at last lit Stone Shrine Checkpoint if available!)
    if (p.y > WORLD_HEIGHT + 95) {
      this.damagePlayer(34, 'Fell into the Shadow Abyss', -p.facing, true);
      if (p.hp > 0) {
        if (this.lastCheckpoint) {
          p.x = this.lastCheckpoint.x;
          p.y = this.lastCheckpoint.y;
          p.vx = 0;
          p.vy = 0;
        } else {
          const safe = this.platforms
            .filter((pl) => pl.kind === 'solid' && pl.x < p.x + 80)
            .sort((a, b) => b.x - a.x)[0];
          if (safe) {
            p.x = Math.max(safe.x + 40, Math.min(safe.x + safe.w - 40, p.x - 90));
            p.y = safe.y - p.h * 0.5 - 6;
            p.vx = 0;
            p.vy = 0;
          }
        }
      }
    }

    this.updateScarf(dt, 1);
  }

  /**
   * Blade Deflect: when dodging with any Knife or Katana, immediately reflects nearby enemy bolts
   * and counters close swinging enemies!
   */
  private checkActiveBladeDeflect(): void {
    const p = this.player;
    // Reflect incoming enemy projectiles!
    for (const pr of this.projectiles) {
      if (pr.fromPlayer) continue;
      if (Math.hypot(pr.x - p.x, pr.y - p.y) < 74) {
        pr.fromPlayer = true;
        pr.vx = -pr.vx * 1.35;
        pr.vy = -pr.vy * 0.5;
        pr.damage = Math.round(pr.damage * 2.2);
        pr.breaksShield = true;
        pr.life = 1.0;
        shadowAudio.playDeflect();
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
        this.trauma = Math.min(1, this.trauma + 0.25);
        this.particles.burst(pr.x, pr.y, 14, 90, 260, '#f8fafc', 140);
        this.spawnFloatingText(p.x, p.y - 48, 'DEFLECT!', '#f8fafc', 1.2);
      }
    }

    // Parry nearby enemy mid-attack or telegraph strike!
    for (const e of this.enemies) {
      if (e.state !== 'attack' && e.state !== 'telegraph') continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < 105) {
        e.state = 'stagger';
        e.stateTimer = 1.1;
        e.hasDealtDamage = true;
        e.vx = (e.x >= p.x ? 1 : -1) * 210;
        shadowAudio.playDeflect();
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
        this.trauma = Math.min(1, this.trauma + 0.3);
        this.particles.burst((e.x + p.x) * 0.5, p.y - 10, 18, 90, 290, '#fef08a', 200);
        this.spawnFloatingText(p.x, p.y - 52, 'PARRY!', '#fef08a', 1.25);
      }
    }
  }

  private checkKickHit(damage: number, reach: number, label: string): void {
    const p = this.player;
    for (const e of this.enemies) {
      if (e.state === 'ko' || p.attackHitIds.includes(e.id)) continue;
      if (Math.hypot(e.x - p.x, e.y - p.y) < reach) {
        p.attackHitIds.push(e.id);
        e.hp -= damage;
        e.hitFlash = 0.09;
        e.vx = p.facing * 310;
        e.vy = -210;
        shadowAudio.playHit(true, false);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.05);
        this.trauma = Math.min(1, this.trauma + 0.32);
        this.particles.burst(e.x, e.y, 14, 70, 230, '#ef4444', 320, p.facing * 90);
        this.spawnFloatingText(e.x, e.y - 46, `${label} ${damage}`, '#f8fafc', 1.1);
        if (e.hp <= 0) this.killEnemy(e, p.facing, false);
      }
    }
  }

  private triggerLandKickShockwave(x: number, groundY: number): void {
    const p = this.player;
    this.slashArcs.push({
      x,
      y: groundY - 12,
      facing: p.facing,
      weaponId: 'knuckles',
      comboStep: 2,
      timer: 0.22,
      duration: 0.22,
      range: 115,
      isStealthCrit: false,
      isKick: true,
    });
    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      const dist = Math.abs(e.x - x);
      if (dist < 120 && Math.abs(e.y - groundY) < 90) {
        const dir: 1 | -1 = e.x >= x ? 1 : -1;
        e.hp -= 32;
        e.hitFlash = 0.1;
        e.vx = dir * 280;
        e.vy = -230;
        e.state = 'stagger';
        e.stateTimer = 0.65;
        this.spawnFloatingText(e.x, e.y - 44, 'SLAM 32', '#f8fafc', 1.1);
        if (e.hp <= 0) this.killEnemy(e, dir, false);
      }
    }
  }

  private tryGrabNearbyPickup(): void {
    const p = this.player;
    const candidate = this.pickups.find(
      (pk) => !pk.collected && canGrabPickup(p.x, p.y, pk.x, pk.y, 96)
    );
    if (!candidate) return;

    candidate.collected = true;
    p.grabAnimTimer = 0.22;

    if (candidate.kind === 'med_scroll') {
      const heal = candidate.healAmount ?? 75;
      p.hp = Math.min(p.maxHp, p.hp + heal);
      shadowAudio.playPickup();
      this.particles.burst(candidate.x, candidate.y, 12, 40, 140, '#f87171', 60);
      this.spawnFloatingText(candidate.x, candidate.y - 26, `+${heal} HP`, '#fca5a5', 1.1);
      this.emitHUD(true);
      return;
    }

    if (candidate.kind === 'ammo_pack') {
      // Refill ALL unlocked ranged weapons (bullets, shells, shurikens, blast kunai)!
      let refilledAny = false;
      for (const id of p.unlockedWeapons) {
        const def = WEAPONS[id];
        if (def.isRanged && def.ammoPerPickup !== null && def.maxAmmo !== null) {
          const cur = p.ammo[id] ?? 0;
          p.ammo[id] = Math.min(def.maxAmmo, cur + def.ammoPerPickup);
          refilledAny = true;
        }
      }
      // If player hasn't grabbed a ranged weapon yet, grant Shuriken + ammo!
      if (!refilledAny) {
        if (!p.unlockedWeapons.includes('shuriken')) p.unlockedWeapons.push('shuriken');
        p.ammo.shuriken = Math.min(WEAPONS.shuriken.maxAmmo!, (p.ammo.shuriken ?? 0) + 16);
      }
      shadowAudio.playPickup();
      this.particles.burst(candidate.x, candidate.y, 12, 45, 160, '#fef08a', 80);
      this.spawnFloatingText(candidate.x, candidate.y - 26, '+ AMMO REFILL', '#fef08a', 1.1);
      this.emitHUD(true);
      return;
    }

    // Weapon pickup
    if (candidate.weaponId) {
      const wDef = WEAPONS[candidate.weaponId];
      if (!p.unlockedWeapons.includes(candidate.weaponId)) {
        p.unlockedWeapons.push(candidate.weaponId);
      }
      if (wDef.ammoPerPickup !== null && wDef.maxAmmo !== null) {
        const cur = p.ammo[candidate.weaponId] ?? 0;
        p.ammo[candidate.weaponId] = Math.min(
          wDef.maxAmmo,
          cur + (candidate.ammoAmount ?? wDef.ammoPerPickup)
        );
      }
      this.selectedCategoryVariant[wDef.category] = candidate.weaponId;
      p.equippedWeapon = candidate.weaponId;
      shadowAudio.playPickup();
      this.particles.burst(candidate.x, candidate.y, 14, 45, 170, '#f8fafc', 80);
      this.spawnFloatingText(
        candidate.x,
        candidate.y - 26,
        `+ ${wDef.shortName.toUpperCase()}`,
        '#f8fafc',
        1.1
      );
      this.emitHUD(true);
    }
  }

  private updatePlayerAttack(dt: number): void {
    const p = this.player;

    if (p.attackPhase === 'idle') {
      if (p.attackBufferTimer > 0) {
        // Slide Kick when pressing Attack while sneaking/crouching & moving!
        if (p.grounded && p.sneaking && Math.abs(p.vx) > 55 && !p.isSlideKicking) {
          p.attackBufferTimer = 0;
          p.isSlideKicking = true;
          p.slideKickTimer = 0.28;
          p.vx = p.facing * 430;
          p.attackHitIds = [];
          shadowAudio.playWeaponSwing('knuckles');
          this.particles.burst(p.x, p.y + p.h * 0.45, 8, 50, 140, '#94a3b8', 160, -p.facing * 70);
          return;
        }

        const wDef = WEAPONS[p.equippedWeapon];
        if (wDef.isRanged && wDef.ammoPerPickup !== null) {
          const curAmmo = p.ammo[p.equippedWeapon] ?? 0;
          if (curAmmo <= 0) {
            this.spawnFloatingText(p.x, p.y - 44, 'EMPTY — GRAB AMMO!', '#fef08a', 1.0);
            // Spawn a tactical ammo drop nearby if none exists in range so player is never stranded
            const hasNearbyAmmo = this.pickups.some(
              (pk) => !pk.collected && pk.kind === 'ammo_pack' && Math.abs(pk.x - p.x) < 420
            );
            if (!hasNearbyAmmo) {
              this.pickups.push({
                id: `drop_empty_${this.time}`,
                kind: 'ammo_pack',
                x: Math.min(this.level.length - 80, p.x + p.facing * 110),
                y: p.y - 60,
                vx: p.facing * 40,
                vy: -140,
                grounded: false,
                ammoAmount: 14,
                collected: false,
                bobPhase: this.time,
              });
            }
            p.attackBufferTimer = 0;
            this.emitHUD(true);
            return;
          }
        }

        p.attackBufferTimer = 0;
        p.attackWeapon = p.equippedWeapon;
        p.attackPhase = 'windup';
        p.attackTimer = wDef.windup;
        p.attackHitIds = [];
        p.hiding = false;
        p.comboResetTimer = 0.78;
      }
      return;
    }

    p.attackTimer -= dt;
    const wDef = WEAPONS[p.attackWeapon];

    if (p.attackPhase === 'windup' && p.attackTimer <= 0) {
      p.attackPhase = 'active';
      p.attackTimer = wDef.active;
      shadowAudio.playWeaponSwing(p.attackWeapon);

      if (wDef.isRanged) {
        this.firePlayerProjectile(wDef.id);
      } else {
        const lunge =
          wDef.id === 'kunai_blade'
            ? 210
            : wDef.id === 'knives'
            ? 145
            : wDef.id === 'odachi'
            ? 135
            : 100;
        p.vx += p.facing * lunge;
        this.slashArcs.push({
          x: p.x + p.facing * 12,
          y: p.y - 4,
          facing: p.facing,
          weaponId: wDef.id,
          comboStep: p.comboStep,
          timer: wDef.active + 0.1,
          duration: wDef.active + 0.1,
          range: wDef.range,
          isStealthCrit: p.visibility <= 0.5,
        });
      }
    } else if (p.attackPhase === 'active') {
      if (!wDef.isRanged) {
        this.checkPlayerMeleeHits(wDef.id);
      }
      if (p.attackTimer <= 0) {
        p.attackPhase = 'recovery';
        p.attackTimer = wDef.recovery;
        p.comboStep = (p.comboStep + 1) % 3;
      }
    } else if (p.attackPhase === 'recovery' && p.attackTimer <= 0) {
      p.attackPhase = 'idle';
    }
  }

  private firePlayerProjectile(weaponId: WeaponId): void {
    const p = this.player;
    const wDef = WEAPONS[weaponId];
    if (wDef.ammoPerPickup !== null) {
      const cur = p.ammo[weaponId] ?? 0;
      p.ammo[weaponId] = Math.max(0, cur - 1);
    }

    const originX = p.x + p.facing * 26;
    const originY = p.y - 8;

    if (weaponId === 'gun') {
      this.trauma = Math.min(1, this.trauma + 0.28);
      p.vx -= p.facing * 85;
      // Realistic directional muzzle flash + gunsmoke plume + bouncing brass shell casing!
      this.muzzleFlashes.push({
        x: originX,
        y: originY,
        facing: p.facing,
        weaponId: 'gun',
        life: 0.085,
        maxLife: 0.085,
        scale: 1.0,
      });
      this.shellCasings.push({
        x: p.x + p.facing * 6,
        y: p.y - 12,
        vx: -p.facing * (70 + Math.random() * 55),
        vy: -175 - Math.random() * 50,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() > 0.5 ? 1 : -1) * 18,
        color: '#facc15',
        life: 1.4,
        maxLife: 1.4,
      });
      this.particles.burst(originX, originY, 10, 90, 260, '#fef08a', 40, p.facing * 120);
      this.particles.burst(originX, originY, 6, 25, 70, '#94a3b8', -45, p.facing * 40);
      this.projectiles.push({
        id: `pr_${this.time}_${Math.random()}`,
        fromPlayer: true,
        weaponId: 'gun',
        x: originX,
        y: originY,
        prevX: originX - p.facing * 18,
        prevY: originY,
        vx: p.facing * wDef.projectileSpeed,
        vy: 0,
        gravity: 0,
        damage: wDef.damage,
        life: 0.7,
        maxLife: 0.7,
        breaksShield: true,
        rotation: 0,
      });
    } else if (weaponId === 'shotgun') {
      // Heavy 4-pellet scattergun blast: blinding cone flash, billowing smoke, crimson shell hull & recoil!
      this.trauma = Math.min(1, this.trauma + 0.48);
      p.vx -= p.facing * 185;
      this.muzzleFlashes.push({
        x: originX + p.facing * 6,
        y: originY,
        facing: p.facing,
        weaponId: 'shotgun',
        life: 0.11,
        maxLife: 0.11,
        scale: 1.65,
      });
      this.shellCasings.push({
        x: p.x + p.facing * 4,
        y: p.y - 10,
        vx: -p.facing * (95 + Math.random() * 55),
        vy: -195 - Math.random() * 60,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() > 0.5 ? 1 : -1) * 20,
        color: '#dc2626',
        life: 1.6,
        maxLife: 1.6,
      });
      this.shockwaveRings.push({
        x: originX + p.facing * 8,
        y: originY,
        radius: 6,
        maxRadius: 42,
        color: '#fef08a',
        life: 0.16,
        maxLife: 0.16,
        lineWidth: 2.5,
      });
      this.particles.burst(originX, originY, 18, 120, 340, '#fef08a', 60, p.facing * 150);
      this.particles.burst(originX + p.facing * 12, originY, 12, 30, 100, '#64748b', -40, p.facing * 70);
      const spreads = [-0.14, -0.05, 0.05, 0.14];
      for (const ang of spreads) {
        this.projectiles.push({
          id: `pr_${this.time}_${ang}_${Math.random()}`,
          fromPlayer: true,
          weaponId: 'shotgun',
          x: originX,
          y: originY,
          prevX: originX - p.facing * 14,
          prevY: originY,
          vx: Math.cos(ang) * p.facing * wDef.projectileSpeed,
          vy: Math.sin(ang) * wDef.projectileSpeed,
          gravity: 0,
          damage: wDef.damage,
          life: 0.45,
          maxLife: 0.45,
          breaksShield: true,
          rotation: ang,
        });
      }
    } else if (weaponId === 'kunai_bomb') {
      this.particles.burst(originX, originY, 6, 30, 90, '#f97316', -30, p.facing * 40);
      this.projectiles.push({
        id: `pr_${this.time}_${Math.random()}`,
        fromPlayer: true,
        weaponId: 'kunai_bomb',
        x: originX,
        y: originY,
        prevX: originX,
        prevY: originY,
        vx: p.facing * wDef.projectileSpeed,
        vy: -220,
        gravity: wDef.projectileGravity,
        damage: wDef.damage,
        life: 1.35,
        maxLife: 1.35,
        breaksShield: true,
        explosiveRadius: wDef.explosiveRadius,
        rotation: 0,
      });
    } else {
      const angles = [-0.05, 0.04];
      for (const a of angles) {
        this.projectiles.push({
          id: `pr_${this.time}_${a}_${Math.random()}`,
          fromPlayer: true,
          weaponId: 'shuriken',
          x: originX,
          y: originY,
          prevX: originX,
          prevY: originY,
          vx: Math.cos(a) * p.facing * wDef.projectileSpeed,
          vy: Math.sin(a) * wDef.projectileSpeed - 35,
          gravity: wDef.projectileGravity,
          damage: wDef.damage,
          life: 0.85,
          maxLife: 0.85,
          breaksShield: false,
          rotation: 0,
        });
      }
    }
    this.emitHUD(true);
  }

  private checkPlayerMeleeHits(weaponId: WeaponId): void {
    const p = this.player;
    const wDef = WEAPONS[weaponId];
    const is360 = wDef.style === 'whirl_flurry';
    const hitMinX = is360 ? p.x - wDef.range : p.facing === 1 ? p.x - 10 : p.x - wDef.range;
    const hitMaxX = is360 ? p.x + wDef.range : p.facing === 1 ? p.x + wDef.range : p.x + 10;

    // Melee strikes can also ring IQ Bell Targets & flip Wall Levers!
    for (const sw of this.switches) {
      if (sw.activated || sw.kind === 'pressure_plate') continue;
      const sx = sw.x + sw.w * 0.5;
      const sy = sw.y + sw.h * 0.5;
      if (sx >= hitMinX - 14 && sx <= hitMaxX + 14 && Math.abs(sy - p.y) < 76) {
        this.activateSwitch(sw);
      }
    }

    for (const e of this.enemies) {
      if (e.state === 'ko' || p.attackHitIds.includes(e.id)) continue;
      if (e.x + e.w * 0.5 < hitMinX || e.x - e.w * 0.5 > hitMaxX) continue;
      if (Math.abs(e.y - p.y) > 64) continue;

      p.attackHitIds.push(e.id);
      const knockDir: 1 | -1 = e.x >= p.x ? 1 : -1;
      this.applyHitToEnemy(e, weaponId, p.comboStep, p.x, knockDir);
    }
  }

  private applyHitToEnemy(
    e: EnemyEntity,
    weaponId: WeaponId,
    comboStep: number,
    attackerX: number,
    knockDir: 1 | -1
  ): void {
    const wDef = WEAPONS[weaponId];
    const result = resolveAttackDamage({
      weaponId,
      comboStep,
      attackerX,
      playerVisibility: this.player.visibility,
      enemy: e,
    });

    e.hp -= result.damage;
    e.hitFlash = 0.085;

    if (result.blocked) {
      shadowAudio.playHit(false, true);
      e.vx = knockDir * 65;
      this.particles.burst(e.x - knockDir * 14, e.y - 6, 8, 70, 190, '#cbd5e1', 220);
      this.spawnFloatingText(e.x, e.y - 46, 'BLOCKED', '#94a3b8', 0.9);
      return;
    }

    const heavy =
      result.isStealthCrit ||
      result.guardBroken ||
      weaponId === 'katana' ||
      weaponId === 'odachi' ||
      weaponId === 'gun' ||
      weaponId === 'shotgun' ||
      weaponId === 'kunai_bomb';

    shadowAudio.playHit(heavy, false);
    this.hitstopTimer = Math.max(this.hitstopTimer, heavy ? wDef.hitstop : 0.025);
    this.trauma = Math.min(1, this.trauma + (heavy ? 0.34 : 0.16));
    e.vx = knockDir * wDef.knockback;
    e.vy = -125;

    if (e.state === 'patrol') {
      e.state = 'chase';
      e.facing = attackerX < e.x ? -1 : 1;
    }

    this.particles.burst(
      e.x,
      e.y - 6,
      heavy ? 18 : 10,
      70,
      250,
      result.isStealthCrit ? '#ef4444' : '#dc2626',
      380,
      knockDir * 95
    );

    const label = result.isStealthCrit
      ? `SHADOW ${result.damage}!`
      : result.guardBroken
      ? `BREAK ${result.damage}`
      : `${result.damage}`;
    this.spawnFloatingText(
      e.x,
      e.y - 44,
      label,
      result.isStealthCrit ? '#f87171' : '#f8fafc',
      heavy ? 1.15 : 0.95
    );

    if (e.hp <= 0) {
      this.killEnemy(e, knockDir, result.isStealthCrit);
    }
  }

  private killEnemy(e: EnemyEntity, knockDir: 1 | -1, isStealthKill: boolean): void {
    e.hp = 0;
    e.state = 'ko';
    e.koTimer = 0.55;
    e.vx = knockDir * 240;
    e.vy = -210;
    this.kills += 1;
    this.combo += 1;
    this.comboDecayTimer = 4.0;

    const gained = calculateKillScore({
      kind: e.kind,
      combo: this.combo,
      isStealthKill,
      stageNumber: this.level.stageNumber,
    });
    this.score += gained;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.savePersistence();
    }
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
    this.trauma = Math.min(1, this.trauma + 0.42);
    this.particles.burst(e.x, e.y, 24, 60, 260, '#111827', 260, knockDir * 60);

    // Dynamic physics-dropped Ammo or Health Scroll when player needs supplies!
    const dropKind = shouldDropResupply({
      unlockedWeapons: this.player.unlockedWeapons,
      ammo: this.player.ammo,
      playerHp: this.player.hp,
      playerMaxHp: this.player.maxHp,
    });
    if (dropKind && (e.isBoss || this.kills % 2 === 1 || dropKind === 'ammo_pack')) {
      this.pickups.push({
        id: `drop_${e.id}_${this.time}`,
        kind: dropKind,
        x: e.x,
        y: e.y - 14,
        vx: knockDir * 70,
        vy: -240,
        grounded: false,
        ammoAmount: dropKind === 'ammo_pack' ? 14 : null,
        healAmount: dropKind === 'med_scroll' ? 60 : undefined,
        collected: false,
        bobPhase: this.time,
      });
    }
    this.emitHUD(true);
  }

  private triggerExplosion(x: number, y: number, radius: number, damage: number): void {
    shadowAudio.playExplosion();
    this.trauma = Math.min(1, this.trauma + 0.48);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    this.particles.burst(x, y, 28, 90, 320, '#f97316', 240);
    this.particles.burst(x, y, 16, 40, 180, '#1f2937', -40);

    for (const e of this.enemies) {
      if (e.state === 'ko') continue;
      if (Math.hypot(e.x - x, e.y - y) <= radius) {
        const dir: 1 | -1 = e.x >= x ? 1 : -1;
        e.hp -= damage;
        e.hitFlash = 0.1;
        e.vx = dir * 320;
        e.vy = -210;
        this.spawnFloatingText(e.x, e.y - 46, `BLAST ${damage}`, '#fb923c', 1.15);
        if (e.hp <= 0) this.killEnemy(e, dir, false);
      }
    }
  }

  /**
   * Enemies now run full gravity, platform ground-snapping, friction, and wall physics
   * so their legs always walk solidly on the ground!
   */
  private updateEnemies(dt: number): void {
    const diff = getStageDifficulty(this.stageIndex);
    let activeAttackers = 0;
    for (const e of this.enemies) {
      if (e.state === 'telegraph' || e.state === 'attack') activeAttackers++;
    }

    const p = this.player;

    for (const e of this.enemies) {
      const prevFootY = e.y + e.h * 0.5;
      e.vy = Math.min(920, e.vy + GRAVITY * dt);

      if (e.state === 'ko') {
        e.koTimer -= dt;
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        e.koRotation += (e.vx >= 0 ? 1 : -1) * dt * 4.5;
        // Ragdoll bounce on solid ground
        const newFootY = e.y + e.h * 0.5;
        for (const plat of this.platforms) {
          if (plat.collapseState === 'fallen') continue;
          if (e.x < plat.x || e.x > plat.x + plat.w) continue;
          if (e.vy >= 0 && prevFootY <= plat.y + 18 && newFootY >= plat.y) {
            e.y = plat.y - e.h * 0.5;
            e.vy = -e.vy * 0.25;
            e.vx *= 0.65;
            break;
          }
        }
        continue;
      }

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      e.jumpCooldown = Math.max(0, e.jumpCooldown - dt);
      if (e.landingCompression > 0) {
        e.landingCompression = Math.max(0, e.landingCompression - dt * 5.0);
      }

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const dist = Math.hypot(dx, dy);
      const detectRange = computeDetectionRange(e.kind, p.visibility);
      const canSeePlayer =
        detectRange > 0 && dist <= detectRange && Math.abs(dy) < (e.kind === 'marksman' ? 240 : 155);

      const baseSpeed: Record<EnemyEntity['kind'], number> = {
        ronin: 136,
        shield: 92,
        marksman: 112,
        assassin: 204,
        boss: 172,
      };
      const moveSpeed = baseSpeed[e.kind] * diff.enemySpeedScale;

      if (e.state === 'stagger') {
        e.vx *= 0.88;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      } else if (e.state === 'patrol') {
        e.vx = e.facing * (moveSpeed * 0.52);
        if (e.x <= e.patrolMinX) {
          e.x = e.patrolMinX;
          e.facing = 1;
        } else if (e.x >= e.patrolMaxX) {
          e.x = e.patrolMaxX;
          e.facing = -1;
        }
        if (canSeePlayer) {
          e.state = 'chase';
          e.facing = dx >= 0 ? 1 : -1;
        }
      } else if (e.state === 'chase') {
        if (p.visibility <= 0.05 && dist > 60) {
          e.state = 'patrol';
        } else {
          e.facing = dx >= 0 ? 1 : -1;
          const desiredRange =
            e.kind === 'marksman' ? 320 : e.kind === 'boss' ? 88 : e.kind === 'assassin' ? 94 : 66;

          // Human shinobi tactical leap: agile ninjas leap cleanly when player is elevated or mid-range!
          if (
            e.grounded &&
            e.jumpCooldown <= 0 &&
            (e.kind === 'assassin' || e.kind === 'boss' || e.kind === 'ronin') &&
            ((dy < -42 && Math.abs(dx) < 230) ||
              (e.kind === 'assassin' && Math.abs(dx) > 130 && Math.abs(dx) < 250))
          ) {
            e.vy = e.kind === 'assassin' ? -565 : -510;
            e.vx = e.facing * Math.max(moveSpeed * 1.25, 225);
            e.grounded = false;
            e.jumpCooldown = e.kind === 'assassin' ? 1.85 : 2.6;
            this.particles.burst(e.x, e.y + e.h * 0.5, 5, 30, 95, '#64748b', 140);
          }

          if (e.kind === 'marksman') {
            if (dist < 140) {
              e.vx = -e.facing * moveSpeed * 0.85;
            } else {
              e.vx *= 0.8;
            }
            if (dist <= 450 && e.attackCooldown <= 0 && activeAttackers < diff.attackTokenLimit) {
              e.state = 'telegraph';
              e.stateTimer = 0.62 * diff.telegraphScale;
              e.sightTargetX = p.x;
              e.sightTargetY = p.y - 6;
              e.hasDealtDamage = false;
              activeAttackers++;
              shadowAudio.playTelegraph();
            }
          } else {
            if (Math.abs(dx) > desiredRange) {
              if (e.grounded) {
                e.vx = e.facing * moveSpeed;
              }
            } else {
              e.vx *= 0.8;
              if (e.attackCooldown <= 0 && activeAttackers < diff.attackTokenLimit) {
                e.state = 'telegraph';
                e.stateTimer =
                  (e.kind === 'assassin' ? 0.44 : e.isBoss ? 0.52 : 0.48) * diff.telegraphScale;
                e.hasDealtDamage = false;
                activeAttackers++;
                shadowAudio.playTelegraph();
              }
            }
          }
        }
      } else if (e.state === 'telegraph') {
        e.vx *= 0.82;
        if (e.kind === 'marksman' && e.stateTimer > 0.16) {
          e.sightTargetX += (p.x - e.sightTargetX) * Math.min(1, dt * 8);
          e.sightTargetY += (p.y - 6 - e.sightTargetY) * Math.min(1, dt * 8);
        }
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = e.kind === 'marksman' ? 0.14 : 0.22;
          if (e.kind === 'assassin' || e.kind === 'boss') {
            e.vx = e.facing * 365;
            if (e.kind === 'assassin' && e.grounded) {
              e.vy = -210; // low athletic ninja lunge hop!
              e.grounded = false;
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        if (e.kind === 'marksman') {
          if (!e.hasDealtDamage) {
            e.hasDealtDamage = true;
            const ang = Math.atan2(e.sightTargetY - (e.y - 8), e.sightTargetX - e.x);
            this.projectiles.push({
              id: `epr_${this.time}_${e.id}`,
              fromPlayer: false,
              weaponId: 'enemy_bolt',
              x: e.x + e.facing * 20,
              y: e.y - 8,
              prevX: e.x + e.facing * 12,
              prevY: e.y - 8,
              vx: Math.cos(ang) * 580,
              vy: Math.sin(ang) * 580,
              gravity: 0,
              damage: Math.round(20 * diff.enemyDamageScale),
              life: 1.35,
              maxLife: 1.35,
              breaksShield: false,
              rotation: ang,
            });
            shadowAudio.playWeaponSwing('shuriken');
          }
        } else {
          e.vx *= 0.88;
          const strikeReach = e.isBoss ? 94 : 68;
          if (
            !e.hasDealtDamage &&
            Math.abs(p.x - (e.x + e.facing * (strikeReach * 0.45))) < strikeReach * 0.62 &&
            Math.abs(p.y - e.y) < 54
          ) {
            e.hasDealtDamage = true;
            const defense = resolveDodgeDefense({
              dodgeTimer: p.dodgeTimer,
              equippedWeapon: p.equippedWeapon,
            });
            if (defense === 'deflect') {
              // Steel blade parry!
              e.state = 'stagger';
              e.stateTimer = 1.1;
              e.vx = -e.facing * 210;
              shadowAudio.playDeflect();
              this.hitstopTimer = 0.065;
              this.trauma = Math.min(1, this.trauma + 0.3);
              this.particles.burst(p.x, p.y - 10, 18, 90, 280, '#fef08a', 200);
              this.spawnFloatingText(p.x, p.y - 52, 'DEFLECT!', '#fef08a', 1.25);
            } else if (defense === 'evade') {
              this.spawnFloatingText(p.x, p.y - 48, 'DODGE!', '#cbd5e1', 1.1);
            } else {
              const baseDmg = e.isBoss ? 28 : e.kind === 'assassin' ? 24 : 18;
              this.damagePlayer(
                Math.round(baseDmg * diff.enemyDamageScale),
                `Struck down by ${e.name}`,
                e.facing
              );
            }
          }
        }

        if (e.stateTimer <= 0 && e.state === 'attack') {
          e.state = 'recover';
          e.stateTimer = e.isBoss ? 0.42 : 0.52;
          e.attackCooldown =
            (e.kind === 'marksman' ? 1.5 : e.isBoss ? 0.95 : 1.15) * diff.telegraphScale;
        }
      } else if (e.state === 'recover') {
        e.vx *= 0.84;
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) e.state = 'chase';
      }

      // Integrate enemy physics + clamp to patrol floor + solid walls + ground landing!
      const wasEnemyGrounded = e.grounded;
      const prevEnemyVy = e.vy;
      e.x += e.vx * dt;
      e.y += e.vy * dt;

      // Keep enemy inside patrol arena horizontally
      e.x = Math.max(e.patrolMinX - 85, Math.min(e.patrolMaxX + 85, e.x));

      // Solid wall collision for enemies
      for (const plat of this.platforms) {
        if (plat.kind !== 'wall' && plat.kind !== 'gate') continue;
        if (plat.kind === 'gate' && plat.isOpen) continue;
        const wres = resolveWallHorizontalCollision({
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          vx: e.vx,
          wall: plat,
        });
        if (wres.collided) {
          e.x = wres.x;
          e.vx = 0;
          if (e.state === 'patrol') e.facing = e.facing === 1 ? -1 : 1;
        }
      }

      // Ground landing so enemy feet always walk solidly on terrain with human knee absorption!
      e.grounded = false;
      const newFootY = e.y + e.h * 0.5;
      for (const plat of this.platforms) {
        if (plat.collapseState === 'fallen') continue;
        if (plat.kind === 'gate' && plat.isOpen) continue;
        if (e.x + e.w * 0.35 <= plat.x || e.x - e.w * 0.35 >= plat.x + plat.w) continue;
        if (e.vy >= 0 && prevFootY <= plat.y + 18 && newFootY >= plat.y) {
          e.y = plat.y - e.h * 0.5;
          e.vy = 0;
          e.grounded = true;
          if (!wasEnemyGrounded && prevEnemyVy > 140) {
            e.landingCompression = Math.min(1, prevEnemyVy / 480);
            this.particles.burst(e.x, plat.y, 4, 24, 75, '#64748b', 160);
          }
          break;
        }
      }

      if (e.grounded && Math.abs(e.vx) > 8) {
        e.walkCycle += Math.abs(e.vx) * dt * 0.068;
      }

      // Step exact Verlet cloth physics for nearby enemy ninjas (scarf & flowing shinobi cloak/sash)
      if (Math.abs(e.x - this.player.x) < 1200) {
        const sc = e.isBoss ? 1.24 : 1.0;
        const eWindX = -e.facing * 200 - e.vx * 1.45 + Math.sin(this.time * 2.1 + e.x * 0.01) * 42;
        const eWindY = Math.max(-340, Math.min(340, -e.vy * 0.45));
        const crouchDrop = e.landingCompression * 9;
        const eTrailDir = -e.facing;
        stepVerletCloth({
          nodes: e.scarfNodes,
          anchorX: e.x - e.facing * 5 * sc,
          anchorY: e.y - 21 * sc + crouchDrop,
          segLen: e.isBoss ? 6.2 : 5.2,
          dt,
          time: this.time,
          windX: eWindX,
          windY: eWindY,
          gravity: 340,
          damping: 0.87,
          flutterAmp: 195,
          flutterFreq: 8.8,
          phaseOffset: e.x * 0.03,
          iterations: 4,
          trailDirX: eTrailDir,
        });
        stepVerletCloth({
          nodes: e.cloakNodes,
          anchorX: e.x - e.facing * 7 * sc,
          anchorY: e.y - 16 * sc + crouchDrop,
          segLen: e.isBoss ? 7.4 : 5.6,
          dt,
          time: this.time,
          windX: eWindX * 0.82,
          windY: eWindY * 0.72,
          gravity: 450,
          damping: 0.86,
          flutterAmp: 145,
          flutterFreq: 7.2,
          phaseOffset: e.x * 0.03 + 1.8,
          iterations: 4,
          trailDirX: eTrailDir,
        });
      }
    }

    this.enemies = this.enemies.filter((e) => !(e.state === 'ko' && e.koTimer <= 0));
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    for (const pr of this.projectiles) {
      pr.life -= dt;
      pr.prevX = pr.x;
      pr.prevY = pr.y;
      pr.vy += pr.gravity * dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.weaponId === 'shuriken') pr.rotation += dt * 26;
      else if (pr.weaponId === 'kunai_bomb') {
        pr.rotation = Math.atan2(pr.vy, pr.vx);
        // Burning fuse spark trail on arcing Blast Kunai!
        if (Math.random() < 0.65) {
          this.particles.spawn(pr.x, pr.y, -pr.vx * 0.08, -35, 2.2, 0.22, '#fb923c', 120);
        }
      }

      // Solid wall, closed gate, crate & ground impact for projectiles
      let hitSurface = false;
      for (const plat of this.platforms) {
        if (plat.collapseState === 'fallen') continue;
        if (plat.kind === 'gate' && plat.isOpen) continue;
        if (plat.kind === 'bridge_lift' && (plat.openOffset ?? 0) < 0.72) continue;
        if (plat.kind === 'oneway' && pr.vy < 0) continue;
        if (pr.x >= plat.x && pr.x <= plat.x + plat.w && pr.y >= plat.y && pr.y <= plat.y + plat.h) {
          hitSurface = true;
          break;
        }
      }
      // Crates act as real mobile cover against enemy sniper bolts!
      if (!hitSurface) {
        for (const c of this.crates) {
          if (Math.abs(pr.x - c.x) < c.w * 0.5 && Math.abs(pr.y - c.y) < c.h * 0.5) {
            hitSurface = true;
            break;
          }
        }
      }
      if (hitSurface) {
        if (pr.explosiveRadius) {
          this.triggerExplosion(pr.x, pr.y, pr.explosiveRadius, pr.damage);
        } else {
          this.particles.burst(pr.x, pr.y, 9, 60, 210, '#fef08a', 260);
        }
        pr.life = 0;
        continue;
      }

      // Player projectiles can ring distant IQ Bell Targets!
      if (pr.fromPlayer) {
        let hitBell = false;
        for (const sw of this.switches) {
          if (sw.kind !== 'bell_target' || sw.activated) continue;
          if (
            pr.x >= sw.x - 14 &&
            pr.x <= sw.x + sw.w + 14 &&
            pr.y >= sw.y - 14 &&
            pr.y <= sw.y + sw.h + 14
          ) {
            this.activateSwitch(sw);
            pr.life = 0;
            hitBell = true;
            break;
          }
        }
        if (hitBell) continue;

        for (const e of this.enemies) {
          if (e.state === 'ko') continue;
          if (Math.abs(pr.x - e.x) < e.w * 0.65 && Math.abs(pr.y - e.y) < e.h * 0.55) {
            if (pr.explosiveRadius) {
              this.triggerExplosion(pr.x, pr.y, pr.explosiveRadius, pr.damage);
            } else {
              this.applyHitToEnemy(
                e,
                pr.weaponId === 'enemy_bolt' ? 'shuriken' : pr.weaponId,
                0,
                pr.x - Math.sign(pr.vx) * 40,
                pr.vx >= 0 ? 1 : -1
              );
            }
            pr.life = 0;
            break;
          }
        }
      } else {
        if (Math.abs(pr.x - p.x) < p.w * 0.6 && Math.abs(pr.y - p.y) < p.h * 0.55) {
          const defense = resolveDodgeDefense({
            dodgeTimer: p.dodgeTimer,
            equippedWeapon: p.equippedWeapon,
          });
          if (defense === 'deflect') {
            pr.fromPlayer = true;
            pr.vx = -pr.vx * 1.35;
            pr.vy = -pr.vy * 0.4;
            pr.damage = Math.round(pr.damage * 2.2);
            pr.breaksShield = true;
            pr.life = 1.0;
            shadowAudio.playDeflect();
            this.hitstopTimer = 0.055;
            this.particles.burst(pr.x, pr.y, 14, 90, 260, '#fef08a', 140);
            this.spawnFloatingText(p.x, p.y - 48, 'DEFLECT!', '#fef08a', 1.2);
          } else if (defense === 'evade') {
            this.spawnFloatingText(p.x, p.y - 46, 'DODGE!', '#cbd5e1', 1.05);
          } else {
            this.damagePlayer(pr.damage, 'Eliminated by Marksman Bolt', pr.vx >= 0 ? 1 : -1);
            pr.life = 0;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((pr) => pr.life > 0);
  }

  private updateHazards(dt: number): void {
    const p = this.player;
    const pLeft = p.x - p.w * 0.42;
    const pRight = p.x + p.w * 0.42;
    const pTop = p.y - p.h * 0.46;
    const pBottom = p.y + p.h * 0.48;

    for (const h of this.hazards) {
      if (h.kind === 'spikes') {
        if (pRight > h.x + 4 && pLeft < h.x + h.w - 4 && pBottom > h.y + 4 && pTop < h.y + h.h) {
          this.damagePlayer(h.damage, 'Impaled on Forged Spikes', -p.facing);
          p.vy = -380;
        }
      } else if (h.kind === 'low_beam') {
        if (pRight > h.x + 4 && pLeft < h.x + h.w - 4 && pTop < h.y + h.h + 4 && pBottom > h.y) {
          // Only lethal on serrated bottom blades if not dodging/sneaking
          if (p.dodgeTimer <= 0) {
            this.damagePlayer(h.damage, 'Sliced by Low Saw Beam (Use Sneak!)', -p.facing);
            p.vx = -p.facing * 180;
          }
        }
      } else if (h.kind === 'pendulum' && h.pivotX !== undefined && h.pivotY !== undefined) {
        const blade = getPendulumBladeCenter({
          pivotX: h.pivotX,
          pivotY: h.pivotY,
          length: h.length ?? 220,
          maxAngle: h.maxAngle ?? 0.8,
          speed: h.speed ?? 2.2,
          phase: h.phase ?? 0,
          time: this.time,
        });
        const r = (h.bladeRadius ?? 24) + 12;
        if (Math.hypot(p.x - blade.x, p.y - blade.y) < r && p.dodgeTimer <= 0) {
          this.damagePlayer(h.damage, 'Cut down by Pendulum Axe', p.x < blade.x ? -1 : 1);
        }
      } else if (h.kind === 'flame_jet') {
        const active = isFlameJetActive({
          time: this.time,
          phase: h.phase ?? 0,
          cyclePeriod: h.cyclePeriod ?? 2.8,
          activeRatio: h.activeRatio ?? 0.44,
        });
        if (
          active &&
          pRight > h.x + 4 &&
          pLeft < h.x + h.w - 4 &&
          pBottom > h.y + 8 &&
          pTop < h.y + h.h &&
          p.dodgeTimer <= 0
        ) {
          this.damagePlayer(h.damage, 'Scorched by Spirit-Flame Jet (Hang or Time Dash!)', -p.facing);
        }
      }
    }
    void dt;
  }

  private damagePlayer(amount: number, reason: string, knockDir: number, ignoreDodge = false): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.defeatPending) return;
    if (!ignoreDodge && p.dodgeTimer > 0) return;

    p.hp = Math.max(0, p.hp - amount);
    this.damageTaken += amount;
    p.invulnTimer = 0.72;
    p.hitFlash = 0.14;
    p.vx = knockDir * 210;
    p.vy = -210;
    this.combo = 0;
    this.trauma = Math.min(1, this.trauma + 0.45);
    this.hitstopTimer = 0.05;
    shadowAudio.playPlayerHurt();
    this.particles.burst(p.x, p.y, 14, 70, 220, '#ef4444', 360, knockDir * 70);
    this.spawnFloatingText(p.x, p.y - 44, `-${amount}`, '#ef4444', 1.1);

    if (p.hp <= 0) {
      this.defeatPending = true;
      this.defeatDelayTimer = 0.55;
      this.defeatReason = reason;
      shadowAudio.playDefeat();
    }
    this.emitHUD(true);
  }

  private checkExitGate(): void {
    const p = this.player;
    const bossAlive = this.enemies.some((e) => e.isBoss && e.state !== 'ko');
    if (bossAlive) return;

    if (Math.abs(p.x - this.level.exitX) < 58 && Math.abs(p.y - (this.level.exitY - 40)) < 96) {
      this.score += 350 + this.level.stageNumber * 140;
      if (this.score > this.bestScore) this.bestScore = this.score;
      this.highestUnlockedStage = advanceStageUnlock(
        this.highestUnlockedStage,
        this.stageIndex,
        LEVELS.length
      );
      this.savePersistence();
      shadowAudio.playStageClear();
      this.phase = 'stage_clear';
      this.clearAllInputs();
      this.syncBodyState();
      this.emitHUD(true);
    }
  }

  private updateEffects(dt: number): void {
    for (const a of this.slashArcs) a.timer -= dt;
    this.slashArcs = this.slashArcs.filter((a) => a.timer > 0);

    for (const mf of this.muzzleFlashes) mf.life -= dt;
    this.muzzleFlashes = this.muzzleFlashes.filter((mf) => mf.life > 0);

    for (const ring of this.shockwaveRings) {
      ring.life -= dt;
      const t = 1 - Math.max(0, ring.life / ring.maxLife);
      ring.radius = ring.maxRadius * (0.18 + t * 0.82);
    }
    this.shockwaveRings = this.shockwaveRings.filter((r) => r.life > 0);

    // Physical bouncing shell casings with gravity & floor bounce!
    for (const sc of this.shellCasings) {
      sc.life -= dt;
      sc.vy += 980 * dt;
      sc.x += sc.vx * dt;
      sc.y += sc.vy * dt;
      sc.rot += sc.vrot * dt;
      if (sc.y >= GROUND_Y - 2 && sc.vy > 0) {
        sc.y = GROUND_Y - 2;
        sc.vy = -sc.vy * 0.42;
        sc.vx *= 0.72;
        sc.vrot *= 0.65;
      }
    }
    this.shellCasings = this.shellCasings.filter((sc) => sc.life > 0);

    for (const ai of this.afterimages) ai.life -= dt;
    this.afterimages = this.afterimages.filter((ai) => ai.life > 0);

    for (const ft of this.floatingTexts) {
      ft.life -= dt;
      ft.y += ft.vy * dt;
    }
    this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
  }

  private updateScarf(dt: number, windBoost: number): void {
    const p = this.player;
    const isLow = p.sneaking || p.hiding || p.dodgeTimer > 0 || this.phase === 'title';
    const compressDrop = p.landingCompression * 10;
    const neckY = p.y + (isLow ? -11 : -22) + compressDrop;
    const headKnotY = neckY - 8;
    const waistY = p.y + (isLow ? 4 : 2) + compressDrop;

    // Ambient night breeze + true aerodynamic relative wind from sprint & fall velocity!
    const nightGust = Math.sin(this.time * 1.9) * 55 + Math.cos(this.time * 3.7) * 28;
    const baseWindX = (-p.facing * 290 - p.vx * 1.55 + nightGust) * windBoost;
    const baseWindY = Math.max(-380, Math.min(380, -p.vy * 0.48));
    const trailDir = -p.facing;

    // 1. Primary crimson shinobi neck muffler scarf (11 nodes)
    stepVerletCloth({
      nodes: p.scarfNodes,
      anchorX: p.x - p.facing * 5,
      anchorY: neckY,
      segLen: 5.3,
      dt,
      time: this.time,
      windX: baseWindX,
      windY: baseWindY,
      gravity: 310,
      damping: 0.87,
      flutterAmp: 220,
      flutterFreq: 9.8,
      phaseOffset: 0,
      iterations: 5,
      trailDirX: trailDir,
    });

    // 2. Slim hachimaki headband ribbon tail whipping behind hood (7 nodes)
    stepVerletCloth({
      nodes: p.headbandNodes,
      anchorX: p.x - p.facing * 7,
      anchorY: headKnotY,
      segLen: 4.3,
      dt,
      time: this.time,
      windX: baseWindX * 1.12,
      windY: baseWindY * 0.9,
      gravity: 245,
      damping: 0.88,
      flutterAmp: 245,
      flutterFreq: 11.4,
      phaseOffset: 1.6,
      iterations: 5,
      trailDirX: trailDir,
    });

    // 3. Long crimson waist obi sash tail trailing from hip (7 nodes)
    stepVerletCloth({
      nodes: p.beltNodes,
      anchorX: p.x - p.facing * 5,
      anchorY: waistY,
      segLen: 4.5,
      dt,
      time: this.time,
      windX: baseWindX * 0.86,
      windY: baseWindY * 0.72,
      gravity: 390,
      damping: 0.86,
      flutterAmp: 175,
      flutterFreq: 8.6,
      phaseOffset: 2.7,
      iterations: 4,
      trailDirX: trailDir,
    });

    // 4. Trailing dark shinobi haori coat hem behind back/hip (6 nodes)
    stepVerletCloth({
      nodes: p.haoriNodes,
      anchorX: p.x - p.facing * 6,
      anchorY: waistY - 5,
      segLen: 4.7,
      dt,
      time: this.time,
      windX: baseWindX * 0.74,
      windY: baseWindY * 0.65,
      gravity: 470,
      damping: 0.85,
      flutterAmp: 130,
      flutterFreq: 7.2,
      phaseOffset: 4.1,
      iterations: 4,
      trailDirX: trailDir,
    });
  }

  private updateCamera(dt: number): void {
    const scale = this.height / WORLD_HEIGHT;
    const viewWorldW = this.width / scale;
    const lead = this.player.facing * Math.min(130, viewWorldW * 0.14);
    const targetX = this.player.x + lead - viewWorldW * 0.44;
    const clampedTarget = Math.max(0, Math.min(this.level.length - viewWorldW, targetX));
    this.cameraX += (clampedTarget - this.cameraX) * Math.min(1, dt * 6.5);
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 0.78,
      maxLife: 0.78,
      scale,
    });
  }

  private render(): void {
    const shakeMag = this.trauma * this.trauma * 14;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeY = (Math.random() * 2 - 1) * shakeMag;

    const nearby = this.pickups.find(
      (pk) => !pk.collected && canGrabPickup(this.player.x, this.player.y, pk.x, pk.y, 96)
    );
    const bossAlive = this.enemies.some((e) => e.isBoss && e.state !== 'ko');

    this.renderer.render(this.ctx, this.width, this.height, {
      level: this.level,
      platforms: this.platforms,
      hangBars: this.hangBars,
      ropes: this.ropes,
      crates: this.crates,
      switches: this.switches,
      checkpoints: this.checkpoints,
      hazards: this.hazards,
      shadowZones: this.shadowZones,
      pickups: this.pickups,
      player: this.player,
      enemies: this.enemies,
      projectiles: this.projectiles,
      muzzleFlashes: this.muzzleFlashes,
      shellCasings: this.shellCasings,
      shockwaveRings: this.shockwaveRings,
      slashArcs: this.slashArcs,
      afterimages: this.afterimages,
      floatingTexts: this.floatingTexts,
      particles: this.particles,
      cameraX: this.cameraX,
      shakeX,
      shakeY,
      time: this.time,
      isTitle: this.phase === 'title',
      nearbyPickupId: nearby?.id ?? null,
      bossAlive,
    });
  }

  private emitHUD(force: boolean): void {
    const p = this.player;
    const nearby = this.pickups.find(
      (pk) => !pk.collected && canGrabPickup(p.x, p.y, pk.x, pk.y, 96)
    );
    const bossCandidate = this.enemies.find((e) => e.isBoss && e.state !== 'ko') ?? null;
    const boss =
      bossCandidate &&
      (Math.abs(bossCandidate.x - p.x) < 780 || bossCandidate.hp < bossCandidate.maxHp)
        ? bossCandidate
        : null;

    const stealthState: HUDSnapshot['stealthState'] = p.hiding
      ? 'HIDDEN'
      : p.sneaking
      ? 'SNEAK'
      : 'VISIBLE';

    const moveStateLabel =
      p.moveMode === 'wall_climb'
        ? 'CLIMB'
        : p.moveMode === 'ledge_hang' || p.moveMode === 'bar_hang'
        ? 'HANG'
        : p.moveMode === 'rope_swing'
        ? 'SWING'
        : p.moveMode === 'land_roll'
        ? 'ROLL'
        : '';

    const progressPct = Math.max(
      0,
      Math.min(
        100,
        Math.round(((p.x - this.level.spawnX) / (this.level.exitX - this.level.spawnX)) * 100)
      )
    );

    const weaponSlots = CATEGORY_ORDER.map((cat, idx) => {
      const variants = CATEGORY_WEAPONS[cat];
      const unlockedVariants = variants.filter((id) => p.unlockedWeapons.includes(id));
      const remembered = this.selectedCategoryVariant[cat];
      const activeId = unlockedVariants.includes(p.equippedWeapon)
        ? p.equippedWeapon
        : unlockedVariants.includes(remembered)
        ? remembered
        : unlockedVariants[0] ?? variants[0];
      const def = WEAPONS[activeId];
      const unlocked = unlockedVariants.length > 0;
      const variantIndex = unlocked ? Math.max(1, unlockedVariants.indexOf(activeId) + 1) : 0;

      return {
        category: cat,
        slot: idx + 1,
        activeId,
        name: def.name,
        shortName: def.shortName,
        role: def.role,
        unlocked,
        equipped: p.equippedWeapon === activeId && unlocked,
        ammo: p.ammo[activeId],
        variantCount: unlockedVariants.length,
        variantIndex,
        canDeflect: def.canDeflect,
      };
    });

    const hudKey = [
      this.phase,
      this.stageIndex,
      Math.round(p.hp),
      Math.round(this.score),
      this.kills,
      this.combo,
      progressPct,
      stealthState,
      moveStateLabel,
      p.inShadowZone ? 1 : 0,
      p.equippedWeapon,
      p.unlockedWeapons.join(','),
      p.ammo.shuriken,
      p.ammo.kunai_bomb,
      p.ammo.gun,
      p.ammo.shotgun,
      p.dodgeCooldown <= 0 ? 1 : 0,
      nearby?.id ?? '',
      boss ? Math.round(boss.hp) : -1,
      shadowAudio.isMuted() ? 1 : 0,
    ].join('|');

    if (!force && hudKey === this.lastHudKey) return;
    this.lastHudKey = hudKey;

    const nearbyLabel = nearby
      ? nearby.kind === 'ammo_pack'
        ? 'AMMO'
        : nearby.kind === 'med_scroll'
        ? 'HEAL'
        : WEAPONS[nearby.weaponId!].shortName.toUpperCase()
      : '';

    this.onHUDUpdate({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageNumber: this.level.stageNumber,
      stageTitle: this.level.title,
      difficultyLabel: this.level.difficultyLabel,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      score: Math.round(this.score),
      bestScore: Math.round(this.bestScore),
      kills: this.kills,
      totalEnemies: this.level.enemies.length,
      combo: this.combo,
      progressPct,
      stealthState,
      moveStateLabel,
      inShadowCover: p.inShadowZone,
      equippedWeapon: p.equippedWeapon,
      canParryWithEquipped: canWeaponDeflect(p.equippedWeapon),
      dodgeReady: p.dodgeCooldown <= 0,
      weaponSlots,
      nearbyPickup: nearby
        ? {
            id: nearby.id,
            kind: nearby.kind,
            weaponId: nearby.weaponId,
            label: nearbyLabel,
          }
        : null,
      bossBar: boss
        ? {
            name: boss.name,
            hp: Math.round(boss.hp),
            maxHp: boss.maxHp,
          }
        : null,
      muted: shadowAudio.isMuted(),
      elapsedTime: this.elapsedTime,
      damageTaken: Math.round(this.damageTaken),
      highestUnlockedStage: this.highestUnlockedStage,
      defeatReason: this.defeatReason,
      levelClearedAll: this.stageIndex >= LEVELS.length - 1,
    });
  }
}
