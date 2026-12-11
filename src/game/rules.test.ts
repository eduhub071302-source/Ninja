import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceStageUnlock,
  applyPlatformCarry,
  calculateKillScore,
  canGrabPickup,
  canWeaponDeflect,
  computeDetectionRange,
  computeHumanGait,
  computeHumanJumpPose,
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
  solveTwoBoneIK,
  stepRopePendulum,
  stepVerletCloth,
} from './rules';
import { CATEGORY_ORDER, WEAPONS, WEAPON_ORDER, createInitialAmmo } from './weapons';
import { LEVELS } from './levels';
import { createDefaultKeybinds, formatKeyCodeLabel, rebindAction, resolveActionForCode } from './keybinds';

test('all 10 weapons across 5 categories are properly configured', () => {
  assert.equal(CATEGORY_ORDER.length, 5);
  assert.equal(WEAPON_ORDER.length, 10);
  WEAPON_ORDER.forEach((id) => {
    assert.ok(WEAPONS[id].damage > 0);
    assert.ok(WEAPONS[id].slot >= 1 && WEAPONS[id].slot <= 5);
  });
});

test('2-bone analytical IK solver preserves bone lengths and joint bend direction', () => {
  const sol = solveTwoBoneIK({
    rootX: 0,
    rootY: -32,
    targetX: 8,
    targetY: 0,
    len1: 18,
    len2: 18,
    bendDir: 1,
  });
  const d1 = Math.hypot(sol.jointX - 0, sol.jointY - -32);
  const d2 = Math.hypot(sol.endX - sol.jointX, sol.endY - sol.jointY);
  assert.ok(Math.abs(d1 - 18) < 0.05);
  assert.ok(Math.abs(d2 - 18) < 0.05);
  assert.ok(sol.jointX > 4); // forward knee bend
});

test('multi-pass Verlet cloth drapes under gravity, trails wind, and preserves fabric length', () => {
  const nodes = createVerletChain(8, 100, 100, 6, -1);
  // Step 30 frames with strong leftward wind & gravity
  for (let i = 0; i < 30; i++) {
    stepVerletCloth({
      nodes,
      anchorX: 100,
      anchorY: 100,
      segLen: 6,
      dt: 0.016,
      time: i * 0.016,
      windX: -320,
      gravity: 420,
    });
  }
  // Anchor remains strictly pinned
  assert.equal(nodes[0].x, 100);
  assert.equal(nodes[0].y, 100);
  // Tail trails behind anchor in wind and drapes downward under gravity
  const tail = nodes[nodes.length - 1];
  assert.ok(tail.x < 90);
  assert.ok(tail.y > 102);
  // Every segment preserves woven length without rubbery stretch
  for (let i = 1; i < nodes.length; i++) {
    const segDist = Math.hypot(nodes[i].x - nodes[i - 1].x, nodes[i].y - nodes[i - 1].y);
    assert.ok(Math.abs(segDist - 6) < 0.75);
  }
});

test('human biomechanical gait produces asymmetric ground stance and high swing lift', () => {
  const stanceMid = computeHumanGait({ cycle: Math.PI * 0.5, speedRatio: 1, crouched: false });
  const swingMid = computeHumanGait({ cycle: Math.PI * 1.5, speedRatio: 1, crouched: false });
  // Mid-stance left foot sits planted on ground (y ~ 0) while mid-swing lifts high (y < -10)
  assert.ok(Math.abs(stanceMid.leftFootY) < 1);
  assert.ok(swingMid.leftFootY < -10);
  // Counter-swing: opposite foot is elevated during left stance
  assert.ok(stanceMid.rightFootY < -10);
});

test('human jump pose transitions from explosive takeoff to tuck to descent landing prep', () => {
  const takeoff = computeHumanJumpPose({ vy: -580, vxAbs: 260, takeoffTimer: 0.1 });
  const descent = computeHumanJumpPose({ vy: 420, vxAbs: 200, takeoffTimer: 0 });
  // Takeoff drives lead knee high up (-16) with rear leg extended straight down (+2)
  assert.ok(takeoff.rightFootY < -12);
  assert.ok(takeoff.leftFootY >= 0);
  // Descent reaches both feet downward toward ground
  assert.ok(descent.rightFootY > takeoff.rightFootY + 10);
});

test('rope pendulum physics swings smoothly under gravity and torque', () => {
  const s1 = stepRopePendulum({
    angle: 0.6,
    angularVel: 0,
    length: 180,
    inputTorque: 0,
    dt: 0.016,
  });
  assert.ok(s1.angularVel < 0); // gravity restores positive angle back toward 0
  assert.ok(s1.angle < 0.6);

  const s2 = stepRopePendulum({
    angle: 0,
    angularVel: 0,
    length: 180,
    inputTorque: 3.5,
    dt: 0.016,
  });
  assert.ok(s2.angularVel > 0);
});

test('IQ pressure plate detects heavy crate weight and closed gate blocks movement', () => {
  const triggered = isPressurePlateTriggered({
    plateX: 600,
    plateY: 520,
    plateW: 64,
    actors: [{ x: 630, y: 498, w: 44, h: 44 }],
  });
  assert.equal(triggered, true);

  const closedGate = { x: 800, y: 380, w: 28, h: 140, kind: 'gate' as const, isOpen: false };
  const blocked = resolveWallHorizontalCollision({
    x: 792,
    y: 480,
    w: 28,
    h: 64,
    vx: 200,
    wall: closedGate,
  });
  assert.equal(blocked.collided, true);

  const openGate = { ...closedGate, isOpen: true };
  const passed = resolveWallHorizontalCollision({
    x: 792,
    y: 480,
    w: 28,
    h: 64,
    vx: 200,
    wall: openGate,
  });
  assert.equal(passed.collided, false);
});

test('timed flame-jet IQ obstacle cycles cleanly on and off', () => {
  assert.equal(isFlameJetActive({ time: 0.5, phase: 0, cyclePeriod: 3.0, activeRatio: 0.45 }), true);
  assert.equal(isFlameJetActive({ time: 2.0, phase: 0, cyclePeriod: 3.0, activeRatio: 0.45 }), false);
});

test('custom keybind rebinding swaps conflicts cleanly and resolves actions', () => {
  const base = createDefaultKeybinds();
  assert.equal(base.leftClickAttack, true);
  assert.equal(resolveActionForCode(base, 'KeyJ'), 'attack');
  assert.equal(formatKeyCodeLabel('Mouse0'), 'L-Click');

  // Rebind dodge to KeyJ -> swaps previous dodge key (KeyQ) into attack cleanly
  const rebound = rebindAction(base, 'dodge', 'KeyJ');
  assert.equal(rebound.bindings.dodge, 'KeyJ');
  assert.equal(rebound.bindings.attack, 'KeyQ');
  assert.equal(resolveActionForCode(rebound, 'KeyJ'), 'dodge');
  assert.equal(resolveActionForCode(rebound, 'KeyQ'), 'attack');
});

test('dodge deflects with all knives and katanas, and evades with knuckles/guns', () => {
  assert.equal(canWeaponDeflect('knives'), true);
  assert.equal(canWeaponDeflect('kunai_blade'), true);
  assert.equal(canWeaponDeflect('katana'), true);
  assert.equal(canWeaponDeflect('odachi'), true);
  assert.equal(canWeaponDeflect('knuckles'), false);
  assert.equal(canWeaponDeflect('gun'), false);
  assert.equal(canWeaponDeflect('shotgun'), false);

  assert.equal(resolveDodgeDefense({ dodgeTimer: 0.25, equippedWeapon: 'katana' }), 'deflect');
  assert.equal(resolveDodgeDefense({ dodgeTimer: 0.25, equippedWeapon: 'knives' }), 'deflect');
  assert.equal(resolveDodgeDefense({ dodgeTimer: 0.25, equippedWeapon: 'gun' }), 'evade');
  assert.equal(resolveDodgeDefense({ dodgeTimer: 0, equippedWeapon: 'katana' }), 'none');
});

test('moving platform carries standing ninja accurately', () => {
  const carried = applyPlatformCarry(400, 420, { kind: 'moving', dx: 4.5, dy: -2.0 });
  assert.equal(carried.x, 404.5);
  assert.equal(carried.y, 418);

  const staticPos = applyPlatformCarry(400, 420, { kind: 'solid', dx: 4.5, dy: -2.0 });
  assert.equal(staticPos.x, 400);
  assert.equal(staticPos.y, 420);
});

test('normal walls block movement cleanly without reducing health', () => {
  const wall = { x: 500, y: 420, w: 40, h: 100, kind: 'wall' as const };
  const hit = resolveWallHorizontalCollision({
    x: 492,
    y: 480,
    w: 28,
    h: 64,
    vx: 250,
    wall,
  });
  assert.equal(hit.collided, true);
  assert.equal(hit.side, 1);
  assert.ok(hit.x < wall.x);
  assert.equal(hit.vx, 0);
});

test('empty ranged ammo triggers ammo resupply drop on enemy defeat', () => {
  const ammo = createInitialAmmo();
  ammo.gun = 0;
  const drop = shouldDropResupply({
    unlockedWeapons: ['knuckles', 'gun'],
    ammo,
    playerHp: 250,
    playerMaxHp: 250,
  });
  assert.equal(drop, 'ammo_pack');
});

test('stealth visibility drops to 0 when hiding inside shadow cover', () => {
  assert.equal(
    computePlayerVisibility({
      hiding: true,
      sneaking: false,
      inShadowZone: true,
      isAttackingLoudly: false,
    }),
    0
  );
  assert.equal(computeDetectionRange('ronin', 0), 0);
});

test('shield guard blocks frontal knuckles but katana/odachi/viper sai break guard', () => {
  const shieldEnemy = {
    kind: 'shield' as const,
    x: 500,
    facing: -1 as const,
    state: 'chase' as const,
  };

  const frontalKnuckles = resolveAttackDamage({
    weaponId: 'knuckles',
    comboStep: 0,
    attackerX: 440,
    playerVisibility: 1,
    enemy: shieldEnemy,
  });
  assert.equal(frontalKnuckles.blocked, true);

  const frontalOdachi = resolveAttackDamage({
    weaponId: 'odachi',
    comboStep: 0,
    attackerX: 440,
    playerVisibility: 1,
    enemy: shieldEnemy,
  });
  assert.equal(frontalOdachi.blocked, false);
  assert.equal(frontalOdachi.guardBroken, true);
});

test('8 very long progressive stages scale difficulty, length, and IQ obstacles cleanly', () => {
  assert.equal(LEVELS.length, 8);
  LEVELS.forEach((lvl) => {
    assert.ok(lvl.length >= 5200, `Stage ${lvl.stageNumber} should be a long gauntlet (>=5200px)`);
    assert.ok(lvl.hangBars.length > 0 || lvl.ropes.length > 0, `Stage ${lvl.stageNumber} should have hanging/rope traversal`);
    assert.ok(lvl.switches.length > 0, `Stage ${lvl.stageNumber} should have IQ switch obstacles`);
    assert.ok(lvl.checkpoints.length >= 2, `Stage ${lvl.stageNumber} should have checkpoints`);
  });

  const d0 = getStageDifficulty(0);
  const d7 = getStageDifficulty(7);
  assert.ok(d7.enemySpeedScale > d0.enemySpeedScale);
  assert.ok(d7.telegraphScale < d0.telegraphScale);
  assert.ok(d7.enemyDamageScale > d0.enemyDamageScale);

  assert.equal(advanceStageUnlock(0, 0, 8), 1);
  assert.equal(advanceStageUnlock(6, 7, 8), 7);
});

test('kill score, pendulum math, and pickup grab radius work cleanly', () => {
  assert.equal(
    calculateKillScore({ kind: 'ronin', combo: 0, isStealthKill: false, stageNumber: 1 }),
    120
  );
  const rest = getPendulumBladeCenter({
    pivotX: 500,
    pivotY: 200,
    length: 200,
    maxAngle: 0.8,
    speed: 2,
    phase: 0,
    time: 0,
  });
  assert.equal(Math.round(rest.x), 500);
  assert.equal(canGrabPickup(270, 500, 310, 502), true);
});
