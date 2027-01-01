import { ApartmentZone, OrientedBox2D } from './types';

export const DOOR_UNLOCK_SECONDS = 240; // 4 real minutes inside the apartment
export const DOOR_OPEN_ANGLE = -Math.PI / 2; // 90 deg inward into the corridor
export const DOOR_ANIM_DURATION = 1.05; // smooth 0.9–1.2 s swing
export const DOOR_INTERACT_RADIUS = 1.72; // strictly within 1.6–1.8 m
export const DOOR_LOOK_DOT_MIN = 0.45; // player must be facing roughly toward the door (~63 deg cone)

/** Single source of truth for entrance door pivot, dimensions, and doorway center. */
export const ENTRANCE_DOOR_SPEC = {
  id: 'ent_door',
  pivotX: 0.52,
  pivotZ: 4.55,
  width: 1.04,
  height: 2.12,
  thickness: 0.06,
  centerX: 0,
  centerZ: 4.55,
} as const;

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Generates exact strike timestamps (seconds from event start) for
 * 7 fast, heavy, slightly uneven urgent knocks (gaps 0.18–0.28 s).
 */
export function buildUrgentKnockOffsets(rng: () => number = Math.random): number[] {
  const offsets: number[] = [0];
  for (let i = 1; i < 7; i++) {
    const gap = 0.18 + rng() * 0.10; // strictly 0.18–0.28 s
    offsets.push(offsets[i - 1] + gap);
  }
  return offsets;
}

/**
 * Computes exact world OBB for the entrance door leaf at any pivot angle around +Y.
 * Closed (angle = 0): extends along -X from pivot (+0.52, 4.55) to (-0.52, 4.55).
 * Open (angle = -PI/2): swings inward into the corridor to (+0.52, 3.51).
 */
export function computeEntranceDoorObb(angleRad: number): OrientedBox2D {
  const halfDepth = ENTRANCE_DOOR_SPEC.width / 2; // along local X (width of door leaf)
  const halfWidth = ENTRANCE_DOOR_SPEC.thickness / 2; // along local Z (thickness of door leaf)
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);

  // Local door center is (-halfDepth, 0, 0) from pivot
  const centerX = ENTRANCE_DOOR_SPEC.pivotX - halfDepth * cos;
  const centerZ = ENTRANCE_DOOR_SPEC.pivotZ + halfDepth * sin;

  return {
    centerX,
    centerZ,
    // OrientedBox2D uses halfWidth along local X and halfDepth along local Z
    halfWidth: halfDepth,
    halfDepth: halfWidth,
    rotationY: angleRad,
  };
}

/**
 * Returns true ONLY when the 7-knock event has finished (door unlocked),
 * player is within ~1.72m of the entrance doorway, and looking roughly toward it.
 */
export function canInteractWithEntranceDoor(
  playerX: number,
  playerZ: number,
  yaw: number,
  unlocked: boolean,
): boolean {
  if (!unlocked) return false;

  const dx = ENTRANCE_DOOR_SPEC.centerX - playerX;
  const dz = ENTRANCE_DOOR_SPEC.centerZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > DOOR_INTERACT_RADIUS) return false;
  if (dist < 1e-4) return true;

  // Player forward direction in Three.js YXZ (yaw = 0 faces -Z)
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);
  const dot = (dx * fwdX + dz * fwdZ) / dist;
  return dot >= DOOR_LOOK_DOT_MIN;
}

/**
 * Returns subtle camera micro-shake intensity (0..1) on each of the 7 heavy knocks,
 * active when the player is in the corridor close to the entrance door.
 */
export function computeKnockShakeStrength(
  playerX: number,
  playerZ: number,
  zone: ApartmentZone,
): number {
  if (zone !== 'corridor') return 0;
  const dist = Math.hypot(
    ENTRANCE_DOOR_SPEC.centerX - playerX,
    ENTRANCE_DOOR_SPEC.centerZ - playerZ,
  );
  if (dist >= 4.2) return 0;
  const falloff = Math.max(0, 1 - dist / 4.2);
  return 0.35 + falloff * 0.65;
}
