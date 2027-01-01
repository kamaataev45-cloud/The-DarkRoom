import { computeSpatialPan, synthesizePistolShotSamples } from './audioMath';
import { computeFatigueBreathParams, STAMINA_MAX } from './playerLogic';

export interface ListenerPose {
  x: number;
  z: number;
  yaw: number;
}

const ENTRANCE_DOOR_POS = { x: 0, z: 4.55 };
const LIVING_WINDOW_POS = { x: 1.15, z: -5.56 };
const DISTANT_CREAK_SPOTS = [
  { x: -3.2, z: 2.2 }, // Bedroom
  { x: 3.2, z: 1.2 }, // Pantry / kitchen
];

/**
 * Synthesized Web Audio horror engine (zero external MP3 dependencies).
 * Includes iOS Safari unlock, muffled night wind ambience, multi-layered
 * footsteps on wood, and rare spatialized scare events.
 */
export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private ambienceStarted = false;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceLfo: OscillatorNode | null = null;
  private ambienceGain: GainNode | null = null;
  private enabled = true;
  private iosUnlocked = false;
  private gunshotAptBuffers: AudioBuffer[] = [];
  private gunshotStairBuffers: AudioBuffer[] = [];
  private gunshotComp: DynamicsCompressorNode | null = null;
  private gunshotOut: GainNode | null = null;
  private breathBus: GainNode | null = null;
  private pantingRawBuffer: ArrayBuffer | null = null;
  private pantingBuffer: AudioBuffer | null = null;
  private pantingDecoding = false;
  private pantingSource: AudioBufferSourceNode | null = null;
  private pantingActive = false;
  private pantingFadeOutSec = 0;
  private pantingLastGain = -1;
  private pantingLastRate = -1;
  private pantingDisposed = false;
  private glassShatterRawBuffer: ArrayBuffer | null = null;
  private glassShatterBuffer: AudioBuffer | null = null;
  private glassShatterDecoding = false;
  private glassShatterDisposed = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const master = this.ctx.createGain();
      master.gain.value = this.enabled ? 1 : 0;
      master.connect(this.ctx.destination);
      this.masterGain = master;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }

    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.45);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    if (!this.brownNoiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 3.0);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      let maxAbs = 0.001;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        data[i] = lastOut;
        const abs = Math.abs(lastOut);
        if (abs > maxAbs) maxAbs = abs;
      }
      // Normalize and smoothly crossfade loop seam to prevent clicks
      const norm = 0.85 / maxAbs;
      for (let i = 0; i < length; i++) {
        data[i] *= norm;
      }
      const fadeSamples = Math.min(Math.floor(sampleRate * 0.12), Math.floor(length / 4));
      for (let i = 0; i < fadeSamples; i++) {
        const t = i / fadeSamples;
        const tailIdx = length - fadeSamples + i;
        data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
      }
      this.brownNoiseBuffer = buffer;
    }

    return this.ctx;
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGain ?? ctx.destination;
  }

  private createSpatialBus(
    ctx: AudioContext,
    pan: number,
    gainValue: number,
  ): { input: GainNode; nodes: AudioNode[] } {
    const input = ctx.createGain();
    input.gain.value = gainValue;
    const output = this.getOutputNode(ctx);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      input.connect(panner);
      panner.connect(output);
      return { input, nodes: [input, panner] };
    }

    input.connect(output);
    return { input, nodes: [input] };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(enabled ? 1 : 0, now, 0.035);
    }
    if (enabled) {
      this.unlockAndStartAmbience();
    }
  }

  public unlockAndStartAmbience(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Silent 1-sample buffer unlock for iPhone / iPad Safari
    if (!this.iosUnlocked) {
      try {
        const silent = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = silent;
        src.connect(ctx.destination);
        src.start(0);
        this.iosUnlocked = true;
      } catch {
        // Ignore gracefully
      }
    }

    // Decode preloaded MP3 samples once AudioContext is created/unlocked
    this.decodePantingIfReady(ctx);
    this.decodeGlassShatterIfReady(ctx);

    if (this.ambienceStarted || !this.brownNoiseBuffer) return;
    this.ambienceStarted = true;

    try {
      // Muffled distant wind / night hum behind the window
      const source = ctx.createBufferSource();
      source.buffer = this.brownNoiseBuffer;
      source.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 165;
      windFilter.Q.value = 1.1;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.07;

      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 55;

      const gain = ctx.createGain();
      gain.gain.value = 0.036;

      lfo.connect(lfoGain);
      lfoGain.connect(windFilter.frequency);

      source.connect(windFilter);
      windFilter.connect(gain);
      gain.connect(this.getOutputNode(ctx));

      source.start();
      lfo.start();

      this.ambienceSource = source;
      this.ambienceLfo = lfo;
      this.ambienceGain = gain;
    } catch {
      this.ambienceStarted = false;
    }
  }

  /**
   * Multi-layered realistic wooden floor footstep with micro-panning,
   * pitch/volume variance, and occasional quiet floorboard creak.
   */
  public playFootstep(panSign: -1 | 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const pitchVar = 0.9 + Math.random() * 0.2; // ±10%
    const volVar = 0.85 + Math.random() * 0.3; // ±15%
    const pan = panSign * 0.08;

    const bus = this.createSpatialBus(ctx, pan, volVar);

    // 1. Low-end heel thud on hollow wood (~95 -> 42 Hz, ~70 ms)
    const heelOsc = ctx.createOscillator();
    const heelGain = ctx.createGain();
    heelOsc.type = 'sine';
    heelOsc.frequency.setValueAtTime(95 * pitchVar, now);
    heelOsc.frequency.exponentialRampToValueAtTime(42 * pitchVar, now + 0.07);

    const heelFilter = ctx.createBiquadFilter();
    heelFilter.type = 'lowpass';
    heelFilter.frequency.value = 210;

    heelGain.gain.setValueAtTime(0.0001, now);
    heelGain.gain.exponentialRampToValueAtTime(0.19, now + 0.006);
    heelGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.078);

    heelOsc.connect(heelFilter);
    heelFilter.connect(heelGain);
    heelGain.connect(bus.input);
    heelOsc.start(now);
    heelOsc.stop(now + 0.09);

    // 2. Short filtered sole scrape noise (bandpass 450–1100 Hz, ~40 ms)
    if (this.noiseBuffer) {
      const scrape = ctx.createBufferSource();
      scrape.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const centerFreq = (450 + Math.random() * 650) * pitchVar;
      bp.frequency.setValueAtTime(centerFreq, now);
      bp.Q.value = 1.8;

      const sGain = ctx.createGain();
      sGain.gain.setValueAtTime(0.0001, now);
      sGain.gain.exponentialRampToValueAtTime(0.085, now + 0.008);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.046);

      scrape.connect(bp);
      bp.connect(sGain);
      sGain.connect(bus.input);
      scrape.start(now, Math.random() * 0.2, 0.06);
    }

    // 3. ~28% chance of a quiet resonant wood floorboard creak
    if (Math.random() < 0.28) {
      this.scheduleCreak(ctx, bus.input, now + 0.025 + Math.random() * 0.03, 0.028, 0.19 + Math.random() * 0.07);
    }
  }

  /**
   * Quiet muffled landing thud after a jump (short low-end body + damped sole noise).
   */
  public playLandingThud(strength = 1): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state === 'suspended') return;

    const s = Math.max(0.25, Math.min(1, strength));
    const now = ctx.currentTime;
    const pitchVar = 0.94 + Math.random() * 0.12;
    const out = this.getOutputNode(ctx);

    // Muffled heel-body impact (~82 -> 34 Hz, ~95 ms)
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(82 * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(34 * pitchVar, now + 0.09);

    lp.type = 'lowpass';
    lp.frequency.value = 175;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.145 * s, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.115);

    // Short damped sole contact puff (bandpass 180–360 Hz, ~55 ms)
    if (this.noiseBuffer) {
      const puff = ctx.createBufferSource();
      puff.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((210 + Math.random() * 140) * pitchVar, now);
      bp.Q.value = 1.2;

      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.exponentialRampToValueAtTime(0.065 * s, now + 0.009);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      puff.connect(bp);
      bp.connect(pg);
      pg.connect(out);
      puff.start(now, Math.random() * 0.2, 0.075);
    }
  }

  private scheduleCreak(
    ctx: AudioContext,
    destination: AudioNode,
    startTime: number,
    peakGain: number,
    durationSec: number,
  ): void {
    const startFreq = 185 + Math.random() * 90;
    const endFreq = startFreq + 95 + Math.random() * 85;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startFreq * 0.45, startTime);
    osc.frequency.linearRampToValueAtTime(endFreq * 0.45, startTime + durationSec * 0.65);
    osc.frequency.linearRampToValueAtTime(startFreq * 0.4, startTime + durationSec);

    const res = ctx.createBiquadFilter();
    res.type = 'bandpass';
    res.frequency.setValueAtTime(startFreq, startTime);
    res.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec * 0.7);
    res.Q.value = 12;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(peakGain, startTime + durationSec * 0.22);
    gain.gain.setValueAtTime(peakGain * 0.65, startTime + durationSec * 0.52);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(res);
    res.connect(gain);
    gain.connect(destination);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  /**
   * Muffled heavy knuckle knock on the entrance door (3–4 uneven knocks + room echo).
   */
  public playDoorKnock(listener: ListenerPose): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const spatial = computeSpatialPan(
      listener.x,
      listener.z,
      listener.yaw,
      ENTRANCE_DOOR_POS.x,
      ENTRANCE_DOOR_POS.z,
    );
    const bus = this.createSpatialBus(ctx, spatial.pan, 0.92 * spatial.gain);
    const now = ctx.currentTime + 0.03;

    // Build 3 or 4 uneven knock timings
    const count = Math.random() < 0.45 ? 4 : 3;
    const offsets: number[] = [0];
    for (let i = 1; i < count; i++) {
      offsets.push(offsets[i - 1] + 0.24 + Math.random() * 0.14);
    }

    offsets.forEach((offset, idx) => {
      const t = now + offset;
      const strength = idx === 0 ? 1.0 : 0.78 + Math.random() * 0.26;
      this.scheduleSingleKnock(ctx, bus.input, t, strength);
      // Slight muffled hallway echo tail
      this.scheduleSingleKnock(ctx, bus.input, t + 0.135, strength * 0.24, true);
    });
  }

  private scheduleSingleKnock(
    ctx: AudioContext,
    destination: AudioNode,
    time: number,
    strength: number,
    isEcho = false,
  ): void {
    const basePitch = (isEcho ? 92 : 128) * (0.94 + Math.random() * 0.12);

    // Low hollow door body thump
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(basePitch, time);
    osc.frequency.exponentialRampToValueAtTime(48, time + 0.085);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isEcho ? 260 : 420;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(0.46 * strength, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, time + (isEcho ? 0.12 : 0.095));

    osc.connect(lp);
    lp.connect(g);
    g.connect(destination);
    osc.start(time);
    osc.stop(time + 0.13);

    // Knuckle impact transient through thick wood
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isEcho ? 240 : 340 + Math.random() * 90;
      bp.Q.value = 2.6;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, time);
      ng.gain.exponentialRampToValueAtTime(0.28 * strength, time + 0.004);
      ng.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

      n.connect(bp);
      bp.connect(ng);
      ng.connect(destination);
      n.start(time, Math.random() * 0.15, 0.07);
    }
  }

  /**
   * Subtle tap or scrape against the living room window glass.
   */
  public playWindowTap(listener: ListenerPose): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const spatial = computeSpatialPan(
      listener.x,
      listener.z,
      listener.yaw,
      LIVING_WINDOW_POS.x,
      LIVING_WINDOW_POS.z,
    );
    const bus = this.createSpatialBus(ctx, spatial.pan, 0.72 * spatial.gain);
    const now = ctx.currentTime + 0.03;

    if (Math.random() < 0.55 && this.noiseBuffer) {
      // Quiet muffled window glass taps (2 soft ticks)
      [0, 0.28 + Math.random() * 0.12].forEach((offset, idx) => {
        const t = now + offset;
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer!;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150 + idx * 140;
        bp.Q.value = 5.5;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);

        n.connect(bp);
        bp.connect(g);
        g.connect(bus.input);
        n.start(t, Math.random() * 0.15, 0.06);
      });
    } else if (this.noiseBuffer) {
      // Slow eerie muffled scrape across pane
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, now);
      bp.frequency.linearRampToValueAtTime(980, now + 0.32);
      bp.Q.value = 7.0;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.075, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

      n.connect(bp);
      bp.connect(g);
      g.connect(bus.input);
      n.start(now, 0, 0.42);
    }
  }

  /**
   * Single quiet floorboard creak from another room.
   */
  public playDistantCreak(listener: ListenerPose): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const spot = DISTANT_CREAK_SPOTS[Math.floor(Math.random() * DISTANT_CREAK_SPOTS.length)];
    const spatial = computeSpatialPan(listener.x, listener.z, listener.yaw, spot.x, spot.z);
    const bus = this.createSpatialBus(ctx, spatial.pan, 0.85 * spatial.gain);
    this.scheduleCreak(ctx, bus.input, ctx.currentTime + 0.03, 0.11, 0.34 + Math.random() * 0.18);
  }

  /**
   * Triggers a rare periodic scare event (~60% door knock, ~20% window, ~20% creak).
   */
  public playRandomScareEvent(listener: ListenerPose): void {
    const r = Math.random();
    if (r < 0.6) {
      this.playDoorKnock(listener);
    } else if (r < 0.8) {
      this.playWindowTap(listener);
    } else {
      this.playDistantCreak(listener);
    }
  }

  /**
   * Manual test trigger from settings drawer so spatial knock can be auditioned immediately.
   */
  public triggerTestDoorKnock(listener: ListenerPose): void {
    this.unlockAndStartAmbience();
    this.playDoorKnock(listener);
  }

  public playFlashlightClick(turningOn: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Crisp mechanical button transient (filtered noise burst)
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(turningOn ? 2400 : 1850, now);
      filter.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.32, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      src.start(now);
      src.stop(now + 0.045);
    }

    // 2. Tactile plastic/spring body snap
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(turningOn ? 320 : 210, now);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 115 : 85, now + 0.028);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 950;

    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.16, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    osc.connect(lp);
    lp.connect(oscGain);
    oscGain.connect(out);

    osc.start(now);
    osc.stop(now + 0.04);

    // 3. Subtle secondary latch click slightly delayed
    if (this.noiseBuffer) {
      const latch = ctx.createBufferSource();
      latch.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'highpass';
      bp.frequency.value = turningOn ? 3100 : 2200;

      const lGain = ctx.createGain();
      const t2 = now + 0.022;
      lGain.gain.setValueAtTime(0.0001, t2);
      lGain.gain.exponentialRampToValueAtTime(0.14, t2 + 0.002);
      lGain.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.02);

      latch.connect(bp);
      bp.connect(lGain);
      lGain.connect(out);

      latch.start(t2);
      latch.stop(t2 + 0.026);
    }
  }

  /** Soft rubber-button click for headlamp LED toggle (distinct from handheld mechanical switch). */
  public playHeadlampClick(turningOn: boolean): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(turningOn ? 3200 : 2500, now);
      filter.Q.value = 4.0;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(now);
      src.stop(now + 0.032);
    }

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(turningOn ? 520 : 380, now);
    osc.frequency.exponentialRampToValueAtTime(turningOn ? 240 : 175, now + 0.022);
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.exponentialRampToValueAtTime(0.1, now + 0.002);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
    osc.connect(oscGain);
    oscGain.connect(out);
    osc.start(now);
    osc.stop(now + 0.032);
  }

  /** Quiet pickup sound for lifting the headlamp strap off the Floor 5 metal nail. */
  public playHeadlampPickup(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Subtle metallic nail tap as elastic strap slips off
    const tap = ctx.createOscillator();
    const tapGain = ctx.createGain();
    tap.type = 'sine';
    tap.frequency.setValueAtTime(1480, now);
    tap.frequency.exponentialRampToValueAtTime(920, now + 0.04);
    tapGain.gain.setValueAtTime(0.0001, now);
    tapGain.gain.exponentialRampToValueAtTime(0.045, now + 0.003);
    tapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    tap.connect(tapGain);
    tapGain.connect(out);
    tap.start(now);
    tap.stop(now + 0.065);

    // Soft elastic fabric brush
    if (this.noiseBuffer) {
      const brush = ctx.createBufferSource();
      brush.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now + 0.01);
      bp.frequency.exponentialRampToValueAtTime(2800, now + 0.11);
      bp.Q.value = 2.4;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.08, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

      brush.connect(bp);
      bp.connect(g);
      g.connect(out);
      brush.start(now + 0.01);
      brush.stop(now + 0.15);
    }
  }

  /** Quiet electrical plug-in tone when starting a 10-second wall charge cycle. */
  public playChargerStart(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.065, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Short gentle two-note chime when the 10-second wall charge finishes at 100%. */
  public playChargerComplete(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const notes = [
      { freq: 660, t: 0.0, dur: 0.12 },
      { freq: 990, t: 0.095, dur: 0.2 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.t);
      gain.gain.setValueAtTime(0.0001, now + n.t);
      gain.gain.exponentialRampToValueAtTime(0.055, now + n.t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.02);
    }
  }

  public playBatterySwap(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const times = [0, 0.09, 0.19];
    const freqs = [190, 260, 420];
    times.forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freqs[idx], now + offset);
      osc.frequency.exponentialRampToValueAtTime(freqs[idx] * 0.55, now + offset + 0.04);

      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.055);

      osc.connect(g);
      g.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.065);
    });
  }

  /**
   * Quiet crisp metallic chime of picking up an antique brass key
   * (short staggered ring partials + tiny jingle tap transient).
   */
  public playKeyPickup(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Gentle jingle clink transient
    if (this.noiseBuffer) {
      const clink = ctx.createBufferSource();
      clink.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 5200;
      bp.Q.value = 4.5;

      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.exponentialRampToValueAtTime(0.11, now + 0.002);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

      clink.connect(bp);
      bp.connect(cg);
      cg.connect(out);
      clink.start(now, Math.random() * 0.12, 0.04);
    }

    // Two-note brass shimmer chord (tasteful, subtle, resonant)
    const notes: Array<{ freq: number; delay: number; dur: number; peak: number; type: OscillatorType }> = [
      { freq: 1760, delay: 0.0, dur: 0.36, peak: 0.095, type: 'sine' },
      { freq: 2637, delay: 0.035, dur: 0.44, peak: 0.075, type: 'triangle' },
      { freq: 3520, delay: 0.065, dur: 0.34, peak: 0.045, type: 'sine' },
      { freq: 2217, delay: 0.095, dur: 0.52, peak: 0.06, type: 'sine' },
    ];

    for (const n of notes) {
      const t0 = now + n.delay;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t0);
      osc.frequency.exponentialRampToValueAtTime(n.freq * 0.996, t0 + n.dur);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(n.peak, t0 + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);

      osc.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.02);
    }
  }

  /**
   * Short, quiet procedural pickup sound for lifting a steel kitchen knife off wood
   * (soft wooden lift tap + brief brushed stainless steel sheen scrape).
   */
  public playKnifePickup(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // 1. Subtle low wooden table lift thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(68, now + 0.055);
    thumpGain.gain.setValueAtTime(0.0001, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.09, now + 0.004);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    thump.connect(thumpGain);
    thumpGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.07);

    // 2. Short soft steel blade slide / sheen
    if (this.noiseBuffer) {
      const slide = ctx.createBufferSource();
      slide.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2900, now + 0.015);
      bp.frequency.exponentialRampToValueAtTime(5100, now + 0.14);
      bp.Q.value = 6.5;

      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now + 0.015);
      sg.gain.exponentialRampToValueAtTime(0.065, now + 0.032);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.155);

      slide.connect(bp);
      bp.connect(sg);
      sg.connect(out);
      slide.start(now + 0.015, Math.random() * 0.1, 0.16);
    }

    // 3. Delicate metallic ring overtone
    const ring = ctx.createOscillator();
    const ringGain = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(2380, now + 0.02);
    ring.frequency.exponentialRampToValueAtTime(2340, now + 0.22);
    ringGain.gain.setValueAtTime(0.0001, now + 0.02);
    ringGain.gain.exponentialRampToValueAtTime(0.032, now + 0.032);
    ringGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
    ring.connect(ringGain);
    ringGain.connect(out);
    ring.start(now + 0.02);
    ring.stop(now + 0.24);
  }

  /**
   * Fast wide diagonal steel blade whoosh for the sweeping knife slash.
   */
  public playKnifeSlash(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const pitchVar = 0.92 + Math.random() * 0.16;

    // 1. Wide fast air slice whoosh
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950 * pitchVar, now + 0.07);
      bp.frequency.exponentialRampToValueAtTime(340 * pitchVar, now + 0.26);
      bp.Q.value = 1.5;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.28, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      n.connect(bp);
      bp.connect(g);
      g.connect(out);
      n.start(now + 0.06, Math.random() * 0.12, 0.24);
    }

    // 2. Subtle high steel blade whistle
    if (this.noiseBuffer) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3600 * pitchVar, now + 0.09);
      hp.frequency.exponentialRampToValueAtTime(1250 * pitchVar, now + 0.24);
      hp.Q.value = 4.2;

      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0001, now + 0.08);
      hg.gain.exponentialRampToValueAtTime(0.09, now + 0.145);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.255);

      hiss.connect(hp);
      hp.connect(hg);
      hg.connect(out);
      hiss.start(now + 0.08, Math.random() * 0.1, 0.19);
    }
  }

  /**
   * Short punchy forward air pierce for the straight thrusting stab.
   */
  public playKnifeThrust(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);
    const pitchVar = 0.92 + Math.random() * 0.16;

    // 1. Tight sharp stab whoosh
    if (this.noiseBuffer) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 * pitchVar, now + 0.07);
      bp.frequency.exponentialRampToValueAtTime(620 * pitchVar, now + 0.19);
      bp.Q.value = 2.6;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + 0.065);
      g.gain.exponentialRampToValueAtTime(0.30, now + 0.105);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

      n.connect(bp);
      bp.connect(g);
      g.connect(out);
      n.start(now + 0.065, Math.random() * 0.12, 0.16);
    }

    // 2. Subtle forearm lunge thump
    const thump = ctx.createOscillator();
    const tg = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(140 * pitchVar, now + 0.08);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    tg.gain.setValueAtTime(0.0001, now + 0.08);
    tg.gain.exponentialRampToValueAtTime(0.09, now + 0.095);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    thump.connect(tg);
    tg.connect(out);
    thump.start(now + 0.08);
    thump.stop(now + 0.18);
  }

  /**
   * Dramatic 7-minute story event: 7 VERY heavy, loud, fast spatialized slams
   * on the entrance door using caller-supplied offsets so audio & camera shake stay in sync.
   */
  public playHeavySevenKnocks(listener: ListenerPose, offsetsSec: readonly number[]): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const spatial = computeSpatialPan(
      listener.x,
      listener.z,
      listener.yaw,
      ENTRANCE_DOOR_POS.x,
      ENTRANCE_DOOR_POS.z,
    );
    // Keep heavy urgent pounding loud and unmistakable even from another room
    const baseGain = 0.55 + 0.45 * spatial.gain;
    const bus = this.createSpatialBus(ctx, spatial.pan, 1.15 * baseGain);
    const now = ctx.currentTime + 0.02;

    offsetsSec.forEach((offset, idx) => {
      const t = now + offset;
      // Crescendo slightly on strikes 5–7
      const strength = idx >= 4 ? 1.12 + (idx - 4) * 0.04 : 0.94 + Math.random() * 0.14;
      this.scheduleHeavyDoorSlam(ctx, bus.input, t, strength, false);
      // Short hollow corridor reverberation tail
      this.scheduleHeavyDoorSlam(ctx, bus.input, t + 0.11, strength * 0.28, true);
    });
  }

  private scheduleHeavyDoorSlam(
    ctx: AudioContext,
    destination: AudioNode,
    time: number,
    strength: number,
    isEcho: boolean,
  ): void {
    // 1. Deep sub-bass wooden door boom (105 -> 30 Hz)
    const boom = ctx.createOscillator();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime((isEcho ? 78 : 108) * (0.95 + Math.random() * 0.1), time);
    boom.frequency.exponentialRampToValueAtTime(isEcho ? 34 : 30, time + (isEcho ? 0.18 : 0.14));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isEcho ? 240 : 480;

    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, time);
    bg.gain.exponentialRampToValueAtTime((isEcho ? 0.36 : 0.78) * strength, time + 0.005);
    bg.gain.exponentialRampToValueAtTime(0.0001, time + (isEcho ? 0.20 : 0.165));

    boom.connect(lp);
    lp.connect(bg);
    bg.connect(destination);
    boom.start(time);
    boom.stop(time + 0.22);

    // 2. Sharp heavy fist/knuckle impact crack
    if (this.noiseBuffer) {
      const impact = ctx.createBufferSource();
      impact.buffer = this.noiseBuffer;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isEcho ? 290 : 540 + Math.random() * 140;
      bp.Q.value = isEcho ? 1.8 : 2.1;

      const ig = ctx.createGain();
      ig.gain.setValueAtTime(0.0001, time);
      ig.gain.exponentialRampToValueAtTime((isEcho ? 0.16 : 0.56) * strength, time + 0.003);
      ig.gain.exponentialRampToValueAtTime(0.0001, time + (isEcho ? 0.14 : 0.085));

      impact.connect(bp);
      bp.connect(ig);
      ig.connect(destination);
      impact.start(time, Math.random() * 0.1, isEcho ? 0.16 : 0.11);
    }
  }

  /** Quiet procedural latch click + aged wooden door hinge creak when opening. */
  public playDoorOpenCreak(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Subtle latch unclick
    if (this.noiseBuffer) {
      const latch = ctx.createBufferSource();
      latch.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1480;
      bp.Q.value = 3.0;
      const lg = ctx.createGain();
      lg.gain.setValueAtTime(0.0001, now);
      lg.gain.exponentialRampToValueAtTime(0.14, now + 0.004);
      lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
      latch.connect(bp);
      bp.connect(lg);
      lg.connect(out);
      latch.start(now, Math.random() * 0.12, 0.055);
    }

    // Slow rusty hinge creak layered cleanly underneath
    this.scheduleCreak(ctx, out, now + 0.09, 0.065, 0.52);
    this.scheduleCreak(ctx, out, now + 0.56, 0.032, 0.28);
  }

  /** Soft heavy wooden door shut thud + latch catch when closing. */
  public playDoorCloseThud(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.02;
    const out = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(102, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.12);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 320;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.38, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.135);

    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);

    if (this.noiseBuffer) {
      const thud = ctx.createBufferSource();
      thud.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 2.0;
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.0001, now);
      tg.gain.exponentialRampToValueAtTime(0.18, now + 0.004);
      tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      thud.connect(bp);
      bp.connect(tg);
      tg.connect(out);
      thud.start(now, Math.random() * 0.1, 0.09);
    }
  }

  /** Short mechanical pickup sound for lifting a Glock 17 pistol off the bed. */
  public playPistolPickup(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    // Polymer/steel slide clack
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.045);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.065);

    if (this.noiseBuffer) {
      const click = ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2200, now + 0.035);
      bp.frequency.exponentialRampToValueAtTime(3600, now + 0.085);
      bp.Q.value = 3.5;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now + 0.035);
      cg.gain.exponentialRampToValueAtTime(0.11, now + 0.042);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      click.connect(bp);
      bp.connect(cg);
      cg.connect(out);
      click.start(now + 0.035, Math.random() * 0.1, 0.08);
    }
  }

  private ensureGunshotBus(ctx: AudioContext): AudioNode {
    if (!this.gunshotComp || !this.gunshotOut) {
      // Gentle peak safety limiter only (no heavy pumping compression)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -4;
      comp.knee.value = 6;
      comp.ratio.value = 4;
      comp.attack.value = 0.002;
      comp.release.value = 0.075;

      const outGain = ctx.createGain();
      outGain.gain.value = 1.0;

      comp.connect(outGain);
      outGain.connect(this.getOutputNode(ctx));
      this.gunshotComp = comp;
      this.gunshotOut = outGain;
    }

    if (this.gunshotAptBuffers.length === 0) {
      const seeds = [0x1a2b3c4d, 0x2f4e6d8c, 0x7c5a3e19, 0x9b8d7f61];
      for (const seed of seeds) {
        const samples = synthesizePistolShotSamples(ctx.sampleRate, seed, false);
        const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buf.copyToChannel(samples, 0);
        this.gunshotAptBuffers.push(buf);
      }
    }

    if (this.gunshotStairBuffers.length === 0) {
      const seeds = [0x51a1b2c3, 0x62b2c3d4, 0x83c3d4e5, 0xa4d4e5f6];
      for (const seed of seeds) {
        const samples = synthesizePistolShotSamples(ctx.sampleRate, seed, true);
        const buf = ctx.createBuffer(1, samples.length, ctx.sampleRate);
        buf.copyToChannel(samples, 0);
        this.gunshotStairBuffers.push(buf);
      }
    }

    return this.gunshotComp;
  }

  /**
   * Clean, punchy, loud 9mm Glock 17 gunshot with zero echo and zero harsh clipping.
   * Uses pre-synthesized shot variations routed through a gentle safety limiter.
   */
  public playPistolShot(inStairwell = false): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const bus = this.ensureGunshotBus(ctx);
    const pool = inStairwell ? this.gunshotStairBuffers : this.gunshotAptBuffers;
    if (pool.length === 0) return;

    const buffer = pool[Math.floor(Math.random() * pool.length)];
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 0.96 + Math.random() * 0.08;

    src.connect(bus);
    src.start(ctx.currentTime);
  }

  /** Sharp metallic ricochet/ping when a bullet strikes steel doors, cabinets, or pipes. */
  public playImpactMetal(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.012;
    const out = this.getOutputNode(ctx);
    const base = 2400 + Math.random() * 1400;

    // Metallic ring ping
    const ping = ctx.createOscillator();
    const pg = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(base, now);
    ping.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.19);
    pg.gain.setValueAtTime(0.0001, now);
    pg.gain.exponentialRampToValueAtTime(0.16, now + 0.003);
    pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    ping.connect(pg);
    pg.connect(out);
    ping.start(now);
    ping.stop(now + 0.24);

    // Overtone whine
    const whine = ctx.createOscillator();
    const wg = ctx.createGain();
    whine.type = 'triangle';
    whine.frequency.setValueAtTime(base * 1.47, now);
    whine.frequency.exponentialRampToValueAtTime(base * 0.85, now + 0.14);
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.exponentialRampToValueAtTime(0.08, now + 0.002);
    wg.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    whine.connect(wg);
    wg.connect(out);
    whine.start(now);
    whine.stop(now + 0.18);
  }

  /** Dull stony thud + chip crumble when a bullet hits concrete or plaster. */
  public playImpactConcrete(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.012;
    const out = this.getOutputNode(ctx);
    const pitchVar = 0.9 + Math.random() * 0.2;

    const thud = ctx.createOscillator();
    const tg = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145 * pitchVar, now);
    thud.frequency.exponentialRampToValueAtTime(48 * pitchVar, now + 0.075);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.exponentialRampToValueAtTime(0.24, now + 0.003);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    thud.connect(tg);
    tg.connect(out);
    thud.start(now);
    thud.stop(now + 0.095);

    if (this.noiseBuffer) {
      const chip = ctx.createBufferSource();
      chip.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(980 * pitchVar, now);
      bp.Q.value = 1.6;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.exponentialRampToValueAtTime(0.18, now + 0.003);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      chip.connect(bp);
      bp.connect(cg);
      cg.connect(out);
      chip.start(now, Math.random() * 0.14, 0.09);
    }
  }

  /** Crisp pane crack + high glassy ping when a bullet punctures a window or mirror. */
  public playImpactGlass(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + 0.01;
    const out = this.getOutputNode(ctx);

    if (this.noiseBuffer) {
      const snap = ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(3200, now);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.exponentialRampToValueAtTime(0.24, now + 0.002);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      snap.connect(hp);
      hp.connect(sg);
      sg.connect(out);
      snap.start(now, Math.random() * 0.12, 0.1);
    }

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.022 + Math.random() * 0.015;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const freq = 3400 + Math.random() * 2600;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.09);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.065 - i * 0.014, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.11);
    }
  }

  /** Stores raw Glass.mp3 bytes preloaded during startup without touching AudioContext. */
  public setGlassShatterRawBuffer(buf: ArrayBuffer): void {
    if (this.glassShatterDisposed || this.glassShatterBuffer) return;
    this.glassShatterRawBuffer = buf;
    if (this.ctx) {
      this.decodeGlassShatterIfReady(this.ctx);
    }
  }

  private decodeGlassShatterIfReady(ctx: AudioContext): void {
    if (
      this.glassShatterDisposed ||
      this.glassShatterBuffer ||
      this.glassShatterDecoding ||
      !this.glassShatterRawBuffer
    ) {
      return;
    }
    const raw = this.glassShatterRawBuffer;
    this.glassShatterDecoding = true;
    try {
      const maybePromise = ctx.decodeAudioData(
        raw,
        (decoded) => {
          this.glassShatterDecoding = false;
          this.glassShatterRawBuffer = null;
          if (!this.glassShatterDisposed) {
            this.glassShatterBuffer = decoded;
          }
        },
        () => {
          this.glassShatterDecoding = false;
          this.glassShatterRawBuffer = null;
        },
      );
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          this.glassShatterDecoding = false;
          this.glassShatterRawBuffer = null;
        });
      }
    } catch {
      this.glassShatterDecoding = false;
      this.glassShatterRawBuffer = null;
    }
  }

  private playGlassShatterSample(gainValue: number, playbackRate: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.decodeGlassShatterIfReady(ctx);
    if (!this.glassShatterBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.glassShatterBuffer;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = gainValue;

    src.connect(gain);
    gain.connect(this.getOutputNode(ctx));
    src.start(ctx.currentTime + 0.005);
  }

  /** Plays decoded Glass.mp3 sample (slightly attenuated) when the living room bottle shatters. */
  public playGlassShatter(): void {
    this.playGlassShatterSample(0.42, 0.98 + Math.random() * 0.05);
  }

  /** Plays decoded Glass.mp3 sample (slightly attenuated) when the living room jug/vase shatters. */
  public playCeramicShatter(): void {
    this.playGlassShatterSample(0.4, 0.93 + Math.random() * 0.04);
  }

  /** Soft quick puff when a shot candle flame is snuffed out. */
  public playCandleSnuff(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime + 0.01;
    const out = this.getOutputNode(ctx);
    const puff = ctx.createBufferSource();
    puff.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.16);
    bp.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    puff.connect(bp);
    bp.connect(g);
    g.connect(out);
    puff.start(now, Math.random() * 0.12, 0.2);
  }

  /** Soft match strike & warm flare puff when placing and relighting a candle. */
  public playCandleRelight(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const out = this.getOutputNode(ctx);

    const strike = ctx.createBufferSource();
    strike.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, now);
    bp.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    bp.Q.value = 1.3;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.exponentialRampToValueAtTime(0.11, now + 0.018);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    strike.connect(bp);
    bp.connect(sg);
    sg.connect(out);
    strike.start(now, Math.random() * 0.1, 0.19);

    const flare = ctx.createBufferSource();
    flare.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now + 0.06);
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, now + 0.06);
    fg.gain.exponentialRampToValueAtTime(0.12, now + 0.11);
    fg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    flare.connect(lp);
    lp.connect(fg);
    fg.connect(out);
    flare.start(now + 0.06, Math.random() * 0.12, 0.24);
  }

  /** Stores raw Panting.mp3 bytes preloaded during startup without touching AudioContext. */
  public setPantingRawBuffer(buf: ArrayBuffer): void {
    if (this.pantingDisposed || this.pantingBuffer) return;
    this.pantingRawBuffer = buf;
    if (this.ctx) {
      this.decodePantingIfReady(this.ctx);
    }
  }

  private decodePantingIfReady(ctx: AudioContext): void {
    if (this.pantingDisposed || this.pantingBuffer || this.pantingDecoding || !this.pantingRawBuffer) {
      return;
    }
    const raw = this.pantingRawBuffer;
    this.pantingDecoding = true;
    try {
      const maybePromise = ctx.decodeAudioData(
        raw,
        (decoded) => {
          this.pantingDecoding = false;
          this.pantingRawBuffer = null;
          if (!this.pantingDisposed) {
            this.pantingBuffer = decoded;
          }
        },
        () => {
          this.pantingDecoding = false;
          this.pantingRawBuffer = null;
        },
      );
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          this.pantingDecoding = false;
          this.pantingRawBuffer = null;
        });
      }
    } catch {
      this.pantingDecoding = false;
      this.pantingRawBuffer = null;
    }
  }

  private ensureBreathBus(ctx: AudioContext): GainNode {
    if (!this.breathBus) {
      const bus = ctx.createGain();
      bus.gain.value = 0;
      bus.connect(this.getOutputNode(ctx));
      this.breathBus = bus;
    }
    return this.breathBus;
  }

  private stopPantingSource(): void {
    const src = this.pantingSource;
    this.pantingSource = null;
    this.pantingActive = false;
    this.pantingLastGain = -1;
    this.pantingLastRate = -1;
    if (src) {
      src.onended = null;
      try {
        src.stop();
      } catch {
        // Already stopped
      }
      try {
        src.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    }
  }

  /**
   * Loops the decoded Panting.mp3 sample strictly via Web Audio API when stamina
   * drops below 50%, with smooth fade-in/out, subtle tempo shift, anti-duplicate
   * single-source guard, and optional pause/peephole suppression.
   */
  public updateFatigueBreathing(
    dt: number,
    stamina: number,
    maxStamina = STAMINA_MAX,
    isSprinting = false,
    suppressed = false,
  ): void {
    const safeDt = Math.max(0, Math.min(0.1, dt));
    const params = computeFatigueBreathParams(stamina, maxStamina, isSprinting);

    if (!this.enabled || suppressed || !params.active) {
      if (this.pantingActive) {
        this.pantingActive = false;
        this.pantingFadeOutSec = 0;
        this.pantingLastGain = 0;
        if (this.ctx && this.breathBus) {
          const now = this.ctx.currentTime;
          this.breathBus.gain.cancelScheduledValues(now);
          this.breathBus.gain.setTargetAtTime(0, now, 0.3);
        }
      }
      if (this.pantingSource) {
        this.pantingFadeOutSec += safeDt;
        if (this.pantingFadeOutSec >= 1.15) {
          this.stopPantingSource();
        }
      }
      return;
    }

    this.pantingFadeOutSec = 0;

    // Do not try to create AudioContext before first user gesture
    if (!this.ctx || this.ctx.state !== 'running') {
      return;
    }

    this.decodePantingIfReady(this.ctx);
    if (!this.pantingBuffer) {
      return;
    }

    const bus = this.ensureBreathBus(this.ctx);
    const now = this.ctx.currentTime;

    const pct = maxStamina > 0 ? Math.max(0, Math.min(100, (stamina / maxStamina) * 100)) : 0;
    const fatigue = Math.max(0, Math.min(1, (50 - pct) / 50));
    const targetGain = Math.min(
      0.28,
      (0.025 + Math.pow(fatigue, 1.35) * 0.255) * (isSprinting ? 1.0 : 0.92),
    );
    const targetRate = 0.95 + fatigue * 0.1;

    // Strict single-source guard: never spawn overlapping panting loops
    if (!this.pantingSource) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pantingBuffer;
      src.loop = true;
      src.playbackRate.value = targetRate;
      src.connect(bus);
      src.onended = () => {
        if (this.pantingSource === src) {
          this.pantingSource = null;
          this.pantingActive = false;
        }
      };
      this.pantingSource = src;
      this.pantingLastRate = targetRate;
      try {
        src.start(0);
      } catch {
        this.stopPantingSource();
        return;
      }
    }

    if (!this.pantingActive) {
      this.pantingActive = true;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setTargetAtTime(targetGain, now, 0.16);
      this.pantingLastGain = targetGain;
    } else if (Math.abs(targetGain - this.pantingLastGain) > 0.004) {
      bus.gain.setTargetAtTime(targetGain, now, 0.16);
      this.pantingLastGain = targetGain;
    }

    if (this.pantingSource && Math.abs(targetRate - this.pantingLastRate) > 0.003) {
      this.pantingSource.playbackRate.setTargetAtTime(targetRate, now, 0.12);
      this.pantingLastRate = targetRate;
    }
  }

  /** Pressurized gas leak hiss escaping a punctured stairwell pipe or radiator (~2s, zero extra buffers). */
  public playGasLeakHiss(durationSec = 2.0, pressure = 1.0): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = Math.max(0.4, Math.min(3.0, durationSec));
    const p = Math.max(0.35, Math.min(1.0, pressure));
    const output = this.getOutputNode(ctx);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1600, now);
    hp.frequency.exponentialRampToValueAtTime(1050, now + dur);

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 * (0.85 + 0.15 * p), now);
    bp.frequency.exponentialRampToValueAtTime(2050, now + dur);
    bp.Q.value = 1.15;

    const gain = ctx.createGain();
    const peak = 0.22 * p;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.045);
    gain.gain.setValueAtTime(peak * 0.84, now + dur * 0.56);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(gain);
    gain.connect(output);

    src.start(now, Math.random() * Math.max(0.01, this.noiseBuffer.duration - 0.02));
    src.stop(now + dur + 0.05);
  }

  /** Quiet muffled brass peephole shutter click when leaning in. */
  public playPeepholeEnter(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const output = this.getOutputNode(ctx);

    // Subtle brass latch tick
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    src.connect(bp);
    bp.connect(g);
    g.connect(output);
    src.start(now, 0.02, 0.09);

    // Soft low close-in thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(98, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.08, now + 0.014);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(og);
    og.connect(output);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /** Softer click when pulling back from the peephole. */
  public playPeepholeExit(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const output = this.getOutputNode(ctx);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1120, now);
    bp.Q.value = 2.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.075, now + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    src.connect(bp);
    bp.connect(g);
    g.connect(output);
    src.start(now, 0.05, 0.08);
  }

  /** Low oppressive muffled hum + faint heavy breathing behind the door during Phase 1 cover. */
  public playPeepholePresenceDrone(durationSec = 2.6): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.brownNoiseBuffer) return;

    const now = ctx.currentTime;
    const dur = Math.max(1.0, Math.min(4.0, durationSec));
    const output = this.getOutputNode(ctx);

    // Muffled low-frequency tension drone
    const drone = ctx.createOscillator();
    drone.type = 'triangle';
    drone.frequency.setValueAtTime(48, now);
    drone.frequency.linearRampToValueAtTime(41, now + dur);
    const dlp = ctx.createBiquadFilter();
    dlp.type = 'lowpass';
    dlp.frequency.value = 115;
    const dg = ctx.createGain();
    dg.gain.setValueAtTime(0.0001, now);
    dg.gain.exponentialRampToValueAtTime(0.11, now + 0.35);
    dg.gain.setValueAtTime(0.095, now + dur * 0.72);
    dg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    drone.connect(dlp);
    dlp.connect(dg);
    dg.connect(output);
    drone.start(now);
    drone.stop(now + dur + 0.08);

    // Faint slow muffled breath pressed near the outside of the door
    const breath = ctx.createBufferSource();
    breath.buffer = this.brownNoiseBuffer;
    breath.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(290, now);
    bp.Q.value = 1.6;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, now);
    bg.gain.exponentialRampToValueAtTime(0.14, now + 0.55);
    bg.gain.exponentialRampToValueAtTime(0.035, now + 1.25);
    bg.gain.exponentialRampToValueAtTime(0.15, now + 1.9);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    breath.connect(bp);
    bp.connect(bg);
    bg.connect(output);
    breath.start(now, Math.random() * 1.2);
    breath.stop(now + dur + 0.08);
  }

  /** Subtle muffled shuffling step receding behind the door frame during Phase 2 retreat. */
  public playPeepholeRetreatShuffle(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.brownNoiseBuffer) return;

    const now = ctx.currentTime;
    const output = this.getOutputNode(ctx);

    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.52;
      const src = ctx.createBufferSource();
      src.buffer = this.brownNoiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 420 : 340, start);
      bp.frequency.exponentialRampToValueAtTime(190, start + 0.28);
      bp.Q.value = 1.3;
      const g = ctx.createGain();
      const peak = i === 0 ? 0.13 : 0.075;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(peak, start + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
      src.connect(bp);
      bp.connect(g);
      g.connect(output);
      src.start(start, 0.2 + i * 0.4, 0.36);
    }
  }

  /** Distant muffled metallic creak / step echo for random peephole flicker event. */
  public playPeepholeDistantCreak(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const output = this.getOutputNode(ctx);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(158, now + 0.55);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.Q.value = 4.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.048, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(bp);
    bp.connect(g);
    g.connect(output);
    osc.start(now);
    osc.stop(now + 0.7);
  }

  public dispose(): void {
    try {
      this.ambienceSource?.stop();
      this.ambienceLfo?.stop();
    } catch {
      // Already stopped
    }
    this.ambienceSource = null;
    this.ambienceLfo = null;
    if (this.ambienceGain) {
      this.ambienceGain.disconnect();
      this.ambienceGain = null;
    }
    if (this.gunshotComp) {
      this.gunshotComp.disconnect();
      this.gunshotComp = null;
    }
    if (this.gunshotOut) {
      this.gunshotOut.disconnect();
      this.gunshotOut = null;
    }
    this.gunshotAptBuffers = [];
    this.gunshotStairBuffers = [];
    this.pantingDisposed = true;
    this.stopPantingSource();
    if (this.breathBus) {
      this.breathBus.disconnect();
      this.breathBus = null;
    }
    this.pantingRawBuffer = null;
    this.pantingBuffer = null;
    this.glassShatterDisposed = true;
    this.glassShatterRawBuffer = null;
    this.glassShatterBuffer = null;
    if (this.masterGain) {
      this.masterGain.disconnect();
      this.masterGain = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
