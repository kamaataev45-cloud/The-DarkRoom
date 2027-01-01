import { ColliderBox } from './types';

export const PULLBACK_FAR = 0.95;
export const PULLBACK_NEAR = 0.30;

export const PULLBACK_MAX_OFFSET = {
  x: -0.015,
  y: -0.02,
  z: 0.21,
} as const;

export const PULLBACK_MAX_ROT_DEG = {
  pitch: -35,
  yaw: 18,
  roll: 6,
} as const;

const TALL_FURNITURE_IDS = new Set<string>([
  'lr_wardrobe',
  'lr_wardrobe_door_a',
  'lr_wardrobe_door_b',
  'pa_fridge',
  'pa_shelf',
  'br_mirror',
  'br_dresser',
  'lr_sideboard',
]);

/**
 * Returns true if the collider reaches high enough (eye/chest/hand height)
 * to realistically obstruct the player's raised right hand and flashlight.
 */
export function isPullbackObstacle(collider: ColliderBox): boolean {
  if (collider.id === 'ent_void_barrier') return false;
  if (collider.kind === 'wall' || collider.kind === 'door') return true;
  return TALL_FURNITURE_IDS.has(collider.id);
}

function raycastAabb2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  maxDist: number,
): number | null {
  let tMin = 0;
  let tMax = maxDist;

  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= maxDist ? tMin : null;
}

/**
 * Analytical 2D XZ raycast against walls, doors (including rotated OBB leaves), and tall furniture.
 * Zero GC allocations for mobile WebGL performance.
 */
export function raycastObstacles2D(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  colliders: readonly ColliderBox[],
  playerY = 0,
): number | null {
  let nearest: number | null = null;
  const handMinY = playerY + 0.35;
  const handMaxY = playerY + 1.6;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!isPullbackObstacle(c)) continue;
    const cMin = c.minY ?? 0.0;
    const cMax = c.maxY ?? 2.2;
    if (handMaxY < cMin || handMinY > cMax) continue;

    let hit: number | null;
    if (c.obb) {
      const obb = c.obb;
      const cos = Math.cos(obb.rotationY);
      const sin = Math.sin(obb.rotationY);
      // Transform ray origin and direction into OBB local space
      const rx = ox - obb.centerX;
      const rz = oz - obb.centerZ;
      const localOx = rx * cos - rz * sin;
      const localOz = rx * sin + rz * cos;
      const localDx = dx * cos - dz * sin;
      const localDz = dx * sin + dz * cos;
      hit = raycastAabb2D(
        localOx,
        localOz,
        localDx,
        localDz,
        -obb.halfWidth,
        obb.halfWidth,
        -obb.halfDepth,
        obb.halfDepth,
        maxDist,
      );
    } else {
      hit = raycastAabb2D(ox, oz, dx, dz, c.minX, c.maxX, c.minZ, c.maxZ, maxDist);
    }

    if (hit !== null && (nearest === null || hit < nearest)) {
      nearest = hit;
    }
  }

  return nearest;
}

/**
 * Converts a hit distance into a smooth [0..1] pullback factor:
 *  - >= far (0.95m): 0 (normal held pose)
 *  - <= near (0.30m): 1 (fully tucked close to chest/camera)
 */
export function computeWallPullback(
  hitDist: number | null,
  far = PULLBACK_FAR,
  near = PULLBACK_NEAR,
): number {
  if (hitDist === null || hitDist >= far) return 0;
  if (hitDist <= near) return 1;
  const t = (far - hitDist) / Math.max(1e-5, far - near);
  // Smoothstep for natural instinctive start/end easing
  return t * t * (3 - 2 * t);
}

/**
 * Casts two forward rays in XZ: one from camera center, one offset slightly right (+0.16m)
 * along the hand axis so corners and doorways pull the flashlight back before clipping.
 */
export function measureHandWallProximity(
  playerX: number,
  playerZ: number,
  yaw: number,
  colliders: readonly ColliderBox[],
  playerY = 0,
): { pullback: number; hitDist: number | null } {
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  const hitCenter = raycastObstacles2D(playerX, playerZ, fwdX, fwdZ, PULLBACK_FAR, colliders, playerY);
  const handX = playerX + rightX * 0.16;
  const handZ = playerZ + rightZ * 0.16;
  const hitHand = raycastObstacles2D(handX, handZ, fwdX, fwdZ, PULLBACK_FAR, colliders, playerY);

  let minDist: number | null = hitCenter;
  if (hitHand !== null && (minDist === null || hitHand < minDist)) {
    minDist = hitHand;
  }

  return {
    pullback: computeWallPullback(minDist),
    hitDist: minDist,
  };
}

export function measureHandWallPullback(
  playerX: number,
  playerZ: number,
  yaw: number,
  colliders: readonly ColliderBox[],
  playerY = 0,
): number {
  return measureHandWallProximity(playerX, playerZ, yaw, colliders, playerY).pullback;
}

/**
 * Smoothly attenuates flashlight intensity at close wall distances to prevent
 * inverse-square #FFFFFF clipping while keeping normal rooms untouched.
 */
export function computeCloseWallLightGain(hitDist: number | null): number {
  if (hitDist === null || hitDist >= 1.02) return 1;
  const t = Math.max(0, Math.min(1, (hitDist - 0.24) / 0.78));
  return 0.14 + 0.86 * t * t;
}
