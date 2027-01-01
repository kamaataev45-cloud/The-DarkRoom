import { ColliderBox } from './types';

export const PLAYER_MAX_HEALTH = 100;
export const JUMP_TARGET_HEIGHT = 0.58; // meters (0.55–0.65m heavy horror jump)
export const JUMP_GRAVITY = 15.8; // m/s^2 (snappy, weighty, non-floaty)
export const JUMP_INITIAL_VELOCITY = Math.sqrt(2 * JUMP_GRAVITY * JUMP_TARGET_HEIGHT);
export const PLAYER_HEAD_CLEARANCE = 0.16; // margin above EYE_HEIGHT to top of head
export const LANDING_DIP_DURATION_SEC = 0.18;
export const LANDING_CAMERA_DIP_M = 0.068;
export const LANDING_HAND_DIP_M = 0.032;
export const JOYSTICK_OUTER_RADIUS = 54;
export const SPRINT_PAST_RIM_PX = 52; // drag well ABOVE the outer ring edge (total >= 106px from center)
export const SPRINT_SPEED_MULT = 1.62;
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SEC = 10; // exact 10 seconds continuous sprint: 100 -> 0
export const STAMINA_REGEN_PER_SEC = 14; // smooth gradual recovery (~7.1s from 0 -> 100)
export const STAMINA_EXHAUST_DELAY_SEC = 0.7; // short breath-catch pause right at 0
export const STAMINA_RESUME_THRESHOLD = 16; // prevents rapid flicker between exhausted & sprint
export const BREATHING_STAMINA_THRESHOLD = 50; // tired breathing begins strictly below 50% stamina

export type HealthTier = 'healthy' | 'wounded' | 'critical' | 'dead';

export interface PlayerJumpState {
  isGrounded: boolean;
  offsetY: number; // height above current groundY (>= 0)
  velY: number;
  airTime: number;
  peakVelDown: number;
  landTimer: number; // seconds left in landing camera/hand dip animation
  landStrength: number; // 0..1 scaled by landing impact velocity
}

export function createInitialJumpState(): PlayerJumpState {
  return {
    isGrounded: true,
    offsetY: 0,
    velY: 0,
    airTime: 0,
    peakVelDown: 0,
    landTimer: 0,
    landStrength: 0,
  };
}

export function tryStartJump(state: PlayerJumpState): { state: PlayerJumpState; jumped: boolean } {
  if (!state.isGrounded) {
    return { state, jumped: false };
  }
  return {
    jumped: true,
    state: {
      ...state,
      isGrounded: false,
      velY: JUMP_INITIAL_VELOCITY,
      airTime: 0,
      peakVelDown: 0,
      landTimer: 0,
      landStrength: 0,
    },
  };
}

export interface JumpStepResult {
  state: PlayerJumpState;
  justLanded: boolean;
  landingStrength: number;
  cameraDipY: number;
  handDipY: number;
}

/**
 * Advances vertical jump physics relative to the current floor/stair ramp height (groundY)
 * while clamping head height below ceilingY so the player never clips through doorway
 * headers, apartment ceilings, or stairwell undersides.
 */
export function stepPlayerJump(
  prev: PlayerJumpState,
  dt: number,
  groundY: number,
  eyeHeight: number,
  ceilingY: number,
): JumpStepResult {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  let { isGrounded, offsetY, velY, airTime, peakVelDown, landTimer, landStrength } = prev;
  let justLanded = false;
  let landingStrength = 0;

  if (landTimer > 0) {
    landTimer = Math.max(0, landTimer - safeDt);
  }

  if (!isGrounded) {
    airTime += safeDt;
    velY -= JUMP_GRAVITY * safeDt;
    if (-velY > peakVelDown) peakVelDown = -velY;
    offsetY += velY * safeDt;

    // Enforce overhead ceiling clearance relative to current groundY
    const maxOffset = Math.max(0, ceilingY - groundY - (eyeHeight + PLAYER_HEAD_CLEARANCE));
    if (offsetY > maxOffset) {
      offsetY = maxOffset;
      if (velY > 0) velY = 0;
    }

    if (offsetY <= 0) {
      offsetY = 0;
      const impact = Math.max(0.28, Math.min(1, peakVelDown / JUMP_INITIAL_VELOCITY));
      velY = 0;
      isGrounded = true;
      justLanded = airTime > 0.06;
      landingStrength = justLanded ? impact : 0;
      if (justLanded) {
        landTimer = LANDING_DIP_DURATION_SEC;
        landStrength = impact;
      }
      airTime = 0;
      peakVelDown = 0;
    }
  } else {
    offsetY = 0;
    velY = 0;
  }

  // Smooth fast down-then-up landing compression curve (~180 ms)
  let cameraDipY = 0;
  let handDipY = 0;
  if (landTimer > 0 && landStrength > 0) {
    const p = 1 - landTimer / LANDING_DIP_DURATION_SEC; // 0 -> 1
    // Fast dip peaking around p = 0.28, smoothly easing back to 0
    const curve = p < 0.28 ? Math.sin((p / 0.28) * (Math.PI / 2)) : Math.cos(((p - 0.28) / 0.72) * (Math.PI / 2));
    cameraDipY = -LANDING_CAMERA_DIP_M * landStrength * Math.max(0, curve);
    handDipY = -LANDING_HAND_DIP_M * landStrength * Math.max(0, curve);
  }

  return {
    state: {
      isGrounded,
      offsetY,
      velY,
      airTime,
      peakVelDown,
      landTimer,
      landStrength,
    },
    justLanded,
    landingStrength,
    cameraDipY,
    handDipY,
  };
}

/**
 * Finds the lowest overhead collider underside (e.g. doorway headers) above the player's
 * current XZ footprint so jumping under a door frame never pushes the camera through it.
 */
export function clampCeilingWithOverheadColliders(
  x: number,
  z: number,
  radius: number,
  groundY: number,
  baseCeilingY: number,
  colliders: readonly ColliderBox[],
): number {
  let lowest = baseCeilingY;
  const footMargin = groundY + 1.15;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.obb) continue;
    const minY = c.minY ?? 0;
    if (minY <= footMargin || minY >= lowest) continue;
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      lowest = minY;
    }
  }
  return lowest;
}

export const FURNITURE_STEP_FORGIVENESS = 0.12;
const FURNITURE_MAX_CLIMB_HEIGHT = 1.15; // excludes tall wardrobes, fridges, shelves, electrical boxes
const FURNITURE_FALL_DROP_THRESHOLD = 0.18; // keeps stair descent grounded while triggering gravity off ledges

/**
 * Finds the highest jumpable furniture top surface beneath the player's footprint.
 * Ignores walls, doors, railings, and tall furniture so players can land cleanly on
 * armchair seats, beds, stools, crates, nightstands, and tables without clipping walls.
 */
export function sampleFurnitureSupportY(
  x: number,
  z: number,
  radius: number,
  floorY: number,
  feetY: number,
  colliders: readonly ColliderBox[],
): number {
  let supportY = floorY;
  const footRadius = radius * 0.55;

  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind !== 'furniture' || c.obb) continue;
    const cMin = c.minY ?? 0;
    const cMax = c.maxY ?? 2.2;
    // Must be on the same story and reachable (not a wardrobe/fridge/wall-box)
    if (cMax <= supportY || cMin > floorY + 0.35 || cMax <= floorY + 0.05) continue;
    if (cMax - floorY > FURNITURE_MAX_CLIMB_HEIGHT) continue;
    // Player's feet must be above or within forgiving lip-catch distance of the surface top
    if (feetY < cMax - FURNITURE_STEP_FORGIVENESS) continue;

    if (
      x + footRadius > c.minX &&
      x - footRadius < c.maxX &&
      z + footRadius > c.minZ &&
      z - footRadius < c.maxZ
    ) {
      supportY = cMax;
    }
  }

  return supportY;
}

/**
 * Keeps world feet height continuous when switching support planes (floor <-> furniture),
 * allowing clean landings onto beds/armchairs/stools and gravity drops off their edges
 * without affecting smooth stair traversal.
 */
export function resolveVerticalSupportTransition(
  prevGroundY: number,
  prevJump: PlayerJumpState,
  targetSupportY: number,
): { groundY: number; jumpState: PlayerJumpState; shouldDampGround: boolean } {
  const currentFeetY = prevGroundY + prevJump.offsetY;

  if (!prevJump.isGrounded) {
    if (targetSupportY !== prevGroundY) {
      // Rising above a surface switches reference immediately if already past it;
      // descending or at apex allows a gentle catch onto the furniture top.
      const canSwitchUp =
        targetSupportY < prevGroundY ||
        currentFeetY >= targetSupportY ||
        (prevJump.velY <= 0 && targetSupportY <= currentFeetY + FURNITURE_STEP_FORGIVENESS);
      if (canSwitchUp) {
        const nextOffset = Math.max(0, currentFeetY - targetSupportY);
        return {
          groundY: targetSupportY,
          jumpState: { ...prevJump, offsetY: nextOffset },
          shouldDampGround: false,
        };
      }
    }
    return { groundY: prevGroundY, jumpState: prevJump, shouldDampGround: false };
  }

  // Walking off the edge of a raised furniture item drops naturally with gravity
  if (targetSupportY < prevGroundY - FURNITURE_FALL_DROP_THRESHOLD) {
    return {
      groundY: targetSupportY,
      jumpState: {
        ...prevJump,
        isGrounded: false,
        offsetY: prevGroundY - targetSupportY,
        velY: 0,
        airTime: 0,
        peakVelDown: 0,
      },
      shouldDampGround: false,
    };
  }

  return { groundY: prevGroundY, jumpState: prevJump, shouldDampGround: true };
}

export function clampPlayerHealth(value: number, maxHealth = PLAYER_MAX_HEALTH): number {
  if (!Number.isFinite(value)) return maxHealth;
  return Math.max(0, Math.min(maxHealth, value));
}

export function getHealthTier(health: number, maxHealth = PLAYER_MAX_HEALTH): HealthTier {
  const pct = maxHealth > 0 ? (health / maxHealth) * 100 : 0;
  if (pct <= 0) return 'dead';
  if (pct < 30) return 'critical';
  if (pct < 60) return 'wounded';
  return 'healthy';
}

/**
 * Returns true ONLY when the player drags their thumb strictly ABOVE the virtual joystick's
 * outer boundary (like mobile shooters), never merely by touching the top rim.
 */
export function isPastJoystickSprintZone(
  rawDxPx: number,
  rawDyPx: number,
  outerRadiusPx = JOYSTICK_OUTER_RADIUS,
): boolean {
  const triggerDistUp = outerRadiusPx + SPRINT_PAST_RIM_PX;
  return -rawDyPx >= triggerDistUp && Math.abs(rawDxPx) <= outerRadiusPx * 1.15;
}

/**
 * Normalized 0..1 progress showing how far above the outer joystick rim the thumb has pulled
 * toward the sprint trigger threshold (used purely for subtle visual feedback above the ring).
 */
export function getJoystickSprintPullProgress(
  rawDxPx: number,
  rawDyPx: number,
  outerRadiusPx = JOYSTICK_OUTER_RADIUS,
): number {
  if (Math.abs(rawDxPx) > outerRadiusPx * 1.15) return 0;
  const pastRim = -rawDyPx - outerRadiusPx;
  if (pastRim <= 0) return 0;
  return Math.max(0, Math.min(1, pastRim / SPRINT_PAST_RIM_PX));
}

export function computeEffectiveMoveSpeed(baseSpeed: number, sprintFactor: number): number {
  const f = Math.max(0, Math.min(1, sprintFactor));
  return baseSpeed * (1 + (SPRINT_SPEED_MULT - 1) * f);
}

export interface PlayerStaminaState {
  value: number; // 0..STAMINA_MAX
  exhausted: boolean;
  regenDelayTimer: number;
}

export function createInitialStaminaState(): PlayerStaminaState {
  return {
    value: STAMINA_MAX,
    exhausted: false,
    regenDelayTimer: 0,
  };
}

/**
 * Advances stamina cleanly over dt: drains 10/s during active sprint (10s full -> empty),
 * enters exhausted lockout at 0, pauses briefly, then regenerates smoothly when walking/idle.
 */
export function stepPlayerStamina(
  prev: PlayerStaminaState,
  dt: number,
  wantsSprintAndMoving: boolean,
): { state: PlayerStaminaState; isSprinting: boolean } {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  let { value, exhausted, regenDelayTimer } = prev;
  const canSprint = !exhausted && value > 0.01;
  const isSprinting = wantsSprintAndMoving && canSprint;

  if (isSprinting) {
    value = Math.max(0, value - STAMINA_DRAIN_PER_SEC * safeDt);
    regenDelayTimer = 0;
    if (value <= 0) {
      value = 0;
      exhausted = true;
      regenDelayTimer = STAMINA_EXHAUST_DELAY_SEC;
    }
  } else {
    if (regenDelayTimer > 0) {
      regenDelayTimer = Math.max(0, regenDelayTimer - safeDt);
    } else if (value < STAMINA_MAX) {
      value = Math.min(STAMINA_MAX, value + STAMINA_REGEN_PER_SEC * safeDt);
      if (exhausted && value >= STAMINA_RESUME_THRESHOLD) {
        exhausted = false;
      }
    }
  }

  return {
    state: { value, exhausted, regenDelayTimer },
    isSprinting,
  };
}

export interface RunningArmMotion {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
}

/**
 * Smooth single-stride human running arm motion: lowers the hand slightly into a tucked
 * carrying posture and raises/lowers smoothly with each stride (no double-frequency jitter).
 */
export function computeRunningArmMotion(stridePhase: number, activeSprint: number): RunningArmMotion {
  const s = Math.max(0, Math.min(1, activeSprint));
  if (s <= 0.001) {
    return { offsetX: 0, offsetY: 0, offsetZ: 0, rotX: 0, rotY: 0, rotZ: 0 };
  }
  const wave = Math.sin(stridePhase); // smooth raise (+1) <-> lower (-1)
  const swing = Math.cos(stridePhase); // subtle horizontal counter-swing
  return {
    // Tuck slightly inward/down/back like carrying an item while jogging
    offsetX: (-0.024 + swing * 0.026) * s,
    offsetY: (-0.078 + wave * 0.044) * s,
    offsetZ: (0.028 - wave * 0.018) * s,
    // Natural shoulder raise/drop pitch + subtle side-to-side swing + soft roll
    rotX: (-0.12 + wave * 0.095) * s,
    rotY: (swing * 0.068) * s,
    rotZ: (swing * 0.05) * s,
  };
}

export interface FatigueBreathParams {
  active: boolean;
  intensity: number; // 0..1 loudness/strain curve
  cycleSec: number; // full inhale + pause + exhale cycle duration
}

/**
 * Computes organic tired-breathing pacing and intensity once stamina falls strictly below 50%.
 * Quiet, slower sighs appear near 49% and deepen into faster panting near exhaustion (0%).
 */
export function computeFatigueBreathParams(
  stamina: number,
  maxStamina = STAMINA_MAX,
  isSprinting = false,
): FatigueBreathParams {
  const pct = maxStamina > 0 ? Math.max(0, Math.min(100, (stamina / maxStamina) * 100)) : 0;
  if (pct >= BREATHING_STAMINA_THRESHOLD) {
    return { active: false, intensity: 0, cycleSec: 2.1 };
  }
  const fatigue = Math.max(0, Math.min(1, (BREATHING_STAMINA_THRESHOLD - pct) / BREATHING_STAMINA_THRESHOLD));
  const sprintBoost = isSprinting ? 1.0 : 0.84;
  const intensity = Math.max(0.14, Math.min(1, Math.pow(fatigue, 0.72) * sprintBoost));
  const cycleSec = 2.05 - fatigue * 0.88; // ~2.05s near 48% down to ~1.17s when exhausted
  return { active: true, intensity, cycleSec };
}
