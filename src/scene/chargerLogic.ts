export type ChargeTarget = 'handheld' | 'headlamp';

export interface ChargerStationSpec {
  id: string;
  /** World X on Floor 5 north wall (0.48 m right of HeadLamp nail at x = 0.96). */
  x: number;
  /** World Y from ground (Floor 5 floor y = 6.0 -> 1.40 m mounting height). */
  y: number;
  /** World Z of Floor 5 north wall interior surface. */
  wallZ: number;
  /** Target real-world device height in meters (~0.34 m realistic wall dock). */
  targetHeight: number;
  /** Minimal flush clearance between wall surface and charger backplate (m). */
  wallGap: number;
}

export const CHARGER_FLOOR5_Y = 6.0;
export const CHARGER_SPEC: ChargerStationSpec = {
  id: 'charger_f5_station',
  x: 1.44,
  y: CHARGER_FLOOR5_Y + 1.40,
  wallZ: 4.74,
  targetHeight: 0.34,
  wallGap: 0.003,
};

export const CHARGER_HINT_MAX_DIST = 2.35; // 2.2–2.5 m
export const CHARGER_HINT_DURATION_SEC = 4.8; // 4.5–5.0 s
export const CHARGER_INTERACT_MAX_DIST = 1.75; // 1.6–1.8 m
export const CHARGER_INTERACT_MIN_DOT = 0.42; // ~65 deg facing cone
export const CHARGER_CHARGE_DURATION_SEC = 10.0;

export const CHARGER_LED_GREEN = 0x22c55e;
export const CHARGER_LED_RED = 0xef4444;

export interface ChargerState {
  hasSeenHint: boolean;
  hintRemainingSec: number;
  isCharging: boolean;
  target: ChargeTarget | null;
  chargeRemainingSec: number;
}

export function createInitialChargerState(): ChargerState {
  return {
    hasSeenHint: false,
    hintRemainingSec: 0,
    isCharging: false,
    target: null,
    chargeRemainingSec: 0,
  };
}

export function shouldTriggerChargerHint(
  playerX: number,
  playerY: number,
  playerZ: number,
  state: ChargerState,
  chargerLoaded: boolean,
): boolean {
  if (!chargerLoaded || state.hasSeenHint) return false;
  if (Math.abs(playerY - CHARGER_FLOOR5_Y) > 1.2) return false;
  const dist = Math.hypot(CHARGER_SPEC.x - playerX, CHARGER_SPEC.wallZ - playerZ);
  return dist <= CHARGER_HINT_MAX_DIST;
}

export function canShowChargerInteract(
  playerX: number,
  playerY: number,
  playerZ: number,
  yaw: number,
  isCharging: boolean,
  chargerLoaded: boolean,
): boolean {
  if (!chargerLoaded || isCharging) return false;
  if (Math.abs(playerY - CHARGER_FLOOR5_Y) > 1.2) return false;

  const dx = CHARGER_SPEC.x - playerX;
  const dz = CHARGER_SPEC.wallZ - playerZ;
  const dist = Math.hypot(dx, dz);
  if (dist > CHARGER_INTERACT_MAX_DIST || dist < 1e-4) return false;

  // Player forward direction in XZ (yaw=0 looks along -Z)
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const dot = (dx / dist) * fx + (dz / dist) * fz;
  return dot >= CHARGER_INTERACT_MIN_DOT;
}

export interface ChargerStepResult {
  state: ChargerState;
  completedTarget: ChargeTarget | null;
  displaySeconds: number;
  hintVisible: boolean;
}

export function stepChargerState(state: ChargerState, dtSeconds: number): ChargerStepResult {
  const dt = Math.max(0, dtSeconds);
  let hintRemainingSec = state.hintRemainingSec > 0 ? Math.max(0, state.hintRemainingSec - dt) : 0;
  let isCharging = state.isCharging;
  let target = state.target;
  let chargeRemainingSec = state.chargeRemainingSec;
  let completedTarget: ChargeTarget | null = null;

  if (isCharging && target) {
    chargeRemainingSec = Math.max(0, chargeRemainingSec - dt);
    if (chargeRemainingSec <= 0) {
      completedTarget = target;
      isCharging = false;
      target = null;
      chargeRemainingSec = 0;
    }
  }

  return {
    state: {
      hasSeenHint: state.hasSeenHint,
      hintRemainingSec,
      isCharging,
      target,
      chargeRemainingSec,
    },
    completedTarget,
    displaySeconds: isCharging ? Math.max(0, Math.ceil(chargeRemainingSec)) : 0,
    hintVisible: hintRemainingSec > 0,
  };
}
