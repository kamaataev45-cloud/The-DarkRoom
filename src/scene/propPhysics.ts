/**
 * Pure, framework-free rigid-body impulse & bounce physics for shootable small props
 * (apartment wax candles, wooden stools, and the Floor 5 corrugated cardboard box)
 * plus a lightweight cardboard scrap burst simulator.
 */

import { hasKeyLineOfSight } from './keyLogic';
import { ColliderBox } from './types';

export type DynamicPropKind = 'candle' | 'stool' | 'box' | 'glass_bottle' | 'ceramic_vase';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface HorizontalBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SupportSurfaceRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export interface DynamicPropState {
  id: string;
  kind: DynamicPropKind;
  /** World position of the object's pivot (may be bottom-center for candles/stools or center for box). */
  pos: Vec3;
  /** Local offset from pivot to geometric center of mass (Y-up in local space). */
  centerOffsetY: number;
  /** Oriented box half-extents around the geometric center (meters). */
  halfExtents: Vec3;
  /** Linear velocity in world m/s. */
  vel: Vec3;
  /** Orientation quaternion (unit length). */
  quat: Quat;
  /** Angular velocity in world rad/s. */
  angVel: Vec3;
  /** Floor Y plane underneath the room/landing. */
  floorY: number;
  /** Optional elevated support surface (table/sideboard/crate) the prop initially rests on. */
  supportSurface?: SupportSurfaceRect;
  /** Horizontal room/landing clamp bounds so props bounce off walls instead of escaping. */
  bounds: HorizontalBounds;
  /** Effective mass (kg). */
  mass: number;
  /** Vertical restitution coefficient [0..1]. */
  restitution: number;
  /** Horizontal floor sliding friction damping per second. */
  friction: number;
  /** Wall bounce restitution. */
  wallRestitution: number;
  /** True when stationary and resting safely. */
  sleeping: boolean;
  /** Accumulated pistol hits taken so far. */
  hits: number;
  /** Hits required to tear apart & destroy (Infinity for indestructible props). */
  maxHits: number;
  /** True once destroyed (e.g. Floor 5 cardboard box after 3rd shot). */
  destroyed: boolean;
  /** Initial spawn position & yaw for restoring knocked candles. */
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  spawnYaw: number;
  /** True once the prop has drifted far enough from spawn to disable its original collider. */
  colliderDisabled: boolean;
}

export interface BulletImpulseResult {
  applied: boolean;
  destroyedNow: boolean;
  hitCount: number;
  worldCenter: Vec3;
}

export interface PropStepResult {
  moved: boolean;
  bouncedOnFloor: boolean;
  disabledColliderNow: boolean;
  worldCenter: Vec3;
}

export interface CardboardScrapState {
  active: boolean;
  pos: Vec3;
  vel: Vec3;
  rot: Vec3;
  angVel: Vec3;
  age: number;
  lifetime: number;
  floorY: number;
  scaleBase: number;
  scaleFactor: number;
  flutterPhase: number;
  flutterFreq: number;
}

const GRAVITY = 9.81;
const MAX_STEP_DT = 0.05;
const COLLIDER_DISABLE_DIST_SQ = 0.16 * 0.16;

function normalizeQuat(q: Quat): void {
  const len = Math.hypot(q.x, q.y, q.z, q.w);
  if (len > 1e-8) {
    const inv = 1 / len;
    q.x *= inv;
    q.y *= inv;
    q.z *= inv;
    q.w *= inv;
  } else {
    q.x = 0;
    q.y = 0;
    q.z = 0;
    q.w = 1;
  }
}

/** Rotate vector v by unit quaternion q. */
export function rotateVecByQuat(v: Vec3, q: Quat): Vec3 {
  const x = v.x, y = v.y, z = v.z;
  const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  const ix = qw * x + qy * z - qz * y;
  const iy = qw * y + qz * x - qx * z;
  const iz = qw * z + qx * y - qy * x;
  const iw = -qx * x - qy * y - qz * z;
  return {
    x: ix * qw + iw * -qx + iy * -qz - iz * -qy,
    y: iy * qw + iw * -qy + iz * -qx - ix * -qz,
    z: iz * qw + iw * -qz + ix * -qy - iy * -qx,
  };
}

/** Set quaternion from pure Y rotation angle (radians). */
export function quatFromYaw(yaw: number): Quat {
  const half = yaw * 0.5;
  return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
}

/** Integrate orientation quaternion by world angular velocity over dt. */
function integrateQuat(q: Quat, wx: number, wy: number, wz: number, dt: number): void {
  const halfDt = 0.5 * dt;
  const dqX = (wx * q.w + wy * q.z - wz * q.y) * halfDt;
  const dqY = (wy * q.w + wz * q.x - wx * q.z) * halfDt;
  const dqZ = (wz * q.w + wx * q.y - wy * q.x) * halfDt;
  const dqW = (-wx * q.x - wy * q.y - wz * q.z) * halfDt;
  q.x += dqX;
  q.y += dqY;
  q.z += dqZ;
  q.w += dqW;
  normalizeQuat(q);
}

/** Compute world-space vertical half-extent of an oriented box (hx, hy, hz). */
export function computeOrientedHalfY(halfExtents: Vec3, q: Quat): number {
  const { x: qx, y: qy, z: qz, w: qw } = q;
  // Middle row (Y component) of rotation matrix from quaternion
  const m10 = 2 * (qx * qy + qw * qz);
  const m11 = 1 - 2 * (qx * qx + qz * qz);
  const m12 = 2 * (qy * qz - qw * qx);
  return Math.abs(m10) * halfExtents.x + Math.abs(m11) * halfExtents.y + Math.abs(m12) * halfExtents.z;
}

/** Compute world-space horizontal radius (conservative X/Z extents) for wall clamping. */
function computeOrientedHalfXZ(halfExtents: Vec3, q: Quat): { hx: number; hz: number } {
  const { x: qx, y: qy, z: qz, w: qw } = q;
  const m00 = 1 - 2 * (qy * qy + qz * qz);
  const m01 = 2 * (qx * qy - qw * qz);
  const m02 = 2 * (qx * qz + qw * qy);
  const m20 = 2 * (qx * qz - qw * qy);
  const m21 = 2 * (qy * qz + qw * qx);
  const m22 = 1 - 2 * (qx * qx + qy * qy);
  return {
    hx: Math.abs(m00) * halfExtents.x + Math.abs(m01) * halfExtents.y + Math.abs(m02) * halfExtents.z,
    hz: Math.abs(m20) * halfExtents.x + Math.abs(m21) * halfExtents.y + Math.abs(m22) * halfExtents.z,
  };
}

/** Compute world position of the object's geometric center. */
export function getPropWorldCenter(state: DynamicPropState): Vec3 {
  if (state.centerOffsetY === 0) {
    return { x: state.pos.x, y: state.pos.y, z: state.pos.z };
  }
  const off = rotateVecByQuat({ x: 0, y: state.centerOffsetY, z: 0 }, state.quat);
  return {
    x: state.pos.x + off.x,
    y: state.pos.y + off.y,
    z: state.pos.z + off.z,
  };
}

/** Set pivot world position from a desired geometric center position. */
function setPropPosFromWorldCenter(state: DynamicPropState, cx: number, cy: number, cz: number): void {
  if (state.centerOffsetY === 0) {
    state.pos.x = cx;
    state.pos.y = cy;
    state.pos.z = cz;
    return;
  }
  const off = rotateVecByQuat({ x: 0, y: state.centerOffsetY, z: 0 }, state.quat);
  state.pos.x = cx - off.x;
  state.pos.y = cy - off.y;
  state.pos.z = cz - off.z;
}

/** Create a dynamic prop state from explicit geometry and room bounds. */
export function createDynamicPropState(params: {
  id: string;
  kind: DynamicPropKind;
  x: number;
  y: number;
  z: number;
  yaw?: number;
  centerOffsetY: number;
  halfExtents: Vec3;
  floorY: number;
  supportSurface?: SupportSurfaceRect;
  bounds: HorizontalBounds;
  maxHits?: number;
}): DynamicPropState {
  const { kind } = params;
  const mass =
    kind === 'box'
      ? 0.85
      : kind === 'candle'
        ? 0.25
        : kind === 'glass_bottle'
          ? 0.42
          : kind === 'ceramic_vase'
            ? 0.9
            : 2.8;
  const restitution = kind === 'box' ? 0.34 : kind === 'candle' ? 0.32 : 0.22;
  const friction = kind === 'box' ? 3.2 : kind === 'candle' ? 3.6 : 4.2;
  const wallRestitution = kind === 'box' ? 0.45 : kind === 'candle' ? 0.38 : 0.28;
  const maxHits =
    params.maxHits ??
    (kind === 'box' ? 3 : kind === 'glass_bottle' || kind === 'ceramic_vase' ? 1 : Infinity);

  return {
    id: params.id,
    kind,
    pos: { x: params.x, y: params.y, z: params.z },
    centerOffsetY: params.centerOffsetY,
    halfExtents: { ...params.halfExtents },
    vel: { x: 0, y: 0, z: 0 },
    quat: quatFromYaw(params.yaw ?? 0),
    angVel: { x: 0, y: 0, z: 0 },
    floorY: params.floorY,
    supportSurface: params.supportSurface ? { ...params.supportSurface } : undefined,
    bounds: { ...params.bounds },
    mass,
    restitution,
    friction,
    wallRestitution,
    sleeping: true,
    hits: 0,
    maxHits,
    destroyed: false,
    spawnX: params.x,
    spawnY: params.y,
    spawnZ: params.z,
    spawnYaw: params.yaw ?? 0,
    colliderDisabled: false,
  };
}

/** Restore a dynamic prop (e.g. extinguished candle) back to its exact resting spawn transform. */
export function resetDynamicPropToSpawn(state: DynamicPropState): void {
  state.pos.x = state.spawnX;
  state.pos.y = state.spawnY;
  state.pos.z = state.spawnZ;
  state.vel.x = 0;
  state.vel.y = 0;
  state.vel.z = 0;
  state.quat = quatFromYaw(state.spawnYaw);
  state.angVel.x = 0;
  state.angVel.y = 0;
  state.angVel.z = 0;
  state.sleeping = true;
  state.hits = 0;
  state.destroyed = false;
  state.colliderDisabled = false;
}

/**
 * Returns true when the player is close enough to an extinguished, displaced candle
 * to show the minimalist candle relight/restore icon (clear LOS against walls/doors).
 */
export function canShowCandleRelight(
  playerX: number,
  playerZ: number,
  yaw: number,
  candlePos: Vec3,
  isLit: boolean,
  isDisplaced: boolean,
  colliders: readonly ColliderBox[],
  maxDist = 1.95,
  minLookDot = 0.25,
): boolean {
  if (isLit || !isDisplaced) return false;
  const dx = candlePos.x - playerX;
  const dz = candlePos.z - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > maxDist) return false;

  if (dist > 0.05) {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const dot = (dx * fwdX + dz * fwdZ) / dist;
    if (dot < minLookDot) return false;
  }

  return hasKeyLineOfSight(playerX, playerZ, candlePos.x, candlePos.z, colliders);
}

/**
 * Determine active supporting ground Y directly beneath the prop center.
 * Supports elevated tables/sideboards/crates while the prop stays on top,
 * dropping cleanly to the room floor once knocked off the edge.
 */
function resolveSupportY(state: DynamicPropState, cx: number, cz: number): number {
  const s = state.supportSurface;
  if (s) {
    const pad = Math.min(state.halfExtents.x, state.halfExtents.z) * 0.45;
    if (
      cx >= s.minX - pad &&
      cx <= s.maxX + pad &&
      cz >= s.minZ - pad &&
      cz <= s.maxZ + pad
    ) {
      return s.topY;
    }
  }
  return state.floorY;
}

/** Gently bias a settled prop on the floor to lie flat on its nearest cardinal face. */
function applyFaceSnapTorque(state: DynamicPropState, dt: number): void {
  const localUp = rotateVecByQuat({ x: 0, y: 1, z: 0 }, state.quat);
  const absX = Math.abs(localUp.x);
  const absY = Math.abs(localUp.y);
  const absZ = Math.abs(localUp.z);

  // Target axis closest to world +Y (0, 1, 0)
  const localX = rotateVecByQuat({ x: 1, y: 0, z: 0 }, state.quat);
  const localZ = rotateVecByQuat({ x: 0, y: 0, z: 1 }, state.quat);

  const axX = Math.abs(localX.y);
  const axY = Math.abs(localUp.y);
  const axZ = Math.abs(localZ.y);

  let chosen: Vec3;
  if (axY >= axX && axY >= axZ) {
    chosen = localUp.y >= 0 ? localUp : { x: -localUp.x, y: -localUp.y, z: -localUp.z };
  } else if (axX >= axZ) {
    chosen = localX.y >= 0 ? localX : { x: -localX.x, y: -localX.y, z: -localX.z };
  } else {
    chosen = localZ.y >= 0 ? localZ : { x: -localZ.x, y: -localZ.y, z: -localZ.z };
  }
  // Avoid unused warning while documenting axis pick
  void absX;
  void absY;
  void absZ;

  // Cross product (chosen × worldUp) = (-chosen.z, 0, chosen.x) rotates chosen toward +Y
  const tx = -chosen.z;
  const tz = chosen.x;
  const strength = state.kind === 'stool' ? 14 : 18;
  state.angVel.x += tx * strength * dt;
  state.angVel.z += tz * strength * dt;
}

/**
 * Apply a realistic pistol bullet impulse to a dynamic prop.
 * Returns `destroyedNow: true` on the fatal hit (e.g. 3rd shot on Floor 5 cardboard box).
 */
export function applyBulletImpulse(
  state: DynamicPropState,
  hitPoint: Vec3,
  rayDir: Vec3,
  randomFn: () => number = Math.random,
): BulletImpulseResult {
  const worldCenter = getPropWorldCenter(state);
  if (state.destroyed) {
    return { applied: false, destroyedNow: false, hitCount: state.hits, worldCenter };
  }

  state.hits += 1;
  if (state.hits >= state.maxHits) {
    state.destroyed = true;
    state.colliderDisabled = true;
    state.sleeping = true;
    return { applied: true, destroyedNow: true, hitCount: state.hits, worldCenter };
  }

  // Normalize ray direction safely
  const dirLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z) || 1;
  const dx = rayDir.x / dirLen;
  const dy = rayDir.y / dirLen;
  const dz = rayDir.z / dirLen;

  // Tuned impulse strengths per object type for crisp, tactile gunplay
  let pushSpeed: number;
  let liftSpeed: number;
  let spinScale: number;
  if (state.kind === 'box') {
    // Empty corrugated cardboard box jumps & tumbles briskly from 9mm hit
    pushSpeed = 3.0 + randomFn() * 0.9;
    liftSpeed = 2.7 + randomFn() * 0.85;
    spinScale = 14.0;
  } else if (state.kind === 'candle') {
    // Light wax candle zips & spins off the table/sideboard
    pushSpeed = 2.8 + randomFn() * 0.8;
    liftSpeed = 2.1 + randomFn() * 0.7;
    spinScale = 22.0;
  } else {
    // Solid wooden stool slides, hops slightly, and tips realistically
    pushSpeed = 2.0 + randomFn() * 0.55;
    liftSpeed = 1.65 + randomFn() * 0.55;
    spinScale = 10.5;
  }

  state.vel.x += dx * pushSpeed;
  state.vel.y = Math.max(state.vel.y + dy * pushSpeed * 0.25, 0) + liftSpeed;
  state.vel.z += dz * pushSpeed;

  // Compute physical lever-arm torque (hitPoint - center) × rayDir
  const rx = hitPoint.x - worldCenter.x;
  const ry = hitPoint.y - worldCenter.y;
  const rz = hitPoint.z - worldCenter.z;
  let tx = ry * dz - rz * dy;
  let ty = rz * dx - rx * dz;
  let tz = rx * dy - ry * dx;

  // Add slight natural tumble kick even on dead-center shots
  const tMag = Math.hypot(tx, ty, tz);
  if (tMag < 0.08) {
    tx += (randomFn() - 0.5) * 0.35;
    ty += (randomFn() - 0.5) * 0.25;
    tz += (randomFn() - 0.5) * 0.35;
  }

  state.angVel.x += tx * spinScale;
  state.angVel.y += ty * spinScale * 0.85;
  state.angVel.z += tz * spinScale;

  // Cap extreme angular speeds
  const maxAng = state.kind === 'candle' ? 16 : 10;
  const angMag = Math.hypot(state.angVel.x, state.angVel.y, state.angVel.z);
  if (angMag > maxAng) {
    const k = maxAng / angMag;
    state.angVel.x *= k;
    state.angVel.y *= k;
    state.angVel.z *= k;
  }

  state.sleeping = false;
  return { applied: true, destroyedNow: false, hitCount: state.hits, worldCenter };
}

/** Advance a dynamic prop simulation step with gravity, floor bounce, wall clamping & settling. */
export function stepDynamicProp(state: DynamicPropState, rawDt: number): PropStepResult {
  if (state.destroyed || state.sleeping || rawDt <= 0) {
    return {
      moved: false,
      bouncedOnFloor: false,
      disabledColliderNow: false,
      worldCenter: getPropWorldCenter(state),
    };
  }

  const dt = Math.min(rawDt, MAX_STEP_DT);
  const center = getPropWorldCenter(state);
  let cx = center.x;
  let cy = center.y;
  let cz = center.z;
  let bouncedOnFloor = false;

  // Gravity & integration
  state.vel.y -= GRAVITY * dt;
  cx += state.vel.x * dt;
  cy += state.vel.y * dt;
  cz += state.vel.z * dt;

  // Integrate rotation quaternion
  integrateQuat(state.quat, state.angVel.x, state.angVel.y, state.angVel.z, dt);

  // Horizontal wall / room bounds bounce so props stay inside the visible room/landing
  const extXZ = computeOrientedHalfXZ(state.halfExtents, state.quat);
  const minX = state.bounds.minX + extXZ.hx;
  const maxX = state.bounds.maxX - extXZ.hx;
  const minZ = state.bounds.minZ + extXZ.hz;
  const maxZ = state.bounds.maxZ - extXZ.hz;

  if (minX <= maxX) {
    if (cx < minX) {
      cx = minX;
      state.vel.x = Math.abs(state.vel.x) * state.wallRestitution;
      state.angVel.z -= state.vel.x * 1.4;
    } else if (cx > maxX) {
      cx = maxX;
      state.vel.x = -Math.abs(state.vel.x) * state.wallRestitution;
      state.angVel.z += state.vel.x * 1.4;
    }
  }
  if (minZ <= maxZ) {
    if (cz < minZ) {
      cz = minZ;
      state.vel.z = Math.abs(state.vel.z) * state.wallRestitution;
      state.angVel.x += state.vel.z * 1.4;
    } else if (cz > maxZ) {
      cz = maxZ;
      state.vel.z = -Math.abs(state.vel.z) * state.wallRestitution;
      state.angVel.x -= state.vel.z * 1.4;
    }
  }

  // Oriented box floor / table surface collision
  const supportY = resolveSupportY(state, cx, cz);
  const halfY = computeOrientedHalfY(state.halfExtents, state.quat);
  const minCenterY = supportY + halfY;
  let onGround = false;

  if (cy <= minCenterY) {
    cy = minCenterY;
    onGround = true;

    if (state.vel.y < -0.55) {
      state.vel.y = -state.vel.y * state.restitution;
      state.vel.x *= 0.84;
      state.vel.z *= 0.84;
      state.angVel.x *= 0.72;
      state.angVel.y *= 0.78;
      state.angVel.z *= 0.72;
      bouncedOnFloor = true;
    } else {
      state.vel.y = 0;
    }

    // Horizontal sliding friction on floor
    const f = Math.exp(-state.friction * dt);
    state.vel.x *= f;
    state.vel.z *= f;

    // Gentle rotational damping + face settling
    const af = Math.exp(-5.4 * dt);
    state.angVel.x *= af;
    state.angVel.y *= af;
    state.angVel.z *= af;

    if (Math.hypot(state.vel.x, state.vel.z) < 0.75) {
      applyFaceSnapTorque(state, dt);
    }
  } else {
    // Mild air drag while airborne
    const airDrag = Math.exp(-0.45 * dt);
    state.vel.x *= airDrag;
    state.vel.z *= airDrag;
    const angAirDrag = Math.exp(-0.25 * dt);
    state.angVel.x *= angAirDrag;
    state.angVel.y *= angAirDrag;
    state.angVel.z *= angAirDrag;
  }

  // Re-sync pivot position & re-check exact vertical floor clamp after any snap
  setPropPosFromWorldCenter(state, cx, cy, cz);

  // Mark static collider disabled once prop moves appreciably away from spawn
  let disabledColliderNow = false;
  if (!state.colliderDisabled) {
    const dxSpawn = state.pos.x - state.spawnX;
    const dzSpawn = state.pos.z - state.spawnZ;
    if (dxSpawn * dxSpawn + dzSpawn * dzSpawn >= COLLIDER_DISABLE_DIST_SQ) {
      state.colliderDisabled = true;
      disabledColliderNow = true;
    }
  }

  // Sleep when completely settled on support surface
  const speedSq = state.vel.x * state.vel.x + state.vel.y * state.vel.y + state.vel.z * state.vel.z;
  const angSq =
    state.angVel.x * state.angVel.x +
    state.angVel.y * state.angVel.y +
    state.angVel.z * state.angVel.z;
  if (onGround && speedSq < 0.0025 && angSq < 0.025) {
    state.vel.x = 0;
    state.vel.y = 0;
    state.vel.z = 0;
    state.angVel.x = 0;
    state.angVel.y = 0;
    state.angVel.z = 0;
    state.sleeping = true;
  }

  return {
    moved: true,
    bouncedOnFloor,
    disabledColliderNow,
    worldCenter: { x: cx, y: cy, z: cz },
  };
}

/** Create a reusable pool of cardboard scrap particles. */
export function createCardboardScrapPool(count: number): CardboardScrapState[] {
  return Array.from({ length: count }, () => ({
    active: false,
    pos: { x: 0, y: -9999, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    rot: { x: 0, y: 0, z: 0 },
    angVel: { x: 0, y: 0, z: 0 },
    age: 0,
    lifetime: 1.6,
    floorY: 0,
    scaleBase: 1,
    scaleFactor: 0,
    flutterPhase: 0,
    flutterFreq: 8,
  }));
}

/** Launch a burst of fluttering torn cardboard shards (full tear on destroy, or small flecks on impact). */
export function spawnCardboardScrapBurst(
  pool: CardboardScrapState[],
  origin: Vec3,
  rayDir: Vec3,
  floorY: number,
  count: number,
  isFullTear: boolean,
  randomFn: () => number = Math.random,
): void {
  const dirLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z) || 1;
  const dx = rayDir.x / dirLen;
  const dy = rayDir.y / dirLen;
  const dz = rayDir.z / dirLen;

  let spawned = 0;
  for (let i = 0; i < pool.length && spawned < count; i++) {
    const s = pool[i];
    if (s.active && !isFullTear) continue;
    s.active = true;
    s.age = 0;
    s.floorY = floorY;
    s.lifetime = isFullTear ? 1.8 + randomFn() * 1.1 : 0.65 + randomFn() * 0.4;
    s.scaleBase = isFullTear ? 0.65 + randomFn() * 0.95 : 0.30 + randomFn() * 0.25;
    s.scaleFactor = s.scaleBase;
    s.flutterPhase = randomFn() * Math.PI * 2;
    s.flutterFreq = 6 + randomFn() * 6;

    const spread = isFullTear ? 0.24 : 0.08;
    s.pos.x = origin.x + (randomFn() - 0.5) * spread;
    s.pos.y = origin.y + (randomFn() - 0.5) * spread;
    s.pos.z = origin.z + (randomFn() - 0.5) * spread;

    const radialAng = randomFn() * Math.PI * 2;
    const radialSpd = isFullTear ? 0.8 + randomFn() * 2.4 : 0.6 + randomFn() * 1.4;
    const forwardPush = isFullTear ? 0.9 + randomFn() * 1.6 : -0.6 - randomFn() * 0.9;
    s.vel.x = Math.cos(radialAng) * radialSpd + dx * forwardPush;
    s.vel.y = (isFullTear ? 1.2 + randomFn() * 2.6 : 0.8 + randomFn() * 1.5) + dy * 0.35;
    s.vel.z = Math.sin(radialAng) * radialSpd + dz * forwardPush;

    s.rot.x = randomFn() * Math.PI * 2;
    s.rot.y = randomFn() * Math.PI * 2;
    s.rot.z = randomFn() * Math.PI * 2;
    s.angVel.x = (randomFn() - 0.5) * 14;
    s.angVel.y = (randomFn() - 0.5) * 12;
    s.angVel.z = (randomFn() - 0.5) * 14;

    spawned++;
  }
}

/** Advance active cardboard scrap particles with air flutter, gravity, floor settle & fade-out. */
export function stepCardboardScrapPool(pool: CardboardScrapState[], rawDt: number): boolean {
  if (rawDt <= 0) return false;
  const dt = Math.min(rawDt, MAX_STEP_DT);
  let anyActive = false;

  for (let i = 0; i < pool.length; i++) {
    const s = pool[i];
    if (!s.active) continue;
    s.age += dt;
    if (s.age >= s.lifetime) {
      s.active = false;
      s.scaleFactor = 0;
      continue;
    }

    anyActive = true;
    const lifeFrac = s.age / s.lifetime;
    // Shrink smoothly in the last 35% of lifetime so scraps vanish softly
    s.scaleFactor = lifeFrac > 0.65 ? s.scaleBase * Math.max(0, 1 - (lifeFrac - 0.65) / 0.35) : s.scaleBase;

    const restY = s.floorY + 0.01;
    if (s.pos.y > restY) {
      // Fluttering cardboard fall (stronger drag + slight lateral wobble)
      s.vel.y -= GRAVITY * 0.62 * dt;
      const drag = Math.exp(-1.9 * dt);
      s.vel.x *= drag;
      s.vel.z *= drag;
      s.vel.x += Math.sin(s.age * s.flutterFreq + s.flutterPhase) * 0.55 * dt;
      s.vel.z += Math.cos(s.age * s.flutterFreq * 0.8 + s.flutterPhase) * 0.55 * dt;

      s.pos.x += s.vel.x * dt;
      s.pos.y += s.vel.y * dt;
      s.pos.z += s.vel.z * dt;

      s.rot.x += s.angVel.x * dt;
      s.rot.y += s.angVel.y * dt;
      s.rot.z += s.angVel.z * dt;

      if (s.pos.y <= restY) {
        s.pos.y = restY;
        if (s.vel.y < -0.5) {
          s.vel.y = -s.vel.y * 0.22;
          s.vel.x *= 0.4;
          s.vel.z *= 0.4;
        } else {
          s.vel.y = 0;
          s.vel.x = 0;
          s.vel.z = 0;
          s.angVel.x = 0;
          s.angVel.y = 0;
          s.angVel.z = 0;
          // Lie mostly flat on the floor
          s.rot.x = Math.PI * 0.5;
          s.rot.z = 0;
        }
      }
    }
  }

  return anyActive;
}

/**
 * Lightweight horizontal separation & bounce between two non-destroyed dynamic props
 * on the same floor (e.g. prevents the Floor 5 stool from overlapping the cardboard box).
 */
export function resolveDynamicPropPairCollision(
  a: DynamicPropState,
  b: DynamicPropState,
): boolean {
  if (a.destroyed || b.destroyed) return false;
  if (a.sleeping && b.sleeping) return false;
  if (Math.abs(a.floorY - b.floorY) > 0.2) return false;

  const ca = getPropWorldCenter(a);
  const cb = getPropWorldCenter(b);
  const hayA = computeOrientedHalfY(a.halfExtents, a.quat);
  const hayB = computeOrientedHalfY(b.halfExtents, b.quat);
  if (Math.abs(ca.y - cb.y) >= hayA + hayB) return false;

  const rA = Math.max(a.halfExtents.x, a.halfExtents.z) * 0.92;
  const rB = Math.max(b.halfExtents.x, b.halfExtents.z) * 0.92;
  const minDist = rA + rB;
  let dx = cb.x - ca.x;
  let dz = cb.z - ca.z;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) return false;

  let dist = Math.sqrt(distSq);
  if (dist < 1e-4) {
    dx = 1;
    dz = 0;
    dist = 1;
  } else {
    dx /= dist;
    dz /= dist;
  }

  const overlap = minDist - dist;
  const invMassA = 1 / a.mass;
  const invMassB = 1 / b.mass;
  const totalInv = invMassA + invMassB;

  const pushA = overlap * (invMassA / totalInv);
  const pushB = overlap * (invMassB / totalInv);
  setPropPosFromWorldCenter(a, ca.x - dx * pushA, ca.y, ca.z - dz * pushA);
  setPropPosFromWorldCenter(b, cb.x + dx * pushB, cb.y, cb.z + dz * pushB);

  const relVn = (b.vel.x - a.vel.x) * dx + (b.vel.z - a.vel.z) * dz;
  if (relVn < 0) {
    const e = 0.35;
    const impulse = (-(1 + e) * relVn) / totalInv;
    a.vel.x -= dx * impulse * invMassA;
    a.vel.z -= dz * impulse * invMassA;
    b.vel.x += dx * impulse * invMassB;
    b.vel.z += dz * impulse * invMassB;
    a.sleeping = false;
    b.sleeping = false;
  }

  return true;
}

/** Launch a crisp burst of heavier glass or ceramic shards (less float, snappier bounce than cardboard). */
export function spawnFragileShardBurst(
  pool: CardboardScrapState[],
  origin: Vec3,
  rayDir: Vec3,
  floorY: number,
  count: number,
  isSmallChip = false,
  randomFn: () => number = Math.random,
): void {
  const dirLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z) || 1;
  const dx = rayDir.x / dirLen;
  const dy = rayDir.y / dirLen;
  const dz = rayDir.z / dirLen;

  let spawned = 0;
  for (let i = 0; i < pool.length && spawned < count; i++) {
    const s = pool[i];
    if (s.active && isSmallChip) continue;
    s.active = true;
    s.age = 0;
    s.floorY = floorY;
    s.lifetime = isSmallChip ? 0.85 + randomFn() * 0.45 : 2.1 + randomFn() * 1.25;
    s.scaleBase = isSmallChip ? 0.34 + randomFn() * 0.28 : 0.6 + randomFn() * 0.95;
    s.scaleFactor = s.scaleBase;
    s.flutterPhase = randomFn() * Math.PI * 2;
    s.flutterFreq = 0;

    const spread = isSmallChip ? 0.04 : 0.11;
    s.pos.x = origin.x + (randomFn() - 0.5) * spread;
    s.pos.y = origin.y + (randomFn() - 0.5) * (isSmallChip ? 0.04 : 0.18);
    s.pos.z = origin.z + (randomFn() - 0.5) * spread;

    const radialAng = randomFn() * Math.PI * 2;
    const radialSpd = isSmallChip ? 0.7 + randomFn() * 1.5 : 1.1 + randomFn() * 2.5;
    const forwardPush = isSmallChip ? -0.9 - randomFn() * 1.3 : 0.5 + randomFn() * 1.5;
    s.vel.x = Math.cos(radialAng) * radialSpd + dx * forwardPush;
    s.vel.y = (isSmallChip ? 0.5 + randomFn() * 1.2 : 0.85 + randomFn() * 2.3) + dy * 0.25;
    s.vel.z = Math.sin(radialAng) * radialSpd + dz * forwardPush;

    s.rot.x = randomFn() * Math.PI * 2;
    s.rot.y = randomFn() * Math.PI * 2;
    s.rot.z = randomFn() * Math.PI * 2;
    s.angVel.x = (randomFn() - 0.5) * 20;
    s.angVel.y = (randomFn() - 0.5) * 18;
    s.angVel.z = (randomFn() - 0.5) * 20;

    spawned++;
  }
}

/** Advance active glass/ceramic shard particles with full gravity, snappy bounce, floor settle & fade-out. */
export function stepFragileShardPool(pool: CardboardScrapState[], rawDt: number): boolean {
  if (rawDt <= 0) return false;
  const dt = Math.min(rawDt, MAX_STEP_DT);
  let anyActive = false;

  for (let i = 0; i < pool.length; i++) {
    const s = pool[i];
    if (!s.active) continue;
    s.age += dt;
    if (s.age >= s.lifetime) {
      s.active = false;
      s.scaleFactor = 0;
      continue;
    }

    anyActive = true;
    const lifeFrac = s.age / s.lifetime;
    s.scaleFactor = lifeFrac > 0.7 ? s.scaleBase * Math.max(0, 1 - (lifeFrac - 0.7) / 0.3) : s.scaleBase;

    const restY = s.floorY + 0.008;
    if (s.pos.y > restY) {
      s.vel.y -= GRAVITY * 1.05 * dt;
      const drag = Math.exp(-0.55 * dt);
      s.vel.x *= drag;
      s.vel.z *= drag;

      s.pos.x += s.vel.x * dt;
      s.pos.y += s.vel.y * dt;
      s.pos.z += s.vel.z * dt;

      s.rot.x += s.angVel.x * dt;
      s.rot.y += s.angVel.y * dt;
      s.rot.z += s.angVel.z * dt;

      if (s.pos.y <= restY) {
        s.pos.y = restY;
        if (s.vel.y < -0.65) {
          s.vel.y = -s.vel.y * 0.34;
          s.vel.x *= 0.62;
          s.vel.z *= 0.62;
          s.angVel.x *= 0.6;
          s.angVel.z *= 0.6;
        } else {
          s.vel.y = 0;
          s.vel.x *= 0.3;
          s.vel.z *= 0.3;
          if (Math.hypot(s.vel.x, s.vel.z) < 0.15) {
            s.vel.x = 0;
            s.vel.z = 0;
            s.angVel.x = 0;
            s.angVel.y = 0;
            s.angVel.z = 0;
            s.rot.x = Math.PI * 0.5;
            s.rot.z = 0;
          }
        }
      }
    }
  }

  return anyActive;
}
