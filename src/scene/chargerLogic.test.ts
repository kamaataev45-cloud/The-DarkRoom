import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canShowChargerInteract,
  CHARGER_CHARGE_DURATION_SEC,
  CHARGER_HINT_DURATION_SEC,
  CHARGER_SPEC,
  createInitialChargerState,
  shouldTriggerChargerHint,
  stepChargerState,
} from './chargerLogic';

test('one-time charger hint triggers once on Floor 5 proximity and never again after dismissal/expiry', () => {
  const state = createInitialChargerState();
  const cx = CHARGER_SPEC.x;
  const cz = CHARGER_SPEC.wallZ;

  // Wrong floor or too far
  assert.equal(shouldTriggerChargerHint(cx, 3.0, cz + 1.0, state, true), false);
  assert.equal(shouldTriggerChargerHint(cx, 6.0, cz + 3.0, state, true), false);
  assert.equal(shouldTriggerChargerHint(cx, 6.0, cz + 1.5, state, false), false);

  // First approach on Floor 5
  assert.equal(shouldTriggerChargerHint(cx, 6.0, cz + 2.0, state, true), true);

  // After flag is set, never triggers again even when standing close
  const seen = { ...state, hasSeenHint: true, hintRemainingSec: CHARGER_HINT_DURATION_SEC };
  assert.equal(shouldTriggerChargerHint(cx, 6.0, cz + 1.0, seen, true), false);

  const expired = stepChargerState(seen, CHARGER_HINT_DURATION_SEC + 0.5);
  assert.equal(expired.hintVisible, false);
  assert.equal(shouldTriggerChargerHint(cx, 6.0, cz + 1.0, expired.state, true), false);
});

test('canShowChargerInteract gates by Floor 5, distance, facing cone, loaded, and busy state', () => {
  const cx = CHARGER_SPEC.x;
  const cz = CHARGER_SPEC.wallZ;

  assert.equal(canShowChargerInteract(cx, 6.0, cz + 1.0, 0, false, true), true);
  assert.equal(canShowChargerInteract(cx, 6.0, cz + 1.0, 0, true, true), false);
  assert.equal(canShowChargerInteract(cx, 6.0, cz + 1.0, 0, false, false), false);
  assert.equal(canShowChargerInteract(cx, 3.0, cz + 1.0, 0, false, true), false);
  assert.equal(canShowChargerInteract(cx, 6.0, cz + 2.1, 0, false, true), false);
  assert.equal(canShowChargerInteract(cx, 6.0, cz + 1.0, Math.PI, false, true), false);
});

test('10-second charging timer counts down smoothly and reports only the selected target on completion', () => {
  const start = {
    ...createInitialChargerState(),
    isCharging: true,
    target: 'headlamp' as const,
    chargeRemainingSec: CHARGER_CHARGE_DURATION_SEC,
  };

  const mid = stepChargerState(start, 4.2);
  assert.equal(mid.state.isCharging, true);
  assert.equal(mid.completedTarget, null);
  assert.equal(mid.displaySeconds, 6);

  const done = stepChargerState(mid.state, 6.0);
  assert.equal(done.state.isCharging, false);
  assert.equal(done.state.target, null);
  assert.equal(done.completedTarget, 'headlamp');
  assert.equal(done.displaySeconds, 0);
});
