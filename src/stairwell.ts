import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ColliderBox } from './scene/types';
import { HEADLAMP_NAIL_SPEC } from './scene/headlampLogic';
import { getWheelchairFootprint, WHEELCHAIR_SPEC } from './scene/wheelchairLogic';

/**
 * Self-contained 5-story Russian / post-Soviet stairwell module.
 * Attached strictly at Z >= 4.74 (outside the apartment corridor's south wall)
 * with the apartment on Floor 3 (y = 0.0 m). Floor 1 drops 5 concrete steps down
 * under the apartment slab (at y = -6.0..-6.9 m) to permanently locked steel doors.
 *
 * All walls, landings, and concrete steps use strict world-space UVs with paired
 * 1024×1024 procedural albedo, bumpMap, and roughnessMap CanvasTextures.
 */

export const FLOOR_HEIGHT = 3.0;
export const SLAB_THICKNESS = 0.16;
export const WALL_T = 0.16;

export const FLOOR_Y = {
  1: -6.0,
  2: -3.0,
  3: 0.0,
  4: 3.0,
  5: 6.0,
} as const;

export const STAIR_NORTH_Z = 4.74;
export const STAIR_LANDING_SOUTH_Z = 7.10;
export const STAIR_FLIGHT_SOUTH_Z = 9.70;
export const STAIR_MID_SOUTH_Z = 11.40;

export const SHAFT_MIN_X = -1.90;
export const SHAFT_MAX_X = 1.90;
export const WELL_HALF_X = 0.36; // Central lightwell gap [-0.36, +0.36]

// Floor 1 lower exit descent vestibule (5 concrete steps going north under apartment floor at y=-6.0..-6.9)
export const LOBBY_STEP_COUNT = 5;
export const LOBBY_STEP_RISE = 0.18;
export const LOBBY_STEP_TREAD = 0.30;
export const LOBBY_STAIR_NORTH_Z = STAIR_NORTH_Z - LOBBY_STEP_COUNT * LOBBY_STEP_TREAD; // 3.24
export const LOBBY_VESTIBULE_NORTH_Z = 1.85;
export const LOBBY_BOTTOM_Y = FLOOR_Y[1] - LOBBY_STEP_COUNT * LOBBY_STEP_RISE; // -6.90
export const LOBBY_STAIR_HALF_X = 1.26;

export interface FloorBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const LANDING_BOUNDS: Record<1 | 2 | 3 | 4 | 5, FloorBounds> = {
  1: { minX: -3.2, maxX: 3.2, minZ: STAIR_NORTH_Z, maxZ: STAIR_LANDING_SOUTH_Z },
  2: { minX: -2.4, maxX: 2.8, minZ: STAIR_NORTH_Z, maxZ: STAIR_LANDING_SOUTH_Z },
  3: { minX: -2.6, maxX: 2.6, minZ: STAIR_NORTH_Z, maxZ: STAIR_LANDING_SOUTH_Z },
  4: { minX: -2.25, maxX: 2.25, minZ: STAIR_NORTH_Z, maxZ: STAIR_LANDING_SOUTH_Z },
  5: { minX: -2.05, maxX: 2.05, minZ: STAIR_NORTH_Z, maxZ: STAIR_LANDING_SOUTH_Z },
};

// Unique side alcoves / L-wings per floor
const F2_WING: FloorBounds = { minX: 2.8, maxX: 4.15, minZ: STAIR_NORTH_Z, maxZ: 6.45 };
const F4_NICHE: FloorBounds = { minX: -3.15, maxX: -2.25, minZ: 4.92, maxZ: 6.60 };

export interface WalkSurface {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yAtMinZ: number;
  yAtMaxZ: number;
}

export function buildWalkSurfaces(): WalkSurface[] {
  const s: WalkSurface[] = [];

  ([1, 2, 3, 4, 5] as const).forEach((f) => {
    const b = LANDING_BOUNDS[f];
    s.push({
      id: `landing_f${f}`,
      minX: b.minX,
      maxX: b.maxX,
      minZ: b.minZ,
      maxZ: b.maxZ,
      yAtMinZ: FLOOR_Y[f],
      yAtMaxZ: FLOOR_Y[f],
    });
  });

  s.push({
    id: 'landing_f2_wing',
    minX: F2_WING.minX - 0.04,
    maxX: F2_WING.maxX,
    minZ: F2_WING.minZ,
    maxZ: F2_WING.maxZ,
    yAtMinZ: FLOOR_Y[2],
    yAtMaxZ: FLOOR_Y[2],
  });

  s.push({
    id: 'landing_f4_niche',
    minX: F4_NICHE.minX,
    maxX: F4_NICHE.maxX + 0.04,
    minZ: F4_NICHE.minZ,
    maxZ: F4_NICHE.maxZ,
    yAtMinZ: FLOOR_Y[4],
    yAtMaxZ: FLOOR_Y[4],
  });

  ([1, 2, 3, 4] as const).forEach((f) => {
    const yLow = FLOOR_Y[f];
    const yMid = yLow + FLOOR_HEIGHT * 0.5;
    const yHigh = yLow + FLOOR_HEIGHT;

    s.push({
      id: `flight_east_f${f}`,
      minX: WELL_HALF_X,
      maxX: SHAFT_MAX_X,
      minZ: STAIR_LANDING_SOUTH_Z,
      maxZ: STAIR_FLIGHT_SOUTH_Z,
      yAtMinZ: yLow,
      yAtMaxZ: yMid,
    });

    s.push({
      id: `mid_landing_f${f}`,
      minX: SHAFT_MIN_X,
      maxX: SHAFT_MAX_X,
      minZ: STAIR_FLIGHT_SOUTH_Z,
      maxZ: STAIR_MID_SOUTH_Z,
      yAtMinZ: yMid,
      yAtMaxZ: yMid,
    });

    s.push({
      id: `flight_west_f${f}`,
      minX: SHAFT_MIN_X,
      maxX: -WELL_HALF_X,
      minZ: STAIR_LANDING_SOUTH_Z,
      maxZ: STAIR_FLIGHT_SOUTH_Z,
      yAtMinZ: yHigh,
      yAtMaxZ: yMid,
    });
  });

  s.push({
    id: 'lobby_5_steps',
    minX: -LOBBY_STAIR_HALF_X,
    maxX: LOBBY_STAIR_HALF_X,
    minZ: LOBBY_STAIR_NORTH_Z,
    maxZ: STAIR_NORTH_Z,
    yAtMinZ: LOBBY_BOTTOM_Y,
    yAtMaxZ: FLOOR_Y[1],
  });

  s.push({
    id: 'lobby_vestibule',
    minX: -1.35,
    maxX: 1.35,
    minZ: LOBBY_VESTIBULE_NORTH_Z,
    maxZ: LOBBY_STAIR_NORTH_Z,
    yAtMinZ: LOBBY_BOTTOM_Y,
    yAtMaxZ: LOBBY_BOTTOM_Y,
  });

  return s;
}

const WALK_SURFACES = buildWalkSurfaces();

export function sampleStairwellGroundY(
  x: number,
  z: number,
  currentY: number,
  surfaces: readonly WalkSurface[] = WALK_SURFACES,
): number {
  const seamPad = 0.035;
  let bestY = currentY;
  let bestDiff = Infinity;

  if (z <= STAIR_NORTH_Z + seamPad && Math.abs(currentY) <= 1.1) {
    bestY = 0;
    bestDiff = Math.abs(currentY);
  }

  for (let i = 0; i < surfaces.length; i++) {
    const sf = surfaces[i];
    if (
      x < sf.minX - seamPad ||
      x > sf.maxX + seamPad ||
      z < sf.minZ - seamPad ||
      z > sf.maxZ + seamPad
    ) {
      continue;
    }
    const spanZ = sf.maxZ - sf.minZ;
    const t = spanZ > 1e-5 ? Math.max(0, Math.min(1, (z - sf.minZ) / spanZ)) : 0;
    const y = sf.yAtMinZ + (sf.yAtMaxZ - sf.yAtMinZ) * t;
    const diff = Math.abs(y - currentY);
    if (diff < bestDiff && diff <= 1.05) {
      bestDiff = diff;
      bestY = y;
    }
  }

  return bestY;
}

const APARTMENT_CEILING_Y = 2.75;

/**
 * Returns the lowest overhead ceiling / slab underside above (x, z) for a player
 * standing at groundY. Reuses WALK_SURFACES without adding new scene geometry.
 */
export function sampleStairwellCeilingY(
  x: number,
  z: number,
  groundY: number,
  surfaces: readonly WalkSurface[] = WALK_SURFACES,
): number {
  // Apartment rooms and entrance corridor ceiling
  if (z <= STAIR_NORTH_Z && Math.abs(groundY) < 0.8) {
    return APARTMENT_CEILING_Y;
  }

  const seamPad = 0.08;
  let lowest = FLOOR_Y[5] + FLOOR_HEIGHT - SLAB_THICKNESS; // 8.84m roof over Floor 5

  for (let i = 0; i < surfaces.length; i++) {
    const sf = surfaces[i];
    if (
      x < sf.minX - seamPad ||
      x > sf.maxX + seamPad ||
      z < sf.minZ - seamPad ||
      z > sf.maxZ + seamPad
    ) {
      continue;
    }
    const spanZ = sf.maxZ - sf.minZ;
    const t = spanZ > 1e-5 ? Math.max(0, Math.min(1, (z - sf.minZ) / spanZ)) : 0;
    const y = sf.yAtMinZ + (sf.yAtMaxZ - sf.yAtMinZ) * t;
    // Consider slabs / stair flights strictly overhead
    if (y > groundY + 1.25) {
      const undersideY = y - SLAB_THICKNESS - 0.08;
      if (undersideY < lowest) {
        lowest = undersideY;
      }
    }
  }

  return lowest;
}

function addBox(
  list: ColliderBox[],
  id: string,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number,
  kind: 'wall' | 'furniture' | 'door' = 'wall',
): void {
  list.push({ id, minX, maxX, minZ, maxZ, minY, maxY, kind });
}

export function buildStairwellColliders(): ColliderBox[] {
  const c: ColliderBox[] = [];

  addBox(c, 'sw_shaft_west', SHAFT_MIN_X - WALL_T, SHAFT_MIN_X, STAIR_LANDING_SOUTH_Z, STAIR_MID_SOUTH_Z + WALL_T, -6.5, 9.2);
  addBox(c, 'sw_shaft_east', SHAFT_MAX_X, SHAFT_MAX_X + WALL_T, STAIR_LANDING_SOUTH_Z, STAIR_MID_SOUTH_Z + WALL_T, -6.5, 9.2);
  addBox(c, 'sw_shaft_south', SHAFT_MIN_X - WALL_T, SHAFT_MAX_X + WALL_T, STAIR_MID_SOUTH_Z, STAIR_MID_SOUTH_Z + WALL_T, -6.5, 9.2);
  addBox(c, 'sw_lightwell_core', -WELL_HALF_X, WELL_HALF_X, STAIR_LANDING_SOUTH_Z - 0.04, STAIR_FLIGHT_SOUTH_Z + 0.04, -6.5, 9.2);

  ([1, 2, 3, 4, 5] as const).forEach((f) => {
    const b = LANDING_BOUNDS[f];
    const y0 = FLOOR_Y[f];
    const y1 = y0 + FLOOR_HEIGHT - 0.1;

    if (f === 4) {
      addBox(c, 'sw_f4_west_n', b.minX - WALL_T, b.minX, b.minZ, F4_NICHE.minZ, y0, y1);
      addBox(c, 'sw_f4_west_s', b.minX - WALL_T, b.minX, F4_NICHE.maxZ, b.maxZ, y0, y1);
      addBox(c, 'sw_f4_niche_w', F4_NICHE.minX - WALL_T, F4_NICHE.minX, F4_NICHE.minZ - WALL_T, F4_NICHE.maxZ + WALL_T, y0, y1);
      addBox(c, 'sw_f4_niche_n', F4_NICHE.minX, b.minX, F4_NICHE.minZ - WALL_T, F4_NICHE.minZ, y0, y1);
      addBox(c, 'sw_f4_niche_s', F4_NICHE.minX, b.minX, F4_NICHE.maxZ, F4_NICHE.maxZ + WALL_T, y0, y1);
    } else {
      addBox(c, `sw_f${f}_west`, b.minX - WALL_T, b.minX, b.minZ, b.maxZ, y0, y1);
    }

    if (f === 2) {
      addBox(c, 'sw_f2_east_s', b.maxX, b.maxX + WALL_T, F2_WING.maxZ, b.maxZ, y0, y1);
      addBox(c, 'sw_f2_wing_e', F2_WING.maxX, F2_WING.maxX + WALL_T, F2_WING.minZ, F2_WING.maxZ + WALL_T, y0, y1);
      addBox(c, 'sw_f2_wing_n', F2_WING.minX, F2_WING.maxX + WALL_T, F2_WING.minZ - WALL_T, F2_WING.minZ, y0, y1);
      addBox(c, 'sw_f2_wing_s', F2_WING.minX, F2_WING.maxX + WALL_T, F2_WING.maxZ, F2_WING.maxZ + WALL_T, y0, y1);
    } else {
      addBox(c, `sw_f${f}_east`, b.maxX, b.maxX + WALL_T, b.minZ, b.maxZ, y0, y1);
    }

    if (f === 3) {
      addBox(c, 'sw_f3_north_l', b.minX - WALL_T, -1.24, b.minZ - WALL_T, b.minZ, y0, y1);
      addBox(c, 'sw_f3_north_r', 1.24, b.maxX + WALL_T, b.minZ - WALL_T, b.minZ, y0, y1);
    } else if (f === 1) {
      addBox(c, 'sw_f1_north_l', b.minX - WALL_T, -LOBBY_STAIR_HALF_X, b.minZ - WALL_T, b.minZ, y0, y1);
      addBox(c, 'sw_f1_north_r', LOBBY_STAIR_HALF_X, b.maxX + WALL_T, b.minZ - WALL_T, b.minZ, y0, y1);
    } else {
      addBox(c, `sw_f${f}_north`, b.minX - WALL_T, b.maxX + WALL_T, b.minZ - WALL_T, b.minZ, y0, y1);
    }

    if (b.minX < SHAFT_MIN_X) {
      addBox(c, `sw_f${f}_south_l`, b.minX - WALL_T, SHAFT_MIN_X, STAIR_LANDING_SOUTH_Z, STAIR_LANDING_SOUTH_Z + WALL_T, y0, y1);
    }
    if (b.maxX > SHAFT_MAX_X) {
      addBox(c, `sw_f${f}_south_r`, SHAFT_MAX_X, b.maxX + WALL_T, STAIR_LANDING_SOUTH_Z, STAIR_LANDING_SOUTH_Z + WALL_T, y0, y1);
    }
  });

  addBox(c, 'sw_f5_east_rail', WELL_HALF_X, SHAFT_MAX_X, STAIR_LANDING_SOUTH_Z - 0.08, STAIR_LANDING_SOUTH_Z + 0.08, FLOOR_Y[5], FLOOR_Y[5] + 1.2);
  addBox(c, 'sw_f1_west_rail', SHAFT_MIN_X, -WELL_HALF_X, STAIR_LANDING_SOUTH_Z - 0.08, STAIR_LANDING_SOUTH_Z + 0.08, FLOOR_Y[1], FLOOR_Y[1] + 1.2);

  addBox(c, 'sw_f3_chute', 1.96, 2.58, 4.78, 5.36, FLOOR_Y[3], FLOOR_Y[3] + 2.8, 'furniture');
  addBox(c, 'sw_f4_column', 1.15, 1.65, 4.74, 5.28, FLOOR_Y[4], FLOOR_Y[4] + 2.9, 'wall');
  addBox(c, 'sw_f4_ebox', 1.98, 2.25, 5.45, 6.25, FLOOR_Y[4], FLOOR_Y[4] + 2.1, 'furniture');
  addBox(c, 'sw_f5_ebox', -2.05, -1.80, 5.68, 6.52, FLOOR_Y[5], FLOOR_Y[5] + 2.1, 'furniture');
  addBox(c, 'sw_f5_ladder', -2.02, -1.55, 4.80, 5.28, FLOOR_Y[5], FLOOR_Y[5] + 2.7, 'furniture');
  addBox(c, 'sw_f5_box', 1.38, 1.98, 4.84, 5.38, FLOOR_Y[5], FLOOR_Y[5] + 0.42, 'furniture');
  addBox(c, 'sw_f5_stool', 1.44, 1.88, 5.52, 5.96, FLOOR_Y[5], FLOOR_Y[5] + 0.48, 'furniture');
  addBox(c, 'sw_f2_cabinet', 2.28, 2.76, 4.78, 5.48, FLOOR_Y[2], FLOOR_Y[2] + 1.1, 'furniture');
  addBox(c, 'sw_f2_crate', 3.22, 3.88, 4.78, 5.26, FLOOR_Y[2], FLOOR_Y[2] + 0.85, 'furniture');
  addBox(c, 'sw_f1_ebox', 1.76, 2.60, 4.74, 4.99, FLOOR_Y[1], FLOOR_Y[1] + 2.1, 'furniture');
  addBox(c, 'sw_f1_mailboxes', -3.20, -2.86, 5.25, 6.95, FLOOR_Y[1], FLOOR_Y[1] + 1.9, 'furniture');
  addBox(c, 'sw_f1_radiator', -2.65, -1.60, 4.74, 5.02, FLOOR_Y[1], FLOOR_Y[1] + 1.0, 'furniture');
  const wcFp = getWheelchairFootprint();
  addBox(c, WHEELCHAIR_SPEC.id, wcFp.minX, wcFp.maxX, wcFp.minZ, wcFp.maxZ, WHEELCHAIR_SPEC.y, wcFp.maxY, 'furniture');

  const vMinY = LOBBY_BOTTOM_Y - 0.1;
  const vMaxY = FLOOR_Y[1] + 2.8;
  addBox(c, 'sw_vest_west', -1.35 - WALL_T, -1.26, LOBBY_STAIR_NORTH_Z, STAIR_NORTH_Z, vMinY, vMaxY);
  addBox(c, 'sw_vest_east', 1.26, 1.35 + WALL_T, LOBBY_STAIR_NORTH_Z, STAIR_NORTH_Z, vMinY, vMaxY);
  addBox(c, 'sw_vest_low_w', -1.35 - WALL_T, -1.35, LOBBY_VESTIBULE_NORTH_Z - WALL_T, LOBBY_STAIR_NORTH_Z, vMinY, vMaxY);
  addBox(c, 'sw_vest_low_e', 1.35, 1.35 + WALL_T, LOBBY_VESTIBULE_NORTH_Z - WALL_T, LOBBY_STAIR_NORTH_Z, vMinY, vMaxY);
  addBox(c, 'sw_locked_entrance_doors', -1.35, 1.35, LOBBY_VESTIBULE_NORTH_Z - 0.14, LOBBY_VESTIBULE_NORTH_Z + 0.08, LOBBY_BOTTOM_Y, LOBBY_BOTTOM_Y + 2.45, 'door');

  addBox(c, 'sw_rad_m3', -0.58, 0.58, STAIR_MID_SOUTH_Z - 0.24, STAIR_MID_SOUTH_Z, FLOOR_Y[3] + 1.5, FLOOR_Y[3] + 2.4, 'furniture');
  addBox(c, 'sw_rad_m4', -0.58, 0.58, STAIR_MID_SOUTH_Z - 0.24, STAIR_MID_SOUTH_Z, FLOOR_Y[4] + 1.5, FLOOR_Y[4] + 2.4, 'furniture');

  return c;
}

export interface BuiltStairwell {
  root: THREE.Group;
  floorGroups: Record<1 | 2 | 3 | 4 | 5, THREE.Group>;
  flightGroups: Record<1 | 2 | 3 | 4, THREE.Group>;
  poolLights: THREE.PointLight[];
  textures: THREE.Texture[];
  setActiveState: (visible: boolean, playerY: number) => void;
  setExternalLampMul: (mul: number) => void;
  getActiveFloor: () => 1 | 2 | 3 | 4 | 5;
  stats: {
    beforeMeshes: number;
    afterMeshes: number;
    instancedMeshes: number;
    poolLights: number;
  };
  dynamicProps?: {
    boxF5: THREE.Mesh;
    stoolF5: THREE.Group;
    boxF5FloorY: number;
    stoolF5FloorY: number;
    boxF5Bounds: FloorBounds;
    cardboardScrapTex?: THREE.Texture;
  };
  update: (elapsedSeconds: number) => void;
  dispose: () => void;
}

// === PROCEDURAL PBR TEXTURE ENGINE (1024×1024 paired albedo + bump + roughness) ===

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function finalizeTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  wrapS: THREE.Wrapping,
  wrapT: THREE.Wrapping,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  tex.wrapS = wrapS;
  tex.wrapT = wrapT;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface PbrMapSet {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  rough?: THREE.CanvasTexture;
}

/**
 * Classic post-Soviet stairwell wall (512×512 drawn from 1024-space vector coordinates):
 *  - Bottom 0..1.45m (v = 0..0.483): aged satin teal/green oil paint with chipped flakes.
 *  - Stripe at 1.45m: uneven dark painted wainscoting band (~3.5 cm).
 *  - Top 1.45..3.0m (v = 0.483..1.0): rough dirty whitewash plaster with damp stains & cracks.
 *  - Very bottom 0..0.12m: dark oil baseboard ("сапожок").
 */
function createStairwellWallPbr(anisotropy: number): PbrMapSet {
  const D = 1024;
  const RES = 512;
  const S = D;
  const col = document.createElement('canvas'); col.width = RES; col.height = RES;
  const ctx = col.getContext('2d')!;
  ctx.scale(RES / D, RES / D);
  const bmp = document.createElement('canvas'); bmp.width = RES / 2; bmp.height = RES / 2;
  const bCtx = bmp.getContext('2d')!;
  bCtx.scale((RES / 2) / D, (RES / 2) / D);

  const rnd = seededRand(198421);
  // Canvas Y=0 is TOP (v=1 -> ceiling at 3.0m), Canvas Y=S is BOTTOM (v=0 -> floor at 0.0m)
  const paintLineY = Math.round(S * (1 - 1.45 / FLOOR_HEIGHT)); // ~529 px from top

  // Upper dirty plaster whitewash
  const topGrad = ctx.createLinearGradient(0, 0, 0, paintLineY);
  topGrad.addColorStop(0, '#787364');
  topGrad.addColorStop(0.18, '#8d8878');
  topGrad.addColorStop(0.85, '#868172');
  topGrad.addColorStop(1, '#797466');
  ctx.fillStyle = topGrad;
  ctx.fillRect(0, 0, S, paintLineY);
  bCtx.fillStyle = '#929292';
  bCtx.fillRect(0, 0, S, paintLineY);

  // Heavy brown/ochre water-leak stains dripping from ceiling
  for (let i = 0; i < 38; i++) {
    const x = rnd() * S;
    const w = 18 + rnd() * 92;
    const h = 45 + rnd() * 290;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    const a = 0.16 + rnd() * 0.28;
    g.addColorStop(0, `rgba(58, 46, 32, ${a})`);
    g.addColorStop(0.55, `rgba(74, 59, 41, ${a * 0.55})`);
    g.addColorStop(1, 'rgba(74, 59, 41, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, h * 0.3, w * 0.5, h * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft radial mottled plaster tonal blotches (seamless wrap across left/right edges)
  for (let i = 0; i < 150; i++) {
    const x = rnd() * S;
    const y = rnd() * paintLineY;
    const r = 26 + rnd() * 88;
    const bright = rnd() < 0.48;
    const alpha = bright ? 0.06 + rnd() * 0.08 : 0.07 + rnd() * 0.11;
    const rgb = bright ? '186, 180, 162' : '50, 44, 34';
    const offsets = [0];
    if (x < r) offsets.push(S);
    if (x > S - r) offsets.push(-S);
    for (const dx of offsets) {
      const gx = x + dx;
      const rg = ctx.createRadialGradient(gx, y, 0, gx, y, r);
      rg.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      rg.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.45})`);
      rg.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(gx, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fine granular plaster stucco texture
  for (let i = 0; i < 8500; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const w = 1 + rnd() * 5;
    const h = 1 + rnd() * 4;
    const bv = 115 + Math.floor(rnd() * 68);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, w, h);
    if (y < paintLineY) {
      ctx.fillStyle = rnd() < 0.5 ? `rgba(48,43,34,0.06)` : `rgba(195,190,172,0.05)`;
      ctx.fillRect(x, y, w, h);
    }
  }

  // Lower oil-painted green / blue-green dado
  const lowGrad = ctx.createLinearGradient(0, paintLineY, 0, S);
  lowGrad.addColorStop(0, '#3e6258');
  lowGrad.addColorStop(0.45, '#34554b');
  lowGrad.addColorStop(0.86, '#29433b');
  lowGrad.addColorStop(1, '#1e302a');
  ctx.fillStyle = lowGrad;
  ctx.fillRect(0, paintLineY, S, S - paintLineY);
  bCtx.fillStyle = '#9c9c9c';
  bCtx.fillRect(0, paintLineY, S, S - paintLineY);

  // Subtle vertical roller/brush sheen streaks on lower oil paint
  for (let i = 0; i < 420; i++) {
    const x = rnd() * S;
    const y = paintLineY + rnd() * (S - paintLineY);
    const w = 2 + rnd() * 14;
    const h = 18 + rnd() * 95;
    const light = rnd() < 0.5;
    ctx.fillStyle = light
      ? `rgba(92, 134, 118, ${0.04 + rnd() * 0.06})`
      : `rgba(18, 30, 26, ${0.05 + rnd() * 0.09})`;
    ctx.fillRect(x, y, w, h);
    rnd();
    const bv = 135 + Math.floor(rnd() * 30);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, w, h * 0.5);
  }

  // Dark uneven painted stripe separating plaster and oil paint (~1.45 m line)
  for (let x = 0; x < S; x += 6) {
    const wobble = Math.sin(x * 0.032) * 1.8 + (rnd() - 0.5) * 2.2;
    ctx.fillStyle = `rgba(22, 31, 28, ${0.85 + rnd() * 0.12})`;
    ctx.fillRect(x, paintLineY - 6 + wobble, 7, 13);
    bCtx.fillStyle = '#adadad';
    bCtx.fillRect(x, paintLineY - 6 + wobble, 7, 13);
  }

  // Bottom dark oil baseboard band ("сапожок", ~12 cm)
  const bootY = Math.round(S * (1 - 0.13 / FLOOR_HEIGHT));
  ctx.fillStyle = '#181e1c';
  ctx.fillRect(0, bootY, S, S - bootY);

  // Scuff marks & black shoe streaks near bottom & hand height
  ctx.lineCap = 'round';
  for (let i = 0; i < 65; i++) {
    const x = rnd() * S;
    const y = paintLineY + 25 + rnd() * (bootY - paintLineY - 30);
    const len = 14 + rnd() * 55;
    const ang = (rnd() - 0.5) * 0.7;
    ctx.strokeStyle = `rgba(16, 17, 16, ${0.18 + rnd() * 0.28})`;
    ctx.lineWidth = 1.5 + rnd() * 3.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Prominent peeling oil paint flakes exposing matte rough concrete plaster underneath
  const drawChip = (cx: number, cy: number, rx: number, ry: number, rot: number) => {
    const pts: Array<[number, number]> = [];
    const verts = 9 + Math.floor(rnd() * 6);
    for (let k = 0; k < verts; k++) {
      const a = (k / verts) * Math.PI * 2;
      const rad = 0.65 + rnd() * 0.55;
      pts.push([cx + Math.cos(a + rot) * rx * rad, cy + Math.sin(a + rot) * ry * rad]);
    }
    const trace = (c2d: CanvasRenderingContext2D, dx = 0) => {
      c2d.beginPath();
      c2d.moveTo(pts[0][0] + dx, pts[0][1]);
      for (let k = 1; k < pts.length; k++) c2d.lineTo(pts[k][0] + dx, pts[k][1]);
      c2d.closePath();
    };
    const offsets = [0];
    if (cx < rx * 1.4) offsets.push(S);
    if (cx > S - rx * 1.4) offsets.push(-S);

    for (const dx of offsets) {
      // Exposed rough concrete plaster patch with subtle curled paint lip
      trace(ctx, dx);
      ctx.fillStyle = '#6f6b60';
      ctx.fill();
      ctx.strokeStyle = 'rgba(24, 34, 29, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Matte recessed bump & high roughness on exposed plaster
      trace(bCtx, dx);
      bCtx.fillStyle = '#484848';
      bCtx.fill();
      bCtx.strokeStyle = '#d4d4d4';
      bCtx.lineWidth = 2.0;
      bCtx.stroke();
    }
  };

  // Moderate weathered peeling patches (avoids repetitive comic clustering)
  for (let i = 0; i < 10; i++) {
    drawChip(rnd() * S, paintLineY + 34 + rnd() * (bootY - paintLineY - 62), 14 + rnd() * 28, 10 + rnd() * 22, rnd() * Math.PI);
  }
  // Fine scattered flakes & micro-chips
  for (let i = 0; i < 42; i++) {
    drawChip(rnd() * S, paintLineY + 12 + rnd() * (bootY - paintLineY - 22), 4 + rnd() * 11, 3 + rnd() * 8, rnd() * Math.PI);
  }

  // Fine hairline plaster cracks (upper & lower wall)
  const drawCrack = (sx: number, sy: number, segs: number, width: number) => {
    let x = sx;
    let y = sy;
    ctx.strokeStyle = 'rgba(30, 25, 20, 0.50)';
    ctx.lineWidth = width;
    bCtx.strokeStyle = '#2a2a2a';
    bCtx.lineWidth = width + 0.9;
    ctx.beginPath(); ctx.moveTo(x, y);
    bCtx.beginPath(); bCtx.moveTo(x, y);
    for (let s = 0; s < segs; s++) {
      x += (rnd() - 0.5) * 28;
      y += 14 + rnd() * 24;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
      if (s === 2 && rnd() < 0.65) {
        const bx = x + (rnd() < 0.5 ? -22 : 22);
        const by = y + 18 + rnd() * 20;
        ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.moveTo(x, y);
        bCtx.moveTo(x, y); bCtx.lineTo(bx, by); bCtx.moveTo(x, y);
      }
    }
    ctx.stroke();
    bCtx.stroke();
  };
  for (let i = 0; i < 11; i++) {
    drawCrack(rnd() * S, 18 + rnd() * (paintLineY - 80), 5 + Math.floor(rnd() * 5), 0.9 + rnd() * 0.65);
  }
  for (let i = 0; i < 6; i++) {
    drawCrack(rnd() * S, paintLineY + 18 + rnd() * 140, 4 + Math.floor(rnd() * 4), 0.8 + rnd() * 0.55);
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
  };
}

/** Small Soviet terrazzo / metlakh ceramic tile floor (512×512 = 1.0 × 1.0 m world repeat!). */
function createLandingTilePbr(anisotropy: number): PbrMapSet {
  const D = 1024;
  const RES = 512;
  const S = D;
  const col = document.createElement('canvas'); col.width = RES; col.height = RES;
  const ctx = col.getContext('2d')!;
  ctx.scale(RES / D, RES / D);
  const bmp = document.createElement('canvas'); bmp.width = RES / 2; bmp.height = RES / 2;
  const bCtx = bmp.getContext('2d')!;
  bCtx.scale((RES / 2) / D, (RES / 2) / D);
  const rgh = document.createElement('canvas'); rgh.width = 4; rgh.height = 4;
  const rCtx = rgh.getContext('2d')!;

  const rnd = seededRand(50517);
  // Deep dirty grout background
  ctx.fillStyle = '#2c2924'; ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#303030'; bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#f0f0f0'; rCtx.fillRect(0, 0, S, S);

  // 8×8 small 12.5 cm tiles per 1.0 m square
  const n = 8;
  const step = S / n;
  const grout = 8;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const tx = c * step + grout * 0.5;
      const ty = r * step + grout * 0.5;
      const tw = step - grout;
      const th = step - grout;

      const base = 102 + Math.floor((rnd() - 0.5) * 28);
      const ochre = Math.floor((rnd() - 0.35) * 16);
      const isAlt = (r + c) % 2 === 0;
      const cr = Math.max(55, Math.min(165, base + (isAlt ? 6 : -4) + ochre));
      const cg = Math.max(55, Math.min(158, base + (isAlt ? 3 : -6) + Math.floor(ochre * 0.5)));
      const cb = Math.max(50, Math.min(148, base - 6));

      ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
      ctx.fillRect(tx, ty, tw, th);
      bCtx.fillStyle = '#d4d4d4';
      bCtx.fillRect(tx, ty, tw, th);
      const rv = 152 + Math.floor(rnd() * 44); // worn ceramic satin-matte
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(tx, ty, tw, th);

      // Terrazzo stone speckles
      for (let k = 0; k < 28; k++) {
        const sx = tx + 4 + rnd() * (tw - 8);
        const sy = ty + 4 + rnd() * (th - 8);
        const sz = 2 + rnd() * 4.5;
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(42,38,32,0.28)' : 'rgba(182,175,156,0.26)';
        ctx.fillRect(sx, sy, sz, sz);
      }

      // Chipped corner on some tiles
      if (rnd() < 0.28) {
        ctx.fillStyle = '#4c4942';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + 18 + rnd() * 14, ty);
        ctx.lineTo(tx, ty + 16 + rnd() * 14);
        ctx.closePath();
        ctx.fill();
        bCtx.fillStyle = '#4a4a4a';
        bCtx.fill();
      }

      // Cracked tile line
      if (rnd() < 0.34) {
        ctx.strokeStyle = 'rgba(24,22,19,0.78)';
        ctx.lineWidth = 2.6;
        bCtx.strokeStyle = '#262626';
        bCtx.lineWidth = 3.2;
        const p1x = tx + 4;
        const p1y = ty + rnd() * th;
        const p2x = tx + tw * 0.5;
        const p2y = ty + rnd() * th;
        const p3x = tx + tw - 4;
        const p3y = ty + rnd() * th;
        ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.lineTo(p3x, p3y); ctx.stroke();
        bCtx.beginPath(); bCtx.moveTo(p1x, p1y); bCtx.lineTo(p2x, p2y); bCtx.lineTo(p3x, p3y); bCtx.stroke();
      }
    }
  }

  // Foot-traffic dirt noise
  for (let i = 0; i < 1600; i++) {
    ctx.fillStyle = `rgba(26, 22, 18, ${0.04 + rnd() * 0.10})`;
    ctx.fillRect(rnd() * S, rnd() * S, 4 + rnd() * 18, 4 + rnd() * 18);
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.RepeatWrapping, THREE.RepeatWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.RepeatWrapping, THREE.RepeatWrapping),
    rough: finalizeTex(rgh, anisotropy, false, THREE.RepeatWrapping, THREE.RepeatWrapping),
  };
}

/** Pitted chipped Soviet concrete for stair treads, risers, columns & slabs (512×512 = 1.0×1.0 m). */
function createConcretePbr(anisotropy: number): PbrMapSet {
  const D = 1024;
  const RES = 512;
  const S = D;
  const col = document.createElement('canvas'); col.width = RES; col.height = RES;
  const ctx = col.getContext('2d')!;
  ctx.scale(RES / D, RES / D);
  const bmp = document.createElement('canvas'); bmp.width = 4; bmp.height = 4;
  const bCtx = bmp.getContext('2d')!;
  const rgh = document.createElement('canvas'); rgh.width = 4; rgh.height = 4;
  const rCtx = rgh.getContext('2d')!;

  const rnd = seededRand(88319);
  ctx.fillStyle = '#62605b'; ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#8d8d8d'; bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#ebebeb'; rCtx.fillRect(0, 0, S, S);

  // Blotchy aggregate patches
  for (let i = 0; i < 240; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 18 + rnd() * 72;
    ctx.fillStyle = rnd() < 0.55 ? 'rgba(38,36,33,0.10)' : 'rgba(148,144,132,0.08)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Sharp concrete pits, gravel & grit
  for (let i = 0; i < 9500; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const s = 1.5 + rnd() * 5.5;
    const dark = rnd() < 0.58;
    ctx.fillStyle = dark ? `rgba(34,32,28,${0.12 + rnd() * 0.22})` : `rgba(155,150,140,${0.08 + rnd() * 0.16})`;
    ctx.fillRect(x, y, s, s);
    const bv = dark ? 68 + Math.floor(rnd() * 44) : 148 + Math.floor(rnd() * 48);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, s, s);
  }

  // Subtle seamless concrete grime patches (no vertical side stripes so tiling is invisible!)
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 30 + rnd() * 80;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(38, 36, 32, 0.08)');
    rg.addColorStop(1, 'rgba(38, 36, 32, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Hairline concrete fractures
  ctx.strokeStyle = 'rgba(26, 24, 21, 0.72)';
  bCtx.strokeStyle = '#262626';
  for (let i = 0; i < 12; i++) {
    let x = rnd() * S;
    let y = rnd() * S;
    ctx.lineWidth = 1.8 + rnd() * 1.4;
    bCtx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y);
    bCtx.beginPath(); bCtx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (rnd() - 0.5) * 65;
      y += (rnd() - 0.5) * 65;
      ctx.lineTo(x, y);
      bCtx.lineTo(x, y);
    }
    ctx.stroke();
    bCtx.stroke();
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.RepeatWrapping, THREE.RepeatWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.RepeatWrapping, THREE.RepeatWrapping),
  };
}

/** Quilted Soviet dermatin leatherette door texture with deep bump map (256×512). */
function createDermatinDoorMaps(baseHex: string, seed: number, anisotropy: number): PbrMapSet {
  const W = 512; const H = 1024;
  const RW = 256; const RH = 512;
  const col = document.createElement('canvas'); col.width = RW; col.height = RH;
  const ctx = col.getContext('2d')!;
  ctx.scale(RW / W, RH / H);
  const bmp = document.createElement('canvas'); bmp.width = RW / 2; bmp.height = RH / 2;
  const bCtx = bmp.getContext('2d')!;
  bCtx.scale((RW / 2) / W, (RH / 2) / H);

  const rnd = seededRand(seed);
  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#cfcfcf'; bCtx.fillRect(0, 0, W, H);

  const step = 96;
  // Subtle leather grain
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,235,215,0.04)';
    ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 5, 2 + rnd() * 4);
    rnd(); rnd(); rnd();
  }

  // Deep diamond quilting pillows
  ctx.lineWidth = 5;
  bCtx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(8, 4, 2, 0.72)';
  bCtx.strokeStyle = '#181818';
  for (let y = -H; y < H * 2; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + W); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W, y); ctx.lineTo(0, y + W); ctx.stroke();
    bCtx.beginPath(); bCtx.moveTo(0, y); bCtx.lineTo(W, y + W); bCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(W, y); bCtx.lineTo(0, y + W); bCtx.stroke();
  }
  // Raised puffy highlights inside diamond centers + brass upholstery tacks
  for (let y = 0; y <= H; y += step * 0.5) {
    const offset = ((Math.round(y / (step * 0.5)) % 2) === 0) ? 0 : step * 0.5;
    for (let x = offset; x <= W; x += step) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(x, y, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a08249';
      ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
      bCtx.fillStyle = '#f8f8f8';
      bCtx.beginPath(); bCtx.arc(x, y, 5.5, 0, Math.PI * 2); bCtx.fill();
    }
  }

  // Kick scuffs near bottom
  const g = ctx.createLinearGradient(0, H * 0.72, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(8,6,5,0.58)');
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  return {
    map: finalizeTex(col, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
  };
}

/** Heavy hammered/scratched steel door texture (256×512). */
function createSteelDoorMaps(baseHex: string, seed: number, anisotropy: number): PbrMapSet {
  const W = 512; const H = 1024;
  const RW = 256; const RH = 512;
  const col = document.createElement('canvas'); col.width = RW; col.height = RH;
  const ctx = col.getContext('2d')!;
  ctx.scale(RW / W, RH / H);
  const bmp = document.createElement('canvas'); bmp.width = RW / 2; bmp.height = RH / 2;
  const bCtx = bmp.getContext('2d')!;
  bCtx.scale((RW / 2) / W, (RH / 2) / H);
  const rnd = seededRand(seed);

  ctx.fillStyle = baseHex; ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#888888'; bCtx.fillRect(0, 0, W, H);

  // Hammered dimple patina
  for (let i = 0; i < 4200; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const r = 2 + rnd() * 5;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(180,190,195,0.05)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    const bv = 108 + Math.floor(rnd() * 58);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.beginPath(); bCtx.arc(x, y, r * 0.8, 0, Math.PI * 2); bCtx.fill();
    rnd();
  }

  // Rust streaks near hinges & bottom seam
  for (let i = 0; i < 45; i++) {
    const x = rnd() < 0.4 ? rnd() * 56 : rnd() * W;
    const y = rnd() < 0.5 ? H - rnd() * 200 : rnd() * H;
    ctx.fillStyle = `rgba(92, 48, 24, ${0.18 + rnd() * 0.25})`;
    ctx.fillRect(x, y, 6 + rnd() * 22, 12 + rnd() * 68);
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
  };
}

/** Aged Soviet painted heating pipe texture with vertical moisture runs & realistic flaky rust (256x256). */
function createRustyPipePbr(anisotropy: number): PbrMapSet {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S;
  col.height = S;
  const ctx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = S;
  bmp.height = S;
  const bCtx = bmp.getContext('2d')!;
  const rnd = seededRand(8123);

  // Dark Soviet teal-green oil enamel base
  ctx.fillStyle = '#335249';
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, S, S);

  // Subtle uneven aged paint mottling & brush streaks
  for (let i = 0; i < 160; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const w = 8 + rnd() * 28;
    const h = 14 + rnd() * 52;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(20, 34, 30, 0.14)' : 'rgba(84, 114, 102, 0.1)';
    ctx.fillRect(x, y, w, h);
    const bv = 118 + Math.floor(rnd() * 34);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(x, y, w * 0.7, h * 0.8);
  }

  // Heavy rust patches + chipped paint exposing oxidized dark iron
  for (let i = 0; i < 58; i++) {
    const rx = rnd() * S;
    const ry = rnd() * S;
    const rad = 6 + rnd() * 22;
    const g = ctx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    const deep = rnd() < 0.45;
    g.addColorStop(0, deep ? 'rgba(72, 32, 16, 0.82)' : 'rgba(128, 60, 24, 0.72)');
    g.addColorStop(0.55, 'rgba(104, 48, 20, 0.46)');
    g.addColorStop(1, 'rgba(92, 42, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.fill();

    // Pitted roughness depression in bump map
    const bg = bCtx.createRadialGradient(rx, ry, 1, rx, ry, rad);
    bg.addColorStop(0, 'rgba(38, 38, 38, 0.75)');
    bg.addColorStop(0.75, 'rgba(170, 170, 170, 0.35)');
    bg.addColorStop(1, 'rgba(136, 136, 136, 0)');
    bCtx.fillStyle = bg;
    bCtx.beginPath();
    bCtx.arc(rx, ry, rad, 0, Math.PI * 2);
    bCtx.fill();
  }

  // Vertical rust drips & condensation trails
  for (let i = 0; i < 40; i++) {
    const x = rnd() * S;
    const y = rnd() * S * 0.65;
    const h = 36 + rnd() * 120;
    const w = 1.5 + rnd() * 4.2;
    const dg = ctx.createLinearGradient(x, y, x, y + h);
    dg.addColorStop(0, `rgba(118, 54, 22, ${0.42 + rnd() * 0.3})`);
    dg.addColorStop(0.65, `rgba(82, 38, 18, ${0.22 + rnd() * 0.2})`);
    dg.addColorStop(1, 'rgba(60, 28, 14, 0)');
    ctx.fillStyle = dg;
    ctx.fillRect(x, y, w, h);
  }

  // Fine granular corrosion flecks
  for (let i = 0; i < 750; i++) {
    const px = rnd() * S;
    const py = rnd() * S;
    ctx.fillStyle =
      rnd() < 0.6 ? 'rgba(136, 66, 26, 0.36)' : 'rgba(28, 22, 18, 0.34)';
    ctx.fillRect(px, py, 1.5 + rnd() * 2.5, 1.5 + rnd() * 2.5);
    const bv = rnd() < 0.5 ? 64 : 184;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.fillRect(px, py, 2, 2);
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.RepeatWrapping, THREE.RepeatWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.RepeatWrapping, THREE.RepeatWrapping),
  };
}

/** Seamless 256x256 aged Soviet cast-iron radiator enamel: dusty muted olive-grey paint, fine sand-cast grain, realistic dark umber rust & grime. */
function createRustyRadiatorPbr(anisotropy: number): PbrMapSet {
  const S = 256;
  const col = document.createElement('canvas');
  col.width = S;
  col.height = S;
  const ctx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = S;
  bmp.height = S;
  const bCtx = bmp.getContext('2d')!;
  const rnd = seededRand(8297);

  // Seamless X helper so horizontal tiling across radiator width has zero visible seams
  const wrapXs = (x: number, pad: number): number[] => {
    const out = [x];
    if (x < pad) out.push(x + S);
    if (x > S - pad) out.push(x - S);
    return out;
  };

  // Dusty Soviet faded grey-olive cast-iron enamel (sootier top & damp rusty base)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, S);
  baseGrad.addColorStop(0.0, '#3e3d35');
  baseGrad.addColorStop(0.14, '#505046');
  baseGrad.addColorStop(0.54, '#555449');
  baseGrad.addColorStop(0.80, '#47453b');
  baseGrad.addColorStop(1.0, '#332b24');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#888888';
  bCtx.fillRect(0, 0, S, S);

  // Soft uneven mottling, old oil-paint patina & dusty soot clouds (seamless X)
  for (let i = 0; i < 140; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const rx = 12 + rnd() * 28;
    const ry = 10 + rnd() * 26;
    const dark = rnd() < 0.62;
    const alpha = 0.06 + rnd() * 0.1;
    const rgb = dark ? '32, 30, 26' : '96, 94, 82';
    for (const wx of wrapXs(x, rx)) {
      const g = ctx.createRadialGradient(wx, y, 0, wx, y, Math.max(rx, ry));
      g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(wx, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle vertical multi-coat brushed enamel ridges
  for (let i = 0; i < 170; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const w = 1 + rnd() * 2.5;
    const h = 16 + rnd() * 56;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(26, 25, 21, 0.09)' : 'rgba(104, 102, 90, 0.06)';
    for (const wx of wrapXs(x, w + 1)) {
      ctx.fillRect(wx, y, w, h);
    }
    const bv = rnd() < 0.5 ? 122 : 148;
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
    for (const wx of wrapXs(x, w + 1)) {
      bCtx.fillRect(wx, y, w, h);
    }
  }

  // Fine sand-cast iron pebbled grain across entire surface
  for (let i = 0; i < 3200; i++) {
    const px = rnd() * S;
    const py = rnd() * S;
    const sz = 1 + rnd() * 1.4;
    const light = rnd() < 0.44;
    ctx.fillStyle = light ? 'rgba(106, 104, 92, 0.09)' : 'rgba(22, 20, 17, 0.13)';
    ctx.fillRect(px, py, sz, sz);
    const bv = light ? 156 + Math.floor(rnd() * 34) : 82 + Math.floor(rnd() * 38);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.48)`;
    bCtx.fillRect(px, py, sz, sz);
  }

  // Soft desaturated rust & dark grime bleed patches along seams & worn areas (organic, never orange dots)
  const drawWeatheredRustPatch = (cx: number, cy: number, rx: number, ry: number, strength: number) => {
    const subCount = 3 + Math.floor(rnd() * 4);
    for (const wx of wrapXs(cx, rx * 1.6)) {
      // Wide subtle dirty oxide stain feathered smoothly into surrounding enamel
      const hg = ctx.createRadialGradient(wx, cy, 0, wx, cy, Math.max(rx, ry) * 1.45);
      hg.addColorStop(0, `rgba(54, 34, 24, ${0.28 * strength})`);
      hg.addColorStop(0.55, `rgba(46, 31, 23, ${0.14 * strength})`);
      hg.addColorStop(1, 'rgba(46, 31, 23, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.ellipse(wx, cy, rx * 1.45, ry * 1.35, rnd() * Math.PI, 0, Math.PI * 2);
      ctx.fill();

      // Irregular dark chipped core (low saturation umber / burnt-iron brown)
      for (let k = 0; k < subCount; k++) {
        const ox = wx + (rnd() - 0.5) * rx * 1.05;
        const oy = cy + (rnd() - 0.5) * ry * 0.9;
        const erx = rx * (0.3 + rnd() * 0.42);
        const ery = ry * (0.24 + rnd() * 0.36);
        const rot = rnd() * Math.PI;
        const darkCore = rnd() < 0.55;
        ctx.fillStyle = darkCore
          ? `rgba(${38 + Math.floor(rnd() * 14)}, ${26 + Math.floor(rnd() * 10)}, ${20 + Math.floor(rnd() * 8)}, ${(0.5 + rnd() * 0.28) * strength})`
          : `rgba(${68 + Math.floor(rnd() * 16)}, ${42 + Math.floor(rnd() * 12)}, ${26 + Math.floor(rnd() * 8)}, ${(0.42 + rnd() * 0.25) * strength})`;
        ctx.beginPath();
        ctx.ellipse(ox, oy, erx, ery, rot, 0, Math.PI * 2);
        ctx.fill();

        bCtx.fillStyle = 'rgba(54, 54, 54, 0.58)';
        bCtx.beginPath();
        bCtx.ellipse(ox, oy, erx * 0.95, ery * 0.95, rot, 0, Math.PI * 2);
        bCtx.fill();
      }

      // Faint hairline paint flake edge highlight in bump map
      bCtx.fillStyle = 'rgba(176, 176, 176, 0.26)';
      bCtx.beginPath();
      bCtx.ellipse(wx, cy, rx * 0.92, ry * 0.78, rnd() * Math.PI, 0, Math.PI * 2);
      bCtx.fill();
    }
  };

  // Seam-heavy oxidation: bottom condensation band (0.74..0.99*S) & top manifold collar (0.01..0.17*S)
  for (let i = 0; i < 46; i++) {
    const isBottom = rnd() < 0.66;
    const cx = rnd() * S;
    const cy = isBottom ? S * (0.74 + rnd() * 0.25) : S * (0.01 + rnd() * 0.16);
    drawWeatheredRustPatch(cx, cy, 4 + rnd() * 8, 2.5 + rnd() * 6, 0.95);
  }
  // Restrained, small scattered mid-body patina & paint scratches (never polka-dotted)
  for (let i = 0; i < 20; i++) {
    drawWeatheredRustPatch(rnd() * S, S * (0.20 + rnd() * 0.52), 2.5 + rnd() * 5, 2 + rnd() * 4.5, 0.65);
  }

  // Fine hairline vertical soot & condensation rust drips from top manifold & scattered chips
  for (let i = 0; i < 58; i++) {
    const x = rnd() * S;
    const y = rnd() < 0.62 ? rnd() * S * 0.2 : S * (0.2 + rnd() * 0.45);
    const h = 16 + rnd() * 62;
    const w = 0.8 + rnd() * 1.9;
    const isRust = rnd() < 0.42;
    const rgb = isRust ? '62, 37, 24' : '30, 26, 22';
    const a = isRust ? 0.18 + rnd() * 0.18 : 0.18 + rnd() * 0.2;
    for (const wx of wrapXs(x, w + 1)) {
      const dg = ctx.createLinearGradient(wx, y, wx, y + h);
      dg.addColorStop(0, `rgba(${rgb}, ${a})`);
      dg.addColorStop(0.55, `rgba(${rgb}, ${a * 0.45})`);
      dg.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = dg;
      ctx.fillRect(wx, y, w, h);
    }
  }

  // Fine dark oxide pitting & airborne dust specks for crisp close-up texture
  for (let i = 0; i < 620; i++) {
    const px = rnd() * S;
    const py = rnd() * S;
    const rust = rnd() < 0.36;
    ctx.fillStyle = rust ? 'rgba(66, 40, 26, 0.32)' : 'rgba(26, 23, 19, 0.28)';
    ctx.fillRect(px, py, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping),
  };
}

function createPlaqueTexture(text: string, anisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 80;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#c4bba2'; ctx.fillRect(0, 0, 128, 80);
  ctx.strokeStyle = '#24201c'; ctx.lineWidth = 6; ctx.strokeRect(4, 4, 120, 72);
  // Corner screw dots
  ctx.fillStyle = '#403b35';
  for (const [sx, sy] of [[14, 14], [114, 14], [14, 66], [114, 66]]) {
    ctx.beginPath(); ctx.arc(sx, sy, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#181614';
  ctx.font = 'bold 46px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 43);
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

function createWarningSignTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#d6b428'; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#181612'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, S - 16, S - 16);
  // Bold triangle
  ctx.beginPath();
  ctx.moveTo(S * 0.5, 28);
  ctx.lineTo(S - 32, 186);
  ctx.lineTo(32, 186);
  ctx.closePath();
  ctx.lineWidth = 12;
  ctx.strokeStyle = '#15130f';
  ctx.stroke();
  // Lightning bolt
  ctx.fillStyle = '#15130f';
  ctx.beginPath();
  ctx.moveTo(132, 66);
  ctx.lineTo(106, 124);
  ctx.lineTo(132, 124);
  ctx.lineTo(116, 172);
  ctx.lineTo(156, 110);
  ctx.lineTo(128, 110);
  ctx.closePath();
  ctx.fill();
  // Russian caption
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ОСТОРОЖНО!', S * 0.5, 214);
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('НАПРЯЖЕНИЕ', S * 0.5, 236);
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

/** Paired PBR maps for Soviet painted-steel electrical breaker cabinets (512×512). */
function createBreakerCabinetPbr(anisotropy: number): PbrMapSet {
  const S = 512;
  const col = document.createElement('canvas'); col.width = S; col.height = S;
  const ctx = col.getContext('2d')!;
  const bmp = document.createElement('canvas'); bmp.width = S / 2; bmp.height = S / 2;
  const bCtx = bmp.getContext('2d')!;
  bCtx.scale(0.5, 0.5);
  const rgh = document.createElement('canvas'); rgh.width = S / 2; rgh.height = S / 2;
  const rCtx = rgh.getContext('2d')!;
  rCtx.scale(0.5, 0.5);
  const rnd = seededRand(40419);

  // Aged Soviet grey-green hammer-tone enamel
  ctx.fillStyle = '#4c5752'; ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#888888'; bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#8c8c8c'; rCtx.fillRect(0, 0, S, S);

  // Subtle sprayed enamel grain & grime
  for (let i = 0; i < 3600; i++) {
    const x = rnd() * S;
    const y = rnd() * S;
    const r = 1.5 + rnd() * 4.5;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(20, 26, 22, 0.08)' : 'rgba(130, 145, 138, 0.06)';
    ctx.fillRect(x, y, r, r);
    const bv = 118 + Math.floor(rnd() * 42);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, y, r, r);
    const rv = 112 + Math.floor(rnd() * 72);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, r * 1.4, r * 1.4);
  }

  // Worn darkened border & chipped edge patina
  ctx.strokeStyle = 'rgba(22, 24, 21, 0.65)';
  ctx.lineWidth = 18;
  ctx.strokeRect(9, 9, S - 18, S - 18);
  bCtx.strokeStyle = '#555555';
  bCtx.lineWidth = 12;
  bCtx.strokeRect(6, 6, S - 12, S - 12);

  // Rust drips around edges & lower louvers
  for (let i = 0; i < 42; i++) {
    const onEdge = rnd() < 0.6;
    const x = onEdge ? (rnd() < 0.5 ? rnd() * 42 : S - rnd() * 42) : rnd() * S;
    const y = onEdge ? rnd() * S : S * 0.62 + rnd() * S * 0.36;
    const w = 4 + rnd() * 16;
    const h = 10 + rnd() * 52;
    ctx.fillStyle = `rgba(104, 52, 26, ${0.22 + rnd() * 0.28})`;
    ctx.fillRect(x, y, w, h);
    bCtx.fillStyle = '#5a5a5a';
    bCtx.fillRect(x, y, w, h * 0.7);
    rCtx.fillStyle = '#e4e4e4';
    rCtx.fillRect(x, y, w, h);
  }

  // Scratches near lock latch
  ctx.strokeStyle = 'rgba(175, 182, 178, 0.42)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 16; i++) {
    const sx = S * 0.78 + (rnd() - 0.5) * 48;
    const sy = S * 0.50 + (rnd() - 0.5) * 60;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rnd() - 0.5) * 28, sy + (rnd() - 0.5) * 18);
    ctx.stroke();
  }

  return {
    map: finalizeTex(col, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    rough: finalizeTex(rgh, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
  };
}

/** Crisp Soviet induction electric meter dial faceplate (128×128). */
function createMeterFaceTexture(digits: string, anisotropy: number): THREE.CanvasTexture {
  const S = 128;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#141618'; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = '#585c60'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, S - 8, S - 8);
  // Digit counter window
  ctx.fillStyle = '#1d1f21'; ctx.fillRect(16, 18, 96, 30);
  ctx.strokeStyle = '#707478'; ctx.lineWidth = 2; ctx.strokeRect(16, 18, 96, 30);
  const dArr = digits.split('');
  for (let i = 0; i < 6; i++) {
    const bx = 19 + i * 15.2;
    ctx.fillStyle = i === 5 ? '#6e241f' : '#252729';
    ctx.fillRect(bx, 21, 13.5, 24);
    ctx.fillStyle = '#e5e0cf';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(dArr[i] || '0', bx + 6.75, 33.5);
  }
  // Spinning aluminum disc slot
  ctx.fillStyle = '#8b9092'; ctx.fillRect(22, 60, 84, 14);
  ctx.fillStyle = '#1f2224'; ctx.fillRect(22, 60, 84, 3);
  ctx.fillStyle = '#b02822'; ctx.fillRect(68, 63, 12, 11);
  // Technical markings
  ctx.fillStyle = '#c8c4b4';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('кВт·ч  220В', S * 0.5, 96);
  ctx.font = '10px monospace';
  ctx.fillStyle = '#929698';
  ctx.fillText('СО-И446 • СССР', S * 0.5, 113);
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

/** Small stencil enamel label plate for breaker panels (e.g. ЩЭ-4). */
function createPanelLabelTexture(text: string, anisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 56;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#242926'; ctx.fillRect(0, 0, 160, 56);
  ctx.strokeStyle = '#9da299'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 152, 48);
  ctx.fillStyle = '#d8d4c5';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 80, 29);
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

function createWindowGlassTexture(anisotropy: number): THREE.CanvasTexture {
  const S = 512;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#314256');
  grad.addColorStop(0.55, '#1e2a38');
  grad.addColorStop(1, '#10161f');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, S, S);
  // Wire-mesh reinforced Soviet glass pattern
  ctx.strokeStyle = 'rgba(18, 24, 30, 0.52)';
  ctx.lineWidth = 2;
  for (let i = 0; i < S; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke();
  }
  const rad = ctx.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.72);
  rad.addColorStop(0, 'rgba(0,0,0,0)');
  rad.addColorStop(1, 'rgba(6,8,10,0.82)');
  ctx.fillStyle = rad; ctx.fillRect(0, 0, S, S);
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

function createNoticeBoardTexture(anisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384;
  const ctx = cv.getContext('2d')!;
  const rnd = seededRand(5521);
  ctx.fillStyle = '#473628'; ctx.fillRect(0, 0, 512, 384);
  const flyers = [
    { x: 24, y: 26, w: 136, h: 168, rot: -0.05, head: 'ВНИМАНИЕ!' },
    { x: 186, y: 20, w: 130, h: 150, rot: 0.04, head: 'ОТКЛЮЧЕНИЕ' },
    { x: 342, y: 34, w: 142, h: 164, rot: -0.03, head: 'ПРОДАМ' },
    { x: 76, y: 214, w: 168, h: 138, rot: 0.06, head: 'ЖЭК №4' },
    { x: 280, y: 218, w: 156, h: 130, rot: -0.07, head: 'СОБРАНИЕ' },
  ];
  for (const p of flyers) {
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
    ctx.rotate(p.rot);
    ctx.fillStyle = rnd() < 0.5 ? '#c6bd9d' : '#b2aa92';
    ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    ctx.fillStyle = '#201c18';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(p.head, 0, -p.h / 2 + 24);
    ctx.fillStyle = 'rgba(30,28,24,0.62)';
    for (let ly = -p.h / 2 + 40; ly < p.h / 2 - 14; ly += 12) {
      ctx.fillRect(-p.w / 2 + 12, ly, (p.w - 24) * (0.45 + rnd() * 0.5), 4);
    }
    // Tape corner
    ctx.fillStyle = 'rgba(205, 194, 152, 0.72)';
    ctx.fillRect(-16, -p.h / 2 - 5, 32, 12);
    ctx.restore();
  }
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

function createIntercomTexture(anisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#2f3437'; ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#565c60'; ctx.lineWidth = 4; ctx.strokeRect(4, 4, 120, 248);
  // Speaker grill holes
  ctx.fillStyle = '#111314';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 6; c++) {
      ctx.beginPath(); ctx.arc(24 + c * 16, 28 + r * 12, 3, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Keypad buttons 3×4
  const labels = ['1','2','3','4','5','6','7','8','9','B','0','K'];
  ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const bx = 18 + c * 32;
      const by = 112 + r * 28;
      ctx.fillStyle = '#73797c'; ctx.fillRect(bx, by, 26, 22);
      ctx.fillStyle = '#141618'; ctx.fillText(labels[r * 3 + c], bx + 13, by + 11.5);
    }
  }
  // Keyfob circle
  ctx.fillStyle = '#181a1c';
  ctx.beginPath(); ctx.arc(64, 232, 14, 0, Math.PI * 2); ctx.fill();
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

function createDoormatTexture(anisotropy: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
  const ctx = cv.getContext('2d')!;
  const rnd = seededRand(3319);
  ctx.fillStyle = '#4c3e32'; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#261e18'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, 242, 242);
  for (let i = 0; i < 2400; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(108,88,68,0.28)' : 'rgba(26,20,16,0.32)';
    ctx.fillRect(rnd() * 256, rnd() * 256, 5, 3);
  }
  return finalizeTex(cv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
}

/** Paired PBR maps for worn Soviet lacquered birch/pine stool wood (512×512). */
function createWoodStoolPbr(anisotropy: number): PbrMapSet {
  const S = 512;
  const col = document.createElement('canvas'); col.width = S; col.height = S;
  const ctx = col.getContext('2d')!;
  const bmp = document.createElement('canvas'); bmp.width = S / 2; bmp.height = S / 2;
  const bCtx = bmp.getContext('2d')!;
  bCtx.scale(0.5, 0.5);
  const rgh = document.createElement('canvas'); rgh.width = S / 2; rgh.height = S / 2;
  const rCtx = rgh.getContext('2d')!;
  rCtx.scale(0.5, 0.5);
  const rnd = seededRand(77412);

  ctx.fillStyle = '#6c4a2e'; ctx.fillRect(0, 0, S, S);
  bCtx.fillStyle = '#8a8a8a'; bCtx.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#9e9e9e'; rCtx.fillRect(0, 0, S, S);

  // Flowing wood grain rings & longitudinal fiber streaks
  for (let y = 0; y < S; y += 2) {
    const wave = Math.sin(y * 0.045) * 0.5 + Math.sin(y * 0.17) * 0.28 + (rnd() - 0.5) * 0.22;
    const tone = Math.round(wave * 18);
    ctx.fillStyle = `rgb(${108 + tone}, ${74 + Math.round(tone * 0.72)}, ${46 + Math.round(tone * 0.52)})`;
    ctx.fillRect(0, y, S, 2);
    const bv = 132 + Math.round(wave * 24);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, S, 2);
    const rv = 152 + Math.round(wave * 28);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, S, 2);
  }
  // Fine knots & varnish scratches
  for (let i = 0; i < 6; i++) {
    const kx = 60 + rnd() * (S - 120);
    const ky = 60 + rnd() * (S - 120);
    const rg = ctx.createRadialGradient(kx, ky, 2, kx, ky, 18 + rnd() * 14);
    rg.addColorStop(0, 'rgba(38, 22, 12, 0.72)');
    rg.addColorStop(1, 'rgba(38, 22, 12, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath(); ctx.ellipse(kx, ky, 24, 10, rnd() * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  for (let i = 0; i < 36; i++) {
    ctx.strokeStyle = rnd() < 0.5 ? 'rgba(196, 162, 118, 0.20)' : 'rgba(28, 16, 8, 0.28)';
    ctx.lineWidth = 1 + rnd() * 1.4;
    const sx = rnd() * S; const sy = rnd() * S;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (rnd() - 0.5) * 65, sy + (rnd() - 0.5) * 14); ctx.stroke();
  }
  // Plank seam groove across center
  ctx.fillStyle = 'rgba(24, 14, 8, 0.78)';
  ctx.fillRect(0, S * 0.5 - 2, S, 4);
  bCtx.fillStyle = '#202020';
  bCtx.fillRect(0, S * 0.5 - 3, S, 6);
  rCtx.fillStyle = '#ececec';
  rCtx.fillRect(0, S * 0.5 - 3, S, 6);

  return {
    map: finalizeTex(col, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmp, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    rough: finalizeTex(rgh, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
  };
}

/** Realistic weathered corrugated kraft cardboard box textures (top flaps, front/back stencil, ends, bottom, bump). */
function createCardboardBoxTextures(anisotropy: number): {
  topMap: THREE.CanvasTexture;
  sideMap: THREE.CanvasTexture;
  endMap: THREE.CanvasTexture;
  bottomMap: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const S = 512;

  const paintKraftBase = (ctx: CanvasRenderingContext2D, seed: number, bottomGrime: boolean) => {
    const rnd = seededRand(seed);
    // Warm aged kraft base
    ctx.fillStyle = '#9c7c55';
    ctx.fillRect(0, 0, S, S);

    // Subtle organic mottled tone patches
    for (let i = 0; i < 42; i++) {
      const px = rnd() * S;
      const py = rnd() * S;
      const rad = 28 + rnd() * 78;
      const g = ctx.createRadialGradient(px, py, 2, px, py, rad);
      const dark = rnd() < 0.55;
      g.addColorStop(0, dark ? 'rgba(92, 68, 40, 0.16)' : 'rgba(184, 152, 110, 0.13)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    // Fine corrugated flute lines (subtle horizontal shading ribs)
    for (let y = 0; y < S; y += 6) {
      ctx.fillStyle = y % 12 === 0 ? 'rgba(66, 46, 26, 0.085)' : 'rgba(210, 178, 134, 0.065)';
      ctx.fillRect(0, y, S, 3);
    }

    // Recycled paper fibers & specks
    for (let i = 0; i < 2800; i++) {
      const fx = rnd() * S;
      const fy = rnd() * S;
      ctx.fillStyle =
        rnd() < 0.5
          ? `rgba(54, 36, 20, ${0.09 + rnd() * 0.16})`
          : `rgba(214, 184, 142, ${0.06 + rnd() * 0.10})`;
      ctx.fillRect(fx, fy, 1 + rnd() * 4, 1 + rnd() * 1.4);
    }

    // Edge darkening & worn creases
    const edgeG = ctx.createLinearGradient(0, 0, S, 0);
    edgeG.addColorStop(0, 'rgba(42, 28, 16, 0.34)');
    edgeG.addColorStop(0.06, 'rgba(42, 28, 16, 0)');
    edgeG.addColorStop(0.94, 'rgba(42, 28, 16, 0)');
    edgeG.addColorStop(1, 'rgba(42, 28, 16, 0.34)');
    ctx.fillStyle = edgeG;
    ctx.fillRect(0, 0, S, S);

    const vertG = ctx.createLinearGradient(0, 0, 0, S);
    vertG.addColorStop(0, 'rgba(46, 32, 18, 0.28)');
    vertG.addColorStop(0.07, 'rgba(46, 32, 18, 0)');
    vertG.addColorStop(0.84, 'rgba(46, 32, 18, 0)');
    vertG.addColorStop(1, bottomGrime ? 'rgba(30, 22, 14, 0.52)' : 'rgba(46, 32, 18, 0.30)');
    ctx.fillStyle = vertG;
    ctx.fillRect(0, 0, S, S);

    // Subtle cardboard dents & scuff scratches
    ctx.strokeStyle = 'rgba(218, 192, 152, 0.18)';
    for (let i = 0; i < 18; i++) {
      ctx.lineWidth = 1 + rnd() * 1.5;
      const sx = rnd() * S;
      const sy = rnd() * S;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rnd() - 0.5) * 44, sy + (rnd() - 0.5) * 18);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(34, 22, 12, 0.26)';
    for (let i = 0; i < 10; i++) {
      ctx.lineWidth = 1 + rnd() * 1.8;
      const sx = rnd() * S;
      const sy = rnd() * S;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rnd() - 0.5) * 58, sy + (rnd() - 0.5) * 20);
      ctx.stroke();
    }

    // Light edge highlight right along cardboard rim for tactile crisp corners
    ctx.strokeStyle = 'rgba(206, 174, 130, 0.24)';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, S - 5, S - 5);
  };

  const drawTapeStrip = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    // Soft shadow under packing tape edge
    ctx.fillStyle = 'rgba(30, 20, 10, 0.26)';
    ctx.fillRect(x - 3, y - 2, w + 6, h + 4);
    // Warm amber translucent packing tape
    ctx.fillStyle = 'rgba(182, 138, 78, 0.78)';
    ctx.fillRect(x, y, w, h);
    // Crisp specular crease streak down the tape
    ctx.fillStyle = 'rgba(232, 204, 152, 0.24)';
    ctx.fillRect(x + w * 0.16, y, w * 0.14, h);
    ctx.fillStyle = 'rgba(128, 92, 46, 0.26)';
    ctx.fillRect(x + w * 0.48, y, 2, h);
    // Slight crinkled edge lines
    ctx.strokeStyle = 'rgba(72, 48, 24, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  };

  // --- TOP FACE: 2 flaps + central dark seam + packing tape + cross strip ---
  const topCv = document.createElement('canvas'); topCv.width = S; topCv.height = S;
  const tCtx = topCv.getContext('2d')!;
  paintKraftBase(tCtx, 81101, false);
  // Subtle tone difference between left and right top flaps
  tCtx.fillStyle = 'rgba(36, 24, 12, 0.08)';
  tCtx.fillRect(0, 0, S, S * 0.5);
  // Slight flap edge shadow along center seam
  tCtx.fillStyle = 'rgba(22, 14, 8, 0.68)';
  tCtx.fillRect(0, S * 0.5 - 4, S, 8);
  // Packing tape running across seam horizontally + shorter cross tape
  drawTapeStrip(tCtx, 0, S * 0.5 - 38, S, 76);
  drawTapeStrip(tCtx, S * 0.5 - 32, S * 0.18, 64, S * 0.64);
  // Re-hint thin shadow line showing through semi-translucent tape
  tCtx.fillStyle = 'rgba(42, 28, 16, 0.42)';
  tCtx.fillRect(0, S * 0.5 - 2, S, 4);
  // Corner dust & crease wrinkles
  tCtx.strokeStyle = 'rgba(44, 30, 16, 0.30)';
  tCtx.lineWidth = 2;
  tCtx.beginPath();
  tCtx.moveTo(28, 28); tCtx.lineTo(118, 52);
  tCtx.moveTo(S - 32, S - 36); tCtx.lineTo(S - 110, S - 64);
  tCtx.stroke();

  // --- SIDE FACE (FRONT/BACK): tape fold tab, shipping arrows, fragile icon, faded label, grime ---
  const sideCv = document.createElement('canvas'); sideCv.width = S; sideCv.height = S;
  const sCtx = sideCv.getContext('2d')!;
  paintKraftBase(sCtx, 81102, true);
  // Top tape tab folded down from the lid cross-strip
  drawTapeStrip(sCtx, S * 0.5 - 32, 0, 64, 108);
  // Slight crease line below top edge
  sCtx.fillStyle = 'rgba(34, 22, 12, 0.25)';
  sCtx.fillRect(0, 16, S, 3);
  // Faded dark shipping stencil icons on bottom-left
  sCtx.save();
  sCtx.fillStyle = 'rgba(30, 24, 20, 0.62)';
  sCtx.strokeStyle = 'rgba(30, 24, 20, 0.62)';
  sCtx.lineWidth = 5;
  // Two "THIS SIDE UP" arrows
  const drawUpArrow = (ax: number, ay: number) => {
    sCtx.beginPath();
    sCtx.moveTo(ax, ay - 38);
    sCtx.lineTo(ax - 16, ay - 14);
    sCtx.lineTo(ax + 16, ay - 14);
    sCtx.closePath();
    sCtx.fill();
    sCtx.fillRect(ax - 6, ay - 15, 12, 42);
  };
  drawUpArrow(82, 345);
  drawUpArrow(126, 345);
  sCtx.fillRect(62, 384, 84, 7);
  // Fragile wine-glass icon beside arrows
  sCtx.beginPath();
  sCtx.moveTo(176, 308);
  sCtx.lineTo(212, 308);
  sCtx.lineTo(207, 344);
  sCtx.quadraticCurveTo(194, 356, 181, 344);
  sCtx.closePath();
  sCtx.fill();
  sCtx.fillRect(191, 348, 6, 34);
  sCtx.fillRect(174, 382, 40, 6);
  // Stencil frame & Cyrillic shipping text
  sCtx.font = 'bold 34px monospace';
  sCtx.fillText('№ 47', 356, 350);
  sCtx.font = 'bold 20px monospace';
  sCtx.fillText('ОСТОРОЖНО', 64, 424);
  sCtx.restore();
  // Aged cream paper shipping sticker tilted slightly on upper right
  sCtx.save();
  sCtx.translate(370, 178);
  sCtx.rotate(0.05);
  sCtx.fillStyle = 'rgba(208, 196, 168, 0.86)';
  sCtx.fillRect(-72, -48, 144, 96);
  sCtx.strokeStyle = 'rgba(64, 52, 38, 0.42)';
  sCtx.lineWidth = 2;
  sCtx.strokeRect(-72, -48, 144, 96);
  // Barcode / printed lines on label
  sCtx.fillStyle = 'rgba(38, 34, 30, 0.72)';
  sCtx.fillRect(-58, -34, 76, 7);
  sCtx.fillRect(-58, -20, 108, 4);
  sCtx.fillRect(-58, -10, 92, 4);
  for (let b = 0; b < 22; b++) {
    const bw = b % 3 === 0 ? 4 : 2;
    sCtx.fillRect(-58 + b * 5.2, 8, bw, 28);
  }
  sCtx.restore();
  // Darkened grime speckles near bottom
  const sRnd = seededRand(81115);
  for (let i = 0; i < 420; i++) {
    sCtx.fillStyle = `rgba(26, 20, 14, ${0.12 + sRnd() * 0.22})`;
    sCtx.fillRect(sRnd() * S, S - 4 - sRnd() * 68, 2 + sRnd() * 6, 2 + sRnd() * 5);
  }

  // --- END FACE (LEFT/RIGHT): tape tab folded down, box flap seam shadow, handling marks ---
  const endCv = document.createElement('canvas'); endCv.width = S; endCv.height = S;
  const eCtx = endCv.getContext('2d')!;
  paintKraftBase(eCtx, 81103, true);
  drawTapeStrip(eCtx, S * 0.5 - 38, 0, 76, 128);
  // Corner box-glued seam line on left edge
  eCtx.fillStyle = 'rgba(42, 28, 16, 0.32)';
  eCtx.fillRect(28, 0, 3, S);
  // Faded stencil handling symbol
  eCtx.fillStyle = 'rgba(30, 24, 20, 0.44)';
  eCtx.strokeStyle = 'rgba(30, 24, 20, 0.44)';
  eCtx.lineWidth = 5;
  eCtx.strokeRect(184, 272, 144, 72);
  eCtx.font = 'bold 28px monospace';
  eCtx.fillText('КВ. 50', 202, 318);
  // Bottom scuffs
  const eRnd = seededRand(81129);
  for (let i = 0; i < 260; i++) {
    eCtx.fillStyle = `rgba(28, 22, 16, ${0.1 + eRnd() * 0.2})`;
    eCtx.fillRect(eRnd() * S, S - 4 - eRnd() * 54, 2 + eRnd() * 6, 2 + eRnd() * 4);
  }

  // --- BOTTOM FACE: plain grimy corrugated cardboard + center flap seam ---
  const botCv = document.createElement('canvas'); botCv.width = S; botCv.height = S;
  const bCtx = botCv.getContext('2d')!;
  paintKraftBase(bCtx, 81104, false);
  bCtx.fillStyle = 'rgba(30, 20, 12, 0.35)';
  bCtx.fillRect(0, 0, S, S);
  bCtx.fillStyle = 'rgba(18, 12, 8, 0.72)';
  bCtx.fillRect(0, S * 0.5 - 4, S, 8);
  drawTapeStrip(bCtx, 0, S * 0.5 - 32, S, 64);

  // --- SHARED BUMP MAP: subtle corrugated ribs + paper grain + center seam relief ---
  const bmpCv = document.createElement('canvas'); bmpCv.width = S / 2; bmpCv.height = S / 2;
  const bmCtx = bmpCv.getContext('2d')!;
  bmCtx.scale(0.5, 0.5);
  bmCtx.fillStyle = '#808080';
  bmCtx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 6) {
    bmCtx.fillStyle = y % 12 === 0 ? '#6a6a6a' : '#969696';
    bmCtx.fillRect(0, y, S, 3);
  }
  const bmRnd = seededRand(81199);
  for (let i = 0; i < 2400; i++) {
    bmCtx.fillStyle = bmRnd() < 0.5 ? 'rgba(92,92,92,0.35)' : 'rgba(168,168,168,0.35)';
    bmCtx.fillRect(bmRnd() * S, bmRnd() * S, 3, 1.5);
  }
  bmCtx.strokeStyle = '#404040';
  bmCtx.lineWidth = 4;
  bmCtx.strokeRect(2, 2, S - 4, S - 4);

  return {
    topMap: finalizeTex(topCv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    sideMap: finalizeTex(sideCv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    endMap: finalizeTex(endCv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bottomMap: finalizeTex(botCv, anisotropy, true, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
    bump: finalizeTex(bmpCv, anisotropy, false, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping),
  };
}

// === STRICT WORLD-SPACE UV HELPERS (zero stretching!) ===

/**
 * Maps wall box faces in real-world meters:
 *  - Horizontal U: 1 tile = 2.2m (RepeatWrapping)
 *  - Vertical V: strictly bound to floor height [0..3.0m] (ClampToEdgeWrapping)
 */
function makeWallBoxGeo(w: number, h: number, d: number, localBottomY = 0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const tileX = 2.2;

  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const v = Math.max(0, Math.min(1, (localBottomY + h * 0.5 + y) / FLOOR_HEIGHT));

    if (nx > 0.5) {
      uv.setXY(i, (z + d * 0.5) / tileX, v);
    } else if (ny > 0.5) {
      uv.setXY(i, (x + w * 0.5) / tileX, (z + d * 0.5) / tileX);
    } else {
      uv.setXY(i, (x + w * 0.5) / tileX, v);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** Maps floor slabs & concrete steps strictly at 1 repeat = 1.0 × 1.0 meter. */
function makeTiledBoxGeo(w: number, h: number, d: number, tileSize = 1.0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;

  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (ny > 0.5) {
      uv.setXY(i, (x + w * 0.5) / tileSize, (z + d * 0.5) / tileSize);
    } else if (nx > 0.5) {
      uv.setXY(i, (z + d * 0.5) / tileSize, (y + h * 0.5) / tileSize);
    } else {
      uv.setXY(i, (x + w * 0.5) / tileSize, (y + h * 0.5) / tileSize);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function makeWorldPlaneGeo(w: number, h: number, tileW = 2.2, vMin = 0, vMax = 1): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = geo.attributes.uv;
  const uMax = w / tileW;
  uv.setXY(0, 0, vMax);
  uv.setXY(1, uMax, vMax);
  uv.setXY(2, 0, vMin);
  uv.setXY(3, uMax, vMin);
  uv.needsUpdate = true;
  return geo;
}

const _batchRelMat = new THREE.Matrix4();
const _batchInvGroup = new THREE.Matrix4();

function normalizeForMerge(rawGeo: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry | null {
  const posAttr = rawGeo.getAttribute('position');
  const normAttr = rawGeo.getAttribute('normal');
  const uvAttr = rawGeo.getAttribute('uv');
  if (!posAttr || !normAttr || !uvAttr || posAttr.itemSize !== 3 || normAttr.itemSize !== 3 || uvAttr.itemSize !== 2) {
    return null;
  }
  const cloned = rawGeo.clone();
  cloned.applyMatrix4(matrix);
  const nonIdx = cloned.index ? cloned.toNonIndexed() : cloned;
  if (nonIdx !== cloned) cloned.dispose();

  for (const attrName of Object.keys(nonIdx.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      nonIdx.deleteAttribute(attrName);
    }
  }
  return nonIdx;
}

function batchGroupByMaterial(group: THREE.Group): void {
  group.updateMatrixWorld(true);
  _batchInvGroup.copy(group.matrixWorld).invert();

  const buckets = new Map<string, { mat: THREE.Material; receiveShadow: boolean; meshes: THREE.Mesh[] }>();
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if ((mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    if (Array.isArray(mesh.material) || !mesh.material) return;
    let cur: THREE.Object3D | null = mesh;
    while (cur && cur !== group) {
      if (cur.userData?.noBatch) return;
      cur = cur.parent;
    }
    const g = mesh.geometry;
    if (!g.getAttribute('position') || !g.getAttribute('normal') || !g.getAttribute('uv')) return;

    const key = mesh.material.uuid;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { mat: mesh.material, receiveShadow: mesh.receiveShadow, meshes: [] };
      buckets.set(key, bucket);
    } else if (mesh.receiveShadow) {
      bucket.receiveShadow = true;
    }
    bucket.meshes.push(mesh);
  });

  buckets.forEach((bucket) => {
    if (bucket.meshes.length < 2) return;
    const geos: THREE.BufferGeometry[] = [];
    const mergedMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < bucket.meshes.length; i++) {
      const m = bucket.meshes[i];
      _batchRelMat.multiplyMatrices(_batchInvGroup, m.matrixWorld);
      const normGeo = normalizeForMerge(m.geometry, _batchRelMat);
      if (normGeo) {
        geos.push(normGeo);
        mergedMeshes.push(m);
      }
    }
    if (geos.length < 2) {
      geos.forEach((g) => g.dispose());
      return;
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;

    merged.computeBoundingBox();
    merged.computeBoundingSphere();

    const batched = new THREE.Mesh(merged, bucket.mat);
    batched.castShadow = false;
    batched.receiveShadow = bucket.receiveShadow;
    batched.frustumCulled = true;
    if (bucket.mat.userData?.surfaceType) {
      batched.userData.surfaceType = bucket.mat.userData.surfaceType;
    }
    if (bucket.mat.userData?.pressurized) {
      batched.userData.pressurized = true;
    }
    group.add(batched);

    for (let i = 0; i < mergedMeshes.length; i++) {
      mergedMeshes[i].parent?.remove(mergedMeshes[i]);
    }
  });

  // Prune empty nested Groups to minimize per-frame matrix updates
  const pruneEmpty = (node: THREE.Object3D) => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i];
      pruneEmpty(child);
      if (child.type === 'Group' && child.children.length === 0) {
        node.remove(child);
      }
    }
  };
  pruneEmpty(group);
}

interface StairwellLampSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

const POOL_LIGHT_COUNT = 3;

const FLOOR_LAMP_ASSIGNMENTS: Record<1 | 2 | 3 | 4 | 5, readonly (string | null)[]> = {
  1: ['f1', 'vest', 'f2'],
  2: ['f2', 'f1', 'f3'],
  3: ['f3', 'f2', null],
  4: ['f3', 'f5', null],
  5: ['f5', 'f3', null],
};

function computeFloorWithHysteresis(playerY: number, current: 1 | 2 | 3 | 4 | 5): 1 | 2 | 3 | 4 | 5 {
  const hyst = 0.25;
  // Exact floor centers: F1=-6, F2=-3, F3=0, F4=3, F5=6; boundaries at -4.5, -1.5, +1.5, +4.5
  let exact: 1 | 2 | 3 | 4 | 5 = 1;
  if (playerY >= 4.5) exact = 5;
  else if (playerY >= 1.5) exact = 4;
  else if (playerY >= -1.5) exact = 3;
  else if (playerY >= -4.5) exact = 2;

  if (exact === current) return current;
  if (Math.abs(exact - current) > 1) return exact;

  const boundary = exact > current ? FLOOR_Y[current] + 1.5 : FLOOR_Y[current] - 1.5;
  if (exact > current && playerY > boundary + hyst) return exact;
  if (exact < current && playerY < boundary - hyst) return exact;
  return current;
}

export function buildStairwell(maxAnisotropy = 4): BuiltStairwell {
  const root = new THREE.Group();
  root.name = 'Soviet_Stairwell_5F';

  const floorGroups: Record<1 | 2 | 3 | 4 | 5, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
    4: new THREE.Group(),
    5: new THREE.Group(),
  };
  ([1, 2, 3, 4, 5] as const).forEach((f) => {
    floorGroups[f].name = `Stairwell_Floor_${f}`;
    root.add(floorGroups[f]);
  });

  const flightGroups: Record<1 | 2 | 3 | 4, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
    4: new THREE.Group(),
  };
  ([1, 2, 3, 4] as const).forEach((k) => {
    flightGroups[k].name = `Stairwell_Flight_${k}_${k + 1}`;
    root.add(flightGroups[k]);
  });

  let activeTarget: THREE.Group = root;
  const lampSpecs = new Map<string, StairwellLampSpec>();
  const doorLeafMatCache = new Map<string, THREE.MeshPhongMaterial>();

  const ownedTextures: THREE.Texture[] = [];
  const wallPbr = createStairwellWallPbr(maxAnisotropy);
  const tilePbr = createLandingTilePbr(maxAnisotropy);
  const concPbr = createConcretePbr(maxAnisotropy);
  const dermBrown = createDermatinDoorMaps('#40241b', 201, maxAnisotropy);
  const dermBurg = createDermatinDoorMaps('#3e1e1e', 209, maxAnisotropy);
  const steelDark = createSteelDoorMaps('#2b3033', 311, maxAnisotropy);
  const steelGreen = createSteelDoorMaps('#34443c', 317, maxAnisotropy);
  const winTex = createWindowGlassTexture(maxAnisotropy);
  const noticeTex = createNoticeBoardTexture(maxAnisotropy);
  const warnTex = createWarningSignTexture(maxAnisotropy);
  const cabPbr = createBreakerCabinetPbr(maxAnisotropy);
  const meterTexA = createMeterFaceTexture('048271', maxAnisotropy);
  const meterTexB = createMeterFaceTexture('113904', maxAnisotropy);
  const intercomTex = createIntercomTexture(maxAnisotropy);
  const matTex = createDoormatTexture(maxAnisotropy);
  const stoolPbr = createWoodStoolPbr(maxAnisotropy);
  const cardboardPbr = createCardboardBoxTextures(maxAnisotropy);
  const pipePbr = createRustyPipePbr(maxAnisotropy);
  const radiatorPbr = createRustyRadiatorPbr(maxAnisotropy);
  const atticLblTex = createPanelLabelTexture('ЧЕРДАК', maxAnisotropy);

  ownedTextures.push(
    wallPbr.map, wallPbr.bump,
    tilePbr.map, tilePbr.bump, ...(tilePbr.rough ? [tilePbr.rough] : []),
    concPbr.map, concPbr.bump,
    dermBrown.map, dermBrown.bump,
    dermBurg.map, dermBurg.bump,
    steelDark.map, steelDark.bump,
    steelGreen.map, steelGreen.bump,
    cabPbr.map, cabPbr.bump, ...(cabPbr.rough ? [cabPbr.rough] : []),
    stoolPbr.map, stoolPbr.bump, ...(stoolPbr.rough ? [stoolPbr.rough] : []),
    cardboardPbr.topMap, cardboardPbr.sideMap, cardboardPbr.endMap, cardboardPbr.bottomMap, cardboardPbr.bump,
    pipePbr.map, pipePbr.bump,
    radiatorPbr.map, radiatorPbr.bump,
    winTex, noticeTex, warnTex, meterTexA, meterTexB, intercomTex, matTex, atticLblTex,
  );

  // Lightweight matte-worn stairwell materials (no roughnessMap, low shininess & dark specular)
  const wallMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: wallPbr.map,
    bumpMap: wallPbr.bump,
    bumpScale: 0.022,
    shininess: 10,
    specular: 0x1e1e1c,
    dithering: true,
    side: THREE.FrontSide,
  });

  const floorTileMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: tilePbr.map,
    bumpMap: tilePbr.bump,
    bumpScale: 0.018,
    shininess: 16,
    specular: 0x242422,
    dithering: true,
    side: THREE.FrontSide,
  });

  const concreteMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: concPbr.map,
    dithering: true,
    side: THREE.FrontSide,
  });

  const ceilingMat = new THREE.MeshLambertMaterial({
    color: 0x736f65,
    dithering: true,
    side: THREE.FrontSide,
  });

  const ironMat = new THREE.MeshPhongMaterial({
    color: 0x3b3835,
    shininess: 16,
    specular: 0x282826,
    dithering: true,
    side: THREE.FrontSide,
  });
  ironMat.userData.surfaceType = 'metal';

  const pipePaintMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: pipePbr.map,
    bumpMap: pipePbr.bump,
    bumpScale: 0.015,
    shininess: 18,
    specular: 0x2b2924,
    dithering: true,
    side: THREE.FrontSide,
  });
  pipePaintMat.userData.surfaceType = 'metal';
  pipePaintMat.userData.pressurized = true;

  const rustedIronMat = new THREE.MeshPhongMaterial({
    color: 0x362319,
    bumpMap: pipePbr.bump,
    bumpScale: 0.018,
    shininess: 6,
    specular: 0x161210,
    dithering: true,
    side: THREE.FrontSide,
  });
  rustedIronMat.userData.surfaceType = 'metal';
  rustedIronMat.userData.pressurized = true;

  const valveWheelMat = new THREE.MeshPhongMaterial({
    color: 0x762820,
    bumpMap: pipePbr.bump,
    bumpScale: 0.01,
    shininess: 16,
    specular: 0x2a1c1a,
    dithering: true,
    side: THREE.FrontSide,
  });
  valveWheelMat.userData.surfaceType = 'metal';
  valveWheelMat.userData.pressurized = true;

  const handrailMat = new THREE.MeshPhongMaterial({
    color: 0x3b2316,
    shininess: 20,
    specular: 0x2a2018,
    dithering: true,
    side: THREE.FrontSide,
  });

  const stoolWoodMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: stoolPbr.map,
    dithering: true,
    side: THREE.FrontSide,
  });

  const railSteelMat = new THREE.MeshPhongMaterial({
    color: 0x2f3b36,
    shininess: 16,
    specular: 0x262a28,
    dithering: true,
    side: THREE.FrontSide,
  });
  railSteelMat.userData.surfaceType = 'metal';

  const rustCabinetMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: cabPbr.map,
    bumpMap: cabPbr.bump,
    bumpScale: 0.016,
    shininess: 14,
    specular: 0x242422,
    dithering: true,
    side: THREE.FrontSide,
  });
  rustCabinetMat.userData.surfaceType = 'metal';

  const wireRedMat = new THREE.MeshLambertMaterial({ color: 0x992a22, side: THREE.FrontSide });
  const wireBlueMat = new THREE.MeshLambertMaterial({ color: 0x224f88, side: THREE.FrontSide });
  const wireAmberMat = new THREE.MeshLambertMaterial({ color: 0xb08a24, side: THREE.FrontSide });
  const breakerBodyMat = new THREE.MeshLambertMaterial({ color: 0xb8b3a2, side: THREE.FrontSide });
  const breakerDarkMat = new THREE.MeshLambertMaterial({ color: 0x242628, side: THREE.FrontSide });
  const meterFaceMatA = new THREE.MeshPhongMaterial({ map: meterTexA, shininess: 18, specular: 0x242628 });
  const meterFaceMatB = new THREE.MeshPhongMaterial({ map: meterTexB, shininess: 18, specular: 0x242628 });
  const slitGlassMat = new THREE.MeshPhongMaterial({
    color: 0x2a3538,
    shininess: 20,
    specular: 0x2a2e30,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // === SHARED LOW-POLY GEOMETRIES (for mobile WebGL draw-call & poly efficiency) ===
  const handrailShape = new THREE.Shape();
  handrailShape.moveTo(-0.026, -0.018);
  handrailShape.lineTo(-0.036, 0.002);
  handrailShape.quadraticCurveTo(-0.038, 0.024, -0.018, 0.032);
  handrailShape.lineTo(0.018, 0.032);
  handrailShape.quadraticCurveTo(0.038, 0.024, 0.036, 0.002);
  handrailShape.lineTo(0.026, -0.018);
  handrailShape.lineTo(0.016, -0.018);
  handrailShape.lineTo(0.016, -0.004);
  handrailShape.lineTo(-0.016, -0.004);
  handrailShape.lineTo(-0.016, -0.018);
  handrailShape.closePath();
  const sharedHandrailGeo = new THREE.ExtrudeGeometry(handrailShape, {
    depth: 1.0,
    bevelEnabled: false,
    curveSegments: 3,
  });
  sharedHandrailGeo.translate(0, 0, -0.5);

  const sharedHandrailCapGeo = new THREE.CylinderGeometry(0.030, 0.024, 0.048, 8);
  sharedHandrailCapGeo.rotateZ(Math.PI / 2);
  const sharedBalusterGeo = new THREE.BoxGeometry(0.018, 1.0, 0.018);
  const sharedNewelGeo = new THREE.BoxGeometry(0.038, 1.0, 0.038);
  const sharedFlangeGeo = new THREE.BoxGeometry(0.095, 0.014, 0.095);
  const sharedBoltGeo = new THREE.CylinderGeometry(0.007, 0.007, 0.014, 6);
  const sharedCollarGeo = new THREE.TorusGeometry(0.036, 0.0068, 5, 8);
  const sharedSideBracketGeo = new THREE.BoxGeometry(0.068, 0.022, 0.028);

  const sharedLouverGeo = new THREE.BoxGeometry(0.38, 0.018, 0.018);
  const sharedSwitchBodyGeo = new THREE.BoxGeometry(0.042, 0.092, 0.054);
  const sharedSwitchLeverGeo = new THREE.BoxGeometry(0.022, 0.026, 0.028);
  const sharedScrewGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.012, 6);
  sharedScrewGeo.rotateX(Math.PI / 2);
  const sharedGlandGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.026, 6);

  const mainSteelMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: steelDark.map,
    bumpMap: steelDark.bump,
    bumpScale: 0.02,
    shininess: 18,
    specular: 0x2a2d30,
    dithering: true,
    side: THREE.FrontSide,
  });
  mainSteelMat.userData.surfaceType = 'metal';

  const woodTrimMat = new THREE.MeshLambertMaterial({
    color: 0x362419,
    dithering: true,
    side: THREE.FrontSide,
  });

  const windowWoodMat = new THREE.MeshLambertMaterial({
    color: 0x8f8a7d,
    dithering: true,
    side: THREE.FrontSide,
  });

  const windowGlassMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    map: winTex,
    emissive: 0x1d2c3e,
    emissiveIntensity: 0.34,
    side: THREE.FrontSide,
  });
  windowGlassMat.userData.surfaceType = 'glass';

  const brassMat = new THREE.MeshPhongMaterial({
    color: 0x997a42,
    shininess: 20,
    specular: 0x2e281a,
    side: THREE.FrontSide,
  });
  brassMat.userData.surfaceType = 'metal';

  const makeCardboardFaceMat = (map: THREE.CanvasTexture) => {
    const m = new THREE.MeshPhongMaterial({
      color: 0xffffff,
      map,
      bumpMap: cardboardPbr.bump,
      bumpScale: 0.012,
      shininess: 8,
      specular: 0x1e1812,
      dithering: true,
      side: THREE.FrontSide,
    });
    m.userData.surfaceType = 'wood';
    return m;
  };
  const cardboardTopMat = makeCardboardFaceMat(cardboardPbr.topMap);
  const cardboardSideMat = makeCardboardFaceMat(cardboardPbr.sideMap);
  const cardboardEndMat = makeCardboardFaceMat(cardboardPbr.endMap);
  const cardboardBotMat = makeCardboardFaceMat(cardboardPbr.bottomMap);
  // BoxGeometry material order: [+X, -X, +Y (top), -Y (bottom), +Z (front), -Z (back)]
  const cardboardBoxMats: THREE.Material[] = [
    cardboardEndMat,
    cardboardEndMat,
    cardboardTopMat,
    cardboardBotMat,
    cardboardSideMat,
    cardboardSideMat,
  ];

  const radiatorMat = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: radiatorPbr.map,
    bumpMap: radiatorPbr.bump,
    bumpScale: 0.011,
    shininess: 14,
    specular: 0x22211d,
    dithering: true,
    side: THREE.FrontSide,
  });
  radiatorMat.userData.surfaceType = 'metal';
  radiatorMat.userData.pressurized = true;

  // Sculpted low-poly Soviet MC-140 cast-iron radiator section profile (merged per floor via batchGroupByMaterial)
  const radFinShape = new THREE.Shape();
  radFinShape.moveTo(-0.056, -0.22);
  radFinShape.quadraticCurveTo(-0.078, -0.22, -0.078, -0.17);
  radFinShape.lineTo(-0.068, 0.17);
  radFinShape.quadraticCurveTo(-0.068, 0.22, -0.048, 0.245);
  radFinShape.quadraticCurveTo(0, 0.278, 0.048, 0.245);
  radFinShape.quadraticCurveTo(0.068, 0.22, 0.068, 0.17);
  radFinShape.lineTo(0.078, -0.17);
  radFinShape.quadraticCurveTo(0.078, -0.22, 0.056, -0.22);
  radFinShape.quadraticCurveTo(0, -0.275, -0.056, -0.22);
  radFinShape.closePath();

  const sharedRadiatorFinGeo = new THREE.ExtrudeGeometry(radFinShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 3,
  });
  sharedRadiatorFinGeo.translate(0, 0, -0.022);
  // Rotate so profile spans Z (depth off wall) and extruded width spans X (along radiator)
  sharedRadiatorFinGeo.rotateY(Math.PI / 2);
  sharedRadiatorFinGeo.computeVertexNormals();
  sharedRadiatorFinGeo.computeBoundingBox();
  const radBox = sharedRadiatorFinGeo.boundingBox!;
  const radMinY = radBox.min.y;
  const radH = Math.max(0.01, radBox.max.y - radBox.min.y);
  const radMinZ = radBox.min.z;
  const radD = Math.max(0.01, radBox.max.z - radBox.min.z);

  // Box-projected real-meter UVs so front/bevel/side/cap faces share 1:1 scale with zero stretching
  const rfPos = sharedRadiatorFinGeo.attributes.position;
  const rfNorm = sharedRadiatorFinGeo.attributes.normal;
  const rfUv = sharedRadiatorFinGeo.attributes.uv;
  for (let i = 0; i < rfPos.count; i++) {
    const px = rfPos.getX(i);
    const py = rfPos.getY(i);
    const pz = rfPos.getZ(i);
    const anx = Math.abs(rfNorm.getX(i));
    const any = Math.abs(rfNorm.getY(i));
    const anz = Math.abs(rfNorm.getZ(i));
    const vHeight = Math.max(0, Math.min(1, (py - radMinY) / radH));
    if (any > 0.72) {
      // Top/bottom rounded crests: keep texture scale proportional across width/depth
      const vCap = py > 0
        ? Math.min(1, 0.88 + ((pz - radMinZ) / radD - 0.5) * 0.14)
        : Math.max(0, 0.12 + ((pz - radMinZ) / radD - 0.5) * 0.14);
      rfUv.setXY(i, px / radH, vCap);
    } else if (anx > anz) {
      // Side walls along fin depth: map Z to U, Y to V (exact 1:1 meter ratio)
      rfUv.setXY(i, (pz - radMinZ) / radH, vHeight);
    } else {
      // Front/back faces facing player: map X to U, Y to V (exact 1:1 meter ratio)
      rfUv.setXY(i, px / radH, vHeight);
    }
  }
  rfUv.needsUpdate = true;

  // Shared hex union nut, coupling, clamp & flange for connected heating pipes
  const sharedUnionNutGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.026, 6);
  const sharedCouplingGeo = new THREE.CylinderGeometry(0.041, 0.041, 0.068, 10);
  const sharedPipeClampGeo = new THREE.TorusGeometry(0.035, 0.007, 5, 10);
  const sharedFlangePlateGeo = new THREE.CylinderGeometry(0.062, 0.068, 0.018, 10);

  const cableMat = new THREE.MeshLambertMaterial({
    color: 0x161718,
    side: THREE.FrontSide,
  });

  const plasterDebrisMat = new THREE.MeshLambertMaterial({
    color: 0x8a8576,
    side: THREE.FrontSide,
  });

  const warnMat = new THREE.MeshLambertMaterial({
    map: warnTex,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const addWall = (
    x: number,
    yBottom: number,
    z: number,
    w: number,
    h: number,
    d: number,
    localBottomY = 0,
    mat: THREE.Material = wallMat,
  ) => {
    const geo = mat === wallMat ? makeWallBoxGeo(w, h, d, localBottomY) : makeTiledBoxGeo(w, h, d, 1.0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, yBottom + h * 0.5, z);
    mesh.receiveShadow = true;
    activeTarget.add(mesh);
    return mesh;
  };

  const addSlab = (
    minX: number,
    maxX: number,
    minZ: number,
    maxZ: number,
    topY: number,
    mat: THREE.Material = floorTileMat,
    bottomMat: THREE.Material = ceilingMat,
  ) => {
    const w = maxX - minX;
    const d = maxZ - minZ;
    // BoxGeometry material groups: [+X, -X, +Y (top floor), -Y (underside ceiling), +Z, -Z]
    const meshMat = mat === bottomMat ? mat : [mat, mat, mat, bottomMat, mat, mat];
    const mesh = new THREE.Mesh(makeTiledBoxGeo(w, SLAB_THICKNESS, d, 1.0), meshMat);
    mesh.position.set((minX + maxX) * 0.5, topY - SLAB_THICKNESS * 0.5, (minZ + maxZ) * 0.5);
    mesh.receiveShadow = true;
    activeTarget.add(mesh);
    return mesh;
  };

  // === COMPOSITE 3D HELPERS ===

  /** Volumetric 3D neighbor door (dermatin quilted OR heavy Soviet steel) with frame, locks, peephole, plaque & bell */
  const addVolumetricDoor = (
    x: number,
    yBottom: number,
    z: number,
    rotY: number,
    type: 'dermatin_brown' | 'dermatin_burg' | 'steel_dark' | 'steel_green',
    flatNum: string,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, yBottom, z);
    g.rotation.y = rotY;

    const isDermatin = type.startsWith('dermatin');
    const pbr = type === 'dermatin_brown'
      ? dermBrown
      : type === 'dermatin_burg'
        ? dermBurg
        : type === 'steel_dark'
          ? steelDark
          : steelGreen;

    let leafMat = doorLeafMatCache.get(type);
    if (!leafMat) {
      leafMat = new THREE.MeshPhongMaterial({
        color: 0xffffff,
        map: pbr.map,
        bumpMap: pbr.bump,
        bumpScale: isDermatin ? 0.028 : 0.016,
        shininess: isDermatin ? 14 : 18,
        specular: isDermatin ? 0x241e1b : 0x2a2e30,
        dithering: true,
        side: THREE.FrontSide,
      });
      if (!isDermatin) {
        leafMat.userData.surfaceType = 'metal';
      }
      doorLeafMatCache.set(type, leafMat);
    }
    const frameMat = isDermatin ? woodTrimMat : ironMat;

    const frameW = 1.04;
    const frameH = 2.14;
    const frameDepth = 0.14;

    // Protruding 3D jambs + lintel + threshold sill
    const jL = new THREE.Mesh(new THREE.BoxGeometry(0.085, frameH, frameDepth), frameMat);
    jL.position.set(-frameW * 0.5, frameH * 0.5, frameDepth * 0.42);
    g.add(jL);
    const jR = new THREE.Mesh(new THREE.BoxGeometry(0.085, frameH, frameDepth), frameMat);
    jR.position.set(frameW * 0.5, frameH * 0.5, frameDepth * 0.42);
    g.add(jR);
    const jT = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.085, 0.095, frameDepth), frameMat);
    jT.position.set(0, frameH, frameDepth * 0.42);
    g.add(jT);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.06, 0.04, 0.16), concreteMat);
    sill.position.set(0, 0.02, 0.05);
    g.add(sill);

    // Outer mitered architrave trim (gives strong depth shadow line)
    const archL = new THREE.Mesh(new THREE.BoxGeometry(0.055, frameH + 0.08, 0.025), frameMat);
    archL.position.set(-frameW * 0.5 - 0.03, frameH * 0.5, frameDepth * 0.88);
    g.add(archL);
    const archR = new THREE.Mesh(new THREE.BoxGeometry(0.055, frameH + 0.08, 0.025), frameMat);
    archR.position.set(frameW * 0.5 + 0.03, frameH * 0.5, frameDepth * 0.88);
    g.add(archR);
    const archT = new THREE.Mesh(new THREE.BoxGeometry(frameW + 0.17, 0.06, 0.025), frameMat);
    archT.position.set(0, frameH + 0.03, frameDepth * 0.88);
    g.add(archT);

    // Recessed door leaf
    const leafW = 0.92;
    const leafH = 2.06;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, 0.05), leafMat);
    leaf.position.set(0, 1.05, 0.055);
    leaf.receiveShadow = true;
    g.add(leaf);

    if (isDermatin) {
      // Raised padded perimeter bolster rolls around dermatin leaf
      const rollGeoV = new THREE.CylinderGeometry(0.022, 0.022, leafH - 0.04, 8);
      const rollGeoH = new THREE.CylinderGeometry(0.022, 0.022, leafW - 0.04, 8);
      rollGeoH.rotateZ(Math.PI / 2);
      for (const rx of [-leafW * 0.48, leafW * 0.48]) {
        const rv = new THREE.Mesh(rollGeoV, leafMat);
        rv.position.set(rx, 1.05, 0.08);
        g.add(rv);
      }
      for (const ry of [0.06, 2.04]) {
        const rh = new THREE.Mesh(rollGeoH, leafMat);
        rh.position.set(0, ry, 0.08);
        g.add(rh);
      }
    } else {
      // Welded cylindrical barrel hinges on left edge + subtle horizontal armor strips
      for (const hy of [0.38, 1.72]) {
        const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.11, 8), ironMat);
        hinge.position.set(-leafW * 0.5, hy, 0.095);
        g.add(hinge);
      }
      for (const ry of [0.22, 1.88]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.04, 0.05, 0.016), ironMat);
        strip.position.set(0, ry, 0.086);
        g.add(strip);
      }
    }

    // 3D brass peephole barrel
    const peepBase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.02, 10), brassMat);
    peepBase.rotation.x = Math.PI / 2;
    peepBase.position.set(0, 1.56, 0.084);
    g.add(peepBase);
    const peepLens = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.024, 8), cableMat);
    peepLens.rotation.x = Math.PI / 2;
    peepLens.position.set(0, 1.56, 0.088);
    g.add(peepLens);

    // Handle rosette + sculpted lever handle
    const esc = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.22, 0.014), isDermatin ? brassMat : ironMat);
    esc.position.set(0.34, 0.99, 0.084);
    g.add(esc);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.055, 6), isDermatin ? brassMat : ironMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.set(0.34, 1.0, 0.112);
    g.add(stem);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.024, 0.022), isDermatin ? brassMat : ironMat);
    lever.position.set(0.295, 1.0, 0.135);
    g.add(lever);

    // Secondary upper Yale deadbolt lock
    const lock2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.022, 10), brassMat);
    lock2.rotation.x = Math.PI / 2;
    lock2.position.set(0.34, 1.24, 0.086);
    g.add(lock2);

    // Raised enamel flat number plaque
    const pTex = createPlaqueTexture(flatNum, maxAnisotropy);
    ownedTextures.push(pTex);
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.145, 0.09, 0.012),
      new THREE.MeshLambertMaterial({ map: pTex }),
    );
    plaque.position.set(0, 1.78, 0.086);
    g.add(plaque);

    // 3D doorbell button + thin vertical black wire to ceiling
    const bellBox = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.08, 0.026), windowWoodMat);
    bellBox.position.set(frameW * 0.5 + 0.14, 1.38, 0.018);
    g.add(bellBox);
    const bellBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 8), ironMat);
    bellBtn.rotation.x = Math.PI / 2;
    bellBtn.position.set(frameW * 0.5 + 0.14, 1.38, 0.036);
    g.add(bellBtn);
    const bellWire = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.45, 5), cableMat);
    bellWire.position.set(frameW * 0.5 + 0.14, 2.12, 0.012);
    g.add(bellWire);

    activeTarget.add(g);
  };

  /** Sculpted Soviet MC-140 cast-iron accordion radiator with connected rusty supply/return pipes, elbows & valve. */
  const addRadiator = (
    x: number,
    yBottom: number,
    z: number,
    rotY = 0,
    sections = 8,
    wallDir: 1 | -1 = 1,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, yBottom, z);
    g.rotation.y = rotY;
    const spacing = 0.088;
    const bodyY = 0.42;
    const topPortY = 0.635;
    const botPortY = 0.205;

    // 1. Sculpted cast-iron radiator sections (MC-140 silhouette) with continuous non-repeating world-space UVs
    //    Plain meshes share radiatorMat so batchGroupByMaterial merges all fins + manifolds into 1 draw call per floor.
    const radUOffset = (x * 0.37 + yBottom * 0.19) % 1;
    for (let i = 0; i < sections; i++) {
      const fx = (i - (sections - 1) * 0.5) * spacing;
      const finGeo = sharedRadiatorFinGeo.clone();
      const fUv = finGeo.attributes.uv;
      const uShift = fx / radH + radUOffset;
      for (let v = 0; v < fUv.count; v++) {
        fUv.setX(v, fUv.getX(v) + uShift);
      }
      fUv.needsUpdate = true;
      const finMesh = new THREE.Mesh(finGeo, radiatorMat);
      finMesh.position.set(fx, bodyY, 0);
      g.add(finMesh);
    }

    // Subtle secondary middle waist rib across the radiator core for authentic accordion depth
    const len = sections * spacing;
    const waistGeo = new THREE.CylinderGeometry(0.018, 0.018, len + 0.01, 6);
    waistGeo.rotateZ(Math.PI / 2);
    const waist = new THREE.Mesh(waistGeo, rustedIronMat);
    waist.position.set(0, bodyY, 0);
    g.add(waist);

    // 2. Top & bottom collector manifolds + threaded end bushings (matched real-meter UV scale)
    const manLen = len + 0.06;
    const manCirc = 2 * Math.PI * 0.025;
    const makeManifoldGeo = (isTop: boolean) => {
      const mg = new THREE.CylinderGeometry(0.025, 0.025, manLen, 9);
      mg.rotateZ(Math.PI / 2);
      const mUv = mg.attributes.uv;
      const vCenter = isTop ? 0.87 : 0.13;
      for (let v = 0; v < mUv.count; v++) {
        const origU = mUv.getX(v);
        const origV = mUv.getY(v);
        mUv.setXY(v, (origV * manLen) / radH + radUOffset, Math.max(0, Math.min(1, vCenter + (origU - 0.5) * (manCirc / radH))));
      }
      mUv.needsUpdate = true;
      return mg;
    };
    const topM = new THREE.Mesh(makeManifoldGeo(true), radiatorMat);
    topM.position.set(0, topPortY, 0);
    g.add(topM);
    const botM = new THREE.Mesh(makeManifoldGeo(false), radiatorMat);
    botM.position.set(0, botPortY, 0);
    g.add(botM);

    // Right-side (-X when facing +Z) hex blind plug + tiny brass air-bleed valve (кран Маевского)
    const rightEndX = -(len * 0.5 + 0.036);
    for (const py of [topPortY, botPortY]) {
      const cap = new THREE.Mesh(sharedUnionNutGeo, rustedIronMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(rightEndX, py, 0);
      g.add(cap);
    }
    const bleedValve = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.028, 6), brassMat);
    bleedValve.rotation.z = Math.PI / 2;
    bleedValve.position.set(rightEndX - 0.018, topPortY, 0);
    g.add(bleedValve);

    // 3. Connected rusty vertical riser pipe on the left side (+X) running floor-to-sill
    const pipeX = len * 0.5 + 0.135;
    const pipeZ = 0.015 * wallDir;
    const riserH = wallDir === 1 ? 0.80 : 0.72; // stops cleanly right beneath mid-landing sill (0.815m)
    const riserGeo = new THREE.CylinderGeometry(0.02, 0.02, riserH, 10);
    const riser = new THREE.Mesh(riserGeo, pipePaintMat);
    riser.position.set(pipeX, riserH * 0.5, pipeZ);
    g.add(riser);

    // Floor flange collar rosette at bottom of riser
    const fCollar = new THREE.Mesh(sharedFlangePlateGeo, rustedIronMat);
    fCollar.scale.set(0.76, 1.0, 0.76);
    fCollar.position.set(pipeX, 0.009, pipeZ);
    g.add(fCollar);

    // Top riser collar right under sill (or pipe cap elbow into wall on Floor 1 lobby)
    if (wallDir === 1) {
      const tCollar = new THREE.Mesh(sharedFlangePlateGeo, rustedIronMat);
      tCollar.scale.set(0.72, 1.0, 0.72);
      tCollar.position.set(pipeX, riserH - 0.009, pipeZ);
      g.add(tCollar);
    } else {
      const topCap = new THREE.Mesh(sharedUnionNutGeo, rustedIronMat);
      topCap.scale.set(0.95, 0.8, 0.95);
      topCap.position.set(pipeX, riserH + 0.004, pipeZ);
      g.add(topCap);
    }

    // Horizontal feed stubs + 90° tee/elbow collars connecting riser DIRECTLY into both manifolds
    const portX = len * 0.5 + 0.025;
    const stubLen = pipeX - portX;
    const stubGeo = new THREE.CylinderGeometry(0.0175, 0.0175, stubLen, 8);
    stubGeo.rotateZ(Math.PI / 2);

    for (const py of [topPortY, botPortY]) {
      const stub = new THREE.Mesh(stubGeo, pipePaintMat);
      stub.position.set(portX + stubLen * 0.5, py, 0);
      g.add(stub);

      // Hex union nut where stub joins radiator manifold
      const nut = new THREE.Mesh(sharedUnionNutGeo, rustedIronMat);
      nut.rotation.z = Math.PI / 2;
      nut.position.set(portX + 0.014, py, 0);
      g.add(nut);

      // Rounded cast-iron tee junction / coupling sleeve around vertical riser
      const tee = new THREE.Mesh(sharedCouplingGeo, rustedIronMat);
      tee.scale.set(0.72, 0.86, 0.72);
      tee.position.set(pipeX, py, pipeZ * 0.65);
      g.add(tee);

      // Small curved elbow cap rounding off the side feed corner cleanly
      const cornerKnob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), rustedIronMat);
      cornerKnob.position.set(pipeX, py, 0);
      g.add(cornerKnob);
    }

    // Authentic cast-iron shutoff gate valve + spoked red handwheel on upper supply stub
    const valveX = portX + stubLen * 0.48;
    const valveBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.044, 6), rustedIronMat);
    valveBody.rotation.z = Math.PI / 2;
    valveBody.position.set(valveX, topPortY, 0);
    g.add(valveBody);
    const valveStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.046, 6), brassMat);
    valveStem.rotation.x = Math.PI / 2;
    valveStem.position.set(valveX, topPortY, -0.026 * wallDir);
    g.add(valveStem);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0055, 5, 10), valveWheelMat);
    wheel.position.set(valveX, topPortY, -0.048 * wallDir);
    g.add(wheel);
    for (let s = 0; s < 2; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.007, 0.005), valveWheelMat);
      spoke.rotation.z = s * (Math.PI / 2) + 0.3;
      spoke.position.set(valveX, topPortY, -0.048 * wallDir);
      g.add(spoke);
    }

    // 4. Forged wall brackets (2 top + 1 bottom) anchored cleanly into the back wall
    const brPositions: Array<[number, number]> = [
      [-len * 0.34, topPortY],
      [len * 0.34, topPortY],
      [0, botPortY],
    ];
    for (const [bx, by] of brPositions) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 0.14), rustedIronMat);
      br.position.set(bx, by, 0.075 * wallDir);
      g.add(br);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.012), rustedIronMat);
      plate.position.set(bx, by, 0.138 * wallDir);
      g.add(plate);
    }

    activeTarget.add(g);
  };

  /** Detailed, low-poly Soviet split-bay electrical breaker cabinet ("ЩЭ") with meters, DIN breakers, glands, louvers & inspection slit. */
  const addBreakerCabinet = (
    x: number,
    yBottom: number,
    z: number,
    rotY: number,
    doorAngleRad: number,
    label: string,
    trippedIdx = -1,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, yBottom, z);
    g.rotation.y = rotY;
    const cw = 0.78; const ch = 1.00; const cd = 0.20;
    const cy = 1.44;
    const dummy = new THREE.Object3D();

    // Recessed welded steel carcass + outer flanged bezel + 4 wall anchor bolts
    const back = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.04, ch - 0.04, 0.02), ironMat);
    back.position.set(0, cy, 0.01); g.add(back);
    const frameFlange = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.045, ch + 0.045, 0.018), ironMat);
    frameFlange.position.set(0, cy, 0.01); g.add(frameFlange);
    for (const sx of [-cw * 0.5 + 0.018, cw * 0.5 - 0.018]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.036, ch, cd), rustCabinetMat);
      side.position.set(sx, cy, cd * 0.5); g.add(side);
    }
    for (const sy of [cy - ch * 0.5 + 0.018, cy + ch * 0.5 - 0.018]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(cw, 0.036, cd), rustCabinetMat);
      cap.position.set(0, sy, cd * 0.5); g.add(cap);
    }
    // Corner anchor bolts on mounting flange
    const flangeBolts = new THREE.InstancedMesh(sharedBoltGeo, ironMat, 4);
    const fbp = [
      [-cw * 0.5 - 0.008, cy + ch * 0.5 - 0.08],
      [cw * 0.5 + 0.008, cy + ch * 0.5 - 0.08],
      [-cw * 0.5 - 0.008, cy - ch * 0.5 + 0.08],
      [cw * 0.5 + 0.008, cy - ch * 0.5 + 0.08],
    ];
    fbp.forEach(([bx, by], idx) => {
      dummy.position.set(bx, by, 0.02);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      flangeBolts.setMatrixAt(idx, dummy.matrix);
    });
    flangeBolts.computeBoundingBox();
    flangeBolts.computeBoundingSphere();
    g.add(flangeBolts);

    // Internal steel compartment dividers (meter bay / breaker bay / riser channel)
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.08, 0.022, cd - 0.03), ironMat);
    shelf.position.set(0, cy + 0.04, cd * 0.45); g.add(shelf);
    const vDiv = new THREE.Mesh(new THREE.BoxGeometry(0.02, ch - 0.08, cd - 0.04), ironMat);
    vDiv.position.set(0.22, cy, cd * 0.44); g.add(vDiv);

    // Two classic Soviet induction electric meters in upper bay
    for (let m = 0; m < 2; m++) {
      const mx = -0.20 + m * 0.24;
      const my = cy + 0.25;
      const mBody = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.22, 0.085), breakerDarkMat);
      mBody.position.set(mx, my, 0.068); g.add(mBody);
      const mBezel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.145, 0.014), ironMat);
      mBezel.position.set(mx, my + 0.02, 0.112); g.add(mBezel);
      const mFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.128, 0.128),
        m === 0 ? meterFaceMatA : meterFaceMatB,
      );
      mFace.position.set(mx, my + 0.02, 0.121); g.add(mFace);
      // Lower terminal cover box + brass lead seal stub
      const termCap = new THREE.Mesh(new THREE.BoxGeometry(0.148, 0.048, 0.032), breakerDarkMat);
      termCap.position.set(mx, my - 0.085, 0.105); g.add(termCap);
      const seal = new THREE.Mesh(sharedBoltGeo, brassMat);
      seal.rotation.x = Math.PI / 2;
      seal.position.set(mx + 0.045, my - 0.085, 0.124); g.add(seal);
    }

    // Modular DIN-rail circuit breakers in lower bay (InstancedMesh bodies + angled toggle levers!)
    const dinRail = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.036, 0.022), ironMat);
    dinRail.position.set(-0.08, cy - 0.14, 0.045); g.add(dinRail);
    const swCount = 6;
    const swBodies = new THREE.InstancedMesh(sharedSwitchBodyGeo, breakerBodyMat, swCount);
    const swLevers = new THREE.InstancedMesh(sharedSwitchLeverGeo, wireRedMat, swCount);
    for (let i = 0; i < swCount; i++) {
      const sx = -0.25 + i * 0.068;
      dummy.position.set(sx, cy - 0.14, 0.072);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      swBodies.setMatrixAt(i, dummy.matrix);

      const tripped = i === trippedIdx;
      dummy.position.set(sx, cy - 0.14 + (tripped ? -0.018 : 0.016), 0.106);
      dummy.rotation.set(tripped ? 0.45 : -0.42, 0, 0);
      dummy.updateMatrix();
      swLevers.setMatrixAt(i, dummy.matrix);
    }
    swBodies.computeBoundingBox();
    swBodies.computeBoundingSphere();
    swLevers.computeBoundingBox();
    swLevers.computeBoundingSphere();
    g.add(swBodies, swLevers);

    // Brass grounding/neutral busbar strip + screw heads (1 InstancedMesh)
    const busBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.032, 0.022), brassMat);
    busBar.position.set(-0.08, cy - 0.34, 0.055); g.add(busBar);
    const busScrews = new THREE.InstancedMesh(sharedScrewGeo, ironMat, 6);
    for (let i = 0; i < 6; i++) {
      dummy.position.set(-0.22 + i * 0.056, cy - 0.34, 0.070);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      busScrews.setMatrixAt(i, dummy.matrix);
    }
    busScrews.computeBoundingBox();
    busScrews.computeBoundingSphere();
    g.add(busScrews);

    // Color-coded vertical riser cables inside side channel & feeding meters
    const risers: Array<[number, number, number, THREE.Material, number]> = [
      [0.275, cy, 0.075, wireRedMat, ch - 0.10],
      [0.305, cy, 0.068, wireBlueMat, ch - 0.10],
      [0.335, cy, 0.080, wireAmberMat, ch - 0.10],
      [0.255, cy, 0.060, cableMat, ch - 0.10],
      [-0.20, cy + 0.09, 0.072, wireRedMat, 0.18],
      [0.04, cy + 0.09, 0.072, wireBlueMat, 0.18],
      [-0.14, cy - 0.25, 0.065, wireAmberMat, 0.18],
      [0.02, cy - 0.25, 0.065, wireBlueMat, 0.18],
    ];
    for (const [rx, ry, rz, rMat, rh] of risers) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, rh, 5), rMat);
      w.position.set(rx, ry, rz);
      g.add(w);
    }

    // Dangling cut wire loop inside ajar cabinets for lived-in horror detail
    if (doorAngleRad < -0.5) {
      const loopCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.06, cy - 0.18, 0.08),
        new THREE.Vector3(0.11, cy - 0.30, 0.19),
        new THREE.Vector3(0.16, cy - 0.42, 0.15),
        new THREE.Vector3(0.19, cy - 0.36, 0.08),
      ]);
      const loopGeo = new THREE.TubeGeometry(loopCurve, 10, 0.006, 5, false);
      g.add(new THREE.Mesh(loopGeo, wireRedMat));
    }

    // Top & bottom conduit glands, steel riser pipes & wall-mount clips
    const topConds = [-0.20, 0.02, 0.28];
    for (const px of topConds) {
      const gland = new THREE.Mesh(sharedGlandGeo, ironMat);
      gland.position.set(px, cy + ch * 0.5 + 0.012, 0.048); g.add(gland);
      const cond = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.02, 6), cableMat);
      cond.position.set(px, cy + ch * 0.5 + 0.52, 0.042); g.add(cond);
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.024, 0.052), ironMat);
      clip.position.set(px, cy + ch * 0.5 + 0.46, 0.032); g.add(clip);
    }
    const botGland = new THREE.Mesh(sharedGlandGeo, ironMat);
    botGland.position.set(0.28, cy - ch * 0.5 - 0.012, 0.048); g.add(botGland);
    const botCond = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.94, 6), cableMat);
    botCond.position.set(0.28, cy - ch * 0.5 - 0.48, 0.042); g.add(botCond);
    const botClip = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.024, 0.052), ironMat);
    botClip.position.set(0.28, cy - ch * 0.5 - 0.42, 0.032); g.add(botClip);

    // Welded external barrel hinges on cabinet's left jamb
    for (const hy of [cy - 0.34, cy + 0.34]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.095, 6), ironMat);
      hinge.position.set(-cw * 0.5 + 0.016, hy, cd + 0.008);
      g.add(hinge);
    }

    // Heavy recessed hinged door leaf
    const doorW = cw - 0.044;
    const doorH = ch - 0.044;
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-cw * 0.5 + 0.022, cy, cd + 0.006);
    doorPivot.rotation.y = doorAngleRad;

    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.022), rustCabinetMat);
    doorLeaf.position.set(doorW * 0.5, 0, 0);
    doorPivot.add(doorLeaf);

    // Raised perimeter stiffener border on outer door face
    const rimT = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.02, 0.026, 0.012), ironMat);
    rimT.position.set(doorW * 0.5, doorH * 0.5 - 0.016, 0.014); doorPivot.add(rimT);
    const rimB = rimT.clone(); rimB.position.y = -doorH * 0.5 + 0.016; doorPivot.add(rimB);

    // Stamped angled louver vents (6 crisp slats via InstancedMesh!)
    const louvers = new THREE.InstancedMesh(sharedLouverGeo, ironMat, 6);
    for (let i = 0; i < 6; i++) {
      dummy.position.set(doorW * 0.5, -0.37 + i * 0.036, 0.016);
      dummy.rotation.set(0.42, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      louvers.setMatrixAt(i, dummy.matrix);
    }
    louvers.computeBoundingBox();
    louvers.computeBoundingSphere();
    doorPivot.add(louvers);

    // Framed small inspection glass windows peeking at the electric meters
    for (let m = 0; m < 2; m++) {
      const wx = doorW * 0.5 - 0.16 + m * 0.24;
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.125, 0.016), ironMat);
      bezel.position.set(wx, 0.25, 0.014); doorPivot.add(bezel);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.095), slitGlassMat);
      pane.position.set(wx, 0.25, 0.024); doorPivot.add(pane);
    }

    // Crisp warning triangle sign ("ОСТОРОЖНО! НАПРЯЖЕНИЕ") + stencil plate ("ЩЭ-N")
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.185, 0.185), warnMat);
    sign.position.set(doorW * 0.5 - 0.04, 0.0, 0.015);
    doorPivot.add(sign);

    const lblTex = createPanelLabelTexture(label, maxAnisotropy);
    ownedTextures.push(lblTex);
    const lblPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.056, 0.008),
      new THREE.MeshLambertMaterial({ map: lblTex }),
    );
    lblPlate.position.set(doorW * 0.5 - 0.04, 0.39, 0.015);
    doorPivot.add(lblPlate);

    // Triangular key lock escutcheon + raised stamped pull lip
    const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.105, 0.024), ironMat);
    lockPlate.position.set(doorW - 0.068, 0.0, 0.018); doorPivot.add(lockPlate);
    const keyhole = new THREE.Mesh(sharedBoltGeo, brassMat);
    keyhole.rotation.x = Math.PI / 2;
    keyhole.position.set(doorW - 0.068, 0.018, 0.032); doorPivot.add(keyhole);
    const pullLip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.088, 0.028), railSteelMat);
    pullLip.position.set(doorW - 0.036, 0.0, 0.022); doorPivot.add(pullLip);

    g.add(doorPivot);
    activeTarget.add(g);
  };

  /** Authentic Soviet ceiling caged lamp ("плафон в решётке") with feed cable. Light is served via fixed 3-light pool. */
  const addCagedCeilingLamp = (
    id: string,
    x: number,
    ceilY: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
    emissiveHex: number,
    emissiveIntensity: number,
    broken: boolean,
  ): { globeMat: THREE.MeshLambertMaterial } => {
    const g = new THREE.Group();
    g.position.set(x, ceilY, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.048, 12), ironMat);
    base.position.y = -0.024;
    g.add(base);

    const globeMat = new THREE.MeshLambertMaterial({
      color: broken ? 0x242628 : 0xece4d0,
      emissive: emissiveHex,
      emissiveIntensity,
      side: THREE.FrontSide,
    });
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(broken ? 0.055 : 0.105, 12, 8),
      globeMat,
    );
    globe.scale.y = broken ? 0.48 : 0.72;
    globe.position.y = -0.072;
    g.add(globe);

    // Protective wire cage ("клетка")
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.008, 6, 14), ironMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.075;
    g.add(ring);
    for (const rotY of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.007, 5, 12, Math.PI), ironMat);
      arc.rotation.z = Math.PI;
      arc.rotation.y = rotY;
      arc.position.y = -0.045;
      g.add(arc);
    }

    // Black feed wire running across ceiling toward north wall
    const wireLen = Math.max(0.4, z - STAIR_NORTH_Z - 0.1);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, wireLen, 5), cableMat);
    wire.rotation.x = Math.PI / 2;
    wire.position.set(0, -0.015, -wireLen * 0.5);
    g.add(wire);

    activeTarget.add(g);

    if (!broken && intensity > 0) {
      lampSpecs.set(id, { id, x, y: ceilY - 0.30, z, color, intensity, distance });
    }
    return { globeMat };
  };

  /** Detailed rusty vertical heating riser pipe segment with floor/ceiling flanges, threaded couplings & wall clamps. */
  const addVerticalPipe = (x: number, yBottom: number, yTop: number, z: number, radius = 0.028) => {
    const h = yTop - yBottom;
    const pipeGeo = new THREE.CylinderGeometry(radius, radius, h, 10);
    // Tile UV vertically so rust streaks stay crisp & natural across the 3m floor span
    const uv = pipeGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * (h * 0.85));
    }
    uv.needsUpdate = true;
    const pipe = new THREE.Mesh(pipeGeo, pipePaintMat);
    pipe.position.set(x, yBottom + h * 0.5, z);
    activeTarget.add(pipe);

    const scaleR = radius / 0.03;

    // Single clean threaded cast-iron joint sleeve spanning each floor seam boundary
    const joint = new THREE.Mesh(sharedCouplingGeo, rustedIronMat);
    joint.scale.set(scaleR * 0.96, 1.0, scaleR * 0.96);
    joint.position.set(x, yBottom, z);
    activeTarget.add(joint);

    // 2 raised threaded cast-iron couplings (муфты) along the riser
    for (const frac of [0.24, 0.70]) {
      const cy = yBottom + h * frac;
      const coupling = new THREE.Mesh(sharedCouplingGeo, rustedIronMat);
      coupling.scale.set(scaleR * 0.95, 0.95, scaleR * 0.95);
      coupling.position.set(x, cy, z);
      activeTarget.add(coupling);
    }

    // 2 forged iron wall-mount pipe clamps (хомуты) anchored back into south shaft wall
    for (const frac of [0.34, 0.82]) {
      const cy = yBottom + h * frac;
      const clamp = new THREE.Mesh(sharedPipeClampGeo, rustedIronMat);
      clamp.rotation.x = Math.PI / 2;
      clamp.scale.set(scaleR, scaleR, 1);
      clamp.position.set(x, cy, z);
      activeTarget.add(clamp);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.02, 0.095), rustedIronMat);
      arm.position.set(x, cy, z + 0.052);
      activeTarget.add(arm);
    }
  };

  /** Detailed, instanced horizontal Soviet welded steel railing with molded PVC handrail, flush corner joins & rings. */
  const addRailingSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    baseY: number,
    opts?: { skipStartNewel?: boolean; skipEndNewel?: boolean; trimEnds?: boolean },
  ) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const g = new THREE.Group();
    g.position.set((x1 + x2) * 0.5, baseY, (z1 + z2) * 0.5);
    g.rotation.y = angle;
    const railH = 0.92;
    const dummy = new THREE.Object3D();
    const skipStart = Boolean(opts?.skipStartNewel);
    const skipEnd = Boolean(opts?.skipEndNewel);
    const trim = Boolean(opts?.trimEnds);

    // Molded rounded Soviet PVC handrail cap + underlying welded flat steel bars (no protruding finials!)
    const capBar = new THREE.Mesh(sharedHandrailGeo, handrailMat);
    capBar.scale.z = trim ? len : len + 0.05;
    capBar.position.y = railH;
    g.add(capBar);
    const subBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, len), railSteelMat);
    subBar.position.y = railH - 0.022;
    g.add(subBar);
    const neckBar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, len), railSteelMat);
    neckBar.position.y = railH - 0.13;
    g.add(neckBar);
    const lowBar = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.018, len), railSteelMat);
    lowBar.position.y = 0.13;
    g.add(lowBar);

    // Molded end-caps only on free ends that do not terminate inside another rail's corner post
    if (!skipStart) {
      const capS = new THREE.Mesh(sharedHandrailCapGeo, handrailMat);
      capS.position.set(0, railH + 0.004, trim ? -len * 0.5 : -len * 0.5 - 0.024);
      g.add(capS);
    }
    if (!skipEnd) {
      const capE = new THREE.Mesh(sharedHandrailCapGeo, handrailMat);
      capE.position.set(0, railH + 0.004, trim ? len * 0.5 : len * 0.5 + 0.024);
      g.add(capE);
    }

    // End newel posts terminating cleanly UNDER subBar so the PVC handrail stays unbroken!
    const newelZList: number[] = [];
    if (!skipStart) newelZList.push(-len * 0.5);
    if (!skipEnd) newelZList.push(len * 0.5);
    for (const nz of newelZList) {
      const newelH = railH - 0.026;
      const newel = new THREE.Mesh(sharedNewelGeo, railSteelMat);
      newel.scale.y = newelH;
      newel.position.set(0, newelH * 0.5, nz);
      g.add(newel);
      const flange = new THREE.Mesh(sharedFlangeGeo, ironMat);
      flange.position.set(0, 0.007, nz);
      g.add(flange);
    }

    // Instanced vertical balusters + decorative welded collars (only 2 draw calls!)
    const innerCount = Math.max(2, Math.floor(len / 0.145) - 1);
    const balusters = new THREE.InstancedMesh(sharedBalusterGeo, railSteelMat, innerCount);
    const collarCount = Math.ceil(innerCount / 2);
    const collars = new THREE.InstancedMesh(sharedCollarGeo, ironMat, collarCount);
    let cIdx = 0;
    for (let i = 0; i < innerCount; i++) {
      const bz = -len * 0.5 + ((i + 1) / (innerCount + 1)) * len;
      dummy.position.set(0, (railH - 0.13 + 0.13) * 0.5, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, railH - 0.25, 1);
      dummy.updateMatrix();
      balusters.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0 && cIdx < collarCount) {
        dummy.position.set(0, 0.46, bz);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        collars.setMatrixAt(cIdx++, dummy.matrix);
      }
    }
    balusters.computeBoundingBox();
    balusters.computeBoundingSphere();
    collars.count = cIdx;
    collars.computeBoundingBox();
    collars.computeBoundingSphere();
    g.add(balusters, collars);

    // Anchor bolts on base flanges that exist
    if (newelZList.length > 0) {
      const bolts = new THREE.InstancedMesh(sharedBoltGeo, ironMat, newelZList.length * 4);
      let bIdx = 0;
      for (const nz of newelZList) {
        for (const ox of [-0.032, 0.032]) {
          for (const oz of [-0.032, 0.032]) {
            dummy.position.set(ox, 0.016, nz + oz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bolts.setMatrixAt(bIdx++, dummy.matrix);
          }
        }
      }
      bolts.computeBoundingBox();
      bolts.computeBoundingSphere();
      g.add(bolts);
    }
    activeTarget.add(g);
  };

  /** Clean molded corner joint cap sealing a 90° intersection between a horizontal rail and sloped flight handrail. */
  const addRailCornerCap = (x: number, baseY: number, z: number) => {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.056, 0.082), handrailMat);
    cap.position.set(x, baseY + 0.926, z);
    activeTarget.add(cap);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.022, 0.052), ironMat);
    collar.position.set(x, baseY + 0.892, z);
    activeTarget.add(collar);
  };

  /** Concrete stair flight with smooth precast soffit & detailed instanced Soviet welded balustrade. */
  const addFlight = (
    xMin: number,
    xMax: number,
    zStart: number,
    yStart: number,
    zEnd: number,
    yEnd: number,
    railX: number,
  ) => {
    const steps = 9;
    const width = xMax - xMin;
    const cx = (xMin + xMax) * 0.5;
    const run = zEnd - zStart;
    const rise = yEnd - yStart;
    const treadD = Math.abs(run) / steps;
    const stepH = Math.abs(rise) / steps;
    const dummy = new THREE.Object3D();

    for (let i = 0; i < steps; i++) {
      const t = i / steps;
      const tNext = (i + 1) / steps;
      const zMid = zStart + run * (t + tNext) * 0.5;
      const yTop = yStart + rise * (rise >= 0 ? tNext : t);
      const blockH = stepH + 0.04;
      const stepMesh = new THREE.Mesh(
        makeTiledBoxGeo(width, blockH, treadD + 0.018, 1.0),
        concreteMat,
      );
      stepMesh.position.set(cx, yTop - blockH * 0.5, zMid);
      stepMesh.receiveShadow = true;
      activeTarget.add(stepMesh);
    }

    // Solid sloped concrete soffit/stringer slab underneath the stair flight
    const railH = 0.92;
    const slopeLen = Math.hypot(run, rise);
    // Keep slopeAngle strictly in (-PI/2, +PI/2) so local +Y ALWAYS points UP (fixes flipped west flights!)
    const dzFwd = run >= 0 ? run : -run;
    const dyFwd = run >= 0 ? rise : -rise;
    const slopeAngle = Math.atan2(dyFwd, dzFwd);
    const soffit = new THREE.Mesh(
      makeTiledBoxGeo(width - 0.01, 0.16, slopeLen + 0.08, 1.0),
      concreteMat,
    );
    soffit.position.set(cx, (yStart + yEnd) * 0.5 - 0.11, (zStart + zEnd) * 0.5);
    soffit.rotation.x = -slopeAngle;
    soffit.receiveShadow = true;
    activeTarget.add(soffit);

    // Sculpted sloped handrail assembly (terminates cleanly at the newel posts — zero overhang or clipping!)
    const railGroup = new THREE.Group();
    railGroup.position.set(railX, (yStart + yEnd) * 0.5 + railH, (zStart + zEnd) * 0.5);
    railGroup.rotation.x = -slopeAngle;

    const capBar = new THREE.Mesh(sharedHandrailGeo, handrailMat);
    capBar.scale.z = slopeLen;
    railGroup.add(capBar);

    // Offset parallel steel bars along exact vertical drop so both ends stay centered on the newel posts (zero overhang!)
    const cosS = Math.cos(slopeAngle);
    const sinS = Math.sin(slopeAngle);
    const placeSlopeBar = (bar: THREE.Mesh, vertDrop: number) => {
      bar.position.set(0, -vertDrop * cosS, -vertDrop * sinS);
    };

    const subBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, slopeLen), railSteelMat);
    placeSlopeBar(subBar, 0.022);
    railGroup.add(subBar);

    const neckBar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.014, slopeLen), railSteelMat);
    placeSlopeBar(neckBar, 0.14);
    railGroup.add(neckBar);

    const lowBar = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.018, slopeLen), railSteelMat);
    placeSlopeBar(lowBar, 0.78);
    railGroup.add(lowBar);

    // Rounded PVC end cap only at the outer south mid-landing end (north end meets addRailCornerCap)
    const outerCap = new THREE.Mesh(sharedHandrailCapGeo, handrailMat);
    outerCap.position.set(0, 0.004, slopeLen * 0.5);
    railGroup.add(outerCap);
    activeTarget.add(railGroup);

    // Heavy stepped end-newel posts terminating cleanly UNDER subBar (no finials piercing the handrail!)
    const bracketSide = railX > 0 ? 1 : -1;
    for (const tEnd of [0, 1]) {
      const pz = zStart + run * tEnd;
      const py = yStart + rise * tEnd;
      const newelH = railH - 0.026;
      const newel = new THREE.Mesh(sharedNewelGeo, railSteelMat);
      newel.scale.y = newelH;
      newel.position.set(railX, py + newelH * 0.5, pz);
      activeTarget.add(newel);
      const flange = new THREE.Mesh(sharedFlangeGeo, ironMat);
      flange.position.set(railX, py + 0.007, pz);
      activeTarget.add(flange);
    }

    // Instanced intermediate balusters + welded decorative rings + side stringer brackets (3 draw calls total!)
    const balCount = 13;
    const balusters = new THREE.InstancedMesh(sharedBalusterGeo, railSteelMat, balCount);
    const ringCount = Math.ceil(balCount / 2);
    const rings = new THREE.InstancedMesh(sharedCollarGeo, ironMat, ringCount);
    const brackets = new THREE.InstancedMesh(sharedSideBracketGeo, ironMat, 5);
    let rIdx = 0;
    let brIdx = 0;
    for (let i = 0; i < balCount; i++) {
      const t = (i + 1) / (balCount + 1);
      const pz = zStart + run * t;
      const py = yStart + rise * t;
      dummy.position.set(railX, py + railH * 0.5 - 0.01, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, railH - 0.25, 1);
      dummy.updateMatrix();
      balusters.setMatrixAt(i, dummy.matrix);

      if (i % 2 === 0 && rIdx < ringCount) {
        dummy.position.set(railX, py + 0.44, pz);
        dummy.rotation.set(0, Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rings.setMatrixAt(rIdx++, dummy.matrix);
      }

      if ((i === 1 || i === 4 || i === 6 || i === 8 || i === 11) && brIdx < 5) {
        dummy.position.set(railX + bracketSide * 0.038, py - 0.025, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        brackets.setMatrixAt(brIdx++, dummy.matrix);
      }
    }
    balusters.computeBoundingBox();
    balusters.computeBoundingSphere();
    rings.count = rIdx;
    rings.computeBoundingBox();
    rings.computeBoundingSphere();
    brackets.count = brIdx;
    brackets.computeBoundingBox();
    brackets.computeBoundingSphere();
    activeTarget.add(balusters, rings, brackets);
  };

  /** Small scattered fallen plaster chunks & corner grit for lived-in realism. */
  const addCornerDebris = (x: number, y: number, z: number, seed: number) => {
    const rnd = seededRand(seed);
    for (let i = 0; i < 6; i++) {
      const s = 0.025 + rnd() * 0.055;
      const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), plasterDebrisMat);
      chunk.scale.set(1 + rnd() * 0.5, 0.45 + rnd() * 0.3, 1 + rnd() * 0.4);
      chunk.position.set(x + (rnd() - 0.5) * 0.38, y + s * 0.35, z + (rnd() - 0.5) * 0.38);
      chunk.rotation.set(rnd(), rnd(), rnd());
      activeTarget.add(chunk);
    }
  };

  /** Recessed Soviet stairwell window with frame reveal, sill, peeling mullions & wire-glass. */
  const addStairwellWindow = (yBottom: number) => {
    const wz = STAIR_MID_SOUTH_Z;
    const wy = yBottom + 1.62;
    const wW = 1.38; const wH = 1.54;
    // Deep dark recessed backing behind glass
    const back = new THREE.Mesh(new THREE.PlaneGeometry(wW - 0.08, wH - 0.08), windowGlassMat);
    back.position.set(0, wy, wz - 0.04);
    back.rotation.y = Math.PI;
    activeTarget.add(back);

    // Outer thick wooden box casing
    for (const sx of [-wW * 0.5, wW * 0.5]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.085, wH + 0.08, 0.16), windowWoodMat);
      jamb.position.set(sx, wy, wz - 0.06);
      activeTarget.add(jamb);
    }
    const topC = new THREE.Mesh(new THREE.BoxGeometry(wW + 0.085, 0.085, 0.16), windowWoodMat);
    topC.position.set(0, wy + wH * 0.5, wz - 0.06);
    activeTarget.add(topC);
    // Cross mullions
    const mV = new THREE.Mesh(new THREE.BoxGeometry(0.05, wH, 0.06), windowWoodMat);
    mV.position.set(0, wy, wz - 0.06);
    activeTarget.add(mV);
    const mH = new THREE.Mesh(new THREE.BoxGeometry(wW, 0.05, 0.06), windowWoodMat);
    mH.position.set(0, wy + 0.22, wz - 0.06);
    activeTarget.add(mH);
    // Protruding painted concrete windowsill
    const sill = new THREE.Mesh(new THREE.BoxGeometry(wW + 0.22, 0.065, 0.26), concreteMat);
    sill.position.set(0, wy - wH * 0.5 - 0.02, wz - 0.12);
    activeTarget.add(sill);
  };

  // === 1. PER-FLOOR OUTER SHAFT WALLS & RISER PIPES (Z: 7.10 .. 11.40) — STRICT 3.0m UV ALIGNMENT! ===
  ([1, 2, 3, 4, 5] as const).forEach((f) => {
    activeTarget = floorGroups[f];
    const yf = FLOOR_Y[f];
    const shaftD = STAIR_MID_SOUTH_Z - STAIR_LANDING_SOUTH_Z + WALL_T;
    const shaftCz = (STAIR_LANDING_SOUTH_Z + STAIR_MID_SOUTH_Z) * 0.5;
    addWall(SHAFT_MIN_X - WALL_T * 0.5, yf, shaftCz, WALL_T, FLOOR_HEIGHT, shaftD, 0);
    addWall(SHAFT_MAX_X + WALL_T * 0.5, yf, shaftCz, WALL_T, FLOOR_HEIGHT, shaftD, 0);
    addWall(0, yf, STAIR_MID_SOUTH_Z + WALL_T * 0.5, SHAFT_MAX_X - SHAFT_MIN_X + WALL_T * 2, FLOOR_HEIGHT, WALL_T, 0);

    // Split vertical heating riser pipes cleanly per floor for accurate zone culling
    addVerticalPipe(SHAFT_MIN_X + 0.10, yf, yf + FLOOR_HEIGHT, STAIR_MID_SOUTH_Z - 0.10, 0.032);
    addVerticalPipe(SHAFT_MAX_X - 0.10, yf, yf + FLOOR_HEIGHT, STAIR_MID_SOUTH_Z - 0.10, 0.026);
  });

  // Close bottom (Floor 1) & roof (Floor 5) of shaft
  activeTarget = floorGroups[1];
  addSlab(SHAFT_MIN_X, SHAFT_MAX_X, STAIR_LANDING_SOUTH_Z, STAIR_MID_SOUTH_Z, FLOOR_Y[1], concreteMat);
  activeTarget = floorGroups[5];
  addSlab(SHAFT_MIN_X - WALL_T, SHAFT_MAX_X + WALL_T, STAIR_LANDING_SOUTH_Z, STAIR_MID_SOUTH_Z + WALL_T, FLOOR_Y[5] + FLOOR_HEIGHT, ceilingMat);

  // === 2. INTER-FLOOR FLIGHTS, MID-LANDINGS, WINDOWS & RADIATORS ===
  ([1, 2, 3, 4] as const).forEach((f) => {
    activeTarget = flightGroups[f];
    const yLow = FLOOR_Y[f];
    const yMid = yLow + FLOOR_HEIGHT * 0.5;
    const yHigh = yLow + FLOOR_HEIGHT;

    addFlight(WELL_HALF_X, SHAFT_MAX_X, STAIR_LANDING_SOUTH_Z, yLow, STAIR_FLIGHT_SOUTH_Z, yMid, WELL_HALF_X + 0.04);
    addSlab(SHAFT_MIN_X, SHAFT_MAX_X, STAIR_FLIGHT_SOUTH_Z, STAIR_MID_SOUTH_Z, yMid, floorTileMat);
    addFlight(SHAFT_MIN_X, -WELL_HALF_X, STAIR_FLIGHT_SOUTH_Z, yMid, STAIR_LANDING_SOUTH_Z, yHigh, -WELL_HALF_X - 0.04);

    addStairwellWindow(yMid);
    addRadiator(0, yMid, STAIR_MID_SOUTH_Z - 0.14, 0, f === 4 ? 8 : 7);
    addCornerDebris(SHAFT_MIN_X + 0.25, yMid, STAIR_MID_SOUTH_Z - 0.30, 900 + f * 37);
  });

  // === 3. CEILING CAGED LAMPS (emissive globes per floor; lights served by fixed 3-light pool) ===
  activeTarget = floorGroups[1];
  addCagedCeilingLamp('f1', 0, FLOOR_Y[1] + FLOOR_HEIGHT - SLAB_THICKNESS, 5.95, 0xebd4aa, 5.8, 11.0, 0xffe4b3, 1.4, false);
  activeTarget = floorGroups[2];
  addCagedCeilingLamp('f2', 0.25, FLOOR_Y[2] + FLOOR_HEIGHT - SLAB_THICKNESS, 5.85, 0xf0dfc2, 8.2, 10.5, 0xffefd0, 1.9, false);
  activeTarget = floorGroups[3];
  const f3Lamp = addCagedCeilingLamp('f3', 0, FLOOR_Y[3] + FLOOR_HEIGHT - SLAB_THICKNESS, 5.90, 0xe6d4a8, 3.4, 7.8, 0xf5dd9d, 1.0, false);
  activeTarget = floorGroups[4];
  addCagedCeilingLamp('f4', 0, FLOOR_Y[4] + FLOOR_HEIGHT - SLAB_THICKNESS, 5.90, 0x000000, 0, 0, 0x111214, 0, true);
  activeTarget = floorGroups[5];
  addCagedCeilingLamp('f5', 0, FLOOR_Y[5] + FLOOR_HEIGHT - SLAB_THICKNESS, 5.95, 0xbcb37a, 2.3, 6.8, 0xd0c67c, 0.72, false);

  lampSpecs.set('vest', {
    id: 'vest',
    x: 0,
    y: LOBBY_BOTTOM_Y + 2.35,
    z: 3.05,
    color: 0xd9c294,
    intensity: 1.8,
    distance: 5.5,
  });

  // Fixed pool of 3 unshadowed PointLights — returned to caller so they live directly under Scene root
  // (NEVER inside stairwellRoot or floorGroups, preventing shader recompilation freezes!)
  const poolLights: THREE.PointLight[] = [];
  const poolAssignedIds: Array<string | null> = [];
  for (let i = 0; i < POOL_LIGHT_COUNT; i++) {
    const pl = new THREE.PointLight(0xebd4aa, 0, 10, 2);
    pl.castShadow = false;
    pl.visible = true;
    pl.position.set(0, FLOOR_Y[3] + 2.4, 5.9);
    poolLights.push(pl);
    poolAssignedIds.push(null);
  }

  // === 4. FLOOR LANDINGS WITH WORLD-SPACE UVs & UNIQUE ARCHITECTURE ===
  ([1, 2, 3, 4, 5] as const).forEach((f) => {
    activeTarget = floorGroups[f];
    const b = LANDING_BOUNDS[f];
    const y = FLOOR_Y[f];

    addSlab(b.minX, b.maxX, b.minZ, b.maxZ, y, floorTileMat, ceilingMat);
    // Seal any wider-floor ceiling overhangs against the narrower floor slab directly above
    if (f < 5) {
      const above = LANDING_BOUNDS[(f + 1) as 2 | 3 | 4 | 5];
      if (b.minX < above.minX) {
        addSlab(b.minX - WALL_T * 0.5, above.minX, b.minZ - WALL_T * 0.5, b.maxZ + WALL_T * 0.5, y + FLOOR_HEIGHT, ceilingMat, ceilingMat);
      }
      if (b.maxX > above.maxX) {
        addSlab(above.maxX, b.maxX + WALL_T * 0.5, b.minZ - WALL_T * 0.5, b.maxZ + WALL_T * 0.5, y + FLOOR_HEIGHT, ceilingMat, ceilingMat);
      }
    } else {
      addSlab(b.minX - WALL_T, b.maxX + WALL_T, b.minZ - WALL_T, b.maxZ + WALL_T, y + FLOOR_HEIGHT, ceilingMat, ceilingMat);
    }

    if (f === 4) {
      addWall(b.minX - WALL_T * 0.5, y, (b.minZ + F4_NICHE.minZ) * 0.5, WALL_T, FLOOR_HEIGHT, F4_NICHE.minZ - b.minZ, 0);
      addWall(b.minX - WALL_T * 0.5, y, (F4_NICHE.maxZ + b.maxZ) * 0.5, WALL_T, FLOOR_HEIGHT, b.maxZ - F4_NICHE.maxZ, 0);
    } else {
      addWall(b.minX - WALL_T * 0.5, y, (b.minZ + b.maxZ) * 0.5, WALL_T, FLOOR_HEIGHT, b.maxZ - b.minZ, 0);
    }

    if (f === 2) {
      addWall(b.maxX + WALL_T * 0.5, y, (F2_WING.maxZ + b.maxZ) * 0.5, WALL_T, FLOOR_HEIGHT, b.maxZ - F2_WING.maxZ, 0);
    } else {
      addWall(b.maxX + WALL_T * 0.5, y, (b.minZ + b.maxZ) * 0.5, WALL_T, FLOOR_HEIGHT, b.maxZ - b.minZ, 0);
    }

    if (f === 3) {
      addWall((b.minX - 1.24) * 0.5, y, b.minZ - WALL_T * 0.5, -1.24 - b.minX, FLOOR_HEIGHT, WALL_T, 0);
      addWall((1.24 + b.maxX) * 0.5, y, b.minZ - WALL_T * 0.5, b.maxX - 1.24, FLOOR_HEIGHT, WALL_T, 0);
      addWall(0, 2.75, b.minZ - WALL_T * 0.5, 2.48, 0.25, WALL_T, 2.75);

      // Painted stairwell facing panels seamlessly flanking player's door (world-space UVs!)
      const faceMat = wallMat.clone();
      faceMat.polygonOffset = true;
      faceMat.polygonOffsetFactor = -1;
      faceMat.polygonOffsetUnits = -1;
      const fL = new THREE.Mesh(makeWorldPlaneGeo(0.72, 2.75, 2.2, 0, 2.75 / FLOOR_HEIGHT), faceMat);
      fL.position.set(-0.88, 1.375, STAIR_NORTH_Z + 0.014);
      activeTarget.add(fL);
      const fR = new THREE.Mesh(makeWorldPlaneGeo(0.72, 2.75, 2.2, 0, 2.75 / FLOOR_HEIGHT), faceMat);
      fR.position.set(0.88, 1.375, STAIR_NORTH_Z + 0.014);
      activeTarget.add(fR);
      const fT = new THREE.Mesh(makeWorldPlaneGeo(1.04, 0.63, 2.2, 2.12 / FLOOR_HEIGHT, 2.75 / FLOOR_HEIGHT), faceMat);
      fT.position.set(0, 2.435, STAIR_NORTH_Z + 0.014);
      activeTarget.add(fT);
    } else if (f === 1) {
      addWall((b.minX - LOBBY_STAIR_HALF_X) * 0.5, y, b.minZ - WALL_T * 0.5, -LOBBY_STAIR_HALF_X - b.minX, FLOOR_HEIGHT, WALL_T, 0);
      addWall((LOBBY_STAIR_HALF_X + b.maxX) * 0.5, y, b.minZ - WALL_T * 0.5, b.maxX - LOBBY_STAIR_HALF_X, FLOOR_HEIGHT, WALL_T, 0);
    } else {
      addWall((b.minX + b.maxX) * 0.5, y, b.minZ - WALL_T * 0.5, b.maxX - b.minX + WALL_T * 2, FLOOR_HEIGHT, WALL_T, 0);
    }

    if (b.minX < SHAFT_MIN_X) {
      addWall((b.minX + SHAFT_MIN_X) * 0.5, y, STAIR_LANDING_SOUTH_Z + WALL_T * 0.5, SHAFT_MIN_X - b.minX + WALL_T, FLOOR_HEIGHT, WALL_T, 0);
    }
    if (b.maxX > SHAFT_MAX_X) {
      addWall((SHAFT_MAX_X + b.maxX) * 0.5, y, STAIR_LANDING_SOUTH_Z + WALL_T * 0.5, b.maxX - SHAFT_MAX_X + WALL_T, FLOOR_HEIGHT, WALL_T, 0);
    }

    // Clean flush railing junctions aligned directly to flight corner posts (zero overlap!)
    const railEastX = WELL_HALF_X + 0.04;
    const railWestX = -WELL_HALF_X - 0.04;
    if (f === 5) {
      // One continuous rail from west flight post cleanly across to east shaft wall
      addRailingSegment(railWestX + 0.02, STAIR_LANDING_SOUTH_Z, SHAFT_MAX_X - 0.04, STAIR_LANDING_SOUTH_Z, y, {
        skipStartNewel: true,
        trimEnds: true,
      });
      addRailCornerCap(railWestX, y, STAIR_LANDING_SOUTH_Z);
    } else if (f === 1) {
      // One continuous rail from west shaft wall cleanly into east flight post
      addRailingSegment(SHAFT_MIN_X + 0.04, STAIR_LANDING_SOUTH_Z, railEastX - 0.02, STAIR_LANDING_SOUTH_Z, y, {
        skipEndNewel: true,
        trimEnds: true,
      });
      addRailCornerCap(railEastX, y, STAIR_LANDING_SOUTH_Z);
    } else {
      // Floors 2, 3, 4: flush center span between west & east flight corner posts
      addRailingSegment(railWestX + 0.02, STAIR_LANDING_SOUTH_Z, railEastX - 0.02, STAIR_LANDING_SOUTH_Z, y, {
        skipStartNewel: true,
        skipEndNewel: true,
        trimEnds: true,
      });
      addRailCornerCap(railWestX, y, STAIR_LANDING_SOUTH_Z);
      addRailCornerCap(railEastX, y, STAIR_LANDING_SOUTH_Z);
    }
  });

  // === FLOOR 3 UNIQUE DETAILS (player's floor, y = 0) ===
  activeTarget = floorGroups[3];
  addVolumetricDoor(-2.60, FLOOR_Y[3], 5.85, Math.PI / 2, 'dermatin_brown', '42');
  addVolumetricDoor(2.60, FLOOR_Y[3], 5.95, -Math.PI / 2, 'steel_dark', '43');
  addVolumetricDoor(-1.92, FLOOR_Y[3], STAIR_NORTH_Z, 0, 'steel_green', '41');

  // Metal plaque 44 & doorbell beside player's own doorway
  const p44Tex = createPlaqueTexture('44', maxAnisotropy);
  ownedTextures.push(p44Tex);
  const p44 = new THREE.Mesh(
    new THREE.BoxGeometry(0.145, 0.09, 0.012),
    new THREE.MeshLambertMaterial({ map: p44Tex }),
  );
  p44.position.set(0.76, 1.66, STAIR_NORTH_Z + 0.024);
  activeTarget.add(p44);
  const bell44 = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.08, 0.026), windowWoodMat);
  bell44.position.set(0.76, 1.38, STAIR_NORTH_Z + 0.026);
  activeTarget.add(bell44);
  const wire44 = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 1.4, 5), cableMat);
  wire44.position.set(0.76, 2.12, STAIR_NORTH_Z + 0.02);
  activeTarget.add(wire44);

  // Garbage chute vertical steel pipe floor-to-ceiling on Floor 3 + hinged intake hopper (NE corner)
  const chuteH = FLOOR_HEIGHT - SLAB_THICKNESS;
  const chutePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, chuteH, 12), rustCabinetMat);
  chutePipe.position.set(2.26, FLOOR_Y[3] + chuteH * 0.5, 5.08);
  activeTarget.add(chutePipe);
  for (const cy of [0.06, 0.18, chuteH - 0.08]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.07, 12), ironMat);
    collar.position.set(2.26, FLOOR_Y[3] + cy, 5.08);
    activeTarget.add(collar);
  }
  const hopperFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.24), ironMat);
  hopperFrame.position.set(2.14, FLOOR_Y[3] + 1.06, 5.20);
  activeTarget.add(hopperFrame);
  const hopperDoor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.08), rustCabinetMat);
  hopperDoor.position.set(2.14, FLOOR_Y[3] + 1.06, 5.34);
  hopperDoor.rotation.x = 0.08;
  activeTarget.add(hopperDoor);
  const hopperHandle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.028, 0.05), brassMat);
  hopperHandle.position.set(2.14, FLOOR_Y[3] + 1.22, 5.40);
  activeTarget.add(hopperHandle);

  // Worn doormat outside neighbor flat 42
  const doormat = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.018, 0.80),
    new THREE.MeshLambertMaterial({ map: matTex, dithering: true }),
  );
  doormat.position.set(-2.22, FLOOR_Y[3] + 0.009, 5.85);
  activeTarget.add(doormat);
  addCornerDebris(-2.38, FLOOR_Y[3], 6.82, 301);
  addCornerDebris(2.38, FLOOR_Y[3], 5.32, 302);

  // === FLOOR 4 UNIQUE DETAILS (pitch dark, structural column, niche, ajar breaker cabinet) ===
  activeTarget = floorGroups[4];
  const y4 = FLOOR_Y[4];
  addSlab(F4_NICHE.minX, LANDING_BOUNDS[4].minX, F4_NICHE.minZ, F4_NICHE.maxZ, y4, floorTileMat);
  addSlab(F4_NICHE.minX, LANDING_BOUNDS[4].minX, F4_NICHE.minZ, F4_NICHE.maxZ, y4 + FLOOR_HEIGHT, ceilingMat);
  addWall(F4_NICHE.minX - WALL_T * 0.5, y4, (F4_NICHE.minZ + F4_NICHE.maxZ) * 0.5, WALL_T, FLOOR_HEIGHT, F4_NICHE.maxZ - F4_NICHE.minZ + WALL_T, 0);
  addWall((F4_NICHE.minX + LANDING_BOUNDS[4].minX) * 0.5, y4, F4_NICHE.minZ - WALL_T * 0.5, LANDING_BOUNDS[4].minX - F4_NICHE.minX + WALL_T, FLOOR_HEIGHT, WALL_T, 0);
  addWall((F4_NICHE.minX + LANDING_BOUNDS[4].minX) * 0.5, y4, F4_NICHE.maxZ + WALL_T * 0.5, LANDING_BOUNDS[4].minX - F4_NICHE.minX + WALL_T, FLOOR_HEIGHT, WALL_T, 0);

  // Concrete structural column with steel corner guards
  addWall(1.40, y4, 5.01, 0.50, FLOOR_HEIGHT, 0.54, 0, concreteMat);
  addBreakerCabinet(2.24, y4, 5.85, -Math.PI / 2, -0.88, 'ЩЭ-4', 2);
  addVolumetricDoor(-3.14, y4, 5.75, Math.PI / 2, 'steel_dark', '45');
  addVolumetricDoor(-0.75, y4, STAIR_NORTH_Z, 0, 'dermatin_burg', '46');
  addVolumetricDoor(0.55, y4, STAIR_NORTH_Z, 0, 'steel_green', '47');
  addCornerDebris(-2.90, y4, 6.40, 401);

  // === FLOOR 5 UNIQUE DETAILS (narrow top floor, detailed attic hatch & anchored ladder, box + detailed Soviet stool) ===
  activeTarget = floorGroups[5];
  const y5 = FLOOR_Y[5];
  const f5CeilY = y5 + FLOOR_HEIGHT - SLAB_THICKNESS;

  // Detailed bolted steel attic hatch flush with ceiling (no floating white beam!)
  const hatchGroup = new THREE.Group();
  hatchGroup.position.set(-1.42, f5CeilY, 5.42);
  const hatchDummy = new THREE.Object3D();

  const hatchFlange = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.024, 0.98), ironMat);
  hatchFlange.position.y = -0.012; hatchGroup.add(hatchFlange);
  const hatchBolts = new THREE.InstancedMesh(sharedBoltGeo, brassMat, 8);
  const hbp = [
    [-0.44, -0.44], [0, -0.44], [0.44, -0.44],
    [-0.44, 0], [0.44, 0],
    [-0.44, 0.44], [0, 0.44], [0.44, 0.44],
  ];
  hbp.forEach(([bx, bz], idx) => {
    hatchDummy.position.set(bx, -0.028, bz);
    hatchDummy.rotation.set(0, 0, 0);
    hatchDummy.scale.set(1.15, 1.15, 1.15);
    hatchDummy.updateMatrix();
    hatchBolts.setMatrixAt(idx, hatchDummy.matrix);
  });
  hatchBolts.computeBoundingBox();
  hatchBolts.computeBoundingSphere();
  hatchGroup.add(hatchBolts);

  // Thick steel frame collar walls
  const collarW = 0.84; const collarH = 0.092;
  for (const cx of [-collarW * 0.5 + 0.02, collarW * 0.5 - 0.02]) {
    const cwMesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, collarH, collarW), ironMat);
    cwMesh.position.set(cx, -collarH * 0.5 - 0.018, 0); hatchGroup.add(cwMesh);
  }
  for (const cz of [-collarW * 0.5 + 0.02, collarW * 0.5 - 0.02]) {
    const cwMesh = new THREE.Mesh(new THREE.BoxGeometry(collarW - 0.08, collarH, 0.04), ironMat);
    cwMesh.position.set(0, -collarH * 0.5 - 0.018, cz); hatchGroup.add(cwMesh);
  }

  // Recessed painted steel hatch lid with X-ribs & stencil plate
  const lidY = -collarH - 0.008;
  const hatchLid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.024, 0.76), rustCabinetMat);
  hatchLid.position.y = lidY; hatchGroup.add(hatchLid);
  for (const rotY of [Math.PI / 4, -Math.PI / 4]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.016, 0.036), ironMat);
    rib.position.set(0, lidY - 0.016, 0);
    rib.rotation.y = rotY;
    hatchGroup.add(rib);
  }
  const hatchLbl = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.008, 0.064),
    new THREE.MeshLambertMaterial({ map: atticLblTex }),
  );
  hatchLbl.position.set(0, lidY - 0.016, 0.20);
  hatchLbl.rotation.y = 0;
  hatchLbl.rotation.x = 0;
  hatchGroup.add(hatchLbl);
  // 2 heavy welded barrel hinges on west edge
  for (const hz of [-0.24, 0.24]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.095, 6), ironMat);
    hinge.rotation.x = Math.PI / 2;
    hinge.position.set(-0.40, lidY - 0.008, hz);
    hatchGroup.add(hinge);
  }
  // Sliding latch bolt, hasp staple, hanging padlock & pull ring facing the climber
  const latchBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.020, 0.028), railSteelMat);
  latchBar.position.set(0.32, lidY - 0.020, 0); hatchGroup.add(latchBar);
  const padlock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.068, 0.032), brassMat);
  padlock.position.set(0.36, lidY - 0.062, 0); hatchGroup.add(padlock);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0055, 5, 8, Math.PI), ironMat);
  shackle.position.set(0.36, lidY - 0.028, 0); hatchGroup.add(shackle);
  const pullRing = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.007, 5, 10), ironMat);
  pullRing.rotation.x = Math.PI / 2;
  pullRing.position.set(0, lidY - 0.022, -0.24); hatchGroup.add(pullRing);
  activeTarget.add(hatchGroup);

  // Welded iron attic ladder anchored cleanly from Floor 5 up to ceiling hatch lip
  const ladderH = FLOOR_HEIGHT - SLAB_THICKNESS;
  for (const lx of [-1.82, -1.52]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, ladderH, 6), ironMat);
    rail.position.set(lx, y5 + ladderH * 0.5, 4.98);
    activeTarget.add(rail);
    const foot = new THREE.Mesh(sharedFlangeGeo, ironMat);
    foot.scale.set(0.75, 1, 0.75);
    foot.position.set(lx, y5 + 0.007, 4.98);
    activeTarget.add(foot);
    // Wall stand-off brackets anchoring ladder solidly to north wall
    for (const by of [0.75, 1.95]) {
      const standOff = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.26), ironMat);
      standOff.position.set(lx, y5 + by, STAIR_NORTH_Z + 0.13);
      activeTarget.add(standOff);
    }
  }
  for (let ry = 0.30; ry <= ladderH - 0.20; ry += 0.30) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.30, 6), ironMat);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(-1.67, y5 + ry, 4.98);
    activeTarget.add(rung);
  }
  addVolumetricDoor(-0.15, y5, STAIR_NORTH_Z, 0, 'dermatin_brown', '49');
  addVolumetricDoor(2.04, y5, 5.95, -Math.PI / 2, 'steel_dark', '50');
  addBreakerCabinet(-2.04, y5, 6.10, Math.PI / 2, -0.22, 'ЩЭ-5', 4);

  // Small dark rusty metal nail tilted ~8° upward on Floor 5 north wall (remains after headlamp pickup)
  const nailGroup = new THREE.Group();
  nailGroup.name = HEADLAMP_NAIL_SPEC.id;
  nailGroup.position.set(HEADLAMP_NAIL_SPEC.x, HEADLAMP_NAIL_SPEC.y, HEADLAMP_NAIL_SPEC.wallZ);
  nailGroup.rotation.x = Math.PI / 2 - HEADLAMP_NAIL_SPEC.nailTiltRad;
  const nailShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.0028, HEADLAMP_NAIL_SPEC.nailLength, 8),
    ironMat,
  );
  nailShaft.position.y = HEADLAMP_NAIL_SPEC.nailLength * 0.5 - 0.006;
  nailShaft.castShadow = false;
  nailShaft.receiveShadow = true;
  nailGroup.add(nailShaft);
  const nailHead = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0072, 0.0065, 0.0035, 8),
    ironMat,
  );
  nailHead.position.y = HEADLAMP_NAIL_SPEC.nailLength - 0.0055;
  nailHead.castShadow = false;
  nailHead.receiveShadow = true;
  nailGroup.add(nailHead);
  activeTarget.add(nailGroup);

  // Cardboard box + detailed Soviet splayed wooden stool ("табуретка")
  const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.42, 0.46), cardboardBoxMats);
  boxMesh.position.set(1.66, y5 + 0.21, 5.10);
  boxMesh.rotation.y = 0.18;
  boxMesh.userData.noBatch = true;
  activeTarget.add(boxMesh);

  const stoolG = new THREE.Group();
  stoolG.position.set(1.64, y5, 5.74);
  stoolG.rotation.y = -0.14;
  stoolG.userData.noBatch = true;
  const seatH = 0.46;
  // Slightly rounded overhanging 2-plank lacquered wood seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.032, 0.37), stoolWoodMat);
  seat.position.y = seatH;
  stoolG.add(seat);
  const seatTrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.014, 0.34), woodTrimMat);
  seatTrim.position.y = seatH - 0.022;
  stoolG.add(seatTrim);
  // 8 recessed dowel/screw pegs in seat top (1 InstancedMesh)
  const dowelGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.006, 6);
  const dowels = new THREE.InstancedMesh(dowelGeo, woodTrimMat, 8);
  const dPos = [
    [-0.12, -0.11], [-0.12, -0.05], [0.12, -0.11], [0.12, -0.05],
    [-0.12, 0.11], [-0.12, 0.05], [0.12, 0.11], [0.12, 0.05],
  ];
  const stDummy = new THREE.Object3D();
  dPos.forEach(([dx, dz], idx) => {
    stDummy.position.set(dx, seatH + 0.016, dz);
    stDummy.rotation.set(0, 0, 0);
    stDummy.scale.set(1, 1, 1);
    stDummy.updateMatrix();
    dowels.setMatrixAt(idx, stDummy.matrix);
  });
  dowels.computeBoundingBox();
  dowels.computeBoundingSphere();
  stoolG.add(dowels);
  // 4 upper apron skirt boards ("царги")
  for (const [ax, az, aw, ad] of [
    [0, -0.125, 0.25, 0.022], [0, 0.125, 0.25, 0.022],
    [-0.125, 0, 0.022, 0.25], [0.125, 0, 0.022, 0.25],
  ] as Array<[number, number, number, number]>) {
    const apron = new THREE.Mesh(new THREE.BoxGeometry(aw, 0.068, ad), stoolWoodMat);
    apron.position.set(ax, seatH - 0.055, az);
    stoolG.add(apron);
  }
  // 4 slightly splayed tapered legs + rubber/worn feet touching y5 flush
  const legGeo = new THREE.CylinderGeometry(0.020, 0.015, seatH - 0.014, 4);
  legGeo.rotateY(Math.PI / 4);
  const footGeo = new THREE.CylinderGeometry(0.016, 0.015, 0.016, 6);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const legPiv = new THREE.Group();
      legPiv.position.set(sx * 0.118, seatH - 0.022, sz * 0.118);
      legPiv.rotation.z = sx * 0.075;
      legPiv.rotation.x = -sz * 0.075;
      const legMesh = new THREE.Mesh(legGeo, stoolWoodMat);
      legMesh.position.y = -(seatH - 0.014) * 0.5;
      legPiv.add(legMesh);
      const foot = new THREE.Mesh(footGeo, cableMat);
      foot.position.y = -(seatH - 0.022) + 0.008;
      legPiv.add(foot);
      stoolG.add(legPiv);
    }
  }
  // 4 horizontal cross-stretcher rails ("проножки") connecting the splayed legs
  for (const [rx, rz, rw, rd] of [
    [0, -0.140, 0.28, 0.022], [0, 0.140, 0.28, 0.022],
    [-0.140, 0, 0.022, 0.28], [0.140, 0, 0.022, 0.28],
  ] as Array<[number, number, number, number]>) {
    const str = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.024, rd), stoolWoodMat);
    str.position.set(rx, 0.145, rz);
    stoolG.add(str);
  }
  activeTarget.add(stoolG);
  addCornerDebris(1.75, y5, 6.72, 501);

  // === FLOOR 2 UNIQUE DETAILS (L-wing, cabinet, crate, breaker cabinet) ===
  activeTarget = floorGroups[2];
  const y2 = FLOOR_Y[2];
  addSlab(F2_WING.minX, F2_WING.maxX, F2_WING.minZ, F2_WING.maxZ, y2, floorTileMat);
  addSlab(F2_WING.minX, F2_WING.maxX, F2_WING.minZ, F2_WING.maxZ, y2 + FLOOR_HEIGHT, ceilingMat);
  addWall(F2_WING.maxX + WALL_T * 0.5, y2, (F2_WING.minZ + F2_WING.maxZ) * 0.5, WALL_T, FLOOR_HEIGHT, F2_WING.maxZ - F2_WING.minZ + WALL_T, 0);
  addWall((F2_WING.minX + F2_WING.maxX) * 0.5, y2, F2_WING.minZ - WALL_T * 0.5, F2_WING.maxX - F2_WING.minX + WALL_T, FLOOR_HEIGHT, WALL_T, 0);
  addWall((F2_WING.minX + F2_WING.maxX) * 0.5, y2, F2_WING.maxZ + WALL_T * 0.5, F2_WING.maxX - F2_WING.minX + WALL_T, FLOOR_HEIGHT, WALL_T, 0);

  addVolumetricDoor(4.14, y2, 5.58, -Math.PI / 2, 'steel_green', '37');
  addVolumetricDoor(-0.85, y2, STAIR_NORTH_Z, 0, 'dermatin_burg', '38');
  addVolumetricDoor(-2.39, y2, 5.90, Math.PI / 2, 'steel_dark', '39');
  addBreakerCabinet(0.85, y2, STAIR_NORTH_Z + 0.01, 0, 0, 'ЩЭ-2');

  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.88, 0.68), woodTrimMat);
  cabinet.position.set(2.52, y2 + 0.44, 5.14);
  activeTarget.add(cabinet);
  const cabTop = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.04, 0.72), windowWoodMat);
  cabTop.position.set(2.52, y2 + 0.90, 5.14);
  activeTarget.add(cabTop);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.44), cardboardBoxMats);
  crate.position.set(3.55, y2 + 0.23, 5.02);
  crate.rotation.y = -0.14;
  activeTarget.add(crate);

  // === FLOOR 1 LOBBY (mailboxes, notice board, radiator, breaker cabinet, 5 steps down, locked double steel doors + intercom!) ===
  activeTarget = floorGroups[1];
  const y1 = FLOOR_Y[1];
  addBreakerCabinet(2.18, y1, STAIR_NORTH_Z + 0.01, 0, 0, 'ЩЭ-1');

  // Detailed Soviet metal mailbox bank on west wall (3×5 compartments, crooked ajar doors)
  const mbGroup = new THREE.Group();
  mbGroup.position.set(-3.16, y1 + 1.18, 6.10);
  mbGroup.rotation.y = Math.PI / 2;
  const mbBody = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.88, 0.20), rustCabinetMat);
  mbBody.position.z = 0.10;
  mbGroup.add(mbBody);
  const rndMb = seededRand(1987);
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 5; col++) {
      const cellPivot = new THREE.Group();
      cellPivot.position.set(-0.62 + col * 0.31, 0.26 - r * 0.26, 0.205);
      const ajar = rndMb() < 0.26;
      cellPivot.rotation.x = ajar ? 0.28 + rndMb() * 0.26 : 0;
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.23, 0.018), ironMat);
      d.position.set(0, -0.09, 0);
      cellPivot.add(d);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.022), cableMat);
      slot.position.set(0, -0.025, 0.004);
      cellPivot.add(slot);
      const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.026, 6), brassMat);
      lock.rotation.x = Math.PI / 2;
      lock.position.set(0.095, -0.145, 0.006);
      cellPivot.add(lock);
      mbGroup.add(cellPivot);
    }
  }
  activeTarget.add(mbGroup);

  // Notice board with framed flyers on east wall
  const nbBack = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.86, 0.055), woodTrimMat);
  nbBack.position.set(3.16, y1 + 1.56, 5.85);
  nbBack.rotation.y = -Math.PI / 2;
  activeTarget.add(nbBack);
  const nbFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.04, 0.74),
    new THREE.MeshLambertMaterial({ map: noticeTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
  );
  nbFace.position.set(3.128, y1 + 1.56, 5.85);
  nbFace.rotation.y = -Math.PI / 2;
  activeTarget.add(nbFace);

  addRadiator(-2.12, y1, STAIR_NORTH_Z + 0.16, 0, 8, -1);
  addCornerDebris(2.90, y1, 6.80, 101);

  // 5 concrete steps descending north (z: 4.74 -> 3.24, y: -6.0 -> -6.90) with world-space concrete UVs
  for (let i = 0; i < LOBBY_STEP_COUNT; i++) {
    const zBack = STAIR_NORTH_Z - i * LOBBY_STEP_TREAD;
    const zMid = zBack - LOBBY_STEP_TREAD * 0.5;
    const topY = y1 - (i + 1) * LOBBY_STEP_RISE;
    const blockH = LOBBY_STEP_RISE + 0.24;
    const stepMesh = new THREE.Mesh(
      makeTiledBoxGeo(LOBBY_STAIR_HALF_X * 2, blockH, LOBBY_STEP_TREAD + 0.02, 1.0),
      concreteMat,
    );
    stepMesh.position.set(0, topY - blockH * 0.5 + LOBBY_STEP_RISE, zMid);
    stepMesh.receiveShadow = true;
    activeTarget.add(stepMesh);
  }
  addRailingSegment(-LOBBY_STAIR_HALF_X + 0.03, LOBBY_STAIR_NORTH_Z, -LOBBY_STAIR_HALF_X + 0.03, STAIR_NORTH_Z, y1 - 0.45);
  addRailingSegment(LOBBY_STAIR_HALF_X - 0.03, LOBBY_STAIR_NORTH_Z, LOBBY_STAIR_HALF_X - 0.03, STAIR_NORTH_Z, y1 - 0.45);

  // Lower vestibule floor, ceiling & walls (world-space UVs!)
  addSlab(-1.35, 1.35, LOBBY_VESTIBULE_NORTH_Z, LOBBY_STAIR_NORTH_Z + 0.02, LOBBY_BOTTOM_Y, concreteMat);
  addSlab(-1.45, 1.45, LOBBY_VESTIBULE_NORTH_Z - WALL_T, STAIR_NORTH_Z, y1 + 2.85, ceilingMat);
  addWall(-LOBBY_STAIR_HALF_X - WALL_T * 0.5, LOBBY_BOTTOM_Y, (LOBBY_STAIR_NORTH_Z + STAIR_NORTH_Z) * 0.5, WALL_T, 3.7, STAIR_NORTH_Z - LOBBY_STAIR_NORTH_Z, 0);
  addWall(LOBBY_STAIR_HALF_X + WALL_T * 0.5, LOBBY_BOTTOM_Y, (LOBBY_STAIR_NORTH_Z + STAIR_NORTH_Z) * 0.5, WALL_T, 3.7, STAIR_NORTH_Z - LOBBY_STAIR_NORTH_Z, 0);
  addWall(-1.35 - WALL_T * 0.5, LOBBY_BOTTOM_Y, (LOBBY_VESTIBULE_NORTH_Z + LOBBY_STAIR_NORTH_Z) * 0.5, WALL_T, 3.7, LOBBY_STAIR_NORTH_Z - LOBBY_VESTIBULE_NORTH_Z + WALL_T, 0);
  addWall(1.35 + WALL_T * 0.5, LOBBY_BOTTOM_Y, (LOBBY_VESTIBULE_NORTH_Z + LOBBY_STAIR_NORTH_Z) * 0.5, WALL_T, 3.7, LOBBY_STAIR_NORTH_Z - LOBBY_VESTIBULE_NORTH_Z + WALL_T, 0);
  addWall(0, LOBBY_BOTTOM_Y + 2.40, LOBBY_VESTIBULE_NORTH_Z - WALL_T * 0.5, 2.7 + WALL_T * 2, 1.3, WALL_T, 2.4);

  // === MASSIVE LOCKED DOUBLE STEEL ENTRANCE DOORS + INTERCOM WITH RED LED ===
  const doorGroup = new THREE.Group();
  doorGroup.position.set(0, LOBBY_BOTTOM_Y, LOBBY_VESTIBULE_NORTH_Z);

  const fTop = new THREE.Mesh(new THREE.BoxGeometry(2.72, 0.16, 0.24), ironMat);
  fTop.position.set(0, 2.38, 0.05);
  doorGroup.add(fTop);
  for (const fx of [-1.28, 1.28]) {
    const fSide = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.46, 0.24), ironMat);
    fSide.position.set(fx, 1.23, 0.05);
    doorGroup.add(fSide);
  }
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.34, 0.10), mainSteelMat);
    leaf.position.set(side * 0.61, 1.17, 0.02);
    leaf.receiveShadow = true;
    doorGroup.add(leaf);
    // Horizontal armor reinforcement ribs + bottom kick plate
    for (const ry of [0.34, 1.12, 1.98]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.065, 0.032), ironMat);
      rib.position.set(side * 0.61, ry, 0.08);
      doorGroup.add(rib);
    }
    const kick = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.36, 0.022), ironMat);
    kick.position.set(side * 0.61, 0.18, 0.075);
    doorGroup.add(kick);
    // Narrow barred security slit window near top
    const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.42), windowGlassMat);
    slit.position.set(side * 0.61, 1.62, 0.076);
    doorGroup.add(slit);
    for (const bx of [-0.07, 0, 0.07]) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.44, 6), ironMat);
      bar.position.set(side * 0.61 + bx, 1.62, 0.085);
      doorGroup.add(bar);
    }
    // Tubular horizontal pull handle
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), brassMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(side * 0.46, 1.06, 0.14);
    doorGroup.add(handle);
    for (const hx of [side * 0.24, side * 0.68]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.08, 6), ironMat);
      post.rotation.x = Math.PI / 2;
      post.position.set(hx, 1.06, 0.10);
      doorGroup.add(post);
    }
    // Welded hinges on outer edges
    for (const hy of [0.42, 1.88]) {
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), ironMat);
      h.position.set(side * 1.19, hy, 0.09);
      doorGroup.add(h);
    }
  }
  // Overhead hydraulic door closer arm on right leaf
  const closerBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.075, 0.08), ironMat);
  closerBody.position.set(0.66, 2.22, 0.10);
  doorGroup.add(closerBody);
  const closerArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.024, 0.024), ironMat);
  closerArm.position.set(0.76, 2.29, 0.14);
  closerArm.rotation.z = 0.32;
  doorGroup.add(closerArm);
  // Heavy center seam astragal + deadbolt lock box
  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.34, 0.045), ironMat);
  seam.position.set(0, 1.17, 0.08);
  doorGroup.add(seam);
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.06), brassMat);
  lockBox.position.set(0.11, 1.28, 0.11);
  doorGroup.add(lockBox);

  // 3D Soviet Intercom panel mounted on right frame jamb with glowing red LED
  const icBody = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.32, 0.055), ironMat);
  icBody.position.set(1.25, 1.38, 0.18);
  doorGroup.add(icBody);
  const icFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.14, 0.28),
    new THREE.MeshLambertMaterial({ map: intercomTex }),
  );
  icFace.position.set(1.25, 1.38, 0.21);
  doorGroup.add(icFace);
  const redLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.009, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff2820 }),
  );
  redLed.position.set(1.28, 1.49, 0.212);
  doorGroup.add(redLed);

  activeTarget.add(doorGroup);

  // === PER-ZONE STATIC GEOMETRY BATCHING & FRUSTUM CULLING AUDIT ===
  let beforeMeshes = 0;
  const allPreGeos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      beforeMeshes += 1;
      allPreGeos.add(m.geometry);
    }
  });

  ([1, 2, 3, 4, 5] as const).forEach((f) => batchGroupByMaterial(floorGroups[f]));
  ([1, 2, 3, 4] as const).forEach((k) => batchGroupByMaterial(flightGroups[k]));

  let afterMeshes = 0;
  let instancedMeshes = 0;
  const survivingGeos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    afterMeshes += 1;
    m.castShadow = false;
    m.frustumCulled = true;
    survivingGeos.add(m.geometry);
    if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) {
      instancedMeshes += 1;
      const inst = m as unknown as THREE.InstancedMesh;
      inst.computeBoundingBox();
      inst.computeBoundingSphere();
    }
  });
  survivingGeos.forEach((g) => {
    g.computeBoundingBox();
    g.computeBoundingSphere();
  });
  // Safely dispose geometries that were completely replaced by merged buffers
  allPreGeos.forEach((g) => {
    if (!survivingGeos.has(g)) {
      g.dispose();
    }
  });

  // === HYSTERESIS ZONE CULLING & FIXED 3-LIGHT POOL CONTROLLER ===
  let activeFloor: 1 | 2 | 3 | 4 | 5 = 3;
  let isActiveVisible = true;
  let f3Flicker = 1.0;
  let lastAppliedVisible = false;
  let lastAppliedFloor: 0 | 1 | 2 | 3 | 4 | 5 = 0;

  const applyZoneState = (visible: boolean, floor: 1 | 2 | 3 | 4 | 5) => {
    ([1, 2, 3, 4, 5] as const).forEach((f) => {
      floorGroups[f].visible = visible && Math.abs(f - floor) <= 1;
    });
    ([1, 2, 3, 4] as const).forEach((k) => {
      flightGroups[k].visible = visible && k >= floor - 1 && k <= floor;
    });

    const assignments = FLOOR_LAMP_ASSIGNMENTS[floor];
    for (let i = 0; i < POOL_LIGHT_COUNT; i++) {
      const pl = poolLights[i];
      if (!visible) {
        poolAssignedIds[i] = null;
        pl.intensity = 0;
        continue;
      }
      const lampId = assignments[i];
      const spec = lampId ? lampSpecs.get(lampId) : undefined;
      if (!spec) {
        poolAssignedIds[i] = null;
        pl.intensity = 0;
      } else {
        poolAssignedIds[i] = spec.id;
        pl.position.set(spec.x, spec.y, spec.z);
        pl.color.setHex(spec.color);
        pl.distance = spec.distance;
        pl.intensity = spec.id === 'f3' ? spec.intensity * f3Flicker : spec.intensity;
      }
    }
    lastAppliedVisible = visible;
    lastAppliedFloor = floor;
  };

  const setActiveState = (visible: boolean, playerY: number) => {
    const nextFloor = visible ? computeFloorWithHysteresis(playerY, activeFloor) : activeFloor;
    if (visible === lastAppliedVisible && nextFloor === lastAppliedFloor) return;
    isActiveVisible = visible;
    activeFloor = nextFloor;
    applyZoneState(isActiveVisible, activeFloor);
  };

  // Seed default state at Floor 3 (caller may immediately hide after GPU pre-warm)
  applyZoneState(true, 3);

  let externalLampMul = 1.0;
  const setExternalLampMul = (mul: number) => {
    externalLampMul = Math.max(0, Math.min(1.5, mul));
  };

  // Floor 3 nervous flickering ceiling lamp animation (zero GC allocations)
  const update = (elapsedSeconds: number) => {
    if (!isActiveVisible || !floorGroups[3].visible) return;
    const wave = Math.sin(elapsedSeconds * 1.15) * Math.sin(elapsedSeconds * 3.7);
    let flicker = 0.88 + wave * 0.08;
    const stutter = Math.sin(elapsedSeconds * 21.3) * Math.sin(elapsedSeconds * 7.9);
    if (Math.sin(elapsedSeconds * 0.62) > 0.72 && stutter > 0.25) {
      flicker = 0.12 + Math.abs(Math.sin(elapsedSeconds * 43.0)) * 0.28;
    } else if (Math.sin(elapsedSeconds * 1.83) > 0.94) {
      flicker = 0.35;
    }
    const finalFlicker = flicker * externalLampMul;
    f3Flicker = finalFlicker;
    f3Lamp.globeMat.emissiveIntensity = 1.0 * finalFlicker;
    for (let i = 0; i < POOL_LIGHT_COUNT; i++) {
      if (poolAssignedIds[i] === 'f3') {
        poolLights[i].intensity = 3.4 * finalFlicker;
        break;
      }
    }
  };

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        });
      }
    });
    ownedTextures.forEach((t) => t.dispose());
  };

  return {
    root,
    floorGroups,
    flightGroups,
    poolLights,
    textures: ownedTextures,
    setActiveState,
    setExternalLampMul,
    getActiveFloor: () => activeFloor,
    stats: {
      beforeMeshes,
      afterMeshes,
      instancedMeshes,
      poolLights: POOL_LIGHT_COUNT,
    },
    dynamicProps: {
      boxF5: boxMesh,
      stoolF5: stoolG,
      boxF5FloorY: y5,
      stoolF5FloorY: y5,
      boxF5Bounds: {
        minX: LANDING_BOUNDS[5].minX + 0.04,
        maxX: LANDING_BOUNDS[5].maxX - 0.04,
        minZ: LANDING_BOUNDS[5].minZ + 0.04,
        maxZ: LANDING_BOUNDS[5].maxZ - 0.04,
      },
      cardboardScrapTex: cardboardPbr.topMap,
    },
    update,
    dispose,
  };
}
