export interface SpatialAudioResult {
  pan: number; // -1 (left) .. 1 (right)
  gain: number; // 0..1 distance attenuation
  distance: number;
}

/**
 * Computes stereo pan (-1..1) and distance-based attenuation for a sound source
 * relative to the player camera position and yaw (yaw = 0 faces -Z).
 */
export function computeSpatialPan(
  listenerX: number,
  listenerZ: number,
  listenerYaw: number,
  sourceX: number,
  sourceZ: number,
): SpatialAudioResult {
  const dx = sourceX - listenerX;
  const dz = sourceZ - listenerZ;
  const distance = Math.hypot(dx, dz);

  if (distance < 1e-4) {
    return { pan: 0, gain: 1, distance: 0 };
  }

  const dirX = dx / distance;
  const dirZ = dz / distance;

  // Player right vector at yaw = 0 is (+1, 0). Positive yaw turns left (CCW around Y).
  const rightX = Math.cos(listenerYaw);
  const rightZ = -Math.sin(listenerYaw);

  const rawPan = dirX * rightX + dirZ * rightZ;
  const pan = Math.max(-1, Math.min(1, rawPan));

  // Smooth distance rolloff tuned for apartment scale (1..9m)
  const gain = Math.max(0.18, Math.min(1, 1 / (1 + distance * 0.2)));

  return { pan, gain, distance };
}

/**
 * Returns a random delay strictly within 120–180 seconds (2–3 minutes)
 * so rare eerie events genuinely catch the player off guard.
 */
export function computeNextScareIntervalSeconds(rand = Math.random()): number {
  const clamped = Math.max(0, Math.min(1, rand));
  return 120 + clamped * 60;
}

/**
 * Detects whether the camera head-bob cycle just passed its bottom footstep trough
 * (where sin(walkPhase * 2) hits -1 -> phase crosses 3*PI/4 + k*PI).
 */
export function didCrossFootstepTrough(prevPhase: number, nextPhase: number): boolean {
  if (nextPhase <= prevPhase) return false;
  const offset = (3 * Math.PI) / 4;
  const prevStep = Math.floor((prevPhase - offset) / Math.PI);
  const nextStep = Math.floor((nextPhase - offset) / Math.PI);
  return nextStep > prevStep;
}

/**
 * Synthesizes a clean, punchy, dry 9mm gunshot waveform directly into a mono
 * Float32Array (zero convolver reverb, zero discrete echo taps, zero harsh fuzz).
 * Uses a fast supersonic crack, sweeping low-pass muzzle blast, warm mid-range
 * body, tight sub-bass air thump, subtle slide click, and smooth short decay.
 */
export function synthesizePistolShotSamples(
  sampleRate: number,
  seed: number,
  inStairwell = false,
): Float32Array<ArrayBuffer> {
  const durationSec = inStairwell ? 0.36 : 0.25;
  const length = Math.max(128, Math.floor(sampleRate * durationSec));
  const out = new Float32Array(new ArrayBuffer(length * 4));

  // Deterministic LCG PRNG for repeatable, clean broadband noise
  let state = (seed >>> 0) || 0x13579bdf;
  const rand = (): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state / 0xffffffff) * 2 - 1;
  };

  const twoPi = Math.PI * 2;
  const tailTau = inStairwell ? 0.082 : 0.048;
  const fadeSamples = Math.min(Math.floor(sampleRate * 0.028), Math.floor(length * 0.25));

  // Filter states for dynamic spectral darkening (characteristic of gunpowder blast)
  let blastLp1 = 0;
  let blastLp2 = 0;
  let midHiLp = 0;
  let midLoLp = 0;
  let tailLp = 0;
  let slideHiLp = 0;
  let slideLoLp = 0;
  let subPhase = 0;

  let peak = 1e-4;

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const white = rand();

    // Very crisp ~0.35ms attack so the transient hits immediately without DC click
    const attack = t < 0.00035 ? t / 0.00035 : 1;

    // 1. Supersonic muzzle crack (tight 0–15ms broadband + brief pressure pulse)
    const crackEnv = attack * Math.exp(-t / 0.011);
    const nWave = Math.sin(twoPi * 680 * t) * Math.exp(-t / 0.0016);
    const crack = white * 0.92 * crackEnv + nWave * 0.42 * attack;

    // 2. Dynamic sweeping muzzle blast (bright open -> warm dark)
    const blastCutoff = 480 + 9600 * Math.exp(-t / 0.022);
    const blastAlpha = Math.min(0.95, 1 - Math.exp((-twoPi * blastCutoff) / sampleRate));
    blastLp1 += blastAlpha * (white - blastLp1);
    blastLp2 += blastAlpha * (blastLp1 - blastLp2);
    const blastEnv = attack * Math.exp(-t / 0.026);
    const blast = blastLp2 * blastEnv * 1.15;

    // 3. Punchy mid-range 9mm bark (~380–1750 Hz bandpass via 1-pole diff)
    const midHiAlpha = Math.min(0.95, 1 - Math.exp((-twoPi * 1750) / sampleRate));
    const midLoAlpha = Math.min(0.95, 1 - Math.exp((-twoPi * 360) / sampleRate));
    midHiLp += midHiAlpha * (white - midHiLp);
    midLoLp += midLoAlpha * (white - midLoLp);
    const midBand = midHiLp - midLoLp;
    const midEnv = attack * Math.exp(-t / 0.031);
    const bark = midBand * midEnv * 1.28;

    // 4. Tight low-end air punch (fast damped thump, NOT a slow drum/laser)
    const subFreq = 50 + 135 * Math.exp(-t / 0.015);
    subPhase += (twoPi * subFreq) / sampleRate;
    const subEnv = attack * Math.exp(-t / 0.036);
    const sub = Math.sin(subPhase) * subEnv * 0.46;

    // 5. Subtle mechanical slide snap (~20ms after peak)
    const slideT = t - 0.021;
    let slide = 0;
    if (slideT >= 0 && slideT < 0.022) {
      const sHiA = Math.min(0.95, 1 - Math.exp((-twoPi * 3900) / sampleRate));
      const sLoA = Math.min(0.95, 1 - Math.exp((-twoPi * 1850) / sampleRate));
      slideHiLp += sHiA * (white - slideHiLp);
      slideLoLp += sLoA * (white - slideLoLp);
      const sAttack = slideT < 0.0012 ? slideT / 0.0012 : 1;
      slide = (slideHiLp - slideLoLp) * sAttack * Math.exp(-slideT / 0.0045) * 0.24;
    }

    // 6. Smooth short natural air decay (ZERO discrete echo spikes)
    const tailCutoff = (inStairwell ? 1550 : 1200) * Math.exp(-t / 0.095) + 320;
    const tailAlpha = Math.min(0.95, 1 - Math.exp((-twoPi * tailCutoff) / sampleRate));
    tailLp += tailAlpha * (white - tailLp);
    const tailEnv = attack * Math.exp(-t / tailTau) * (inStairwell ? 0.48 : 0.34);
    const tail = tailLp * tailEnv;

    let sample = crack + blast + bark + sub + slide + tail;

    // Smooth fade-out at buffer end so there is never a cutoff click
    if (i >= length - fadeSamples) {
      const rem = (length - 1 - i) / fadeSamples;
      sample *= 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, rem));
    }

    out[i] = sample;
    const abs = Math.abs(sample);
    if (abs > peak) peak = abs;
  }

  // Gentle saturation + clean peak normalization to maximize punch without fuzz
  const preNorm = 1 / peak;
  const drive = 1.65;
  const tanhNorm = Math.tanh(drive);
  const targetPeak = 0.96;

  for (let i = 0; i < length; i++) {
    const x = out[i] * preNorm;
    out[i] = (Math.tanh(x * drive) / tanhNorm) * targetPeak;
  }

  return out;
}

