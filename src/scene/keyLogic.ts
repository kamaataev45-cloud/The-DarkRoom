import { ColliderBox, OrientedBox2D } from './types';

export const TOTAL_KEYS = 10;
export const KEY_PICKUP_RADIUS = 0.96; // strictly within 0.85–1.05 m horizontal distance

export type KeyWallNormal = '-x' | '+x' | '-z' | '+z';

export interface KeyPlacementSpec {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  orientation: 'flat' | 'wall';
  rotationY: number;
  /** Where the key is mounted ('apartment' by default for backward compatibility). */
  location?: 'apartment' | 'stairwell';
  /** Stairwell/building floor number (3 = apartment). */
  floor?: 1 | 3 | 5;
  /** Floor standing Y level used to gate pickup vertically across stories. */
  floorY?: number;
  /** Inward wall normal direction for hanging keys (defaults to '-x'). */
  wallNormal?: KeyWallNormal;
}

/**
 * Exact 6 key placements: 4 inside the Floor 3 apartment + 2 hanging in the stairwell
 * (Floor 5 next to Door #49 and Floor 1 vestibule beside the permanently locked steel entrance doors).
 * Flat keys sit ~0.004m above the supporting surface to guarantee zero Z-fighting.
 * Wall keys hang vertically on an iron nail with their bow ring resting on the nail shaft (~1.6cm off wall).
 */
export const KEY_PLACEMENTS: readonly KeyPlacementSpec[] = [
  {
    id: 'key_living_table',
    label: 'Стол в гостиной',
    // Shabby table center (-0.1, 0, -3.05), top = 0.7595; free front edge near candle light
    x: -0.18,
    y: 0.773,
    z: -2.74,
    orientation: 'flat',
    rotationY: 0.58,
  },
  {
    id: 'key_living_wardrobe',
    label: 'Полка в шкафу',
    // Wardrobe at (-2.72, 0, -4.65), Shelf 3 top = 1.420, open right (-Z) bay clear of books
    x: -2.59,
    y: 1.434,
    z: -4.81,
    orientation: 'flat',
    rotationY: -0.42,
  },
  {
    id: 'key_bedroom_wall',
    label: 'Стена за дверью спальни',
    // Bedroom side of partition wall cor_west_north (face x = -1.17), strictly behind open br_door
    x: -1.186,
    y: 1.44,
    z: 0.72,
    orientation: 'wall',
    rotationY: Math.PI / 2, // flat against wall (ring hole aligned along X-axis nail)
    wallNormal: '-x',
  },
  {
    id: 'key_corridor_floor',
    label: 'Пол коридора у входа',
    // Near player spawn (0, 3.85), offset right of walkway; distance at spawn = 1.31m (> 0.96m)
    x: 0.58,
    y: 0.014,
    z: 2.68,
    orientation: 'flat',
    rotationY: 2.15,
  },
  {
    id: 'key_f5_door49_wall',
    label: 'Подъезд, 5 этаж (у кв. 49)',
    // Floor 5 north wall (face z = STAIR_NORTH_Z = 4.74, facing +Z), left of Door #49 (architrave ends x = -0.73)
    x: -0.92,
    y: 7.44, // FLOOR_Y[5] (6.0) + 1.44m hanging height
    z: 4.756, // 4.74 + 0.016m clearance from wall
    orientation: 'wall',
    rotationY: 0, // flat against north wall (ring hole aligned along Z-axis nail)
    location: 'stairwell',
    floor: 5,
    floorY: 6.0,
    wallNormal: '+z',
  },
  {
    id: 'key_f1_gate_wall',
    label: 'Подъезд, 1 этаж (у входа)',
    // Floor 1 lower vestibule west wall (face x = -1.35, facing +X), 24cm beside locked steel entrance jamb (z = 2.02)
    x: -1.334, // -1.35 + 0.016m clearance from wall
    y: -5.46, // LOBBY_BOTTOM_Y (-6.90) + 1.44m hanging height
    z: 2.26,
    orientation: 'wall',
    rotationY: Math.PI / 2, // flat against west wall (ring hole aligned along X-axis nail)
    location: 'stairwell',
    floor: 1,
    floorY: -6.9,
    wallNormal: '+x',
  },
] as const;

export const KEY_WALL_OFFSET = 0.016;
export const KEY_NAIL_HEIGHT_OFFSET = 0.068;

/** Computes wall-mounted iron nail transform from a hanging key spec (createWallNail protrudes along local -X). */
export function getWallNailTransform(
  spec: Pick<KeyPlacementSpec, 'x' | 'y' | 'z' | 'wallNormal'>,
): { x: number; y: number; z: number; rotationY: number } {
  const normal = spec.wallNormal ?? '-x';
  const y = spec.y + KEY_NAIL_HEIGHT_OFFSET;
  switch (normal) {
    case '+x':
      return { x: spec.x - KEY_WALL_OFFSET, y, z: spec.z, rotationY: Math.PI };
    case '+z':
      return { x: spec.x, y, z: spec.z - KEY_WALL_OFFSET, rotationY: Math.PI / 2 };
    case '-z':
      return { x: spec.x, y, z: spec.z + KEY_WALL_OFFSET, rotationY: -Math.PI / 2 };
    case '-x':
    default:
      return { x: spec.x + KEY_WALL_OFFSET, y, z: spec.z, rotationY: 0 };
  }
}

/** Checks that the player is standing on the same story as the key (prevents grabbing through slabs). */
export function isPlayerOnKeyFloor(
  playerY: number,
  spec: Pick<KeyPlacementSpec, 'location' | 'floorY'>,
): boolean {
  const floorY = spec.floorY ?? 0;
  const maxDiff = spec.location === 'stairwell' ? 1.35 : 1.0;
  return Math.abs(playerY - floorY) < maxDiff;
}

/**
 * Extra thin occlusion segments used strictly for key line-of-sight checks
 * (prevents reaching through the wardrobe's closed left door, sides, or back wall).
 */
export const KEY_EXTRA_OCCLUDERS: readonly ColliderBox[] = [
  // Wardrobe closed left door (+Z side): local x=0.28, z in [0.004, 0.718] -> world (-2.44, -4.646..-3.932)
  {
    id: 'occ_wardrobe_left_door',
    minX: -2.475,
    maxX: -2.435,
    minZ: -4.65,
    maxZ: -3.93,
    kind: 'door',
  },
  // Wardrobe back wall: world x=-3.08..-3.06
  {
    id: 'occ_wardrobe_back',
    minX: -3.09,
    maxX: -3.05,
    minZ: -5.42,
    maxZ: -3.88,
    kind: 'furniture',
  },
  // Wardrobe right (-Z) & left (+Z) side walls
  {
    id: 'occ_wardrobe_side_r',
    minX: -3.08,
    maxX: -2.44,
    minZ: -5.42,
    maxZ: -5.37,
    kind: 'furniture',
  },
  {
    id: 'occ_wardrobe_side_l',
    minX: -3.08,
    maxX: -2.44,
    minZ: -3.93,
    maxZ: -3.88,
    kind: 'furniture',
  },
];

/** Exact 2D slab ray-segment intersection test against an axis-aligned rectangle. */
export function segmentIntersectsAabb(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return false;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ax) * inv;
    let t2 = (maxX - ax) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return false;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - az) * inv;
    let t2 = (maxZ - az) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  return tMax >= tMin && tMin <= 1 && tMax >= 0;
}

/** Exact 2D segment intersection test against an oriented rectangle (OBB). */
export function segmentIntersectsObb(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  obb: OrientedBox2D,
): boolean {
  const cos = Math.cos(obb.rotationY);
  const sin = Math.sin(obb.rotationY);

  const rax = ax - obb.centerX;
  const raz = az - obb.centerZ;
  const rbx = bx - obb.centerX;
  const rbz = bz - obb.centerZ;

  // Project endpoints into OBB local frame
  const lax = rax * cos - raz * sin;
  const laz = rax * sin + raz * cos;
  const lbx = rbx * cos - rbz * sin;
  const lbz = rbx * sin + rbz * cos;

  return segmentIntersectsAabb(
    lax,
    laz,
    lbx,
    lbz,
    -obb.halfWidth,
    obb.halfWidth,
    -obb.halfDepth,
    obb.halfDepth,
  );
}

/** Returns true when no wall, door, or wardrobe enclosure blocks horizontal LOS from player to key. */
export function hasKeyLineOfSight(
  playerX: number,
  playerZ: number,
  keyX: number,
  keyZ: number,
  colliders: readonly ColliderBox[],
  extraOccluders: readonly ColliderBox[] = KEY_EXTRA_OCCLUDERS,
): boolean {
  // Trim the final 2cm at the key end so keys mounted on walls/surfaces don't self-occlude
  const vx = keyX - playerX;
  const vz = keyZ - playerZ;
  const dist = Math.hypot(vx, vz);
  if (dist < 1e-4) return true;

  const endScale = Math.max(0, (dist - 0.025) / dist);
  const ex = playerX + vx * endScale;
  const ez = playerZ + vz * endScale;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind !== 'wall' && c.kind !== 'door') continue;
    const hit = c.obb
      ? segmentIntersectsObb(playerX, playerZ, ex, ez, c.obb)
      : segmentIntersectsAabb(playerX, playerZ, ex, ez, c.minX, c.maxX, c.minZ, c.maxZ);
    if (hit) return false;
  }

  for (let i = 0; i < extraOccluders.length; i++) {
    const c = extraOccluders[i];
    const hit = c.obb
      ? segmentIntersectsObb(playerX, playerZ, ex, ez, c.obb)
      : segmentIntersectsAabb(playerX, playerZ, ex, ez, c.minX, c.maxX, c.minZ, c.maxZ);
    if (hit) return false;
  }

  return true;
}

export function canCollectKey(
  playerX: number,
  playerZ: number,
  key: Pick<KeyPlacementSpec, 'x' | 'z'>,
  colliders: readonly ColliderBox[],
  pickupRadius = KEY_PICKUP_RADIUS,
  extraOccluders: readonly ColliderBox[] = KEY_EXTRA_OCCLUDERS,
): boolean {
  const dist = Math.hypot(playerX - key.x, playerZ - key.z);
  if (dist > pickupRadius) return false;
  return hasKeyLineOfSight(playerX, playerZ, key.x, key.z, colliders, extraOccluders);
}
