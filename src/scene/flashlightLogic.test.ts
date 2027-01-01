import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BATTERY_FULL_DURATION_SECONDS,
  computeNormalizedModelTransform,
  formatCalibrationSnippet,
  isGlbMagicHeader,
  sanitizeCalibration,
  stepFlashlightBattery,
  TARGET_FLASHLIGHT_MAX_DIM,
} from './flashlightLogic';

test('battery drains steadily and shuts off at 0%', () => {
  const mid = stepFlashlightBattery(100, true, BATTERY_FULL_DURATION_SECONDS / 2, 1.0);
  assert.ok(Math.abs(mid.battery - 50) < 0.001);
  assert.equal(mid.isOn, true);
  assert.equal(mid.beamFactor, 1);
  assert.equal(mid.isLowFlickering, false);

  const afterThreeSec = stepFlashlightBattery(100, true, 3, 1.0);
  assert.ok(Math.abs(afterThreeSec.battery - 99) < 0.001, `expected 99% after 3s, got ${afterThreeSec.battery}`);

  const empty = stepFlashlightBattery(1, true, 5, 2.0);
  assert.equal(empty.battery, 0);
  assert.equal(empty.isOn, false);
  assert.equal(empty.beamFactor, 0);
});

test('flashlight stays full charge when turned off', () => {
  const state = stepFlashlightBattery(64, false, 15, 3.0);
  assert.equal(state.battery, 64);
  assert.equal(state.isOn, false);
  assert.equal(state.beamFactor, 0);
});

test('low battery below 20% dims and triggers flicker flag', () => {
  let sawDim = false;
  for (let i = 0; i < 60; i++) {
    const s = stepFlashlightBattery(12, true, 0, i * 0.13);
    assert.equal(s.isLowFlickering, true);
    assert.ok(s.beamFactor > 0 && s.beamFactor <= 1);
    if (s.beamFactor < 0.7) sawDim = true;
  }
  assert.equal(sawDim, true);
});

test('GLB normalization scales max dimension to 0.28m and centers pivot', () => {
  const t = computeNormalizedModelTransform(
    { x: 2.8, y: 0.7, z: 1.4 },
    { x: 1.0, y: -2.0, z: 0.5 },
  );
  assert.ok(Math.abs(t.scale - TARGET_FLASHLIGHT_MAX_DIM / 2.8) < 1e-6);
  assert.ok(Math.abs(t.offsetX - -0.1) < 1e-6);
  assert.ok(Math.abs(t.offsetY - 0.2) < 1e-6);
  assert.ok(Math.abs(t.offsetZ - -0.05) < 1e-6);
});

test('GLB magic header validator accepts real glTF header and rejects HTML fallback', () => {
  const glb = new Uint8Array(16);
  glb[0] = 0x67; // g
  glb[1] = 0x6c; // l
  glb[2] = 0x54; // T
  glb[3] = 0x46; // F
  assert.equal(isGlbMagicHeader(glb.buffer), true);

  const html = new TextEncoder().encode('<!doctype html><html></html>');
  assert.equal(isGlbMagicHeader(html.buffer), false);
});

test('calibration snippet formats JSON cleanly', () => {
  const text = formatCalibrationSnippet({
    posX: 0.21456,
    posY: -0.24,
    posZ: -0.44,
    rotX: 3.12,
    rotY: -4.0,
    rotZ: 0,
    scale: 1.052,
  });
  const parsed = JSON.parse(text);
  assert.equal(parsed.posX, 0.215);
  assert.equal(parsed.rotX, 3.1);
  assert.equal(parsed.scale, 1.052);
});

test('sanitizeCalibration clamps out-of-range values and restores defaults on invalid fields', () => {
  const defaults = {
    posX: 0.09,
    posY: -0.22,
    posZ: -0.45,
    rotX: 5,
    rotY: 9,
    rotZ: -5,
    scale: 0.88,
  };
  const sanitized = sanitizeCalibration(
    { posX: 99, posY: 'bad', posZ: -0.5, rotX: -200, rotY: 45, rotZ: NaN, scale: 0.1 },
    defaults,
  );
  assert.equal(sanitized.posX, 0.6);
  assert.equal(sanitized.posY, -0.22);
  assert.equal(sanitized.posZ, -0.5);
  assert.equal(sanitized.rotX, -180);
  assert.equal(sanitized.rotY, 45);
  assert.equal(sanitized.rotZ, -5);
  assert.equal(sanitized.scale, 0.3);
  assert.deepEqual(sanitizeCalibration(null, defaults), defaults);
});
