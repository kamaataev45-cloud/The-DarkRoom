export interface HeadlampNailSpec {
  id: string;
  /** World X on Floor 5 north wall (clear spot right of Door 49 & doorbell, left of cardboard box). */
  x: number;
  /** World Y from ground (Floor 5 floor y = 6.0 -> chest/eye level 7.48 m). */
  y: number;
  /** World Z of Floor 5 north wall interior surface. */
  wallZ: number;
  /** Metal nail shaft length in meters (~4.8 cm). */
  nailLength: number;
  /** Upward tilt angle in radians (~8 deg) so strap rests naturally on shaft. */
  nailTiltRad: number;
  /** Target strap loop horizontal width in meters (~0.195 m realistic head strap). */
  targetStrapWidth: number;
  /** Minimal natural clearance between wall plane and hanging model (m). */
  wallGap: number;
}

export const HEADLAMP_NAIL_SPEC: HeadlampNailSpec = {
  id: 'headlamp_f5_nail',
  x: 0.96,
  y: 6.0 + 1.48,
  wallZ: 4.74,
  nailLength: 0.056,
  nailTiltRad: (8 * Math.PI) / 180,
  targetStrapWidth: 0.195,
  wallGap: 0.009,
};

export const HEADLAMP_PICKUP_MAX_DIST = 1.75; // meters (1.6 - 1.8m)
export const HEADLAMP_PICKUP_MIN_DOT = 0.42; // ~65 deg facing cone
export const HEADLAMP_FLOOR5_Y = 6.0;
/** ~4.5 min continuous LED runtime (independent from handheld flashlight). */
export const HEADLAMP_DRAIN_PER_SEC = 100 / 270;

export interface HeadlampBatteryStepResult {
  battery: number;
  isOn: boolean;
  beamFactor: number;
}

/** Advances independent headlamp battery while enabled; shuts off cleanly at 0%. */
export function stepHeadlampBattery(
  battery: number,
  isOn: boolean,
  dtSeconds: number,
): HeadlampBatteryStepResult {
  if (!isOn || battery <= 0) {
    return {
      battery: Math.max(0, Math.min(100, battery)),
      isOn: false,
      beamFactor: 0,
    };
  }
  const next = Math.max(0, battery - HEADLAMP_DRAIN_PER_SEC * Math.max(0, dtSeconds));
  if (next <= 0) {
    return { battery: 0, isOn: false, beamFactor: 0 };
  }
  // Gentle linear dim only below 15% so player feels impending depletion
  const beamFactor = next < 15 ? 0.55 + (next / 15) * 0.45 : 1.0;
  return { battery: next, isOn: true, beamFactor };
}

/** Returns true strictly when player is on Floor 5, close to the nail, looking toward the headlamp, and hasn't picked it up yet. */
export function canShowHeadlampPickup(
  playerX: number,
  playerY: number,
  playerZ: number,
  yaw: number,
  hasHeadlamp: boolean,
  headlampLoaded: boolean,
): boolean {
  if (hasHeadlamp || !headlampLoaded) return false;
  if (Math.abs(playerY - HEADLAMP_FLOOR5_Y) > 1.2) return false;

  const dx = HEADLAMP_NAIL_SPEC.x - playerX;
  const dz = HEADLAMP_NAIL_SPEC.wallZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > HEADLAMP_PICKUP_MAX_DIST || dist < 1e-4) return false;

  // Player forward direction in XZ (yaw=0 looks along -Z)
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const dot = (dx / dist) * fx + (dz / dist) * fz;
  return dot >= HEADLAMP_PICKUP_MIN_DOT;
}

/** Unified HUD color coding: green (60-100%), yellow (21-59%), red (0-20%). */
export function getBatteryTierColor(percent: number): string {
  const p = Math.round(percent);
  if (p >= 60) return '#4ade80';
  if (p >= 21) return '#facc15';
  return '#f87171';
}
