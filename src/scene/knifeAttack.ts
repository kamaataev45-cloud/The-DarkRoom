export type KnifeAttackType = 'slash' | 'thrust';

export interface KnifeAttackState {
  active: boolean;
  type: KnifeAttackType;
  elapsed: number;
  lastType: KnifeAttackType | null;
}

export interface KnifeAttackStepResult {
  state: KnifeAttackState;
  /** Additive camera-space root translation offset [x, y, z] in meters (arm stays grounded bottom-right). */
  posOffset: [number, number, number];
  /** Additive camera-space Euler offset [pitchX, yawY, rollZ] in degrees, pivoted around the grounded forearm root. */
  rotOffsetDeg: [number, number, number];
  /** Additive Hand_Wrist local Euler offset [x, y, z] in degrees so the blade leads every strike cleanly. */
  wristDeltaDeg: [number, number, number];
  /** Additive Arm_Forearm_Twist local Z twist in degrees (rolls palm/blade naturally without lifting the elbow). */
  twistDeltaDeg: number;
  /** Subtle normalized camera impact pulse [0..1] peaking right on strike frame. */
  hitPulse: number;
  /** True on the exact frame the strike crosses its impact apex. */
  didHitApex: boolean;
}

export const SLASH_DURATION = 0.46;
export const THRUST_DURATION = 0.40;

const ZERO_VEC: [number, number, number] = [0, 0, 0];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeInQuad(t: number): number {
  const c = clamp01(t);
  return c * c;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpVec3(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function createInitialKnifeAttackState(): KnifeAttackState {
  return {
    active: false,
    type: 'slash',
    elapsed: 0,
    lastType: null,
  };
}

export function getKnifeAttackDuration(type: KnifeAttackType): number {
  return type === 'slash' ? SLASH_DURATION : THRUST_DURATION;
}

export function pickRandomKnifeAttack(rng: () => number = Math.random): KnifeAttackType {
  return rng() < 0.5 ? 'slash' : 'thrust';
}

/**
 * Starts a random knife attack ('slash' or 'thrust') if idle.
 * Ignores re-triggers mid-animation so every strike completes cleanly.
 */
export function beginKnifeAttack(
  state: KnifeAttackState,
  rng: () => number = Math.random,
): { state: KnifeAttackState; didStart: boolean } {
  if (state.active) {
    return { state, didStart: false };
  }
  const type = pickRandomKnifeAttack(rng);
  return {
    state: {
      active: true,
      type,
      elapsed: 0,
      lastType: type,
    },
    didStart: true,
  };
}

export function cancelKnifeAttack(state: KnifeAttackState): KnifeAttackState {
  if (!state.active) return state;
  return {
    ...state,
    active: false,
    elapsed: 0,
  };
}

interface AttackSample {
  pos: [number, number, number];
  rot: [number, number, number];
  wrist: [number, number, number];
  twist: number;
  pulse: number;
}

/**
 * Grounded forehand diagonal slash:
 * Forearm root stays anchored off-screen bottom-right; wrist flick & forearm twist lead the blade edge-first
 * cleanly across the center crosshair without flipping the elbow up into midair.
 */
function sampleSlash(t: number): AttackSample {
  // 0.00 -> 0.22: Compact raised wind-up (keeps blade visible inside portrait right edge)
  const windPos: [number, number, number] = [-0.01, 0.072, 0.02];
  const windRot: [number, number, number] = [10, 3, -2];
  const windWrist: [number, number, number] = [0, 8, -4];
  const windTwist = -12;

  // 0.22 -> 0.44: Crisp diagonal sweep right through the crosshair, blade & fist fully framed
  const strikePos: [number, number, number] = [-0.055, 0.068, -0.025];
  const strikeRot: [number, number, number] = [11, 11, 3];
  const strikeWrist: [number, number, number] = [0, -14, 6];
  const strikeTwist = 46;

  // 0.44 -> 0.62: Taut follow-through lower-left (stays inside portrait frame, arm anchored bottom-right)
  const followPos: [number, number, number] = [-0.068, 0.032, 0.005];
  const followRot: [number, number, number] = [6, 12, 4];
  const followWrist: [number, number, number] = [0, -10, 5];
  const followTwist = 40;

  if (t < 0.22) {
    const k = easeOutCubic(t / 0.22);
    return {
      pos: lerpVec3(ZERO_VEC, windPos, k),
      rot: lerpVec3(ZERO_VEC, windRot, k),
      wrist: lerpVec3(ZERO_VEC, windWrist, k),
      twist: lerp(0, windTwist, k),
      pulse: 0,
    };
  }
  if (t < 0.44) {
    const k = easeInQuad((t - 0.22) / 0.22);
    const pulse = Math.sin(clamp01((t - 0.22) / 0.22) * Math.PI);
    return {
      pos: lerpVec3(windPos, strikePos, k),
      rot: lerpVec3(windRot, strikeRot, k),
      wrist: lerpVec3(windWrist, strikeWrist, k),
      twist: lerp(windTwist, strikeTwist, k),
      pulse,
    };
  }
  if (t < 0.62) {
    const k = easeOutCubic((t - 0.44) / 0.18);
    return {
      pos: lerpVec3(strikePos, followPos, k),
      rot: lerpVec3(strikeRot, followRot, k),
      wrist: lerpVec3(strikeWrist, followWrist, k),
      twist: lerp(strikeTwist, followTwist, k),
      pulse: (1 - k) * 0.35,
    };
  }
  const k = easeInOutCubic((t - 0.62) / 0.38);
  return {
    pos: lerpVec3(followPos, ZERO_VEC, k),
    rot: lerpVec3(followRot, ZERO_VEC, k),
    wrist: lerpVec3(followWrist, ZERO_VEC, k),
    twist: lerp(followTwist, 0, k),
    pulse: 0,
  };
}

/**
 * Grounded forward thrust (stab):
 * Chambers back-right with blade angled forward toward the crosshair,
 * then drives straight ahead along -Z at crosshair height with the forearm staying anchored off-screen.
 */
function sampleThrust(t: number): AttackSample {
  // 0.00 -> 0.24: Compact chamber pulled back with full fist visible; blade angles toward crosshair
  const chamberPos: [number, number, number] = [-0.015, 0.012, 0.072];
  const chamberRot: [number, number, number] = [7, 2, 0];
  const chamberWrist: [number, number, number] = [0, -46, 0];
  const chamberTwist = 8;

  // 0.24 -> 0.44: Direct lunge straight ahead (-Z) piercing the center crosshair
  const lungePos: [number, number, number] = [-0.062, 0.072, -0.125];
  const lungeRot: [number, number, number] = [12, 10, 0];
  const lungeWrist: [number, number, number] = [0, -60, 0];
  const lungeTwist = 12;

  // 0.44 -> 0.62: Short controlled recoil along the stab line before smooth recovery
  const recoilPos: [number, number, number] = [-0.038, 0.036, -0.028];
  const recoilRot: [number, number, number] = [7, 6, 0];
  const recoilWrist: [number, number, number] = [0, -44, 0];
  const recoilTwist = 8;

  if (t < 0.24) {
    const k = easeOutCubic(t / 0.24);
    return {
      pos: lerpVec3(ZERO_VEC, chamberPos, k),
      rot: lerpVec3(ZERO_VEC, chamberRot, k),
      wrist: lerpVec3(ZERO_VEC, chamberWrist, k),
      twist: lerp(0, chamberTwist, k),
      pulse: 0,
    };
  }
  if (t < 0.44) {
    const k = easeOutCubic((t - 0.24) / 0.20);
    const pulse = Math.sin(clamp01((t - 0.24) / 0.20) * Math.PI);
    return {
      pos: lerpVec3(chamberPos, lungePos, k),
      rot: lerpVec3(chamberRot, lungeRot, k),
      wrist: lerpVec3(chamberWrist, lungeWrist, k),
      twist: lerp(chamberTwist, lungeTwist, k),
      pulse,
    };
  }
  if (t < 0.62) {
    const k = easeOutCubic((t - 0.44) / 0.18);
    return {
      pos: lerpVec3(lungePos, recoilPos, k),
      rot: lerpVec3(lungeRot, recoilRot, k),
      wrist: lerpVec3(lungeWrist, recoilWrist, k),
      twist: lerp(lungeTwist, recoilTwist, k),
      pulse: (1 - k) * 0.3,
    };
  }
  const k = easeInOutCubic((t - 0.62) / 0.38);
  return {
    pos: lerpVec3(recoilPos, ZERO_VEC, k),
    rot: lerpVec3(recoilRot, ZERO_VEC, k),
    wrist: lerpVec3(recoilWrist, ZERO_VEC, k),
    twist: lerp(recoilTwist, 0, k),
    pulse: 0,
  };
}

export function stepKnifeAttack(state: KnifeAttackState, dt: number): KnifeAttackStepResult {
  if (!state.active) {
    return {
      state,
      posOffset: [0, 0, 0],
      rotOffsetDeg: [0, 0, 0],
      wristDeltaDeg: [0, 0, 0],
      twistDeltaDeg: 0,
      hitPulse: 0,
      didHitApex: false,
    };
  }

  const safeDt = Math.max(0, dt);
  const duration = getKnifeAttackDuration(state.type);
  const apexT = 0.42;
  const prevT = state.elapsed / duration;
  const nextElapsed = state.elapsed + safeDt;

  if (nextElapsed >= duration) {
    return {
      state: {
        ...state,
        active: false,
        elapsed: 0,
      },
      posOffset: [0, 0, 0],
      rotOffsetDeg: [0, 0, 0],
      wristDeltaDeg: [0, 0, 0],
      twistDeltaDeg: 0,
      hitPulse: 0,
      didHitApex: prevT < apexT,
    };
  }

  const nextT = nextElapsed / duration;
  const sample = state.type === 'slash' ? sampleSlash(nextT) : sampleThrust(nextT);

  return {
    state: {
      ...state,
      elapsed: nextElapsed,
    },
    posOffset: sample.pos,
    rotOffsetDeg: sample.rot,
    wristDeltaDeg: sample.wrist,
    twistDeltaDeg: sample.twist,
    hitPulse: sample.pulse,
    didHitApex: prevT < apexT && nextT >= apexT,
  };
}
