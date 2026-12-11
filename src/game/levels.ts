import {
  Checkpoint,
  GroundPickup,
  HangBar,
  Hazard,
  IQSwitch,
  LevelConfig,
  Platform,
  PushCrate,
  ShadowZone,
  SwingRope,
  WeaponId,
} from './types';

export const GROUND_Y = 520;
export const WORLD_HEIGHT = 640;

function groundSeg(id: string, x: number, w: number, y = GROUND_Y): Platform {
  return { id, x, y, w, h: 160, kind: 'solid' };
}

function wallBlock(
  id: string,
  x: number,
  h: number,
  w = 46,
  floorY = GROUND_Y,
  climbable = true
): Platform {
  return { id, x, y: floorY - h, w, h, kind: 'wall', climbable };
}

function ironGate(id: string, x: number, h: number, gateId: string, floorY = GROUND_Y): Platform {
  return {
    id,
    x,
    y: floorY - h,
    w: 28,
    h,
    kind: 'gate',
    gateId,
    isOpen: false,
    openOffset: 0,
    baseY: floorY - h,
  };
}

function bridgeLift(id: string, x: number, y: number, w: number, gateId: string): Platform {
  return {
    id,
    x,
    y,
    w,
    h: 18,
    kind: 'bridge_lift',
    gateId,
    isOpen: false,
    openOffset: 0,
  };
}

function ledge(id: string, x: number, y: number, w: number): Platform {
  return { id, x, y, w, h: 20, kind: 'oneway' };
}

function bridge(id: string, x: number, y: number, w: number): Platform {
  return {
    id,
    x,
    y,
    w,
    h: 16,
    kind: 'collapsing',
    collapseState: 'idle',
    collapseTimer: 0,
  };
}

function mover(
  id: string,
  x: number,
  y: number,
  w: number,
  axis: 'x' | 'y',
  range: number,
  speed: number
): Platform {
  return {
    id,
    x,
    y,
    w,
    h: 18,
    kind: 'moving',
    moveAxis: axis,
    moveRange: range,
    moveSpeed: speed,
    baseX: x,
    baseY: y,
    dx: 0,
    dy: 0,
  };
}

function hangBar(id: string, x: number, y: number, w: number): HangBar {
  return { id, x, y, w };
}

function swingRope(id: string, pivotX: number, pivotY: number, length = 185): SwingRope {
  return { id, pivotX, pivotY, length, angle: 0.14, angularVel: 0 };
}

function pushCrate(id: string, x: number, floorY = GROUND_Y): PushCrate {
  return { id, x, y: floorY - 22, w: 44, h: 44, vx: 0, vy: 0, grounded: true };
}

function pressurePlate(
  id: string,
  x: number,
  targetGateId: string,
  floorY = GROUND_Y,
  hintText = 'PUSH STONE BLOCK'
): IQSwitch {
  return {
    id,
    kind: 'pressure_plate',
    x,
    y: floorY,
    w: 66,
    h: 10,
    targetGateId,
    activated: false,
    holdRequired: true,
    hintText,
  };
}

function bellTarget(
  id: string,
  x: number,
  y: number,
  targetGateId: string,
  hintText = 'STRIKE BELL'
): IQSwitch {
  return {
    id,
    kind: 'bell_target',
    x,
    y,
    w: 32,
    h: 34,
    targetGateId,
    activated: false,
    holdRequired: false,
    hintText,
  };
}

function wallLever(
  id: string,
  x: number,
  floorY: number,
  targetGateId: string,
  hintText = 'PULL LEVER'
): IQSwitch {
  return {
    id,
    kind: 'wall_lever',
    x,
    y: floorY - 38,
    w: 28,
    h: 38,
    targetGateId,
    activated: false,
    holdRequired: false,
    hintText,
  };
}

function checkpoint(id: string, x: number, floorY = GROUND_Y): Checkpoint {
  return { id, x, y: floorY, activated: false };
}

function spikes(id: string, x: number, w: number, y = GROUND_Y - 18): Hazard {
  return { id, kind: 'spikes', x, y, w, h: 18, damage: 26 };
}

function lowBeam(id: string, x: number, w: number, floorY = GROUND_Y): Hazard {
  return {
    id,
    kind: 'low_beam',
    x,
    y: floorY - 118,
    w,
    h: 72,
    damage: 22,
  };
}

function flameJet(
  id: string,
  x: number,
  w = 34,
  h = 110,
  cyclePeriod = 3.0,
  phase = 0,
  floorY = GROUND_Y
): Hazard {
  return {
    id,
    kind: 'flame_jet',
    x,
    y: floorY - h,
    w,
    h,
    cyclePeriod,
    activeRatio: 0.44,
    phase,
    damage: 28,
  };
}

function pendulum(
  id: string,
  pivotX: number,
  pivotY: number,
  length: number,
  maxAngle: number,
  speed: number,
  phase = 0
): Hazard {
  return {
    id,
    kind: 'pendulum',
    x: pivotX,
    y: pivotY + length,
    w: 44,
    h: 44,
    pivotX,
    pivotY,
    length,
    maxAngle,
    speed,
    phase,
    bladeRadius: 25,
    damage: 30,
  };
}

function cover(
  id: string,
  x: number,
  w: number,
  kind: 'bamboo' | 'pillar' | 'shrine' = 'bamboo',
  floorY = GROUND_Y
): ShadowZone {
  return { id, x, y: floorY - 146, w, h: 146, kind };
}

function weaponPickup(
  id: string,
  x: number,
  weaponId: WeaponId,
  ammoAmount: number | null,
  floorY = GROUND_Y
): GroundPickup {
  return {
    id,
    kind: 'weapon',
    x,
    y: floorY - 18,
    vx: 0,
    vy: 0,
    grounded: true,
    weaponId,
    ammoAmount,
    collected: false,
    bobPhase: x * 0.017,
  };
}

function ammoCrate(id: string, x: number, floorY = GROUND_Y): GroundPickup {
  return {
    id,
    kind: 'ammo_pack',
    x,
    y: floorY - 16,
    vx: 0,
    vy: 0,
    grounded: true,
    ammoAmount: 16,
    collected: false,
    bobPhase: x * 0.023,
  };
}

function medScroll(id: string, x: number, floorY = GROUND_Y): GroundPickup {
  return {
    id,
    kind: 'med_scroll',
    x,
    y: floorY - 16,
    vx: 0,
    vy: 0,
    grounded: true,
    ammoAmount: null,
    healAmount: 75,
    collected: false,
    bobPhase: x * 0.031,
  };
}

export const LEVELS: LevelConfig[] = [
  // =========================================================================
  // STAGE 1: Bamboo Outskirts (5,800px Epic Run)
  // Teaches: Wall-Climb, Ledge-Hang, Overhead Hang-Bar, IQ Crate+Plate Gate,
  //          Bell-Shot Bridge Puzzle, Swinging Rope, Timed Flame Jets & Boss
  // =========================================================================
  {
    index: 0,
    stageNumber: 1,
    title: 'Bamboo Outskirts',
    subtitle: 'Silent Awakening',
    difficultyLabel: 'Initiate',
    length: 5800,
    moonXRatio: 0.72,
    moonScale: 1.0,
    mistTint: '#171b22',
    accentTint: '#dc2626',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 5580,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s1_g1', -120, 1180),
      // Climbable stone wall (safe to touch & climb over!)
      wallBlock('s1_w1', 460, 128, 46),
      ledge('s1_l1', 640, 395, 175),

      // Hang-Bar Chasm #1
      groundSeg('s1_g2', 1360, 1080),
      ledge('s1_l2', 1600, 385, 180),
      // IQ Puzzle #1: Push Stone Crate onto Pressure Plate to raise Iron Gate!
      ironGate('s1_gt1', 2280, 170, 's1_gate_a'),

      // Post-gate Sneak & Flame Courtyard + Bell-Triggered Bridge!
      groundSeg('s1_g3', 2440, 820),
      wallBlock('s1_w2', 2840, 145, 48),
      ledge('s1_l3', 2920, 360, 210),
      // IQ Puzzle #2: Strike or shoot Crimson Bell to extend Shadow Bridge over Abyss!
      bridgeLift('s1_bl1', 3260, GROUND_Y, 280, 's1_bridge_b'),

      // Swinging Rope Canyon & Moving Lift
      groundSeg('s1_g4', 3540, 620),
      mover('s1_m1', 4260, 465, 130, 'x', 95, 1.35),

      // Final Temple Arena
      groundSeg('s1_g5', 4560, 1360),
      ledge('s1_l4', 4740, 390, 180),
      bridge('s1_b1', 1060, GROUND_Y, 130),
    ],
    hangBars: [
      hangBar('s1_hb1', 1120, 340, 270), // Overhead hang-bar across spike chasm!
      hangBar('s1_hb2', 2520, 330, 260), // Hang above flame jets!
    ],
    ropes: [
      swingRope('s1_rp1', 4050, 210, 195), // Swinging rope across deep canyon!
    ],
    crates: [
      pushCrate('s1_cr1', 1940), // Push onto pressure plate at 2120 to open Iron Gate!
    ],
    switches: [
      pressurePlate('s1_sw1', 2120, 's1_gate_a', GROUND_Y, 'PUSH STONE BLOCK'),
      bellTarget('s1_sw2', 3220, 305, 's1_bridge_b', 'HIT BELL FOR BRIDGE'),
    ],
    checkpoints: [
      checkpoint('s1_cp1', 1440),
      checkpoint('s1_cp2', 3620),
    ],
    hazards: [
      spikes('s1_sp1', 1065, 290, GROUND_Y + 26),
      lowBeam('s1_lb1', 1480, 165),
      flameJet('s1_fj1', 2610, 36, 118, 2.9, 0),
      flameJet('s1_fj2', 2730, 36, 118, 2.9, 1.45),
      pendulum('s1_p1', 4660, 190, 240, 0.72, 2.0, 0),
    ],
    shadowZones: [
      cover('s1_c1', 330, 105, 'bamboo'),
      cover('s1_c2', 1760, 110, 'pillar'),
      cover('s1_c3', 3760, 115, 'shrine'),
      cover('s1_c4', 4940, 115, 'bamboo'),
    ],
    pickups: [
      weaponPickup('s1_pk1', 260, 'knives', null),
      weaponPickup('s1_pk2', 1680, 'katana', null, 385),
      weaponPickup('s1_pk3', 3020, 'shuriken', 22, 360),
      weaponPickup('s1_pk4', 4830, 'nunchaku', null, 390),
      ammoCrate('s1_am1', 3160),
      ammoCrate('s1_am2', 4640),
      medScroll('s1_md1', 2490),
      medScroll('s1_md2', 4830, 390),
    ],
    enemies: [
      { kind: 'ronin', name: 'Shadow Ronin', x: 640, y: GROUND_Y - 33, patrolMinX: 540, patrolMaxX: 880, hp: 70 },
      { kind: 'ronin', name: 'Gate Scout', x: 1810, y: GROUND_Y - 33, patrolMinX: 1680, patrolMaxX: 1920, hp: 80 },
      { kind: 'marksman', name: 'Wall Archer', x: 3020, y: 360 - 33, patrolMinX: 2940, patrolMaxX: 3100, hp: 62 },
      { kind: 'shield', name: 'Temple Guard', x: 3860, y: GROUND_Y - 33, patrolMinX: 3720, patrolMaxX: 3980, hp: 105 },
      { kind: 'assassin', name: 'Bamboo Stalker', x: 4860, y: GROUND_Y - 33, patrolMinX: 4720, patrolMaxX: 5020, hp: 92 },
      { kind: 'ronin', name: 'Outskirts Captain', x: 5320, y: GROUND_Y - 33, patrolMinX: 5120, patrolMaxX: 5480, hp: 175, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 2: Crimson Courtyard (6,200px)
  // =========================================================================
  {
    index: 1,
    stageNumber: 2,
    title: 'Crimson Courtyard',
    subtitle: 'Iron & Ash',
    difficultyLabel: 'Shadow',
    length: 6200,
    moonXRatio: 0.66,
    moonScale: 1.1,
    mistTint: '#1b161b',
    accentTint: '#dc2626',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 5980,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s2_g1', -120, 1280),
      wallBlock('s2_w1', 500, 145, 48),
      ledge('s2_l1', 760, 385, 190),

      // Overhead Hang + Wall Lever IQ Puzzle #1
      groundSeg('s2_g2', 1380, 1340),
      wallBlock('s2_w2', 1840, 160, 48),
      ledge('s2_l2', 1940, 330, 200),
      ironGate('s2_gt1', 2460, 180, 's2_gate_a'),

      // Double Rope Chasm & Crate Bridge
      groundSeg('s2_g3', 2840, 1180),
      ironGate('s2_gt2', 3860, 175, 's2_gate_b'),
      ledge('s2_l3', 3180, 385, 195),

      // Elevated Moving Lifts + Bell Bridge
      mover('s2_m1', 4200, 470, 125, 'y', 85, 1.55),
      groundSeg('s2_g4', 4460, 1840),
      wallBlock('s2_w3', 4880, 130, 48),
      ledge('s2_l4', 5020, 370, 210),
    ],
    hangBars: [
      hangBar('s2_hb1', 1100, 330, 310),
      hangBar('s2_hb2', 2160, 310, 270),
    ],
    ropes: [
      swingRope('s2_rp1', 2690, 200, 195),
      swingRope('s2_rp2', 4110, 195, 190),
    ],
    crates: [
      pushCrate('s2_cr1', 3520),
    ],
    switches: [
      wallLever('s2_sw1', 2020, 330, 's2_gate_a', 'PULL ROOF LEVER'),
      pressurePlate('s2_sw2', 3710, 's2_gate_b', GROUND_Y, 'CRATE WEIGHT GATE'),
    ],
    checkpoints: [
      checkpoint('s2_cp1', 1480),
      checkpoint('s2_cp2', 4540),
    ],
    hazards: [
      spikes('s2_sp1', 1160, 220, GROUND_Y + 26),
      flameJet('s2_fj1', 1580, 36, 120, 2.7, 0),
      flameJet('s2_fj2', 1720, 36, 120, 2.7, 1.35),
      pendulum('s2_p1', 3060, 185, 250, 0.82, 2.25, 0.4),
      lowBeam('s2_lb1', 4620, 190),
      pendulum('s2_p2', 5260, 185, 250, 0.85, 2.35, 1.8),
    ],
    shadowZones: [
      cover('s2_c1', 320, 110, 'pillar'),
      cover('s2_c2', 2920, 110, 'shrine'),
      cover('s2_c3', 4740, 115, 'bamboo'),
    ],
    pickups: [
      weaponPickup('s2_pk1', 280, 'knives', null),
      weaponPickup('s2_pk2', 850, 'katana', null, 385),
      weaponPickup('s2_pk3', 2060, 'gun', 14, 330),
      weaponPickup('s2_pk4', 3260, 'kunai_blade', null, 385),
      weaponPickup('s2_pk5', 5120, 'shuriken', 22, 370),
      ammoCrate('s2_am1', 2960),
      ammoCrate('s2_am2', 4940),
      medScroll('s2_md1', 3300, 385),
      medScroll('s2_md2', 5160, 370),
    ],
    enemies: [
      { kind: 'ronin', name: 'Courtyard Ronin', x: 690, y: GROUND_Y - 33, patrolMinX: 580, patrolMaxX: 960, hp: 82 },
      { kind: 'shield', name: 'Iron Shield', x: 1640, y: GROUND_Y - 33, patrolMinX: 1500, patrolMaxX: 1790, hp: 115 },
      { kind: 'marksman', name: 'Roof Sniper', x: 2040, y: 330 - 33, patrolMinX: 1960, patrolMaxX: 2110, hp: 68 },
      { kind: 'assassin', name: 'Ash Stalker', x: 3240, y: GROUND_Y - 33, patrolMinX: 3060, patrolMaxX: 3440, hp: 96 },
      { kind: 'shield', name: 'Gate Warden', x: 4760, y: GROUND_Y - 33, patrolMinX: 4620, patrolMaxX: 4840, hp: 120 },
      { kind: 'marksman', name: 'Tower Archer', x: 5120, y: 370 - 33, patrolMinX: 5040, patrolMaxX: 5200, hp: 72 },
      { kind: 'boss', name: 'Kurogane Warden', x: 5680, y: GROUND_Y - 40, patrolMinX: 5440, patrolMaxX: 5880, hp: 235, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 3: Pendulum Spire (6,600px)
  // =========================================================================
  {
    index: 2,
    stageNumber: 3,
    title: 'Pendulum Spire',
    subtitle: 'Blades in the Fog',
    difficultyLabel: 'Assassin',
    length: 6600,
    moonXRatio: 0.78,
    moonScale: 1.2,
    mistTint: '#141920',
    accentTint: '#dc2626',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 6380,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s3_g1', -120, 1180),
      wallBlock('s3_w1', 520, 165, 48),
      ledge('s3_l1', 640, 355, 190),

      // Vertical Chimney Wall-Climb + Bell Gate IQ Section
      groundSeg('s3_g2', 1360, 1340),
      wallBlock('s3_w2', 1780, 190, 44),
      wallBlock('s3_w3', 1940, 190, 44), // Wall-jump chimney shaft!
      ledge('s3_l2', 1800, 305, 190),
      ironGate('s3_gt1', 2520, 180, 's3_gate_a'),

      // Retractable Bridge + Rope Gauntlet
      bridgeLift('s3_bl1', 2700, GROUND_Y, 300, 's3_bridge_b'),
      groundSeg('s3_g3', 3000, 1280),
      mover('s3_m1', 4420, 470, 130, 'x', 110, 1.55),
      mover('s3_m2', 4790, 420, 125, 'y', 85, 1.6),

      // Spire Summit
      groundSeg('s3_g4', 5060, 1660),
      ledge('s3_l3', 5340, 380, 210),
    ],
    hangBars: [
      hangBar('s3_hb1', 1080, 330, 310),
      hangBar('s3_hb2', 3320, 320, 340),
    ],
    ropes: [
      swingRope('s3_rp1', 4320, 195, 190),
      swingRope('s3_rp2', 4940, 185, 190),
    ],
    crates: [
      pushCrate('s3_cr1', 3760),
    ],
    switches: [
      bellTarget('s3_sw1', 2120, 290, 's3_gate_a', 'SHOOT/HIT CHIMNEY BELL'),
      wallLever('s3_sw2', 2620, GROUND_Y, 's3_bridge_b', 'EXTEND ABYSS BRIDGE'),
    ],
    checkpoints: [
      checkpoint('s3_cp1', 1450),
      checkpoint('s3_cp2', 3120),
      checkpoint('s3_cp3', 5160),
    ],
    hazards: [
      spikes('s3_sp1', 1060, 300, GROUND_Y + 26),
      pendulum('s3_p1', 1590, 180, 255, 0.85, 2.3, 0),
      flameJet('s3_fj1', 3390, 38, 125, 2.5, 0),
      flameJet('s3_fj2', 3510, 38, 125, 2.5, 0.8),
      flameJet('s3_fj3', 3630, 38, 125, 2.5, 1.6),
      pendulum('s3_p2', 4010, 175, 260, 0.88, 2.4, 1.1),
      pendulum('s3_p3', 5540, 180, 255, 0.9, 2.5, 2.1),
    ],
    shadowZones: [
      cover('s3_c1', 300, 110, 'bamboo'),
      cover('s3_c2', 3180, 115, 'pillar'),
      cover('s3_c3', 5240, 120, 'shrine'),
    ],
    pickups: [
      weaponPickup('s3_pk1', 260, 'nunchaku', null),
      weaponPickup('s3_pk2', 730, 'katana', null, 355),
      weaponPickup('s3_pk3', 1890, 'shuriken', 24, 305),
      weaponPickup('s3_pk4', 3240, 'kunai_bomb', 10),
      weaponPickup('s3_pk5', 5430, 'shotgun', 10, 380),
      ammoCrate('s3_am1', 2380),
      ammoCrate('s3_am2', 3920),
      ammoCrate('s3_am3', 5280),
      medScroll('s3_md1', 3100),
      medScroll('s3_md2', 5480, 380),
    ],
    enemies: [
      { kind: 'assassin', name: 'Fog Assassin', x: 860, y: GROUND_Y - 33, patrolMinX: 740, patrolMaxX: 1000, hp: 96 },
      { kind: 'marksman', name: 'Spire Marksman', x: 1890, y: 305 - 33, patrolMinX: 1820, patrolMaxX: 1960, hp: 74 },
      { kind: 'shield', name: 'Blade Guard', x: 2320, y: GROUND_Y - 33, patrolMinX: 2140, patrolMaxX: 2450, hp: 128 },
      { kind: 'ronin', name: 'Flame Ronin', x: 3900, y: GROUND_Y - 33, patrolMinX: 3740, patrolMaxX: 4140, hp: 102 },
      { kind: 'assassin', name: 'Mist Twin', x: 5360, y: GROUND_Y - 33, patrolMinX: 5200, patrolMaxX: 5540, hp: 108 },
      { kind: 'marksman', name: 'Spire Sniper', x: 5440, y: 380 - 33, patrolMinX: 5360, patrolMaxX: 5520, hp: 78 },
      { kind: 'boss', name: 'Kagerou Phantom', x: 6060, y: GROUND_Y - 40, patrolMinX: 5820, patrolMaxX: 6260, hp: 280, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 4: Iron Fortress (7,000px)
  // =========================================================================
  {
    index: 3,
    stageNumber: 4,
    title: 'Iron Fortress',
    subtitle: 'No Mercy in Silence',
    difficultyLabel: 'Master',
    length: 7000,
    moonXRatio: 0.56,
    moonScale: 1.25,
    mistTint: '#1c1416',
    accentTint: '#dc2626',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 6780,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s4_g1', -120, 1340),
      wallBlock('s4_w1', 560, 155, 50),
      ledge('s4_l1', 740, 365, 210),

      // Fortress Gatehouse (IQ Crate + Overhead Sniper Shielding)
      groundSeg('s4_g2', 1520, 1560),
      ironGate('s4_gt1', 2920, 185, 's4_gate_a'),
      ledge('s4_l2', 2020, 370, 220),
      wallBlock('s4_w2', 2420, 140, 48),

      // Rope & Moving Lift Inner Keep
      groundSeg('s4_g3', 3240, 1320),
      bridgeLift('s4_bl1', 4560, GROUND_Y, 320, 's4_bridge_b'),
      mover('s4_m1', 5020, 460, 130, 'x', 110, 1.65),

      // Fortress Inner Sanctum
      groundSeg('s4_g4', 5340, 1780),
      wallBlock('s4_w3', 5680, 150, 48),
      ledge('s4_l3', 5800, 365, 220),
    ],
    hangBars: [
      hangBar('s4_hb1', 1240, 325, 310),
      hangBar('s4_hb2', 3500, 315, 360),
    ],
    ropes: [
      swingRope('s4_rp1', 3100, 195, 195),
      swingRope('s4_rp2', 5240, 190, 190),
    ],
    crates: [
      pushCrate('s4_cr1', 2580),
    ],
    switches: [
      pressurePlate('s4_sw1', 2760, 's4_gate_a', GROUND_Y, 'HOLD IRON PORTCULLIS'),
      bellTarget('s4_sw2', 4480, 290, 's4_bridge_b', 'RING WAR BELL'),
    ],
    checkpoints: [
      checkpoint('s4_cp1', 1600),
      checkpoint('s4_cp2', 3320),
      checkpoint('s4_cp3', 5420),
    ],
    hazards: [
      spikes('s4_sp1', 1220, 300, GROUND_Y + 26),
      lowBeam('s4_lb1', 1760, 210),
      flameJet('s4_fj1', 3580, 38, 128, 2.4, 0),
      flameJet('s4_fj2', 3740, 38, 128, 2.4, 1.2),
      pendulum('s4_p1', 4160, 175, 260, 0.9, 2.5, 0),
      pendulum('s4_p2', 5960, 175, 260, 0.92, 2.6, 1.5),
    ],
    shadowZones: [
      cover('s4_c1', 340, 110, 'pillar'),
      cover('s4_c2', 2180, 120, 'shrine'),
      cover('s4_c3', 3920, 115, 'bamboo'),
      cover('s4_c4', 5500, 120, 'pillar'),
    ],
    pickups: [
      weaponPickup('s4_pk1', 270, 'kunai_blade', null),
      weaponPickup('s4_pk2', 840, 'odachi', null, 365),
      weaponPickup('s4_pk3', 2120, 'gun', 16, 370),
      weaponPickup('s4_pk4', 3420, 'shotgun', 10),
      weaponPickup('s4_pk5', 5900, 'kunai_bomb', 10, 365),
      ammoCrate('s4_am1', 2680),
      ammoCrate('s4_am2', 4320),
      ammoCrate('s4_am3', 5580),
      medScroll('s4_md1', 3300),
      medScroll('s4_md2', 5860, 365),
    ],
    enemies: [
      { kind: 'shield', name: 'Fortress Guard', x: 960, y: GROUND_Y - 33, patrolMinX: 800, patrolMaxX: 1120, hp: 138 },
      { kind: 'marksman', name: 'Rampart Sniper', x: 2120, y: 370 - 33, patrolMinX: 2040, patrolMaxX: 2210, hp: 78 },
      { kind: 'assassin', name: 'Iron Stalker', x: 2320, y: GROUND_Y - 33, patrolMinX: 2180, patrolMaxX: 2400, hp: 112 },
      { kind: 'ronin', name: 'Crimson Blade', x: 3980, y: GROUND_Y - 33, patrolMinX: 3840, patrolMaxX: 4160, hp: 115 },
      { kind: 'shield', name: 'Keep Sentinel', x: 4320, y: GROUND_Y - 33, patrolMinX: 4200, patrolMaxX: 4460, hp: 145 },
      { kind: 'assassin', name: 'Shadow Executioner', x: 5840, y: GROUND_Y - 33, patrolMinX: 5740, patrolMaxX: 6040, hp: 120 },
      { kind: 'boss', name: 'Shogun Tetsuo', x: 6440, y: GROUND_Y - 40, patrolMinX: 6180, patrolMaxX: 6660, hp: 340, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 5: Misty Aqueduct (7,400px)
  // =========================================================================
  {
    index: 4,
    stageNumber: 5,
    title: 'Misty Aqueduct',
    subtitle: 'Crossing the Chasm',
    difficultyLabel: 'Vanguard',
    length: 7400,
    moonXRatio: 0.7,
    moonScale: 1.25,
    mistTint: '#111821',
    accentTint: '#dc2626',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 7180,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s5_g1', -120, 1180),
      wallBlock('s5_w1', 500, 170, 48),
      ledge('s5_l1', 640, 355, 200),

      // Multi-Lift Aqueduct Span
      mover('s5_m1', 1200, 470, 130, 'x', 110, 1.55),
      groundSeg('s5_g2', 1520, 1480),
      ironGate('s5_gt1', 2840, 185, 's5_gate_a'),
      wallBlock('s5_w2', 2220, 180, 44),
      wallBlock('s5_w3', 2380, 180, 44),
      ledge('s5_l2', 2240, 315, 200),

      // Rope & Collapsing Bridge Canal
      bridge('s5_b1', 3000, GROUND_Y, 150),
      groundSeg('s5_g3', 3320, 1460),
      bridgeLift('s5_bl1', 4780, GROUND_Y, 320, 's5_bridge_b'),
      mover('s5_m2', 5240, 445, 130, 'y', 95, 1.65),

      // Aqueduct Boss Citadel
      groundSeg('s5_g4', 5560, 1960),
      ledge('s5_l3', 5920, 370, 210),
    ],
    hangBars: [
      hangBar('s5_hb1', 1760, 325, 340),
      hangBar('s5_hb2', 3680, 315, 380),
    ],
    ropes: [
      swingRope('s5_rp1', 3180, 195, 195),
      swingRope('s5_rp2', 5430, 190, 195),
    ],
    crates: [
      pushCrate('s5_cr1', 4160),
    ],
    switches: [
      wallLever('s5_sw1', 2330, 315, 's5_gate_a', 'OPEN SLUICE GATE'),
      pressurePlate('s5_sw2', 4360, 's5_bridge_b', GROUND_Y, 'EXTEND CANAL BRIDGE'),
    ],
    checkpoints: [
      checkpoint('s5_cp1', 1600),
      checkpoint('s5_cp2', 3420),
      checkpoint('s5_cp3', 5660),
    ],
    hazards: [
      flameJet('s5_fj1', 1840, 38, 128, 2.3, 0),
      flameJet('s5_fj2', 1980, 38, 128, 2.3, 1.15),
      flameJet('s5_fj3', 3760, 38, 128, 2.2, 0),
      flameJet('s5_fj4', 3920, 38, 128, 2.2, 1.1),
      pendulum('s5_p1', 4560, 175, 265, 0.92, 2.6, 0),
      pendulum('s5_p2', 6220, 175, 265, 0.95, 2.7, 1.6),
    ],
    shadowZones: [
      cover('s5_c1', 320, 110, 'bamboo'),
      cover('s5_c2', 3500, 115, 'shrine'),
      cover('s5_c3', 5760, 120, 'pillar'),
    ],
    pickups: [
      weaponPickup('s5_pk1', 260, 'knives', null),
      weaponPickup('s5_pk2', 740, 'katana', null, 355),
      weaponPickup('s5_pk3', 2340, 'shotgun', 12, 315),
      weaponPickup('s5_pk4', 3580, 'kunai_bomb', 10),
      weaponPickup('s5_pk5', 6020, 'odachi', null, 370),
      ammoCrate('s5_am1', 2680),
      ammoCrate('s5_am2', 4480),
      ammoCrate('s5_am3', 5840),
      medScroll('s5_md1', 3460),
      medScroll('s5_md2', 6060, 370),
    ],
    enemies: [
      { kind: 'ronin', name: 'Canal Ronin', x: 880, y: GROUND_Y - 33, patrolMinX: 740, patrolMaxX: 1020, hp: 110 },
      { kind: 'marksman', name: 'Aqueduct Sniper', x: 2340, y: 315 - 33, patrolMinX: 2260, patrolMaxX: 2420, hp: 82 },
      { kind: 'shield', name: 'Sluice Warden', x: 2660, y: GROUND_Y - 33, patrolMinX: 2480, patrolMaxX: 2790, hp: 155 },
      { kind: 'assassin', name: 'Mist Blade', x: 4060, y: GROUND_Y - 33, patrolMinX: 3960, patrolMaxX: 4220, hp: 124 },
      { kind: 'marksman', name: 'Citadel Archer', x: 6020, y: 370 - 33, patrolMinX: 5940, patrolMaxX: 6100, hp: 86 },
      { kind: 'shield', name: 'Iron Vanguard', x: 6360, y: GROUND_Y - 33, patrolMinX: 6200, patrolMaxX: 6500, hp: 162 },
      { kind: 'boss', name: 'Mizukage Admiral', x: 6820, y: GROUND_Y - 40, patrolMinX: 6560, patrolMaxX: 7060, hp: 385, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 6: Obsidian Pagoda (7,800px)
  // =========================================================================
  {
    index: 5,
    stageNumber: 6,
    title: 'Obsidian Pagoda',
    subtitle: 'Edge of the Odachi',
    difficultyLabel: 'Ronin Lord',
    length: 7800,
    moonXRatio: 0.45,
    moonScale: 1.32,
    mistTint: '#1a1219',
    accentTint: '#ef4444',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 7580,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s6_g1', -120, 1280),
      wallBlock('s6_w1', 540, 175, 48),
      ledge('s6_l1', 680, 345, 210),

      // Twin Bell Tower IQ Gauntlet
      groundSeg('s6_g2', 1480, 1660),
      ironGate('s6_gt1', 2980, 190, 's6_gate_a'),
      ledge('s6_l2', 2080, 355, 220),
      wallBlock('s6_w2', 2520, 165, 48),

      // High Pagoda Rafters & Ropes
      groundSeg('s6_g3', 3460, 1620),
      ironGate('s6_gt2', 4920, 190, 's6_gate_b'),
      mover('s6_m1', 5240, 455, 130, 'x', 120, 1.75),
      mover('s6_m2', 5660, 415, 125, 'y', 95, 1.75),

      // Pagoda Pinnacle
      groundSeg('s6_g4', 5980, 1940),
      wallBlock('s6_w3', 6320, 155, 48),
      ledge('s6_l3', 6480, 355, 220),
    ],
    hangBars: [
      hangBar('s6_hb1', 1180, 320, 330),
      hangBar('s6_hb2', 3760, 310, 390),
    ],
    ropes: [
      swingRope('s6_rp1', 3220, 190, 195),
      swingRope('s6_rp2', 5120, 190, 195),
      swingRope('s6_rp3', 5860, 185, 195),
    ],
    crates: [
      pushCrate('s6_cr1', 4520),
    ],
    switches: [
      bellTarget('s6_sw1', 2740, 275, 's6_gate_a', 'STRIKE PAGODA BELL'),
      pressurePlate('s6_sw2', 4740, 's6_gate_b', GROUND_Y, 'OPEN INNER SHRINE'),
    ],
    checkpoints: [
      checkpoint('s6_cp1', 1560),
      checkpoint('s6_cp2', 3540),
      checkpoint('s6_cp3', 6060),
    ],
    hazards: [
      spikes('s6_sp1', 1160, 320, GROUND_Y + 26),
      lowBeam('s6_lb1', 1780, 210),
      flameJet('s6_fj1', 3840, 38, 130, 2.2, 0),
      flameJet('s6_fj2', 3990, 38, 130, 2.2, 0.7),
      flameJet('s6_fj3', 4140, 38, 130, 2.2, 1.4),
      pendulum('s6_p1', 4320, 175, 265, 0.94, 2.65, 0),
      pendulum('s6_p2', 6660, 175, 265, 0.96, 2.75, 1.4),
    ],
    shadowZones: [
      cover('s6_c1', 310, 110, 'shrine'),
      cover('s6_c2', 2240, 115, 'pillar'),
      cover('s6_c3', 3600, 115, 'bamboo'),
      cover('s6_c4', 6140, 120, 'shrine'),
    ],
    pickups: [
      weaponPickup('s6_pk1', 270, 'nunchaku', null),
      weaponPickup('s6_pk2', 780, 'odachi', null, 345),
      weaponPickup('s6_pk3', 2180, 'gun', 18, 355),
      weaponPickup('s6_pk4', 3660, 'shotgun', 12),
      weaponPickup('s6_pk5', 6580, 'kunai_bomb', 12, 355),
      ammoCrate('s6_am1', 2660),
      ammoCrate('s6_am2', 4420),
      ammoCrate('s6_am3', 6220),
      medScroll('s6_md1', 3520),
      medScroll('s6_md2', 6540, 355),
    ],
    enemies: [
      { kind: 'assassin', name: 'Pagoda Ghost', x: 940, y: GROUND_Y - 33, patrolMinX: 780, patrolMaxX: 1120, hp: 126 },
      { kind: 'shield', name: 'Obsidian Guard', x: 2140, y: GROUND_Y - 33, patrolMinX: 2000, patrolMaxX: 2380, hp: 168 },
      { kind: 'marksman', name: 'Eaves Sniper', x: 2180, y: 355 - 33, patrolMinX: 2100, patrolMaxX: 2260, hp: 88 },
      { kind: 'ronin', name: 'Odachi Master', x: 4320, y: GROUND_Y - 33, patrolMinX: 4160, patrolMaxX: 4500, hp: 138 },
      { kind: 'assassin', name: 'Crimson Viper', x: 6440, y: GROUND_Y - 33, patrolMinX: 6360, patrolMaxX: 6680, hp: 136 },
      { kind: 'marksman', name: 'Spire Gunner', x: 6580, y: 355 - 33, patrolMinX: 6500, patrolMaxX: 6660, hp: 92 },
      { kind: 'boss', name: 'Daimyo Kuroda', x: 7200, y: GROUND_Y - 40, patrolMinX: 6920, patrolMaxX: 7460, hp: 440, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 7: Demon Bridge (8,200px)
  // =========================================================================
  {
    index: 6,
    stageNumber: 7,
    title: 'Demon Bridge',
    subtitle: 'Chains Over the Abyss',
    difficultyLabel: 'Nightmare',
    length: 8200,
    moonXRatio: 0.75,
    moonScale: 1.4,
    mistTint: '#1f1014',
    accentTint: '#ef4444',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 7980,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s7_g1', -120, 1220),
      wallBlock('s7_w1', 500, 180, 48),
      ledge('s7_l1', 640, 340, 200),

      // Collapsing Demon Span + Rope Sequence
      bridge('s7_b1', 1100, GROUND_Y, 150),
      groundSeg('s7_g2', 1420, 1680),
      wallBlock('s7_w2', 2060, 195, 44),
      wallBlock('s7_w3', 2220, 195, 44),
      ledge('s7_l2', 2080, 305, 200),
      ironGate('s7_gt1', 2920, 195, 's7_gate_a'),

      // Retractable Chain Bridge + Moving Lift Gauntlet
      bridgeLift('s7_bl1', 3100, GROUND_Y, 340, 's7_bridge_b'),
      groundSeg('s7_g3', 3440, 1740),
      ironGate('s7_gt2', 5020, 195, 's7_gate_c'),
      mover('s7_m1', 5400, 460, 130, 'x', 120, 1.85),
      mover('s7_m2', 5860, 410, 125, 'y', 100, 1.85),

      // Demon Bridge Citadel
      groundSeg('s7_g4', 6220, 2100),
      ledge('s7_l3', 6660, 355, 220),
    ],
    hangBars: [
      hangBar('s7_hb1', 1620, 315, 360),
      hangBar('s7_hb2', 3780, 310, 420),
    ],
    ropes: [
      swingRope('s7_rp1', 1290, 190, 195),
      swingRope('s7_rp2', 5240, 185, 195),
      swingRope('s7_rp3', 6080, 185, 195),
    ],
    crates: [
      pushCrate('s7_cr1', 4620),
    ],
    switches: [
      wallLever('s7_sw1', 2170, 305, 's7_gate_a', 'UNLOCK BRIDGE GATE'),
      bellTarget('s7_sw2', 2990, 285, 's7_bridge_b', 'SUMMON CHAIN BRIDGE'),
      pressurePlate('s7_sw3', 4840, 's7_gate_c', GROUND_Y, 'CRATE COUNTERWEIGHT'),
    ],
    checkpoints: [
      checkpoint('s7_cp1', 1500),
      checkpoint('s7_cp2', 3540),
      checkpoint('s7_cp3', 6320),
    ],
    hazards: [
      flameJet('s7_fj1', 1700, 38, 132, 2.1, 0),
      flameJet('s7_fj2', 1860, 38, 132, 2.1, 1.05),
      flameJet('s7_fj3', 3860, 38, 132, 2.0, 0),
      flameJet('s7_fj4', 4020, 38, 132, 2.0, 0.65),
      flameJet('s7_fj5', 4180, 38, 132, 2.0, 1.3),
      pendulum('s7_p1', 4420, 170, 270, 0.96, 2.75, 0),
      pendulum('s7_p2', 6920, 170, 270, 0.98, 2.85, 1.5),
    ],
    shadowZones: [
      cover('s7_c1', 300, 110, 'pillar'),
      cover('s7_c2', 3600, 115, 'shrine'),
      cover('s7_c3', 6420, 120, 'bamboo'),
    ],
    pickups: [
      weaponPickup('s7_pk1', 260, 'kunai_blade', null),
      weaponPickup('s7_pk2', 740, 'odachi', null, 340),
      weaponPickup('s7_pk3', 2170, 'shotgun', 14, 305),
      weaponPickup('s7_pk4', 3680, 'gun', 20),
      weaponPickup('s7_pk5', 6760, 'kunai_bomb', 12, 355),
      ammoCrate('s7_am1', 2680),
      ammoCrate('s7_am2', 4520),
      ammoCrate('s7_am3', 6540),
      medScroll('s7_md1', 3500),
      medScroll('s7_md2', 6720, 355),
    ],
    enemies: [
      { kind: 'assassin', name: 'Abyss Runner', x: 880, y: GROUND_Y - 33, patrolMinX: 720, patrolMaxX: 1020, hp: 138 },
      { kind: 'shield', name: 'Demon Guard', x: 2560, y: GROUND_Y - 33, patrolMinX: 2380, patrolMaxX: 2820, hp: 185 },
      { kind: 'marksman', name: 'Chain Sniper', x: 2170, y: 305 - 33, patrolMinX: 2090, patrolMaxX: 2250, hp: 96 },
      { kind: 'ronin', name: 'Hellblade Ronin', x: 4380, y: GROUND_Y - 33, patrolMinX: 4220, patrolMaxX: 4580, hp: 148 },
      { kind: 'shield', name: 'Bridge Titan', x: 6620, y: GROUND_Y - 33, patrolMinX: 6460, patrolMaxX: 6820, hp: 192 },
      { kind: 'assassin', name: 'Nightmare Twin', x: 7060, y: GROUND_Y - 33, patrolMinX: 6860, patrolMaxX: 7240, hp: 148 },
      { kind: 'boss', name: 'Oni Bridgekeeper', x: 7580, y: GROUND_Y - 40, patrolMinX: 7300, patrolMaxX: 7860, hp: 520, isBoss: true },
    ],
  },

  // =========================================================================
  // STAGE 8: Eclipse Sanctum (8,600px Grandmaster Finale!)
  // =========================================================================
  {
    index: 7,
    stageNumber: 8,
    title: 'Eclipse Sanctum',
    subtitle: 'Blood Moon Finale',
    difficultyLabel: 'Grandmaster',
    length: 8600,
    moonXRatio: 0.5,
    moonScale: 1.55,
    mistTint: '#240d11',
    accentTint: '#ef4444',
    spawnX: 110,
    spawnY: GROUND_Y - 32,
    exitX: 8380,
    exitY: GROUND_Y,
    platforms: [
      groundSeg('s8_g1', -120, 1260),
      wallBlock('s8_w1', 520, 185, 48),
      ledge('s8_l1', 660, 335, 210),

      // Blood Moon Vertical Ascent & IQ Bell Gate
      groundSeg('s8_g2', 1480, 1780),
      wallBlock('s8_w2', 2140, 200, 44),
      wallBlock('s8_w3', 2300, 200, 44),
      ledge('s8_l2', 2160, 300, 210),
      ironGate('s8_gt1', 3100, 200, 's8_gate_a'),

      // Double Rope Chasm & Crate Counterweight Gate
      bridgeLift('s8_bl1', 3260, GROUND_Y, 340, 's8_bridge_b'),
      groundSeg('s8_g3', 3600, 1860),
      ironGate('s8_gt2', 5300, 200, 's8_gate_c'),
      mover('s8_m1', 5680, 455, 130, 'x', 130, 1.95),
      mover('s8_m2', 6160, 405, 125, 'y', 105, 1.95),

      // Eclipse Throne Arena
      groundSeg('s8_g4', 6540, 2180),
      wallBlock('s8_w4', 6880, 165, 48),
      ledge('s8_l3', 7040, 350, 230),
    ],
    hangBars: [
      hangBar('s8_hb1', 1180, 315, 340),
      hangBar('s8_hb2', 3920, 305, 440),
    ],
    ropes: [
      swingRope('s8_rp1', 5520, 185, 195),
      swingRope('s8_rp2', 6380, 185, 195),
    ],
    crates: [
      pushCrate('s8_cr1', 4900),
    ],
    switches: [
      wallLever('s8_sw1', 2260, 300, 's8_gate_a', 'BREAK BLOOD SEAL'),
      bellTarget('s8_sw2', 3180, 280, 's8_bridge_b', 'RING ECLIPSE BELL'),
      pressurePlate('s8_sw3', 5120, 's8_gate_c', GROUND_Y, 'OPEN THRONE GATE'),
    ],
    checkpoints: [
      checkpoint('s8_cp1', 1580),
      checkpoint('s8_cp2', 3700),
      checkpoint('s8_cp3', 6640),
    ],
    hazards: [
      spikes('s8_sp1', 1140, 340, GROUND_Y + 26),
      lowBeam('s8_lb1', 1780, 220),
      flameJet('s8_fj1', 4000, 38, 135, 1.95, 0),
      flameJet('s8_fj2', 4160, 38, 135, 1.95, 0.65),
      flameJet('s8_fj3', 4320, 38, 135, 1.95, 1.3),
      pendulum('s8_p1', 4620, 170, 270, 0.98, 2.85, 0),
      pendulum('s8_p2', 7240, 170, 270, 1.0, 2.95, 1.5),
    ],
    shadowZones: [
      cover('s8_c1', 310, 110, 'shrine'),
      cover('s8_c2', 3760, 120, 'pillar'),
      cover('s8_c3', 6720, 120, 'shrine'),
    ],
    pickups: [
      weaponPickup('s8_pk1', 260, 'nunchaku', null),
      weaponPickup('s8_pk2', 760, 'odachi', null, 335),
      weaponPickup('s8_pk3', 2260, 'shotgun', 14, 300),
      weaponPickup('s8_pk4', 3820, 'gun', 22),
      weaponPickup('s8_pk5', 7140, 'kunai_bomb', 14, 350),
      ammoCrate('s8_am1', 2780),
      ammoCrate('s8_am2', 4780),
      ammoCrate('s8_am3', 6820),
      medScroll('s8_md1', 3680),
      medScroll('s8_md2', 7100, 350),
    ],
    enemies: [
      { kind: 'assassin', name: 'Eclipse Fang', x: 920, y: GROUND_Y - 33, patrolMinX: 760, patrolMaxX: 1100, hp: 150 },
      { kind: 'shield', name: 'Blood Phalanx', x: 2680, y: GROUND_Y - 33, patrolMinX: 2480, patrolMaxX: 2980, hp: 205 },
      { kind: 'marksman', name: 'Sanctum Sniper', x: 2260, y: 300 - 33, patrolMinX: 2180, patrolMaxX: 2340, hp: 104 },
      { kind: 'ronin', name: 'Shadow Warlord', x: 4540, y: GROUND_Y - 33, patrolMinX: 4380, patrolMaxX: 4760, hp: 165 },
      { kind: 'shield', name: 'Throne Sentinel', x: 7020, y: GROUND_Y - 33, patrolMinX: 6940, patrolMaxX: 7260, hp: 215 },
      { kind: 'assassin', name: 'Blood Phantom', x: 7400, y: GROUND_Y - 33, patrolMinX: 7220, patrolMaxX: 7580, hp: 162 },
      { kind: 'boss', name: 'Lord Yami (Eclipse)', x: 7960, y: GROUND_Y - 40, patrolMinX: 7640, patrolMaxX: 8260, hp: 620, isBoss: true },
    ],
  },
];
