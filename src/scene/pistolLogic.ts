import { hasKeyLineOfSight } from './keyLogic';
import { ColliderBox } from './types';

export const PISTOL_DAMAGE = 35;
export const PISTOL_COOLDOWN_SEC = 0.25;
export const PISTOL_RAY_MAX_DIST = 45;
export const CONCRETE_DECAL_LIFETIME_SEC = 27.5; // within 25–30 s
export const METAL_DECAL_LIFETIME_SEC = 22.5; // within 20–25 s
export const GLASS_DECAL_LIFETIME_SEC = 34.0;
export const MUZZLE_FLASH_DURATION_SEC = 0.082; // ~82 ms visible pop on 60/30 Hz displays
export const MUZZLE_LIGHT_DURATION_SEC = 0.21; // ~210 ms bright burst + warm wall scatter tail
export const MUZZLE_LIGHT_PEAK_INTENSITY = 42.0;
export const MUZZLE_LIGHT_DISTANCE = 22.0;
export const MUZZLE_LIGHT_DECAY = 1.65;
export const MUZZLE_LIGHT_COLOR = 0xffcf82;

/**
 * Returns the world PointLight intensity for the remaining muzzle flash timer.
 * Holds an explosive peak briefly before decaying sharply so dark walls & ceilings light up vividly.
 */
export function computeMuzzleFlashLightIntensity(timerLeftSec: number): number {
  if (timerLeftSec <= 0) return 0;
  const frac = Math.min(1, timerLeftSec / MUZZLE_LIGHT_DURATION_SEC);
  return MUZZLE_LIGHT_PEAK_INTENSITY * Math.pow(frac, 2.15);
}

/**
 * Returns the normalized mesh scale multiplier and opacity for the crossed-plane muzzle flash
 * so the flame expands rapidly and fades smoothly into a soft glow.
 */
export function computeMuzzleFlashVisual(timerLeftSec: number): { scale: number; opacity: number } {
  if (timerLeftSec <= 0) return { scale: 1, opacity: 0 };
  const frac = Math.min(1, timerLeftSec / MUZZLE_FLASH_DURATION_SEC);
  const ageFrac = 1 - frac;
  const scale = 0.88 + ageFrac * 0.58;
  const opacity = Math.pow(frac, 0.72);
  return { scale, opacity };
}

export interface PistolBedPlacementSpec {
  id: string;
  x: number;
  z: number;
  /** Fallback Y if downward raycast onto bed misses (top of blanket ~0.53 m). */
  fallbackTopY: number;
  /** 2–4 mm micro-gap above mattress/blanket surface to prevent clipping/floating. */
  microGap: number;
  /** Real Glock 17 length in meters (~0.20–0.21 m). */
  targetLength: number;
  rotationY: number;
  /** Maximum horizontal distance (m) from player to show pickup button. */
  pickupDist: number;
  /** Minimum horizontal view dot product (player forward vs direction to pistol). */
  minLookDot: number;
}

/**
 * Accessible north-east edge of the bedroom bed (bed centered at -3.72, 0, 2.75;
 * collider X [-4.795, -2.645], Z [2.01, 3.49]). Player walks along north edge
 * (z ~ 1.70) or east foot (x ~ -2.35) entering from doorway (-1.1, 1.60).
 */
export const PISTOL_BED_PLACEMENT: PistolBedPlacementSpec = {
  id: 'pistol_bedroom_bed',
  x: -3.20,
  z: 2.37,
  fallbackTopY: 0.54,
  microGap: 0.003,
  targetLength: 0.205,
  rotationY: 0.58,
  pickupDist: 1.85,
  minLookDot: 0.38,
};

/**
 * Returns true when the pistol is still on the bed, player is within pickup range,
 * player is roughly facing it, and no wall/door blocks line of sight.
 */
export function canShowPistolPickup(
  playerX: number,
  playerZ: number,
  yaw: number,
  pistolPickedUp: boolean,
  colliders: readonly ColliderBox[],
  spec: PistolBedPlacementSpec = PISTOL_BED_PLACEMENT,
): boolean {
  if (pistolPickedUp) return false;

  const dx = spec.x - playerX;
  const dz = spec.z - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > spec.pickupDist) return false;

  if (dist > 0.001) {
    // Three.js YXZ yaw convention: local -Z forward maps to (-sin(yaw), 0, -cos(yaw)).
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const dot = (dx * fwdX + dz * fwdZ) / dist;
    if (dot < spec.minLookDot) return false;
  }

  return hasKeyLineOfSight(playerX, playerZ, spec.x, spec.z, colliders);
}

/**
 * Returns true if an AnimationTrack name targets the pistol's root node transform
 * (translation/position/rotation/quaternion/scale) which would detach the gun from the hand socket.
 */
export function isRootTransformTrackName(trackName: string, rootNodeNames: readonly string[]): boolean {
  const dotIdx = trackName.lastIndexOf('.');
  if (dotIdx <= 0) return false;
  const targetName = trackName.slice(0, dotIdx);
  const propName = trackName.slice(dotIdx + 1).toLowerCase();
  if (
    propName !== 'position' &&
    propName !== 'quaternion' &&
    propName !== 'rotation' &&
    propName !== 'scale'
  ) {
    return false;
  }
  return rootNodeNames.some((rootName) => {
    if (!rootName) return false;
    return targetName === rootName || targetName.endsWith(`/${rootName}`);
  });
}

export interface TrackLike {
  name: string;
}

/**
 * Filters out root transform tracks from an embedded pistol fire clip while keeping
 * slide, barrel, trigger, trigger safety, and spent casing tracks completely intact.
 */
export function filterPistolRootMotionTracks<T extends TrackLike>(
  tracks: readonly T[],
  rootNodeNames: readonly string[],
): { kept: T[]; removedNames: string[] } {
  const kept: T[] = [];
  const removedNames: string[] = [];
  for (let i = 0; i < tracks.length; i++) {
    const tr = tracks[i];
    if (isRootTransformTrackName(tr.name, rootNodeNames)) {
      removedNames.push(tr.name);
    } else {
      kept.push(tr);
    }
  }
  return { kept, removedNames };
}

export type HitSurfaceType = 'metal' | 'glass' | 'concrete';

export interface SurfaceClassificationInput {
  objectSurfaceType?: unknown;
  materialSurfaceType?: unknown;
  parentSurfaceType?: unknown;
  metalness?: number;
  objectName?: string;
  materialName?: string;
}

const GLASS_NAME_RE = /glass|window|mirror|pane|slit|bottle/i;
const METAL_NAME_RE =
  /steel|iron|metal|brass|chrome|radiator|cabinet|mailbox|chute|hopper|pipe|rail|baluster|newel|handle|lock|intercom|charger|fridge|hinge|latch|breaker|ebox|panel_door|armored|nail/i;

/**
 * Classifies a raycast hit as 'glass', 'metal', or 'concrete' using explicit userData tags first
 * (so glossy mirrors tagged 'glass' do not misclassify as metal), then name heuristics and metalness.
 */
export function classifyHitSurface(input: SurfaceClassificationInput): HitSurfaceType {
  if (
    input.objectSurfaceType === 'glass' ||
    input.materialSurfaceType === 'glass' ||
    input.parentSurfaceType === 'glass'
  ) {
    return 'glass';
  }
  if (
    input.objectSurfaceType === 'metal' ||
    input.materialSurfaceType === 'metal' ||
    input.parentSurfaceType === 'metal'
  ) {
    return 'metal';
  }
  if (
    input.objectSurfaceType === 'concrete' ||
    input.materialSurfaceType === 'concrete' ||
    input.parentSurfaceType === 'concrete'
  ) {
    return 'concrete';
  }
  if (input.objectName && GLASS_NAME_RE.test(input.objectName)) {
    return 'glass';
  }
  if (input.materialName && GLASS_NAME_RE.test(input.materialName)) {
    return 'glass';
  }
  if (typeof input.metalness === 'number' && input.metalness >= 0.45) {
    return 'metal';
  }
  if (input.objectName && METAL_NAME_RE.test(input.objectName)) {
    return 'metal';
  }
  if (input.materialName && METAL_NAME_RE.test(input.materialName)) {
    return 'metal';
  }
  return 'concrete';
}

export interface PistolRecoilState {
  active: boolean;
  elapsed: number;
  kickZ: number;
  kickY: number;
  pitchRad: number;
  rollRad: number;
  /** Transient upward camera pitch offset (radians) applied additively on render; always returns to 0. */
  camPitchOffsetRad: number;
  cooldownLeft: number;
}

export const RECOIL_KICK_TIME_SEC = 0.048; // sharp kick back/up (~40–60 ms)
export const RECOIL_RETURN_TIME_SEC = 0.165; // smooth spring return (~150–180 ms)
export const RECOIL_TOTAL_TIME_SEC = RECOIL_KICK_TIME_SEC + RECOIL_RETURN_TIME_SEC;
export const RECOIL_MAX_BACK_Z = 0.048;
export const RECOIL_MAX_UP_Y = 0.018;
export const RECOIL_MAX_PITCH_RAD = 0.18; // upward muzzle flip
export const RECOIL_MAX_ROLL_RAD = 0.032;
export const RECOIL_CAMERA_KICK_RAD = 0.024;

export function createInitialPistolRecoilState(): PistolRecoilState {
  return {
    active: false,
    elapsed: 0,
    kickZ: 0,
    kickY: 0,
    pitchRad: 0,
    rollRad: 0,
    camPitchOffsetRad: 0,
    cooldownLeft: 0,
  };
}

export function triggerPistolRecoil(_state: PistolRecoilState): PistolRecoilState {
  return {
    active: true,
    elapsed: 0,
    kickZ: 0,
    kickY: 0,
    pitchRad: 0,
    rollRad: 0,
    camPitchOffsetRad: 0,
    cooldownLeft: PISTOL_COOLDOWN_SEC,
  };
}

/**
 * Advances the shared arm+pistol and camera recoil curve by dt seconds.
 * Fast snap-out ease on [0, 48ms], damped smooth return on [48ms, 213ms] back to exactly 0.
 */
export function stepPistolRecoil(state: PistolRecoilState, dt: number): PistolRecoilState {
  const safeDt = Math.max(0, dt);
  const nextCooldown = Math.max(0, state.cooldownLeft - safeDt);

  if (!state.active) {
    return {
      ...state,
      kickZ: 0,
      kickY: 0,
      pitchRad: 0,
      rollRad: 0,
      camPitchOffsetRad: 0,
      cooldownLeft: nextCooldown,
    };
  }

  const nextElapsed = state.elapsed + safeDt;
  if (nextElapsed >= RECOIL_TOTAL_TIME_SEC) {
    return {
      active: false,
      elapsed: 0,
      kickZ: 0,
      kickY: 0,
      pitchRad: 0,
      rollRad: 0,
      camPitchOffsetRad: 0,
      cooldownLeft: nextCooldown,
    };
  }

  let env = 0;
  if (nextElapsed <= RECOIL_KICK_TIME_SEC) {
    const t = nextElapsed / RECOIL_KICK_TIME_SEC;
    env = 1 - Math.pow(1 - t, 3); // sharp cubic snap to peak
  } else {
    const t = (nextElapsed - RECOIL_KICK_TIME_SEC) / RECOIL_RETURN_TIME_SEC;
    // Slight damped overshoot settle on return for snappy realism
    env = Math.pow(1 - t, 2.2) * Math.cos(t * Math.PI * 0.65);
  }

  return {
    active: true,
    elapsed: nextElapsed,
    kickZ: RECOIL_MAX_BACK_Z * env,
    kickY: RECOIL_MAX_UP_Y * env,
    pitchRad: RECOIL_MAX_PITCH_RAD * env,
    rollRad: RECOIL_MAX_ROLL_RAD * env,
    camPitchOffsetRad: RECOIL_CAMERA_KICK_RAD * env,
    cooldownLeft: nextCooldown,
  };
}
