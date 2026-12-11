import { EnemyEntity, EnemyKind, Platform, VerletNode, WeaponId } from './types';
import { WEAPONS } from './weapons';

/**
 * Creates a Verlet cloth chain anchored at (startX, startY) trailing along dirX.
 */
export function createVerletChain(
  count: number,
  startX: number,
  startY: number,
  segLen: number,
  dirX = -1
): VerletNode[] {
  return Array.from({ length: count }, (_, i) => {
    const x = startX + dirX * i * segLen;
    return { x, y: startY, prevX: x, prevY: startY };
  });
}

/**
 * True Position-Based Verlet Cloth Physics Solver:
 * Preserves momentum via (x - prevX), applies gravity drape, aerodynamic velocity drag,
 * traveling sinusoidal wind ripples weighted toward the free tip, and multi-pass
 * Jacobian distance constraint relaxation so fabric never stretches rubbery.
 */
export function stepVerletCloth(params: {
  nodes: VerletNode[];
  anchorX: number;
  anchorY: number;
  segLen: number;
  dt: number;
  time: number;
  windX: number;
  windY?: number;
  gravity?: number;
  damping?: number;
  flutterAmp?: number;
  flutterFreq?: number;
  phaseOffset?: number;
  iterations?: number;
  trailDirX?: number;
}): void {
  const { nodes, anchorX, anchorY, segLen, dt, time, windX } = params;
  if (nodes.length === 0) return;

  const clampedDt = Math.min(0.033, Math.max(0.001, dt));
  const dt2 = clampedDt * clampedDt;
  const gravity = params.gravity ?? 440;
  const windY = params.windY ?? 0;
  const damping = params.damping ?? 0.88;
  const flutterAmp = params.flutterAmp ?? 240;
  const flutterFreq = params.flutterFreq ?? 9.5;
  const phaseOffset = params.phaseOffset ?? 0;
  const iterations = params.iterations ?? 5;
  const trailDirX = params.trailDirX ?? 0;
  const maxStep = segLen * 0.88;

  // Pin root node solidly to anatomical anchor (neck, headband knot, obi waist, shoulder)
  nodes[0].x = anchorX;
  nodes[0].y = anchorY;
  nodes[0].prevX = anchorX;
  nodes[0].prevY = anchorY;

  const count = nodes.length;
  for (let i = 1; i < count; i++) {
    const n = nodes[i];
    let vx = (n.x - n.prevX) * damping;
    let vy = (n.y - n.prevY) * damping;
    // Clamp sudden impulse velocities (wall impact / landing) to prevent fabric kinking or spikes
    const vMag = Math.hypot(vx, vy);
    if (vMag > maxStep) {
      const s = maxStep / vMag;
      vx *= s;
      vy *= s;
    }
    n.prevX = n.x;
    n.prevY = n.y;

    const tipWeight = i / (count - 1);
    // Traveling aerodynamic wave along the cloth ribbon (stronger near free trailing tip)
    const flutter =
      Math.sin(time * flutterFreq - i * 0.72 + phaseOffset) *
      flutterAmp *
      (0.32 + tipWeight * 0.92);

    const ax = windX * (0.68 + tipWeight * 0.52);
    const ay = gravity + windY * (0.55 + tipWeight * 0.5) + flutter;

    n.x += vx + ax * dt2;
    n.y += vy + ay * dt2;
  }

  // Multi-pass Jacobian distance + gentle bending stiffness keeps silky S-curves without V-kinks
  for (let iter = 0; iter < iterations; iter++) {
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;
    for (let i = 1; i < count; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - segLen) / dist;

      if (i === 1) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else {
        a.x += dx * diff * 0.35;
        a.y += dy * diff * 0.35;
        b.x -= dx * diff * 0.65;
        b.y -= dy * diff * 0.65;
      }

      // Soft body-plane exclusion near anchor so neck/headband cloth drapes behind shoulders, never over face
      if (trailDirX !== 0 && i <= 3) {
        const minBackOffset = trailDirX * (i * segLen * 0.24);
        const relX = (b.x - anchorX) * trailDirX;
        if (relX < Math.abs(minBackOffset)) {
          b.x = anchorX + minBackOffset;
        }
      }
    }

    // 2nd-neighbor bending smoothness prevents sharp V-creases on abrupt turns
    for (let i = 1; i < count - 1; i++) {
      const prev = nodes[i - 1];
      const curr = nodes[i];
      const next = nodes[i + 1];
      const midX = (prev.x + next.x) * 0.5;
      const midY = (prev.y + next.y) * 0.5;
      curr.x += (midX - curr.x) * 0.14;
      curr.y += (midY - curr.y) * 0.14;
    }
  }
}

export interface HumanGaitPose {
  leftFootX: number;
  leftFootY: number;
  leftFootAngle: number;
  rightFootX: number;
  rightFootY: number;
  rightFootAngle: number;
  hipDropY: number;
  torsoPitch: number;
  frontArmSwingX: number;
  frontArmSwingY: number;
  backArmSwingX: number;
  backArmSwingY: number;
}

/**
 * Biomechanical Human Running & Stealth-Walk Gait Generator:
 * Models asymmetric stance (flat ground contact + knee loading) vs swing phase
 * (high knee drive + rear heel kick + ankle dorsiflexion/plantarflexion) and
 * natural double-frequency vertical pelvic oscillation.
 */
export function computeHumanGait(params: {
  cycle: number;
  speedRatio: number; // 0..1
  crouched: boolean;
}): HumanGaitPose {
  const s = Math.max(0, Math.min(1, params.speedRatio));
  const crouched = params.crouched;
  const strideLen = crouched ? 14.5 * s : 23.5 * s;
  const swingLift = crouched ? 7.0 * s : 14.5 * s;

  const evalFoot = (phase: number): { x: number; y: number; ang: number } => {
    const p = ((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    // 0..PI = Ground Stance (heel strike -> mid-stance -> rear toe-off)
    // PI..2PI = Aerial Swing (heel flick behind -> high knee drive forward -> reach)
    if (p < Math.PI) {
      const t = p / Math.PI; // 0 (front contact) -> 1 (rear toe-off)
      // Smooth contact sweep along ground
      const x = strideLen * (1 - 2 * t);
      // Slight heel lift right as foot pushes off at t > 0.72
      const toeOff = t > 0.72 ? ((t - 0.72) / 0.28) : 0;
      const y = -toeOff * 3.2 * s;
      // Heel-strike tilts toe up (-0.28), mid-stance flat (0), toe-off tilts heel up (+0.52)
      const ang = t < 0.2 ? -0.28 * (1 - t / 0.2) * s : toeOff * 0.52 * s;
      return { x, y, ang };
    } else {
      const t = (p - Math.PI) / Math.PI; // 0 (rear lift) -> 1 (front strike)
      // Non-linear ease for realistic fast swing-through & forward reach
      const easeX = 0.5 - 0.5 * Math.cos(t * Math.PI);
      const x = strideLen * (-1 + 2 * easeX);
      // Asymmetric bell curve peaking early-mid swing (high heel tuck + forward knee drive)
      const liftCurve = Math.sin(t * Math.PI) * (0.85 + 0.35 * Math.sin(t * Math.PI * 0.65));
      const y = -liftCurve * swingLift;
      // Plantarflexed during early rear tuck, dorsiflexed preparing for heel-strike
      const ang = (0.48 * (1 - t) - 0.26 * t) * s;
      return { x, y, ang };
    }
  };

  const left = evalFoot(params.cycle);
  const right = evalFoot(params.cycle + Math.PI);

  // Pelvis dips during mid-stance weight absorption (2x per full stride) and rises at push-off
  const hipDropY = (Math.sin(params.cycle * 2 - 0.4) * 2.6 + (crouched ? 2.0 : 1.2)) * s;
  const torsoPitch = (crouched ? 0.48 : 0.08 + s * 0.32) + Math.sin(params.cycle * 2) * 0.03 * s;

  // Counter-swinging human arms (opposite to legs), transitioning into sleek shinobi sprint tuck at high speed
  const armArc = Math.sin(params.cycle) * 14 * s;
  const sprintBias = !crouched && s > 0.68 ? (s - 0.68) / 0.32 : 0;
  const frontArmSwingX = -armArc * (1 - sprintBias * 0.65) - sprintBias * 14;
  const frontArmSwingY = 10 + Math.abs(armArc) * 0.16;
  const backArmSwingX = armArc * (1 - sprintBias * 0.55) - sprintBias * 19;
  const backArmSwingY = 10 + Math.abs(armArc) * 0.14;

  return {
    leftFootX: left.x,
    leftFootY: left.y,
    leftFootAngle: left.ang,
    rightFootX: right.x,
    rightFootY: right.y,
    rightFootAngle: right.ang,
    hipDropY,
    torsoPitch,
    frontArmSwingX,
    frontArmSwingY,
    backArmSwingX,
    backArmSwingY,
  };
}

export interface HumanJumpPose {
  hipOffsetY: number;
  torsoPitch: number;
  leftFootX: number;
  leftFootY: number;
  leftFootAngle: number;
  rightFootX: number;
  rightFootY: number;
  rightFootAngle: number;
  frontHandX: number;
  frontHandY: number;
  backHandX: number;
  backHandY: number;
}

/**
 * Biomechanical 4-Phase Human Airborne Jump Solver:
 * 1) Takeoff Drive (rear leg extended straight down pushing off, front knee drives high up)
 * 2) Rising Tuck (athletic mid-air shinobi knee tuck, forward torso balance)
 * 3) Apex Float (weightless horizontal poise, limbs gently open)
 * 4) Descent Landing Prep (feet reach downward with toes ready to absorb shock)
 */
export function computeHumanJumpPose(params: {
  vy: number;
  vxAbs: number;
  takeoffTimer: number;
}): HumanJumpPose {
  const { vy, vxAbs, takeoffTimer } = params;
  const fwd = Math.min(1, vxAbs / 320);

  if (takeoffTimer > 0 || vy < -440) {
    // Phase 1: Explosive human takeoff — rear leg drives straight back/down, lead knee pumps high
    return {
      hipOffsetY: -2,
      torsoPitch: 0.18 + fwd * 0.18,
      leftFootX: -12 - fwd * 4,
      leftFootY: 2, // fully extended push-off leg
      leftFootAngle: 0.55,
      rightFootX: 11 + fwd * 4,
      rightFootY: -16, // high front knee drive
      rightFootAngle: -0.15,
      frontHandX: 15,
      frontHandY: -14, // arms pumping up for vertical lift
      backHandX: -12,
      backHandY: 4,
    };
  }

  if (vy < -110) {
    // Phase 2: Rising shinobi tuck
    return {
      hipOffsetY: -3,
      torsoPitch: 0.24 + fwd * 0.2,
      leftFootX: -11,
      leftFootY: -13,
      leftFootAngle: 0.35,
      rightFootX: 14,
      rightFootY: -15,
      rightFootAngle: 0.15,
      frontHandX: 14,
      frontHandY: -4,
      backHandX: -16,
      backHandY: 3,
    };
  }

  if (vy <= 125) {
    // Phase 3: Apex hang weightlessness
    return {
      hipOffsetY: -1,
      torsoPitch: 0.16 + fwd * 0.16,
      leftFootX: -12,
      leftFootY: -9,
      leftFootAngle: 0.2,
      rightFootX: 13,
      rightFootY: -13,
      rightFootAngle: 0.1,
      frontHandX: 16,
      frontHandY: 2,
      backHandX: -17,
      backHandY: -2,
    };
  }

  // Phase 4: Descent landing preparation — legs extend downward to absorb landing impact
  const fallFactor = Math.min(1, (vy - 125) / 480);
  return {
    hipOffsetY: 1.5 * fallFactor,
    torsoPitch: 0.28 + fallFactor * 0.12,
    leftFootX: -9,
    leftFootY: -5 + fallFactor * 6,
    leftFootAngle: 0.32,
    rightFootX: 11,
    rightFootY: -3 + fallFactor * 4,
    rightFootAngle: 0.25,
    frontHandX: 14,
    frontHandY: -5 - fallFactor * 5, // arms sweep up slightly for balance
    backHandX: -16,
    backHandY: -6 - fallFactor * 5,
  };
}

/**
 * Analytical 2-Bone Inverse Kinematics solver for realistic knee and elbow joints!
 * Given root (hip/shoulder), target (foot/hand), upper bone length L1, lower bone length L2,
 * and bendDir (+1 forward knee / -1 backward elbow), returns exact joint & clamped end coordinates.
 */
export function solveTwoBoneIK(params: {
  rootX: number;
  rootY: number;
  targetX: number;
  targetY: number;
  len1: number;
  len2: number;
  bendDir: 1 | -1;
}): { jointX: number; jointY: number; endX: number; endY: number } {
  const dx = params.targetX - params.rootX;
  const dy = params.targetY - params.rootY;
  const maxReach = Math.max(0.001, params.len1 + params.len2 - 0.5);
  const minReach = Math.abs(params.len1 - params.len2) + 0.5;
  const rawDist = Math.hypot(dx, dy);
  const dist = Math.max(minReach, Math.min(maxReach, rawDist || 0.001));

  const baseAngle = Math.atan2(dy, dx);
  const cosAngle =
    (params.len1 * params.len1 + dist * dist - params.len2 * params.len2) /
    (2 * params.len1 * dist);
  const clampedCos = Math.max(-1, Math.min(1, cosAngle));
  const offsetAngle = Math.acos(clampedCos);

  const jointAngle = baseAngle - params.bendDir * offsetAngle;
  const jointX = params.rootX + Math.cos(jointAngle) * params.len1;
  const jointY = params.rootY + Math.sin(jointAngle) * params.len1;

  const endX = params.rootX + Math.cos(baseAngle) * dist;
  const endY = params.rootY + Math.sin(baseAngle) * dist;

  return { jointX, jointY, endX, endY };
}

/**
 * Real pendulum swing physics integration for ninja hanging on a swinging rope.
 */
export function stepRopePendulum(params: {
  angle: number;
  angularVel: number;
  length: number;
  inputTorque: number;
  dt: number;
  gravity?: number;
  damping?: number;
}): { angle: number; angularVel: number } {
  const g = params.gravity ?? 920;
  const damping = params.damping ?? 0.992;
  const angularAcc = -(g / Math.max(40, params.length)) * Math.sin(params.angle) + params.inputTorque;
  let nextVel = (params.angularVel + angularAcc * params.dt) * Math.pow(damping, params.dt * 60);
  nextVel = Math.max(-5.2, Math.min(5.2, nextVel));
  let nextAngle = params.angle + nextVel * params.dt;
  const maxSwing = 1.28;
  if (nextAngle > maxSwing) {
    nextAngle = maxSwing;
    nextVel = Math.min(0, nextVel);
  } else if (nextAngle < -maxSwing) {
    nextAngle = -maxSwing;
    nextVel = Math.max(0, nextVel);
  }
  return { angle: nextAngle, angularVel: nextVel };
}

/**
 * Computes whether a timed flame-jet hazard is currently active at simulation time.
 */
export function isFlameJetActive(params: {
  time: number;
  phase: number;
  cyclePeriod: number;
  activeRatio: number;
}): boolean {
  const period = Math.max(0.5, params.cyclePeriod);
  const norm = (((params.time + params.phase) % period) + period) % period;
  return norm < period * params.activeRatio;
}

/**
 * Computes player stealth visibility (0 = undetectable, 1 = fully visible).
 */
export function computePlayerVisibility(params: {
  hiding: boolean;
  sneaking: boolean;
  inShadowZone: boolean;
  isAttackingLoudly: boolean;
}): number {
  if (params.isAttackingLoudly) return 1.0;
  if (params.hiding && params.inShadowZone) return 0.0;
  if (params.hiding) return 0.28;
  if (params.sneaking && params.inShadowZone) return 0.15;
  if (params.sneaking) return 0.5;
  return 1.0;
}

/**
 * Computes effective enemy detection range given player visibility & enemy archetype.
 */
export function computeDetectionRange(kind: EnemyKind, playerVisibility: number): number {
  const baseRange: Record<EnemyKind, number> = {
    ronin: 315,
    shield: 280,
    marksman: 470,
    assassin: 385,
    boss: 460,
  };
  if (playerVisibility <= 0.05) return 0;
  return Math.round(baseRange[kind] * playerVisibility);
}

/**
 * Returns true if the equipped weapon is a knife or katana capable of steel-deflecting enemy attacks on Dodge.
 */
export function canWeaponDeflect(weaponId: WeaponId): boolean {
  return WEAPONS[weaponId].canDeflect;
}

/**
 * Resolves a Dodge action against an incoming enemy attack or projectile.
 */
export function resolveDodgeDefense(params: {
  dodgeTimer: number;
  equippedWeapon: WeaponId;
}): 'none' | 'evade' | 'deflect' {
  if (params.dodgeTimer <= 0) return 'none';
  return canWeaponDeflect(params.equippedWeapon) ? 'deflect' : 'evade';
}

/**
 * Computes platform carry displacement when an actor stands on a moving platform.
 */
export function applyPlatformCarry(
  actorX: number,
  actorY: number,
  platform: Pick<Platform, 'kind' | 'dx' | 'dy'> | null
): { x: number; y: number } {
  if (!platform || platform.kind !== 'moving') {
    return { x: actorX, y: actorY };
  }
  return {
    x: actorX + (platform.dx ?? 0),
    y: actorY + (platform.dy ?? 0),
  };
}

/**
 * Resolves horizontal solid wall/gate collision without reducing player HP.
 */
export function resolveWallHorizontalCollision(params: {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  wall: Pick<Platform, 'x' | 'y' | 'w' | 'h' | 'kind' | 'isOpen'>;
}): { x: number; vx: number; collided: boolean; side: -1 | 0 | 1 } {
  const isBlocking =
    params.wall.kind === 'wall' || (params.wall.kind === 'gate' && !params.wall.isOpen);
  if (!isBlocking) {
    return { x: params.x, vx: params.vx, collided: false, side: 0 };
  }
  const halfW = params.w * 0.44;
  const halfH = params.h * 0.46;
  const overlapY =
    params.y + halfH > params.wall.y + 6 && params.y - halfH < params.wall.y + params.wall.h - 4;
  if (!overlapY) {
    return { x: params.x, vx: params.vx, collided: false, side: 0 };
  }

  const overlapX = params.x + halfW > params.wall.x && params.x - halfW < params.wall.x + params.wall.w;
  if (!overlapX) {
    return { x: params.x, vx: params.vx, collided: false, side: 0 };
  }

  const wallCenterX = params.wall.x + params.wall.w * 0.5;
  if (params.x < wallCenterX) {
    // Wall is to the right of actor (+1)
    return { x: params.wall.x - halfW, vx: Math.min(0, params.vx), collided: true, side: 1 };
  }
  // Wall is to the left of actor (-1)
  return { x: params.wall.x + params.wall.w + halfW, vx: Math.max(0, params.vx), collided: true, side: -1 };
}

/**
 * Evaluates whether a pressure plate switch is triggered by either the player or a heavy stone crate.
 */
export function isPressurePlateTriggered(params: {
  plateX: number;
  plateY: number;
  plateW: number;
  actors: Array<{ x: number; y: number; w: number; h: number }>;
}): boolean {
  for (const a of params.actors) {
    const footY = a.y + a.h * 0.5;
    const withinX = a.x + a.w * 0.45 > params.plateX && a.x - a.w * 0.45 < params.plateX + params.plateW;
    const withinY = Math.abs(footY - params.plateY) <= 18;
    if (withinX && withinY) return true;
  }
  return false;
}

/**
 * Determines whether a defeated enemy should drop a grab-able ammo/health resupply crate.
 */
export function shouldDropResupply(params: {
  unlockedWeapons: WeaponId[];
  ammo: Record<WeaponId, number | null>;
  playerHp: number;
  playerMaxHp: number;
}): 'ammo_pack' | 'med_scroll' | null {
  const hasEmptyRanged = params.unlockedWeapons.some((id) => {
    const def = WEAPONS[id];
    if (!def.isRanged || def.ammoPerPickup === null) return false;
    return (params.ammo[id] ?? 0) <= Math.ceil(def.ammoPerPickup * 0.35);
  });
  if (hasEmptyRanged) return 'ammo_pack';
  if (params.playerHp <= params.playerMaxHp * 0.65) return 'med_scroll';
  return 'ammo_pack';
}

export interface AttackDamageResult {
  damage: number;
  blocked: boolean;
  isStealthCrit: boolean;
  guardBroken: boolean;
}

/**
 * Pure combat damage calculation with stealth crit, combo finisher, and shield front-blocking rules.
 */
export function resolveAttackDamage(params: {
  weaponId: WeaponId;
  comboStep: number;
  attackerX: number;
  playerVisibility: number;
  enemy: Pick<EnemyEntity, 'kind' | 'x' | 'facing' | 'state'>;
}): AttackDamageResult {
  const weapon = WEAPONS[params.weaponId];
  const isFinisher = params.comboStep >= 2;
  let baseDmg = isFinisher ? weapon.finisherDamage : weapon.damage;

  const attackerIsBehind =
    (params.enemy.facing === 1 && params.attackerX < params.enemy.x) ||
    (params.enemy.facing === -1 && params.attackerX > params.enemy.x);
  const enemyUnaware = params.enemy.state === 'patrol' || params.enemy.state === 'stagger';
  const isStealthCrit =
    (params.playerVisibility <= 0.5 || enemyUnaware) &&
    (attackerIsBehind || params.playerVisibility <= 0.28 || params.enemy.state === 'stagger');

  if (params.enemy.kind === 'shield' && !attackerIsBehind && params.enemy.state !== 'stagger') {
    if (weapon.breaksShield) {
      return {
        damage: Math.round(baseDmg * (isStealthCrit ? weapon.stealthMultiplier : 1)),
        blocked: false,
        isStealthCrit,
        guardBroken: true,
      };
    }
    return {
      damage: Math.max(3, Math.round(baseDmg * 0.16)),
      blocked: true,
      isStealthCrit: false,
      guardBroken: false,
    };
  }

  if (isStealthCrit) {
    baseDmg = Math.round(baseDmg * weapon.stealthMultiplier);
  }

  return {
    damage: baseDmg,
    blocked: false,
    isStealthCrit,
    guardBroken: false,
  };
}

/**
 * Computes enemy score reward scaled by combo and stealth execution.
 */
export function calculateKillScore(params: {
  kind: EnemyKind;
  combo: number;
  isStealthKill: boolean;
  stageNumber: number;
}): number {
  const base: Record<EnemyKind, number> = {
    ronin: 120,
    shield: 180,
    marksman: 150,
    assassin: 220,
    boss: 550,
  };
  const comboBonus = 1 + Math.min(params.combo, 12) * 0.12;
  const stealthBonus = params.isStealthKill ? 1.5 : 1.0;
  const stageScale = 1 + (params.stageNumber - 1) * 0.12;
  return Math.round(base[params.kind] * comboBonus * stealthBonus * stageScale);
}

/**
 * Pure difficulty multiplier knobs across all 8 stages.
 */
export function getStageDifficulty(stageIndex: number): {
  enemySpeedScale: number;
  telegraphScale: number;
  enemyDamageScale: number;
  attackTokenLimit: number;
} {
  const clamped = Math.max(0, Math.min(7, stageIndex));
  return {
    enemySpeedScale: Number((1 + clamped * 0.08).toFixed(2)),
    telegraphScale: Number(Math.max(0.68, 1 - clamped * 0.045).toFixed(3)),
    enemyDamageScale: Number((1 + clamped * 0.1).toFixed(2)),
    attackTokenLimit: Math.min(5, 2 + Math.floor(clamped / 2)),
  };
}

/**
 * Evaluates pendulum blade coordinates at given simulation time.
 */
export function getPendulumBladeCenter(params: {
  pivotX: number;
  pivotY: number;
  length: number;
  maxAngle: number;
  speed: number;
  phase: number;
  time: number;
}): { x: number; y: number; angle: number } {
  const angle = Math.sin(params.time * params.speed + params.phase) * params.maxAngle;
  return {
    x: params.pivotX + Math.sin(angle) * params.length,
    y: params.pivotY + Math.cos(angle) * params.length,
    angle,
  };
}

/**
 * Evaluates stage unlock progression without regressing highest unlocked stage.
 */
export function advanceStageUnlock(
  currentHighest: number,
  clearedStageIndex: number,
  totalStages: number
): number {
  const next = Math.min(totalStages - 1, clearedStageIndex + 1);
  return Math.max(currentHighest, next);
}

/**
 * Determines whether player can grab a pickup at current coordinates.
 */
export function canGrabPickup(
  playerX: number,
  playerY: number,
  pickupX: number,
  pickupY: number,
  maxDistance = 92
): boolean {
  const dx = playerX - pickupX;
  const dy = playerY - pickupY;
  return dx * dx + dy * dy <= maxDistance * maxDistance;
}
