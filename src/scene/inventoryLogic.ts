import { hasKeyLineOfSight } from './keyLogic';
import { ColliderBox } from './types';

export const INVENTORY_SLOT_COUNT = 5;
export const SLOT_FLASHLIGHT = 0;
export const SLOT_KNIFE = 1;
export const SLOT_PISTOL = 2;
export const SLOT_NONE = -1;

export type InventorySlotIndex = 0 | 1 | 2 | 3 | 4;
export type EquipSwapTargetSlot = InventorySlotIndex | typeof SLOT_NONE;

export interface KnifeTablePlacementSpec {
  id: string;
  x: number;
  z: number;
  tableTopY: number;
  /** Exact 3-5 mm gap above tabletop to avoid Z-fighting. */
  microGap: number;
  /** Normalized overall knife length in meters (0.24 - 0.30 m). */
  targetLength: number;
  rotationY: number;
  /** Maximum horizontal distance (m) from player to show pickup button. */
  pickupDist: number;
  /** Minimum horizontal view dot product (player forward vs direction to knife). */
  minLookDot: number;
}

/**
 * Clean empty spot on the shabby living room table (center -0.10, -3.05; top Y = 0.7595;
 * X in [-0.88, +0.68], Z in [-3.48, -2.62]) right beside key_living_table (-0.18, -2.74)
 * and clear of candle_lr_stub (+0.14, -2.86), book (+0.32, -2.93), paper, and bottle.
 */
export const KNIFE_TABLE_PLACEMENT: KnifeTablePlacementSpec = {
  id: 'knife_living_table',
  x: 0.03,
  z: -2.72,
  tableTopY: 0.7595,
  microGap: 0.004,
  targetLength: 0.27,
  rotationY: 0.22,
  pickupDist: 1.75,
  minLookDot: 0.42,
};

/**
 * Returns true if the requested slot currently contains an item and can be equipped.
 */
export function canSelectInventorySlot(
  slot: number,
  hasKnife: boolean,
  flashlightAvailable = true,
  hasPistol = false,
): boolean {
  if (!Number.isInteger(slot) || slot < 0 || slot >= INVENTORY_SLOT_COUNT) {
    return false;
  }
  if (slot === SLOT_FLASHLIGHT) return flashlightAvailable;
  if (slot === SLOT_KNIFE) return hasKnife;
  if (slot === SLOT_PISTOL) return hasPistol;
  return false;
}

/**
 * Returns true when the knife is still on the table, player is within pickup range,
 * player is roughly facing the knife, and no wall/door blocks line of sight.
 */
export function canShowKnifePickup(
  playerX: number,
  playerZ: number,
  yaw: number,
  knifePickedUp: boolean,
  colliders: readonly ColliderBox[],
  spec: KnifeTablePlacementSpec = KNIFE_TABLE_PLACEMENT,
): boolean {
  if (knifePickedUp) return false;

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
 * Smooth cubic ease-in-out on [0, 1].
 */
export function easeInOutSwap(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export type EquipSwapPhase = 'idle' | 'lowering' | 'holstered' | 'raising';

export interface EquipSwapState {
  phase: EquipSwapPhase;
  elapsed: number;
  activeSlot: EquipSwapTargetSlot;
  pendingSlot: EquipSwapTargetSlot;
}

export interface EquipSwapStepResult {
  state: EquipSwapState;
  /** Vertical offset in meters (<= 0) applied additively to arm rig root Y. */
  swapDropY: number;
  /** Subtle downward pitch in radians (<= 0) while lowering/raising the arm. */
  swapPitchRad: number;
  /** True on the exact frame the active item swaps at the lowest hidden point. */
  didSwapItem: boolean;
}

export const SWAP_HALF_DURATION = 0.28; // 0.28s lower + 0.28s raise = 0.56s total
export const SWAP_DROP_MAX_Y = -0.34;
export const SWAP_PITCH_MAX_RAD = -0.28;

export function createInitialEquipSwapState(
  initialSlot: InventorySlotIndex = SLOT_FLASHLIGHT,
): EquipSwapState {
  return {
    phase: 'idle',
    elapsed: 0,
    activeSlot: initialSlot,
    pendingSlot: initialSlot,
  };
}

/**
 * Starts (or redirects) an equip-swap animation toward targetSlot.
 * Returns the unchanged state if targetSlot is already active and idle.
 */
export function beginEquipSwap(
  state: EquipSwapState,
  targetSlot: EquipSwapTargetSlot,
): EquipSwapState {
  if (state.phase === 'holstered') {
    if (targetSlot === SLOT_NONE) return state;
    return {
      phase: 'raising',
      elapsed: 0,
      activeSlot: targetSlot,
      pendingSlot: targetSlot,
    };
  }

  if (state.phase === 'idle') {
    if (state.activeSlot === targetSlot) return state;
    return {
      phase: 'lowering',
      elapsed: 0,
      activeSlot: state.activeSlot,
      pendingSlot: targetSlot,
    };
  }

  // If already lowering, simply redirect target at the hidden bottom point.
  if (state.phase === 'lowering') {
    return { ...state, pendingSlot: targetSlot };
  }

  // If raising back up with a different item requested, smoothly reverse downward.
  if (state.pendingSlot === targetSlot) return state;
  return {
    phase: 'lowering',
    elapsed: Math.max(0, SWAP_HALF_DURATION - state.elapsed),
    activeSlot: state.activeSlot,
    pendingSlot: targetSlot,
  };
}

/**
 * Advances the equip-swap state machine by dt seconds.
 */
export function stepEquipSwap(state: EquipSwapState, dt: number): EquipSwapStepResult {
  const safeDt = Math.max(0, dt);

  if (state.phase === 'idle') {
    return {
      state,
      swapDropY: 0,
      swapPitchRad: 0,
      didSwapItem: false,
    };
  }

  if (state.phase === 'holstered') {
    return {
      state,
      swapDropY: SWAP_DROP_MAX_Y,
      swapPitchRad: SWAP_PITCH_MAX_RAD,
      didSwapItem: false,
    };
  }

  let phase: EquipSwapPhase = state.phase;
  let elapsed = state.elapsed + safeDt;
  let activeSlot: EquipSwapTargetSlot = state.activeSlot;
  let didSwapItem = false;

  if (phase === 'lowering' && elapsed >= SWAP_HALF_DURATION) {
    if (state.pendingSlot === SLOT_NONE) {
      return {
        state: {
          phase: 'holstered',
          elapsed: 0,
          activeSlot: SLOT_NONE,
          pendingSlot: SLOT_NONE,
        },
        swapDropY: SWAP_DROP_MAX_Y,
        swapPitchRad: SWAP_PITCH_MAX_RAD,
        didSwapItem: true,
      };
    }
    const overflow = elapsed - SWAP_HALF_DURATION;
    activeSlot = state.pendingSlot;
    didSwapItem = true;
    phase = 'raising';
    elapsed = overflow;
  }

  if (phase === 'raising' && elapsed >= SWAP_HALF_DURATION) {
    return {
      state: {
        phase: 'idle',
        elapsed: 0,
        activeSlot,
        pendingSlot: state.pendingSlot,
      },
      swapDropY: 0,
      swapPitchRad: 0,
      didSwapItem,
    };
  }

  const rawT = Math.min(1, elapsed / SWAP_HALF_DURATION);
  const eased = easeInOutSwap(rawT);
  const dropFactor = phase === 'lowering' ? eased : 1 - eased;

  return {
    state: {
      phase,
      elapsed,
      activeSlot,
      pendingSlot: state.pendingSlot,
    },
    swapDropY: SWAP_DROP_MAX_Y * dropFactor,
    swapPitchRad: SWAP_PITCH_MAX_RAD * dropFactor,
    didSwapItem,
  };
}
