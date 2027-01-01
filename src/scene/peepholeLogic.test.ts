import test from 'node:test';
import assert from 'node:assert/strict';
import {
  beginPeepholeSession,
  canShowPeepholeButton,
  clampPeepholePan,
  createPeepholeEventState,
  KNOCKS_COVER_DURATION_SEC,
  KNOCKS_PEEPHOLE_WINDOW_SEC,
  KNOCKS_RETREAT_DURATION_SEC,
  openKnocksPeepholeWindow,
  PEEPHOLE_MAX_PAN_PITCH_RAD,
  PEEPHOLE_MAX_PAN_YAW_RAD,
  PEEPHOLE_RANDOM_COOLDOWN_SEC,
  stepPeepholeEvent,
} from './peepholeLogic.ts';

test('canShowPeepholeButton shows strictly inside apartment with closed door and never from stairwell', () => {
  const base = {
    playerX: 0,
    playerY: 0,
    playerZ: 3.3,
    camFwdX: 0,
    camFwdY: 0,
    camFwdZ: 1,
    peepholeWorldX: 0,
    peepholeWorldY: 1.56,
    peepholeWorldZ: 4.52,
    doorOpen: false,
    doorAnimating: false,
    doorAngle: 0,
    inPeepholeMode: false,
  };

  const ok = canShowPeepholeButton(base);
  assert.equal(ok.visible, true);
  assert.ok(ok.opacity > 0.7);

  // Blocked from stairwell side
  assert.equal(canShowPeepholeButton({ ...base, playerZ: 5.5, camFwdZ: -1 }).visible, false);
  // Blocked when door open or animating
  assert.equal(canShowPeepholeButton({ ...base, doorOpen: true }).visible, false);
  assert.equal(canShowPeepholeButton({ ...base, doorAnimating: true }).visible, false);
  assert.equal(canShowPeepholeButton({ ...base, doorAngle: -0.2 }).visible, false);
  // Blocked when already peering
  assert.equal(canShowPeepholeButton({ ...base, inPeepholeMode: true }).visible, false);
  // Blocked when too far or looking away
  assert.equal(canShowPeepholeButton({ ...base, playerZ: 1.8 }).visible, false);
  assert.equal(canShowPeepholeButton({ ...base, camFwdZ: -1 }).visible, false);
});

test('clampPeepholePan clamps strictly within +-12 deg yaw and +-8 deg pitch', () => {
  const clamped = clampPeepholePan(1.0, -1.0);
  assert.equal(clamped.panYaw, PEEPHOLE_MAX_PAN_YAW_RAD);
  assert.equal(clamped.panPitch, -PEEPHOLE_MAX_PAN_PITCH_RAD);
});

test('one-time 15s post-7-knocks event covers lens, retreats away, and never repeats', () => {
  const state = createPeepholeEventState();
  openKnocksPeepholeWindow(state, 240);

  const started = beginPeepholeSession(state, 245, () => 0.9);
  assert.equal(started.triggeredKnocksEvent, true);
  assert.equal(started.triggeredKind, 'knocks_cover');
  assert.equal(state.hasSeenKnocksPeepholeEvent, true);

  let vis = stepPeepholeEvent(state, 0.05);
  assert.equal(vis.coverVisible, true);
  assert.ok(vis.coverOpacity > 0.95);

  // Advance past Phase 1 cover
  let sawRetreat = false;
  for (let i = 0; i < Math.ceil(KNOCKS_COVER_DURATION_SEC / 0.04) + 2; i++) {
    vis = stepPeepholeEvent(state, 0.04);
    if (vis.justStartedRetreat) sawRetreat = true;
  }
  assert.equal(sawRetreat, true);
  assert.equal(state.activeKind, 'knocks_retreat');

  // Advance through Phase 2 retreat until cleanly gone
  let maxOffset = 0;
  for (let i = 0; i < Math.ceil(KNOCKS_RETREAT_DURATION_SEC / 0.04) + 4; i++) {
    vis = stepPeepholeEvent(state, 0.04);
    maxOffset = Math.max(maxOffset, Math.abs(vis.coverOffsetX));
  }
  assert.ok(maxOffset > 1.2, `Expected shadow to slide out past frame, got ${maxOffset}`);
  assert.equal(vis.coverVisible, false);
  assert.equal(state.activeKind, 'none');

  // Second attempt inside window must NOT repeat
  const second = beginPeepholeSession(state, 248, () => 0.01);
  assert.equal(second.triggeredKnocksEvent, false);
});

test('missed 15s post-7-knocks window expires silently without triggering cover event', () => {
  const state = createPeepholeEventState();
  openKnocksPeepholeWindow(state, 240);

  const late = beginPeepholeSession(state, 240 + KNOCKS_PEEPHOLE_WINDOW_SEC + 1, () => 0.99);
  assert.equal(late.triggeredKnocksEvent, false);
  assert.equal(state.hasSeenKnocksPeepholeEvent, true);
});

test('random peephole micro-events honor chance and cooldown', () => {
  const state = createPeepholeEventState();
  const r1 = beginPeepholeSession(state, 30, () => 0.1);
  assert.ok(r1.triggeredKind === 'random_shadow_wait' || r1.triggeredKind === 'random_flicker_wait');

  // Too soon -> blocked by cooldown
  const r2 = beginPeepholeSession(state, 30 + PEEPHOLE_RANDOM_COOLDOWN_SEC - 5, () => 0.01);
  assert.equal(r2.triggeredKind, 'none');

  // After cooldown -> allowed
  const r3 = beginPeepholeSession(state, 30 + PEEPHOLE_RANDOM_COOLDOWN_SEC + 1, () => 0.05);
  assert.ok(r3.triggeredKind === 'random_shadow_wait' || r3.triggeredKind === 'random_flicker_wait');
});
