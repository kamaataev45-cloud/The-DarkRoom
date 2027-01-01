import { computeEntranceDoorObb, ENTRANCE_DOOR_SPEC } from './entranceDoorLogic';
import { ApartmentZone, ColliderBox } from './types';

export const WALL_HEIGHT = 2.75;
export const WALL_THICKNESS = 0.14;
export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.28;

export const PLAYER_SPAWN = {
  x: 0,
  z: 3.85,
  yaw: 0, // facing -Z (down the corridor toward living room doorway)
  pitch: -0.02,
};

export interface WallSegmentSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height?: number;
  bottomY?: number;
  roomA: ApartmentZone;
  roomB?: ApartmentZone;
}

/**
 * Single source of truth for apartment walls and furniture collision boxes.
 *
 * Coordinate map (meters, Y up, player looks toward -Z at yaw = 0):
 *  - Living room: X [-3.2, 3.2], Z [-5.6, -0.8]
 *  - Corridor:    X [-1.1, 1.1], Z [-0.8, 4.6]
 *  - Bedroom:     X [-5.0, -1.1], Z [-0.2, 4.0]  (pitch dark, no candles)
 *  - Pantry/Kitchen: X [1.1, 4.1], Z [-0.4, 2.8] (tiny dying candle in SE corner)
 */
const T = WALL_THICKNESS;
const H = WALL_HEIGHT;

export const WALL_SEGMENTS: WallSegmentSpec[] = [
  // === LIVING ROOM OUTER WALLS ===
  // North wall (with window framed at x in [0.4, 2.2])
  { id: 'lr_north', x: 0, z: -5.6 - T / 2, width: 6.4 + T * 2, depth: T, roomA: 'living' },
  // West wall
  { id: 'lr_west', x: -3.2 - T / 2, z: -3.2, width: T, depth: 4.8 + T, roomA: 'living' },
  // East wall
  { id: 'lr_east', x: 3.2 + T / 2, z: -3.2, width: T, depth: 4.8 + T, roomA: 'living' },

  // === PARTITION: LIVING ROOM <-> CORRIDOR (z = -0.8, doorway x in [-0.62, 0.62], width 1.24m) ===
  { id: 'lr_south_left', x: -1.91, z: -0.8, width: 2.58, depth: T, roomA: 'living', roomB: 'corridor' },
  { id: 'lr_south_right', x: 1.91, z: -0.8, width: 2.58, depth: T, roomA: 'living', roomB: 'corridor' },
  // Doorway header above living room opening (height 2.15..2.75)
  { id: 'lr_door_header', x: 0, z: -0.8, width: 1.24, depth: T, height: H - 2.18, bottomY: 2.18, roomA: 'living', roomB: 'corridor' },

  // === CORRIDOR WEST WALL (x = -1.1, doorway to bedroom z in [1.05, 2.15], width 1.1m) ===
  { id: 'cor_west_north', x: -1.1, z: 0.125, width: T, depth: 1.85, roomA: 'corridor', roomB: 'bedroom' },
  { id: 'cor_west_south', x: -1.1, z: 3.375, width: T, depth: 2.45, roomA: 'corridor', roomB: 'bedroom' },
  { id: 'br_door_header', x: -1.1, z: 1.6, width: T, depth: 1.1, height: H - 2.14, bottomY: 2.14, roomA: 'corridor', roomB: 'bedroom' },

  // === CORRIDOR EAST WALL (x = 1.1, doorway to kitchen z in [0.22, 1.22], width 1.0m) ===
  { id: 'cor_east_north', x: 1.1, z: -0.29, width: T, depth: 1.02, roomA: 'corridor', roomB: 'pantry' },
  { id: 'cor_east_south', x: 1.1, z: 2.91, width: T, depth: 3.38, roomA: 'corridor', roomB: 'pantry' },
  { id: 'pa_door_header', x: 1.1, z: 0.72, width: T, depth: 1.0, height: H - 2.12, bottomY: 2.12, roomA: 'corridor', roomB: 'pantry' },

  // === CORRIDOR SOUTH WALL (split cleanly around entrance doorway x in [-0.52, 0.52], height 2.12m) ===
  { id: 'cor_south_left', x: -0.88, z: 4.6 + T / 2, width: 0.72, depth: T, roomA: 'corridor' },
  { id: 'cor_south_right', x: 0.88, z: 4.6 + T / 2, width: 0.72, depth: T, roomA: 'corridor' },
  { id: 'ent_door_header', x: 0, z: 4.6 + T / 2, width: 1.04, depth: T, height: H - 2.12, bottomY: 2.12, roomA: 'corridor' },

  // === BEDROOM OUTER WALLS (X: [-5.0, -1.1], Z: [-0.2, 4.0]) ===
  { id: 'br_north', x: -3.05, z: -0.2 - T / 2, width: 3.9 + T, depth: T, roomA: 'bedroom' },
  { id: 'br_south', x: -3.05, z: 4.0 + T / 2, width: 3.9 + T, depth: T, roomA: 'bedroom' },
  { id: 'br_west', x: -5.0 - T / 2, z: 1.9, width: T, depth: 4.2 + T * 2, roomA: 'bedroom' },

  // === PANTRY / KITCHEN OUTER WALLS (X: [1.1, 4.1], Z: [-0.4, 2.8]) ===
  { id: 'pa_north', x: 2.6, z: -0.4 - T / 2, width: 3.0 + T, depth: T, roomA: 'pantry' },
  { id: 'pa_south', x: 2.6, z: 2.8 + T / 2, width: 3.0 + T, depth: T, roomA: 'pantry' },
  { id: 'pa_east', x: 4.1 + T / 2, z: 1.2, width: T, depth: 3.2 + T * 2, roomA: 'pantry' },
];

export interface FurnitureColliderSpec {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  maxY?: number;
  kind?: 'furniture' | 'door';
}

export const FURNITURE_COLLIDERS: FurnitureColliderSpec[] = [
  // Corridor: slim console table against west wall north of bedroom door (top = 0.80m)
  { id: 'cor_console', x: -0.84, z: 0.15, width: 0.36, depth: 0.92, maxY: 0.8 },
  // Living room: shabby central table (tabletop = 0.76m)
  { id: 'lr_table', x: -0.1, z: -3.05, width: 1.56, depth: 0.86, maxY: 0.76 },
  // Living room: tall old wardrobe against west wall (carcass + 2 tight boxes along open right door)
  { id: 'lr_wardrobe', x: -2.74, z: -4.65, width: 0.68, depth: 1.56, maxY: 2.26 },
  { id: 'lr_wardrobe_door_a', x: -2.28, z: -5.27, width: 0.36, depth: 0.24, maxY: 2.1 },
  { id: 'lr_wardrobe_door_b', x: -1.96, z: -5.06, width: 0.38, depth: 0.26, maxY: 2.1 },
  // Living room: armchair near north-east window (seat cushion top = 0.48m)
  { id: 'lr_armchair', x: 1.95, z: -3.85, width: 0.92, depth: 0.88, maxY: 0.48 },
  // Living room: sideboard against east wall (top slab = 0.88m)
  { id: 'lr_sideboard', x: 2.82, z: -2.25, width: 0.56, depth: 1.38, maxY: 0.88 },
  // Living room: wooden stool tucked south-east of table (seat top = 0.50m)
  { id: 'lr_stool', x: 0.45, z: -2.18, width: 0.42, depth: 0.42, maxY: 0.5 },

  // Bedroom: bed (mattress/quilt top = 0.514m)
  { id: 'br_bed', x: -3.72, z: 2.75, width: 2.15, depth: 1.48, maxY: 0.514 },
  // Bedroom: nightstand (top = 0.56m)
  { id: 'br_nightstand', x: -4.55, z: 1.45, width: 0.52, depth: 0.52, maxY: 0.56 },
  // Bedroom: chest of drawers along north wall (top slab = 0.92m)
  { id: 'br_dresser', x: -2.85, z: 0.22, width: 1.15, depth: 0.56, maxY: 0.92 },
  // Bedroom: leaning floor mirror in SW corner
  { id: 'br_mirror', x: -4.58, z: 3.68, width: 0.55, depth: 0.35, maxY: 1.62 },

  // Kitchen/Pantry: counter & sink along east wall (countertop = 0.89m)
  { id: 'pa_counter', x: 3.68, z: 1.05, width: 0.68, depth: 1.72, maxY: 0.89 },
  // Kitchen/Pantry: old refrigerator in SE corner
  { id: 'pa_fridge', x: 3.6, z: 2.38, width: 0.74, depth: 0.68, maxY: 1.66 },
  // Kitchen/Pantry: pantry shelving rack along south wall
  { id: 'pa_shelf', x: 2.35, z: 2.52, width: 1.25, depth: 0.44, maxY: 1.78 },
  // Kitchen/Pantry: corner crate/stool with the faint dying candle (lid top = 0.56m)
  { id: 'pa_candle_crate', x: 3.62, z: -0.02, width: 0.46, depth: 0.46, maxY: 0.56 },
];

/** Single source of truth matching the bedroom door pivot, rotation, and leaf dimensions. */
export const BEDROOM_DOOR_SPEC = {
  id: 'br_door',
  pivotX: -1.14,
  pivotZ: 1.08,
  rotationY: -1.08,
  thickness: 0.05,
  height: 2.1,
  width: 1.02,
} as const;

export function buildColliders(): ColliderBox[] {
  const boxes: ColliderBox[] = [];

  for (const wall of WALL_SEGMENTS) {
    // Overhead doorway headers do not block walking
    if ((wall.bottomY ?? 0) >= 1.8) continue;
    boxes.push({
      id: wall.id,
      minX: wall.x - wall.width / 2,
      maxX: wall.x + wall.width / 2,
      minZ: wall.z - wall.depth / 2,
      maxZ: wall.z + wall.depth / 2,
      kind: 'wall',
    });
  }

  for (const item of FURNITURE_COLLIDERS) {
    boxes.push({
      id: item.id,
      minX: item.x - item.width / 2,
      maxX: item.x + item.width / 2,
      minZ: item.z - item.depth / 2,
      maxZ: item.z + item.depth / 2,
      maxY: item.maxY,
      kind: item.kind ?? 'furniture',
    });
  }

  // Exact OBB collider for the half-open bedroom door leaf
  const d = BEDROOM_DOOR_SPEC;
  const cos = Math.cos(d.rotationY);
  const sin = Math.sin(d.rotationY);
  const halfWidth = d.thickness / 2;
  const halfDepth = d.width / 2;
  const centerX = d.pivotX + halfDepth * sin;
  const centerZ = d.pivotZ + halfDepth * cos;
  const extX = Math.abs(cos) * halfWidth + Math.abs(sin) * halfDepth;
  const extZ = Math.abs(sin) * halfWidth + Math.abs(cos) * halfDepth;

  boxes.push({
    id: d.id,
    minX: centerX - extX,
    maxX: centerX + extX,
    minZ: centerZ - extZ,
    maxZ: centerZ + extZ,
    kind: 'door',
    obb: {
      centerX,
      centerZ,
      halfWidth,
      halfDepth,
      rotationY: d.rotationY,
    },
  });

  // Live-updated OBB collider for the entrance door leaf (starts closed at angle = 0)
  const entObb = computeEntranceDoorObb(0);
  boxes.push({
    id: ENTRANCE_DOOR_SPEC.id,
    minX: entObb.centerX - entObb.halfWidth,
    maxX: entObb.centerX + entObb.halfWidth,
    minZ: entObb.centerZ - entObb.halfDepth,
    maxZ: entObb.centerZ + entObb.halfDepth,
    kind: 'door',
    obb: entObb,
  });

  return boxes;
}

export const FLOOR_ZONES: Array<{
  zone: ApartmentZone;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}> = [
  { zone: 'living', minX: -3.2, maxX: 3.2, minZ: -5.6, maxZ: -0.8 },
  { zone: 'corridor', minX: -1.1, maxX: 1.1, minZ: -0.8, maxZ: 4.6 },
  { zone: 'bedroom', minX: -5.0, maxX: -1.1, minZ: -0.2, maxZ: 4.0 },
  { zone: 'pantry', minX: 1.1, maxX: 4.1, minZ: -0.4, maxZ: 2.8 },
];

export const CANDLE_PLACEMENTS = [
  // Living room table: main tall candle + shorter melted stub
  { id: 'candle_lr_main', x: -0.26, y: 0.76, z: -3.02, scale: 1.15, lightIntensity: 9.5, distance: 8.8, color: 0xffa04a },
  { id: 'candle_lr_stub', x: 0.14, y: 0.76, z: -2.86, scale: 0.8, lightIntensity: 5.5, distance: 6.2, color: 0xff8833 },
  // Living room sideboard: warm flicker on side wall & doorway spill
  { id: 'candle_lr_side', x: 2.75, y: 0.88, z: -2.18, scale: 0.95, lightIntensity: 6.2, distance: 7.2, color: 0xff943d },
  // Pantry/Kitchen: one barely smoldering tiny candle in the far corner
  { id: 'candle_pantry_dim', x: 3.62, y: 0.56, z: -0.02, scale: 0.6, lightIntensity: 1.9, distance: 3.8, color: 0xff7024 },
] as const;
