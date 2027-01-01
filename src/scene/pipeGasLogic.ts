export const GAS_JET_DURATION_SEC = 2.0;
export const GAS_MAX_SHOTS_PER_UNIT = 3;
export const GAS_MAX_ACTIVE_JETS = 4;
export const GAS_PARTICLES_PER_JET = 18;
export const GAS_TOTAL_PARTICLES = GAS_MAX_ACTIVE_JETS * GAS_PARTICLES_PER_JET;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface PressurizedHitTracker {
  hitsByUnit: Map<string, number>;
}

export interface PressurizedHitResult {
  allowed: boolean;
  shotIndex: number;
  pressure: number;
  depletedNow: boolean;
}

export function createPressurizedHitTracker(): PressurizedHitTracker {
  return { hitsByUnit: new Map<string, number>() };
}

/**
 * Classifies a world-space bullet hit on stairwell heating pipes/radiators into
 * a stable logical unit ID without breaking `batchGroupByMaterial` draw-call batching.
 */
export function classifyPressurizedUnitId(
  point: Vec3Like,
  floorBaseY = -6.0,
  floorHeight = 3.0,
): string {
  // Floor 1 lobby radiator sits near z = 4.90 along the west wall
  if (point.z < 6.5) {
    return 'rad_f1_lobby';
  }

  // Left & right floor-to-floor vertical riser pipes sit at x ≈ ±1.80, z ≈ 11.30
  if (point.x < -1.0) {
    const floor = Math.max(1, Math.min(5, Math.floor((point.y - floorBaseY) / floorHeight) + 1));
    return `pipe_l_f${floor}`;
  }
  if (point.x > 1.0) {
    const floor = Math.max(1, Math.min(5, Math.floor((point.y - floorBaseY) / floorHeight) + 1));
    return `pipe_r_f${floor}`;
  }

  // Mid-landing radiators (between floors 1→2, 2→3, 3→4, 4→5) sit centered at x ≈ 0, z ≈ 11.26
  const midFloor = Math.max(
    1,
    Math.min(4, Math.floor((point.y - floorBaseY) / floorHeight) + 1),
  );
  return `rad_m${midFloor}`;
}

/**
 * Tracks how many times a specific pipe/radiator has been punctured.
 * Shots 1..maxShots emit progressively weaker pressurized jets; subsequent shots emit nothing.
 */
export function registerPressurizedHit(
  tracker: PressurizedHitTracker,
  unitId: string,
  maxShots = GAS_MAX_SHOTS_PER_UNIT,
): PressurizedHitResult {
  const prev = tracker.hitsByUnit.get(unitId) ?? 0;
  if (prev >= maxShots) {
    return {
      allowed: false,
      shotIndex: prev,
      pressure: 0,
      depletedNow: false,
    };
  }
  const next = prev + 1;
  tracker.hitsByUnit.set(unitId, next);
  const pressures = [1.0, 0.8, 0.58];
  const pressure = pressures[next - 1] ?? Math.max(0.45, 1.0 - (next - 1) * 0.2);
  return {
    allowed: true,
    shotIndex: next,
    pressure,
    depletedNow: next >= maxShots,
  };
}

/**
 * Smooth 2-second pressurized jet intensity envelope:
 * rapid burst opening, brief high-pressure hiss, tapering tail to clean 0.
 */
export function computeGasJetEnvelope(ageSec: number, durationSec = GAS_JET_DURATION_SEC): number {
  if (ageSec <= 0 || ageSec >= durationSec || durationSec <= 0) return 0;
  const u = ageSec / durationSec;
  if (u < 0.03) {
    return u / 0.03;
  }
  if (u < 0.62) {
    const mid = (u - 0.03) / 0.59;
    return 1.0 - mid * 0.22;
  }
  const tail = (u - 0.62) / 0.38;
  const rem = 1.0 - tail;
  return 0.78 * rem * rem;
}

export interface GasJetSlot {
  active: boolean;
  age: number;
  duration: number;
  pressure: number;
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  tx: number;
  ty: number;
  tz: number;
  bx: number;
  by: number;
  bz: number;
  spawnAccum: number;
}

export interface GasJetPoolState {
  slots: GasJetSlot[];
  nextSlot: number;
  positions: Float32Array;
  velocities: Float32Array;
  ages: Float32Array;
  lifetimes: Float32Array;
  sizes: Float32Array;
  alphas: Float32Array;
  seeds: Float32Array;
  anyVisible: boolean;
}

function buildOrthonormalBasis(
  dx: number,
  dy: number,
  dz: number,
): { tx: number; ty: number; tz: number; bx: number; by: number; bz: number } {
  const upX = Math.abs(dy) < 0.9 ? 0 : 1;
  const upY = Math.abs(dy) < 0.9 ? 1 : 0;
  const upZ = 0;

  let tx = upY * dz - upZ * dy;
  let ty = upZ * dx - upX * dz;
  let tz = upX * dy - upY * dx;
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen;
  ty /= tLen;
  tz /= tLen;

  const bx = dy * tz - dz * ty;
  const by = dz * tx - dx * tz;
  const bz = dx * ty - dy * tx;
  return { tx, ty, tz, bx, by, bz };
}

export function createGasJetPool(): GasJetPoolState {
  const slots: GasJetSlot[] = [];
  for (let i = 0; i < GAS_MAX_ACTIVE_JETS; i++) {
    slots.push({
      active: false,
      age: 0,
      duration: GAS_JET_DURATION_SEC,
      pressure: 1.0,
      ox: 0,
      oy: 0,
      oz: 0,
      dx: 0,
      dy: 0,
      dz: -1,
      tx: 1,
      ty: 0,
      tz: 0,
      bx: 0,
      by: 1,
      bz: 0,
      spawnAccum: 0,
    });
  }
  const seeds = new Float32Array(GAS_TOTAL_PARTICLES);
  for (let i = 0; i < GAS_TOTAL_PARTICLES; i++) {
    seeds[i] = ((i * 73.137 + 19.31) % 97) / 97;
  }
  return {
    slots,
    nextSlot: 0,
    positions: new Float32Array(GAS_TOTAL_PARTICLES * 3),
    velocities: new Float32Array(GAS_TOTAL_PARTICLES * 3),
    ages: new Float32Array(GAS_TOTAL_PARTICLES),
    lifetimes: new Float32Array(GAS_TOTAL_PARTICLES),
    sizes: new Float32Array(GAS_TOTAL_PARTICLES),
    alphas: new Float32Array(GAS_TOTAL_PARTICLES),
    seeds,
    anyVisible: false,
  };
}

function emitParticle(
  pool: GasJetPoolState,
  slot: GasJetSlot,
  pIdx: number,
  seed: number,
): void {
  const i3 = pIdx * 3;
  const r1 = Math.sin(seed * 12.9898 + slot.age * 47.3) * 43758.5453;
  const r2 = Math.sin(seed * 78.233 + slot.age * 61.9) * 43758.5453;
  const u1 = r1 - Math.floor(r1);
  const u2 = r2 - Math.floor(r2);
  const angle = u1 * Math.PI * 2;
  const radial = (0.045 + u2 * 0.145) * (0.75 + 0.25 * slot.pressure);

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const speed = (2.15 + u2 * 1.15) * (0.7 + 0.3 * slot.pressure);

  pool.positions[i3] = slot.ox + slot.dx * 0.02;
  pool.positions[i3 + 1] = slot.oy + slot.dy * 0.02;
  pool.positions[i3 + 2] = slot.oz + slot.dz * 0.02;

  pool.velocities[i3] =
    (slot.dx + (slot.tx * cosA + slot.bx * sinA) * radial) * speed;
  pool.velocities[i3 + 1] =
    (slot.dy + (slot.ty * cosA + slot.by * sinA) * radial) * speed;
  pool.velocities[i3 + 2] =
    (slot.dz + (slot.tz * cosA + slot.bz * sinA) * radial) * speed;

  pool.ages[pIdx] = 0;
  pool.lifetimes[pIdx] = 0.26 + u1 * 0.18;
  pool.sizes[pIdx] = 0.085;
  pool.alphas[pIdx] = 0.55;
}

export function activateGasJet(
  pool: GasJetPoolState,
  origin: Vec3Like,
  normal: Vec3Like,
  pressure = 1.0,
  durationSec = GAS_JET_DURATION_SEC,
): number {
  const slotIdx = pool.nextSlot % GAS_MAX_ACTIVE_JETS;
  pool.nextSlot = (pool.nextSlot + 1) % GAS_MAX_ACTIVE_JETS;

  const nLen = Math.hypot(normal.x, normal.y, normal.z) || 1;
  const dx = normal.x / nLen;
  const dy = normal.y / nLen;
  const dz = normal.z / nLen;
  const basis = buildOrthonormalBasis(dx, dy, dz);

  const slot = pool.slots[slotIdx];
  slot.active = true;
  slot.age = 0.001;
  slot.duration = durationSec;
  slot.pressure = Math.max(0.35, Math.min(1.0, pressure));
  slot.ox = origin.x;
  slot.oy = origin.y;
  slot.oz = origin.z;
  slot.dx = dx;
  slot.dy = dy;
  slot.dz = dz;
  slot.tx = basis.tx;
  slot.ty = basis.ty;
  slot.tz = basis.tz;
  slot.bx = basis.bx;
  slot.by = basis.by;
  slot.bz = basis.bz;
  slot.spawnAccum = 0;

  const startIdx = slotIdx * GAS_PARTICLES_PER_JET;
  const primeCount = Math.min(8, GAS_PARTICLES_PER_JET);
  for (let i = 0; i < GAS_PARTICLES_PER_JET; i++) {
    const pIdx = startIdx + i;
    if (i < primeCount) {
      emitParticle(pool, slot, pIdx, pool.seeds[pIdx]);
      const advance = (i / primeCount) * 0.14;
      const i3 = pIdx * 3;
      pool.positions[i3] += pool.velocities[i3] * advance;
      pool.positions[i3 + 1] += pool.velocities[i3 + 1] * advance;
      pool.positions[i3 + 2] += pool.velocities[i3 + 2] * advance;
      pool.ages[pIdx] = advance;
    } else {
      pool.ages[pIdx] = 0;
      pool.lifetimes[pIdx] = 0;
      pool.alphas[pIdx] = 0;
      pool.sizes[pIdx] = 0;
    }
  }
  pool.anyVisible = true;
  return slotIdx;
}

export function stepGasJetPool(pool: GasJetPoolState, rawDt: number): boolean {
  const dt = Math.max(0, Math.min(0.05, rawDt));
  let anyVisible = false;

  for (let s = 0; s < GAS_MAX_ACTIVE_JETS; s++) {
    const slot = pool.slots[s];
    const startIdx = s * GAS_PARTICLES_PER_JET;

    if (slot.active) {
      slot.age += dt;
      if (slot.age >= slot.duration) {
        slot.active = false;
      }
    }

    const env = slot.active ? computeGasJetEnvelope(slot.age, slot.duration) * slot.pressure : 0;
    const emitRate = slot.active ? 54 * (0.4 + 0.6 * env) : 0;
    if (slot.active) {
      slot.spawnAccum += dt * emitRate;
      anyVisible = true;
    }

    for (let i = 0; i < GAS_PARTICLES_PER_JET; i++) {
      const pIdx = startIdx + i;
      const life = pool.lifetimes[pIdx];
      let age = pool.ages[pIdx];

      if (life <= 0 || age >= life) {
        if (slot.active && slot.spawnAccum >= 1 && env > 0.04) {
          slot.spawnAccum -= 1;
          emitParticle(pool, slot, pIdx, pool.seeds[pIdx] + slot.age);
          age = 0;
        } else {
          pool.alphas[pIdx] = 0;
          pool.sizes[pIdx] = 0;
          pool.lifetimes[pIdx] = 0;
          continue;
        }
      } else {
        age += dt;
        pool.ages[pIdx] = age;
      }

      const curLife = pool.lifetimes[pIdx];
      if (curLife <= 0 || age >= curLife) {
        pool.alphas[pIdx] = 0;
        pool.sizes[pIdx] = 0;
        pool.lifetimes[pIdx] = 0;
        continue;
      }

      const i3 = pIdx * 3;
      const drag = Math.exp(-3.4 * dt);
      pool.velocities[i3] *= drag;
      pool.velocities[i3 + 1] = pool.velocities[i3 + 1] * drag + 0.65 * dt;
      pool.velocities[i3 + 2] *= drag;

      pool.positions[i3] += pool.velocities[i3] * dt;
      pool.positions[i3 + 1] += pool.velocities[i3 + 1] * dt;
      pool.positions[i3 + 2] += pool.velocities[i3 + 2] * dt;

      const u = age / curLife;
      const fadeIn = u < 0.14 ? u / 0.14 : 1.0;
      const fadeOut = (1.0 - u) * (1.0 - u);
      const envScale = slot.active ? Math.max(0.22, env) : 0.45;
      pool.sizes[pIdx] = 0.09 + u * 0.34;
      pool.alphas[pIdx] = fadeIn * fadeOut * 0.62 * envScale;
      anyVisible = true;
    }
  }

  pool.anyVisible = anyVisible;
  return anyVisible;
}
