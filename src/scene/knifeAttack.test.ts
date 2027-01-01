import assert from 'node:assert/strict';
import test from 'node:test';
import {
  beginKnifeAttack,
  cancelKnifeAttack,
  createInitialKnifeAttackState,
  getKnifeAttackDuration,
  pickRandomKnifeAttack,
  stepKnifeAttack,
} from './knifeAttack';

test('pickRandomKnifeAttack selects slash and thrust based on rng', () => {
  assert.equal(pickRandomKnifeAttack(() => 0.1), 'slash');
  assert.equal(pickRandomKnifeAttack(() => 0.49), 'slash');
  assert.equal(pickRandomKnifeAttack(() => 0.5), 'thrust');
  assert.equal(pickRandomKnifeAttack(() => 0.92), 'thrust');
});

test('beginKnifeAttack triggers once, blocks spam mid-swing, and cancels cleanly', () => {
  const initial = createInitialKnifeAttackState();
  assert.equal(initial.active, false);

  const started = beginKnifeAttack(initial, () => 0.2);
  assert.equal(started.didStart, true);
  assert.equal(started.state.active, true);
  assert.equal(started.state.type, 'slash');

  // Calling again mid-animation must be ignored
  const spam = beginKnifeAttack(started.state, () => 0.9);
  assert.equal(spam.didStart, false);
  assert.equal(spam.state.type, 'slash');

  const cancelled = cancelKnifeAttack(started.state);
  assert.equal(cancelled.active, false);
  assert.equal(cancelled.elapsed, 0);
});

test('slash attack sweeps across center with wrist flick, keeps elbow grounded, fires apex once, and returns to zero', () => {
  let state = beginKnifeAttack(createInitialKnifeAttackState(), () => 0.1).state;
  const duration = getKnifeAttackDuration('slash');
  let minX = 0;
  let maxTwist = 0;
  let minWristY = 0;
  let maxAbsRootRot = 0;
  let apexCount = 0;

  const dt = 0.016;
  for (let i = 0; i < 60 && state.active; i++) {
    const res = stepKnifeAttack(state, dt);
    state = res.state;
    minX = Math.min(minX, res.posOffset[0]);
    maxTwist = Math.max(maxTwist, res.twistDeltaDeg);
    minWristY = Math.min(minWristY, res.wristDeltaDeg[1]);
    maxAbsRootRot = Math.max(
      maxAbsRootRot,
      Math.abs(res.rotOffsetDeg[0]),
      Math.abs(res.rotOffsetDeg[1]),
      Math.abs(res.rotOffsetDeg[2]),
    );
    if (res.didHitApex) apexCount++;
    if (!state.active) {
      assert.deepEqual(res.posOffset, [0, 0, 0]);
      assert.deepEqual(res.rotOffsetDeg, [0, 0, 0]);
      assert.deepEqual(res.wristDeltaDeg, [0, 0, 0]);
      assert.equal(res.twistDeltaDeg, 0);
    }
  }

  assert.ok(duration >= 0.35 && duration <= 0.6);
  assert.equal(state.active, false);
  assert.equal(apexCount, 1);
  assert.ok(minX < -0.05, `Expected clear leftward slash sweep, got minX=${minX}`);
  assert.ok(maxTwist > 30, `Expected forehand palm/blade roll twist, got maxTwist=${maxTwist}`);
  assert.ok(minWristY < -10, `Expected wrist snap leading blade forward, got minWristY=${minWristY}`);
  assert.ok(maxAbsRootRot <= 20, `Expected grounded forearm root rotation (<=20 deg), got ${maxAbsRootRot}`);
});

test('thrust attack aims blade forward via wrist, lunges along -Z with grounded elbow, and returns to zero', () => {
  let state = beginKnifeAttack(createInitialKnifeAttackState(), () => 0.8).state;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let minWristY = 0;
  let maxAbsRootPitch = 0;
  let apexCount = 0;

  const dt = 0.016;
  for (let i = 0; i < 60 && state.active; i++) {
    const res = stepKnifeAttack(state, dt);
    state = res.state;
    minZ = Math.min(minZ, res.posOffset[2]);
    maxZ = Math.max(maxZ, res.posOffset[2]);
    minWristY = Math.min(minWristY, res.wristDeltaDeg[1]);
    maxAbsRootPitch = Math.max(maxAbsRootPitch, Math.abs(res.rotOffsetDeg[0]));
    if (res.didHitApex) apexCount++;
    if (!state.active) {
      assert.deepEqual(res.posOffset, [0, 0, 0]);
      assert.deepEqual(res.rotOffsetDeg, [0, 0, 0]);
      assert.deepEqual(res.wristDeltaDeg, [0, 0, 0]);
      assert.equal(res.twistDeltaDeg, 0);
    }
  }

  assert.equal(state.active, false);
  assert.equal(apexCount, 1);
  assert.ok(maxZ - minZ > 0.16, `Expected strong chamber-to-lunge forward thrust travel, got deltaZ=${maxZ - minZ}`);
  assert.ok(minWristY <= -55, `Expected blade aimed forward via wrist for thrust, got minWristY=${minWristY}`);
  assert.ok(maxAbsRootPitch <= 15, `Expected elbow/root kept grounded during thrust, got maxAbsRootPitch=${maxAbsRootPitch}`);
});
