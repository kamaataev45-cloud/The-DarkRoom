export const PEEPHOLE_EYE_Y = 1.56;
export const PEEPHOLE_INTERACT_MIN_DIST = 0.25;
export const PEEPHOLE_INTERACT_MAX_DIST = 1.92;
export const PEEPHOLE_LOOK_DOT_MIN = 0.25;
export const PEEPHOLE_APARTMENT_INNER_MAX_Z = 4.52;

export const PEEPHOLE_FOV_DEG = 124;
export const PEEPHOLE_OUTWARD_OFFSET_M = 0.055;
export const PEEPHOLE_MAX_PAN_YAW_RAD = (12 * Math.PI) / 180;
export const PEEPHOLE_MAX_PAN_PITCH_RAD = (8 * Math.PI) / 180;
export const PEEPHOLE_TRANSITION_MS = 180;

export const KNOCKS_PEEPHOLE_WINDOW_SEC = 15.0;
export const KNOCKS_COVER_DURATION_SEC = 2.5; // 2.2–2.8 s blacked-out peephole
export const KNOCKS_RETREAT_DURATION_SEC = 1.9; // 1.6–2.2 s eerie slide away

export const PEEPHOLE_RANDOM_CHANCE = 0.26; // 22–28% chance
export const PEEPHOLE_RANDOM_COOLDOWN_SEC = 55.0; // 50–60 s cooldown
export const PEEPHOLE_RANDOM_DELAY_MIN_SEC = 1.5;
export const PEEPHOLE_RANDOM_DELAY_MAX_SEC = 2.5;
export const PEEPHOLE_RANDOM_SHADOW_DURATION_SEC = 1.45;
export const PEEPHOLE_RANDOM_FLICKER_DURATION_SEC = 1.35;

export interface PeepholeButtonCheckInput {
  playerX: number;
  playerY: number;
  playerZ: number;
  camFwdX: number;
  camFwdY: number;
  camFwdZ: number;
  peepholeWorldX: number;
  peepholeWorldY: number;
  peepholeWorldZ: number;
  doorOpen: boolean;
  doorAnimating: boolean;
  doorAngle: number;
  inPeepholeMode: boolean;
}

export interface PeepholeButtonCheckResult {
  visible: boolean;
  opacity: number;
  distance: number;
}

/**
 * Gates the floating «Посмотреть» button strictly to:
 * - inside the apartment (Floor 3, Z < 4.52) — NEVER from the stairwell
 * - entrance door strictly closed & idle
 * - not already peering through the peephole
 * - within ~1.9 m and peephole inside front camera hemisphere
 */
export function canShowPeepholeButton(
  input: PeepholeButtonCheckInput,
): PeepholeButtonCheckResult {
  if (input.inPeepholeMode) {
    return { visible: false, opacity: 0, distance: Infinity };
  }
  if (input.doorOpen || input.doorAnimating || Math.abs(input.doorAngle) > 0.01) {
    return { visible: false, opacity: 0, distance: Infinity };
  }
  if (Math.abs(input.playerY) > 0.4 || input.playerZ >= PEEPHOLE_APARTMENT_INNER_MAX_Z) {
    return { visible: false, opacity: 0, distance: Infinity };
  }

  const dx = input.peepholeWorldX - input.playerX;
  const dz = input.peepholeWorldZ - input.playerZ;
  const horizDist = Math.hypot(dx, dz);
  if (horizDist > PEEPHOLE_INTERACT_MAX_DIST || horizDist < PEEPHOLE_INTERACT_MIN_DIST) {
    return { visible: false, opacity: 0, distance: horizDist };
  }

  const eyeY = input.playerY + 1.62;
  const dy = input.peepholeWorldY - eyeY;
  const dist3 = Math.hypot(dx, dy, dz) || 1;
  const dot = (dx * input.camFwdX + dy * input.camFwdY + dz * input.camFwdZ) / dist3;
  if (dot < PEEPHOLE_LOOK_DOT_MIN) {
    return { visible: false, opacity: 0, distance: horizDist };
  }

  // Smooth fade-in from 1.92m down to 1.30m
  const distFade = Math.max(
    0,
    Math.min(1, (PEEPHOLE_INTERACT_MAX_DIST - horizDist) / (PEEPHOLE_INTERACT_MAX_DIST - 1.3)),
  );
  const angleFade = Math.max(0, Math.min(1, (dot - PEEPHOLE_LOOK_DOT_MIN) / 0.35));
  const opacity = Math.min(1, distFade * angleFade);
  return {
    visible: opacity > 0.04,
    opacity,
    distance: horizDist,
  };
}

export function clampPeepholePan(
  panYaw: number,
  panPitch: number,
): { panYaw: number; panPitch: number } {
  return {
    panYaw: Math.max(-PEEPHOLE_MAX_PAN_YAW_RAD, Math.min(PEEPHOLE_MAX_PAN_YAW_RAD, panYaw)),
    panPitch: Math.max(-PEEPHOLE_MAX_PAN_PITCH_RAD, Math.min(PEEPHOLE_MAX_PAN_PITCH_RAD, panPitch)),
  };
}

export type ActivePeepholeEventKind =
  | 'none'
  | 'knocks_cover'
  | 'knocks_retreat'
  | 'random_shadow_wait'
  | 'random_shadow'
  | 'random_flicker_wait'
  | 'random_flicker';

export interface PeepholeEventState {
  knocksWindowOpened: boolean;
  knocksWindowExpiresSec: number;
  hasSeenKnocksPeepholeEvent: boolean;
  lastRandomEventTimeSec: number;
  activeKind: ActivePeepholeEventKind;
  eventElapsed: number;
  pendingDelaySec: number;
  retreatDir: 1 | -1;
}

export function createPeepholeEventState(): PeepholeEventState {
  return {
    knocksWindowOpened: false,
    knocksWindowExpiresSec: -Infinity,
    hasSeenKnocksPeepholeEvent: false,
    lastRandomEventTimeSec: -Infinity,
    activeKind: 'none',
    eventElapsed: 0,
    pendingDelaySec: 0,
    retreatDir: 1,
  };
}

/** Opens the one-time 15-second post-7-knocks peephole window (never reopens once seen). */
export function openKnocksPeepholeWindow(
  state: PeepholeEventState,
  nowSec: number,
): void {
  if (state.hasSeenKnocksPeepholeEvent || state.knocksWindowOpened) return;
  state.knocksWindowOpened = true;
  state.knocksWindowExpiresSec = nowSec + KNOCKS_PEEPHOLE_WINDOW_SEC;
}

export interface PeepholeSessionStartResult {
  triggeredKind: ActivePeepholeEventKind;
  triggeredKnocksEvent: boolean;
}

export function beginPeepholeSession(
  state: PeepholeEventState,
  nowSec: number,
  rng: () => number = Math.random,
): PeepholeSessionStartResult {
  // Priority 1: one-time 15-second event immediately after the 7 heavy knocks
  if (
    state.knocksWindowOpened &&
    !state.hasSeenKnocksPeepholeEvent &&
    nowSec <= state.knocksWindowExpiresSec
  ) {
    state.hasSeenKnocksPeepholeEvent = true;
    state.activeKind = 'knocks_cover';
    state.eventElapsed = 0;
    state.retreatDir = rng() < 0.5 ? -1 : 1;
    return {
      triggeredKind: 'knocks_cover',
      triggeredKnocksEvent: true,
    };
  }

  // Quietly expire missed window
  if (state.knocksWindowOpened && !state.hasSeenKnocksPeepholeEvent && nowSec > state.knocksWindowExpiresSec) {
    state.hasSeenKnocksPeepholeEvent = true;
  }

  // Priority 2: rare subtle random micro-event (26% chance, 55s cooldown)
  state.activeKind = 'none';
  state.eventElapsed = 0;
  const cooldownReady =
    state.lastRandomEventTimeSec === -Infinity ||
    nowSec - state.lastRandomEventTimeSec >= PEEPHOLE_RANDOM_COOLDOWN_SEC;

  if (cooldownReady && rng() < PEEPHOLE_RANDOM_CHANCE) {
    state.lastRandomEventTimeSec = nowSec;
    const isShadow = rng() < 0.58;
    state.activeKind = isShadow ? 'random_shadow_wait' : 'random_flicker_wait';
    state.pendingDelaySec =
      PEEPHOLE_RANDOM_DELAY_MIN_SEC +
      rng() * (PEEPHOLE_RANDOM_DELAY_MAX_SEC - PEEPHOLE_RANDOM_DELAY_MIN_SEC);
    state.retreatDir = rng() < 0.5 ? -1 : 1;
    return {
      triggeredKind: state.activeKind,
      triggeredKnocksEvent: false,
    };
  }

  return {
    triggeredKind: 'none',
    triggeredKnocksEvent: false,
  };
}

export function endPeepholeSession(state: PeepholeEventState): void {
  state.activeKind = 'none';
  state.eventElapsed = 0;
}

export interface PeepholeEventVisuals {
  coverVisible: boolean;
  /** Local X offset from peephole center (meters) */
  coverOffsetX: number;
  /** Local Z distance outward in front of camera lens (meters) */
  coverOffsetZ: number;
  coverOpacity: number;
  distantVisible: boolean;
  distantX: number;
  distantOpacity: number;
  lampFlickerMul: number;
  justStartedRetreat: boolean;
  justTriggeredFlickerSound: boolean;
  eventFinished: boolean;
}

function easeInOutQuad(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export function stepPeepholeEvent(
  state: PeepholeEventState,
  rawDt: number,
): PeepholeEventVisuals {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  const out: PeepholeEventVisuals = {
    coverVisible: false,
    coverOffsetX: 0,
    coverOffsetZ: 0.14,
    coverOpacity: 0,
    distantVisible: false,
    distantX: 0,
    distantOpacity: 0,
    lampFlickerMul: 1,
    justStartedRetreat: false,
    justTriggeredFlickerSound: false,
    eventFinished: false,
  };

  if (state.activeKind === 'none') return out;

  state.eventElapsed += dt;

  if (state.activeKind === 'knocks_cover') {
    out.coverVisible = true;
    // Slight unsettling micro-breathing press right against the peephole glass
    out.coverOffsetX = Math.sin(state.eventElapsed * 2.1) * 0.008;
    out.coverOffsetZ = 0.12 + Math.sin(state.eventElapsed * 1.4) * 0.008;
    out.coverOpacity = 0.99;

    if (state.eventElapsed >= KNOCKS_COVER_DURATION_SEC) {
      state.activeKind = 'knocks_retreat';
      state.eventElapsed = 0;
      out.justStartedRetreat = true;
    }
    return out;
  }

  if (state.activeKind === 'knocks_retreat') {
    const u = Math.min(1, state.eventElapsed / KNOCKS_RETREAT_DURATION_SEC);
    const e = easeInOutQuad(u);
    out.coverVisible = u < 1;
    // Slides ominously sideways past the doorway edge & steps slightly back into the stairwell
    out.coverOffsetX = state.retreatDir * (e * 2.15);
    out.coverOffsetZ = 0.14 + e * 0.78;
    out.coverOpacity = Math.max(0, 0.99 * (1 - Math.pow(u, 2.3)));

    // Single brief landing lamp dip as the presence moves away (stays bright enough to read the shadow peeling off)
    if (u > 0.36 && u < 0.50) {
      out.lampFlickerMul = 0.34 + Math.abs(Math.sin(u * 42)) * 0.28;
    }

    if (u >= 1) {
      state.activeKind = 'none';
      state.eventElapsed = 0;
      out.coverVisible = false;
      out.coverOpacity = 0;
      out.eventFinished = true;
    }
    return out;
  }

  if (state.activeKind === 'random_shadow_wait') {
    if (state.eventElapsed >= state.pendingDelaySec) {
      state.activeKind = 'random_shadow';
      state.eventElapsed = 0;
    }
    return out;
  }

  if (state.activeKind === 'random_shadow') {
    const u = Math.min(1, state.eventElapsed / PEEPHOLE_RANDOM_SHADOW_DURATION_SEC);
    const glide = state.retreatDir * (-1.9 + u * 3.8);
    const fade = u < 0.2 ? u / 0.2 : u > 0.78 ? (1 - u) / 0.22 : 1;
    out.distantVisible = u < 1;
    out.distantX = glide;
    out.distantOpacity = Math.max(0, Math.min(1, fade)) * 0.68;
    if (u >= 1) {
      state.activeKind = 'none';
      state.eventElapsed = 0;
      out.distantVisible = false;
      out.eventFinished = true;
    }
    return out;
  }

  if (state.activeKind === 'random_flicker_wait') {
    if (state.eventElapsed >= state.pendingDelaySec) {
      state.activeKind = 'random_flicker';
      state.eventElapsed = 0;
      out.justTriggeredFlickerSound = true;
    }
    return out;
  }

  if (state.activeKind === 'random_flicker') {
    const u = Math.min(1, state.eventElapsed / PEEPHOLE_RANDOM_FLICKER_DURATION_SEC);
    // Double nervous power sag plunging the stairwell almost dark for a moment
    if (u < 0.16) {
      out.lampFlickerMul = 0.08;
    } else if (u < 0.34) {
      out.lampFlickerMul = 0.85;
    } else if (u < 0.62) {
      out.lampFlickerMul = 0.05;
    } else if (u < 0.74) {
      out.lampFlickerMul = 0.55;
    } else {
      out.lampFlickerMul = 1;
    }
    if (u >= 1) {
      state.activeKind = 'none';
      state.eventElapsed = 0;
      out.lampFlickerMul = 1;
      out.eventFinished = true;
    }
    return out;
  }

  return out;
}
