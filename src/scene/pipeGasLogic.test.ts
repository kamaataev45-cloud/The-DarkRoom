import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateGasJet,
  classifyPressurizedUnitId,
  computeGasJetEnvelope,
  createGasJetPool,
  createPressurizedHitTracker,
  GAS_JET_DURATION_SEC,
  GAS_MAX_SHOTS_PER_UNIT,
  GAS_PARTICLES_PER_JET,
  registerPressurizedHit,
  stepGasJetPool,
} from './pipeGasLogic.ts';

test('classifyPressurizedUnitId separates pipes, mid-landing radiators, and lobby radiator', () => {
  assert.equal(classifyPressurizedUnitId({ x: -2.08, y: -5.3, z: 4.9 }), 'rad_f1_lobby');
  assert.equal(classifyPressurizedUnitId({ x: -1.8, y: 5.4, z: 11.3 }), 'pipe_l_f4');
  assert.equal(classifyPressurizedUnitId({ x: 1.8, y: -4.2, z: 11.3 }), 'pipe_r_f1');
  assert.equal(classifyPressurizedUnitId({ x: 0.05, y: 1.94, z: 11.24 }), 'rad_m3');
  assert.equal(classifyPressurizedUnitId({ x: 0.0, y: 4.95, z: 11.26 }), 'rad_m4');
});

test('registerPressurizedHit depletes each pipe or radiator after 3 shots independently', () => {
  const tracker = createPressurizedHitTracker();

  const h1 = registerPressurizedHit(tracker, 'rad_m3', GAS_MAX_SHOTS_PER_UNIT);
  const h2 = registerPressurizedHit(tracker, 'rad_m3', GAS_MAX_SHOTS_PER_UNIT);
  const h3 = registerPressurizedHit(tracker, 'rad_m3', GAS_MAX_SHOTS_PER_UNIT);
  const h4 = registerPressurizedHit(tracker, 'rad_m3', GAS_MAX_SHOTS_PER_UNIT);

  assert.equal(h1.allowed, true);
  assert.equal(h1.depletedNow, false);
  assert.equal(h2.allowed, true);
  assert.equal(h2.pressure < h1.pressure, true);
  assert.equal(h3.allowed, true);
  assert.equal(h3.depletedNow, true);
  assert.equal(h4.allowed, false);
  assert.equal(h4.pressure, 0);

  const other = registerPressurizedHit(tracker, 'pipe_l_f4', GAS_MAX_SHOTS_PER_UNIT);
  assert.equal(other.allowed, true);
  assert.equal(other.shotIndex, 1);
  assert.equal(other.pressure, 1.0);
});

test('gas jet pool expands along hit normal for ~2 seconds and cleanly disables when finished', () => {
  assert.equal(computeGasJetEnvelope(0, GAS_JET_DURATION_SEC), 0);
  assert.ok(computeGasJetEnvelope(0.25, GAS_JET_DURATION_SEC) > 0.8);
  assert.equal(computeGasJetEnvelope(GAS_JET_DURATION_SEC, GAS_JET_DURATION_SEC), 0);

  const pool = createGasJetPool();
  const slotIdx = activateGasJet(
    pool,
    { x: 0, y: 1.94, z: 11.2 },
    { x: 0, y: 0, z: -1 },
    1.0,
    GAS_JET_DURATION_SEC,
  );
  assert.equal(pool.anyVisible, true);

  let maxDist = 0;
  for (let i = 0; i < 40; i++) {
    stepGasJetPool(pool, 0.02);
    for (let p = 0; p < GAS_PARTICLES_PER_JET; p++) {
      const idx = (slotIdx * GAS_PARTICLES_PER_JET + p) * 3;
      if (pool.alphas[slotIdx * GAS_PARTICLES_PER_JET + p] > 0.01) {
        maxDist = Math.max(maxDist, 11.2 - pool.positions[idx + 2]);
      }
    }
  }
  assert.ok(maxDist > 0.35, `Expected jet to travel forward, got ${maxDist}`);

  let visible = true;
  for (let i = 0; i < 120; i++) {
    visible = stepGasJetPool(pool, 0.03);
  }
  assert.equal(visible, false);
  assert.equal(pool.anyVisible, false);
});
