import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canShowHeadlampPickup,
  getBatteryTierColor,
  HEADLAMP_NAIL_SPEC,
  stepHeadlampBattery,
} from './headlampLogic';

test('headlamp battery drains independently while on and shuts off cleanly at 0%', () => {
  const off = stepHeadlampBattery(80, false, 10);
  assert.equal(off.battery, 80);
  assert.equal(off.isOn, false);
  assert.equal(off.beamFactor, 0);

  const on = stepHeadlampBattery(100, true, 10);
  assert.ok(on.battery < 100 && on.battery > 90);
  assert.equal(on.isOn, true);
  assert.equal(on.beamFactor, 1);

  const empty = stepHeadlampBattery(0.5, true, 10);
  assert.equal(empty.battery, 0);
  assert.equal(empty.isOn, false);
  assert.equal(empty.beamFactor, 0);
});

test('canShowHeadlampPickup gates strictly by floor 5, distance, facing yaw, loaded, and collected state', () => {
  const nx = HEADLAMP_NAIL_SPEC.x;
  const nz = HEADLAMP_NAIL_SPEC.wallZ;

  // Standing 0.9m south of the north wall facing north (yaw = 0)
  assert.equal(canShowHeadlampPickup(nx, 6.0, nz + 0.9, 0, false, true), true);

  // Already picked up or model not loaded
  assert.equal(canShowHeadlampPickup(nx, 6.0, nz + 0.9, 0, true, true), false);
  assert.equal(canShowHeadlampPickup(nx, 6.0, nz + 0.9, 0, false, false), false);

  // Wrong floor
  assert.equal(canShowHeadlampPickup(nx, 3.0, nz + 0.9, 0, false, true), false);
  assert.equal(canShowHeadlampPickup(nx, 0.0, nz + 0.9, 0, false, true), false);

  // Too far away
  assert.equal(canShowHeadlampPickup(nx, 6.0, nz + 2.2, 0, false, true), false);

  // Facing away (south, yaw = PI)
  assert.equal(canShowHeadlampPickup(nx, 6.0, nz + 0.9, Math.PI, false, true), false);
});

test('getBatteryTierColor maps 60-100 green, 21-59 yellow, 0-20 red', () => {
  assert.equal(getBatteryTierColor(100), '#4ade80');
  assert.equal(getBatteryTierColor(60), '#4ade80');
  assert.equal(getBatteryTierColor(59), '#facc15');
  assert.equal(getBatteryTierColor(21), '#facc15');
  assert.equal(getBatteryTierColor(20), '#f87171');
  assert.equal(getBatteryTierColor(0), '#f87171');
});
