/**
 * Pure geometry & placement constants for the abandoned Floor 1 wheelchair
 * and its long blood trail under the west stair flight (zero Three.js/DOM deps).
 */

export const WHEELCHAIR_FLOOR_Y = -6.0; // FLOOR_Y[1]
export const WHEELCHAIR_DECAL_Y = WHEELCHAIR_FLOOR_Y + 0.005;

export interface WheelchairSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Yaw in radians (local +Z is front footrests, local -Z is push handles). */
  rotationY: number;
  width: number;
  length: number;
  height: number;
  rearWheelRadius: number;
  frontWheelRadius: number;
}

/**
 * Placed inside the Floor 1 west under-stair alcove (X: [-1.90, -0.36], Z: [7.10, 9.70]).
 * Angled slightly toward the railing / center lightwell so the spoked wheel, seat,
 * armrests, footrests, and push handles form a clear 3/4 silhouette.
 */
export const WHEELCHAIR_SPEC: WheelchairSpec = {
  id: 'sw_f1_wheelchair',
  x: -1.16,
  y: WHEELCHAIR_FLOOR_Y,
  z: 8.60,
  rotationY: Math.PI - 0.42,
  width: 0.66,
  length: 1.02,
  height: 0.92,
  rearWheelRadius: 0.305,
  frontWheelRadius: 0.098,
};

export interface BloodPoolSpec {
  x: number;
  z: number;
  radiusX: number;
  radiusZ: number;
  rotationY: number;
}

export const BLOOD_POOL_SPEC: BloodPoolSpec = {
  x: -1.15,
  z: 8.58,
  radiusX: 0.66,
  radiusZ: 0.72,
  rotationY: -0.25,
};

export interface TrailPoint {
  x: number;
  z: number;
  /** Full ribbon width (meters) at this point. */
  width: number;
}

/**
 * Smooth continuous drag trail winding from directly underneath the wheelchair
 * forward beneath the green Floor 1 railing (z = 7.10) across the ceramic tile lobby
 * toward the 5 concrete steps leading down to the locked steel entrance doors (z = 4.74).
 */
export const BLOOD_TRAIL_POINTS: readonly TrailPoint[] = [
  { x: -1.16, z: 8.62, width: 0.62 },
  { x: -1.04, z: 8.08, width: 0.54 },
  { x: -0.94, z: 7.46, width: 0.48 },
  { x: -0.84, z: 6.92, width: 0.44 },
  { x: -0.71, z: 6.30, width: 0.40 },
  { x: -0.50, z: 5.66, width: 0.36 },
  { x: -0.30, z: 5.14, width: 0.31 },
  { x: -0.20, z: 4.82, width: 0.25 },
];

/** Returns the approximate arc length of the blood trail in meters. */
export function getBloodTrailLength(points: readonly TrailPoint[] = BLOOD_TRAIL_POINTS): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  }
  return len;
}

/**
 * Exact soffit underside world Y directly beneath flight_west_f1
 * (z: 7.10 -> 9.70, y: -3.00 -> -4.50, soffit offset -0.11, half-thickness 0.08).
 */
export function getFlightWestUndersideY(z: number): number {
  const zMin = 7.10;
  const zMax = 9.70;
  const t = Math.max(0, Math.min(1, (z - zMin) / (zMax - zMin)));
  const flightTopY = -3.00 + (-4.50 - -3.00) * t;
  return flightTopY - 0.19;
}

/** Rotated horizontal AABB footprint of the wheelchair for collider generation and checks. */
export function getWheelchairFootprint(spec: WheelchairSpec = WHEELCHAIR_SPEC): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
} {
  const c = Math.abs(Math.cos(spec.rotationY));
  const s = Math.abs(Math.sin(spec.rotationY));
  const hw = spec.width * 0.5;
  const hl = spec.length * 0.5;
  const extX = hw * c + hl * s;
  const extZ = hw * s + hl * c;
  return {
    minX: spec.x - extX,
    maxX: spec.x + extX,
    minZ: spec.z - extZ,
    maxZ: spec.z + extZ,
    maxY: spec.y + spec.height,
  };
}
