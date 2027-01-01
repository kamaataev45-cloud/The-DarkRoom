import { FlashlightCalibration } from './types';

/** Full battery discharge duration in seconds when flashlight is continuously on (300s = 1% every 3s). */
export const BATTERY_FULL_DURATION_SECONDS = 300;
export const LOW_BATTERY_THRESHOLD = 20;
export const TARGET_FLASHLIGHT_MAX_DIM = 0.28;

export interface FlashlightRuntimeState {
  battery: number; // 0..100
  isOn: boolean;
  beamFactor: number; // 0..1 effective brightness multiplier
  isLowFlickering: boolean;
}

/**
 * Advances battery charge and calculates realistic low-battery flicker & dimming.
 */
export function stepFlashlightBattery(
  currentBattery: number,
  isOn: boolean,
  dt: number,
  elapsedTime: number,
): FlashlightRuntimeState {
  let battery = Math.max(0, Math.min(100, currentBattery));
  let active = isOn && battery > 0;

  if (active && dt > 0) {
    const drainRate = 100 / BATTERY_FULL_DURATION_SECONDS;
    battery = Math.max(0, battery - drainRate * dt);
    if (battery <= 0) {
      battery = 0;
      active = false;
    }
  }

  if (!active) {
    return {
      battery,
      isOn: active,
      beamFactor: 0,
      isLowFlickering: false,
    };
  }

  if (battery >= LOW_BATTERY_THRESHOLD) {
    return {
      battery,
      isOn: true,
      beamFactor: 1,
      isLowFlickering: false,
    };
  }

  // Below 20%: steady dimming plus tense irregular sputters
  const normalizedLow = battery / LOW_BATTERY_THRESHOLD; // 0..1
  const baseDim = 0.3 + 0.68 * Math.pow(normalizedLow, 0.72);
  const waveA = Math.sin(elapsedTime * 19.3);
  const waveB = Math.sin(elapsedTime * 43.7 + 1.4);
  const waveC = Math.sin(elapsedTime * 7.1 + 0.6);
  const combined = waveA * 0.45 + waveB * 0.35 + waveC * 0.2;

  const flickerCutoff = -0.35 + (1 - normalizedLow) * 0.45;
  let sputter = 1;
  if (combined < flickerCutoff) {
    // Deep anxious drop (occasionally near-blackout)
    sputter = normalizedLow < 0.35 ? 0.08 : 0.24;
  } else if (combined < flickerCutoff + 0.22) {
    sputter = 0.62;
  }

  return {
    battery,
    isOn: true,
    beamFactor: Math.max(0.05, Math.min(1, baseDim * sputter)),
    isLowFlickering: true,
  };
}

export interface ModelBoxSize {
  x: number;
  y: number;
  z: number;
}

export interface NormalizedModelTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

/**
 * Computes uniform scale so the largest bounding dimension equals `targetMaxDim` (0.28m)
 * and offset to center the model pivot around (0, 0, 0).
 */
export function computeNormalizedModelTransform(
  size: ModelBoxSize,
  center: ModelBoxSize,
  targetMaxDim = TARGET_FLASHLIGHT_MAX_DIM,
): NormalizedModelTransform {
  const maxDim = Math.max(size.x, size.y, size.z, 1e-5);
  const scale = targetMaxDim / maxDim;
  return {
    scale,
    offsetX: -center.x * scale,
    offsetY: -center.y * scale,
    offsetZ: -center.z * scale,
  };
}

export function formatCalibrationSnippet(calib: FlashlightCalibration): string {
  const r2 = (n: number) => Number(n.toFixed(3));
  const r1 = (n: number) => Number(n.toFixed(1));
  return JSON.stringify(
    {
      posX: r2(calib.posX),
      posY: r2(calib.posY),
      posZ: r2(calib.posZ),
      rotX: r1(calib.rotX),
      rotY: r1(calib.rotY),
      rotZ: r1(calib.rotZ),
      scale: r2(calib.scale),
    },
    null,
    2,
  );
}

/**
 * Checks whether an ArrayBuffer begins with the binary glTF ("glTF") magic header
 * so Vite's SPA HTML fallback (HTTP 200 index.html) is never mistakenly parsed as a GLB.
 */
export function isGlbMagicHeader(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 12) return false;
  const view = new DataView(buffer);
  // 'g' 'l' 'T' 'F' in little-endian uint32 is 0x46546C67
  return view.getUint32(0, true) === 0x46546c67;
}

export const FLASHLIGHT_CALIBRATION_STORAGE_KEY = 'dark_apartment_flashlight_calibration_v1';

function clampFinite(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

/**
 * Validates and clamps a parsed calibration object against slider limits.
 */
export function sanitizeCalibration(
  raw: unknown,
  defaults: FlashlightCalibration,
): FlashlightCalibration {
  if (!raw || typeof raw !== 'object') return { ...defaults };
  const obj = raw as Record<string, unknown>;
  return {
    posX: clampFinite(obj.posX, -0.6, 0.6, defaults.posX),
    posY: clampFinite(obj.posY, -0.6, 0.4, defaults.posY),
    posZ: clampFinite(obj.posZ, -1.0, -0.1, defaults.posZ),
    rotX: clampFinite(obj.rotX, -180, 180, defaults.rotX),
    rotY: clampFinite(obj.rotY, -180, 180, defaults.rotY),
    rotZ: clampFinite(obj.rotZ, -180, 180, defaults.rotZ),
    scale: clampFinite(obj.scale, 0.3, 2.2, defaults.scale),
  };
}

export function loadSavedCalibration(defaults: FlashlightCalibration): FlashlightCalibration {
  if (typeof window === 'undefined' || !window.localStorage) return { ...defaults };
  try {
    const raw = window.localStorage.getItem(FLASHLIGHT_CALIBRATION_STORAGE_KEY);
    if (!raw) return { ...defaults };
    return sanitizeCalibration(JSON.parse(raw), defaults);
  } catch {
    return { ...defaults };
  }
}

export function saveCalibration(calib: FlashlightCalibration): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(FLASHLIGHT_CALIBRATION_STORAGE_KEY, JSON.stringify(calib));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function clearSavedCalibration(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(FLASHLIGHT_CALIBRATION_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
