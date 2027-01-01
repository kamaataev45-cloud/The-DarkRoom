import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNextScareIntervalSeconds,
  computeSpatialPan,
  didCrossFootstepTrough,
  synthesizePistolShotSamples,
} from './audioMath';

test('computeSpatialPan pans left/right relative to camera yaw', () => {
  // Facing -Z (yaw=0): source at +X is full right (+1), -X is full left (-1)
  const right = computeSpatialPan(0, 0, 0, 3, 0);
  assert.ok(right.pan > 0.99);

  const left = computeSpatialPan(0, 0, 0, -3, 0);
  assert.ok(left.pan < -0.99);

  // Facing +Z (yaw=PI, looking at entrance door): +X is now on the LEFT (-1)
  const turned = computeSpatialPan(0, 0, Math.PI, 3, 0);
  assert.ok(turned.pan < -0.99);

  // Directly behind or ahead is centered (0)
  const behind = computeSpatialPan(0, 3.8, 0, 0, 4.55);
  assert.ok(Math.abs(behind.pan) < 0.01);
});

test('computeSpatialPan attenuates gain with distance', () => {
  const close = computeSpatialPan(0, 4.0, 0, 0, 4.55);
  const far = computeSpatialPan(0, -4.5, 0, 0, 4.55);
  assert.ok(close.gain > far.gain);
  assert.ok(far.gain >= 0.18 && far.gain <= 1);
});

test('scare interval is always strictly between 120 and 180 seconds', () => {
  assert.equal(computeNextScareIntervalSeconds(0), 120);
  assert.equal(computeNextScareIntervalSeconds(0.5), 150);
  assert.equal(computeNextScareIntervalSeconds(1), 180);
});

test('didCrossFootstepTrough triggers cleanly once per bottom trough', () => {
  const trough = (3 * Math.PI) / 4;
  assert.equal(didCrossFootstepTrough(trough - 0.1, trough + 0.1), true);
  assert.equal(didCrossFootstepTrough(trough + 0.1, trough + 0.4), false);
  assert.equal(didCrossFootstepTrough(trough + Math.PI - 0.1, trough + Math.PI + 0.1), true);
  // Standing still never triggers
  assert.equal(didCrossFootstepTrough(trough, trough), false);
});

test('synthesizePistolShotSamples produces clean, punchy, echo-free waveform', () => {
  const sr = 48000;
  const rms = (buf: Float32Array, startSec: number, endSec: number) => {
    const a = Math.max(0, Math.floor(startSec * sr));
    const b = Math.min(buf.length, Math.floor(endSec * sr));
    let sum = 0;
    for (let i = a; i < b; i++) sum += buf[i] * buf[i];
    return Math.sqrt(sum / Math.max(1, b - a));
  };

  for (const inStairwell of [false, true]) {
    const buf = synthesizePistolShotSamples(sr, 0x1a2b3c4d, inStairwell);
    let peak = 0;
    let peakIdx = 0;
    for (let i = 0; i < buf.length; i++) {
      assert.ok(Number.isFinite(buf[i]));
      const abs = Math.abs(buf[i]);
      if (abs > peak) {
        peak = abs;
        peakIdx = i;
      }
    }
    assert.ok(peak >= 0.94 && peak <= 0.97);
    assert.ok(peakIdx / sr < 0.015, 'peak must arrive immediately at shot transient');
    assert.ok(Math.abs(buf[buf.length - 1]) < 0.005, 'must fade cleanly to silence');

    const early = rms(buf, 0, 0.035);
    const mid = rms(buf, 0.06, 0.12);
    const late = rms(buf, 0.16, 0.24);
    assert.ok(early > mid * 2.0, 'initial transient must dominate over body');
    assert.ok(mid > late * 2.0, 'tail must decay smoothly with no loud echo');
  }
});
