import assert from 'node:assert/strict';
import test from 'node:test';
import { buildColliders, EYE_HEIGHT, PLAYER_RADIUS } from './layout';
import { resolvePlayerCollisions } from './collision';
import {
  BREATHING_STAMINA_THRESHOLD,
  clampCeilingWithOverheadColliders,
  clampPlayerHealth,
  computeEffectiveMoveSpeed,
  computeFatigueBreathParams,
  computeRunningArmMotion,
  createInitialJumpState,
  createInitialStaminaState,
  FURNITURE_STEP_FORGIVENESS,
  getHealthTier,
  getJoystickSprintPullProgress,
  isPastJoystickSprintZone,
  JOYSTICK_OUTER_RADIUS,
  JUMP_TARGET_HEIGHT,
  resolveVerticalSupportTransition,
  sampleFurnitureSupportY,
  SPRINT_PAST_RIM_PX,
  SPRINT_SPEED_MULT,
  stepPlayerJump,
  stepPlayerStamina,
  tryStartJump,
} from './playerLogic';
import { ColliderBox } from './types';

test('player jump reaches ~0.55-0.65m cleanly, disallows double jump, and lands with dip', () => {
  let s = createInitialJumpState();
  assert.equal(s.isGrounded, true);

  const started = tryStartJump(s);
  assert.equal(started.jumped, true);
  s = started.state;
  assert.equal(s.isGrounded, false);

  // Double jump must be rejected while airborne
  const doubleTry = tryStartJump(s);
  assert.equal(doubleTry.jumped, false);

  let maxH = 0;
  let landedCount = 0;
  let minDip = 0;

  for (let i = 0; i < 120; i++) {
    const res = stepPlayerJump(s, 1 / 60, 0, EYE_HEIGHT, 2.75);
    s = res.state;
    if (s.offsetY > maxH) maxH = s.offsetY;
    if (res.justLanded) {
      landedCount++;
      assert.ok(res.landingStrength > 0.5);
    }
    if (res.cameraDipY < minDip) minDip = res.cameraDipY;
  }

  assert.ok(maxH >= 0.54 && maxH <= 0.65, `expected peak height ~0.58m, got ${maxH}`);
  assert.equal(landedCount, 1);
  assert.equal(s.isGrounded, true);
  assert.equal(s.offsetY, 0);
  assert.ok(minDip < -0.04, 'landing dip should compress camera downward');
  assert.equal(s.landTimer, 0, 'landing dip should settle back to 0');
});

test('jump clamps strictly below overhead doorway header or stairwell flight underside', () => {
  const header: ColliderBox = {
    id: 'lr_door_header',
    minX: -0.62,
    maxX: 0.62,
    minZ: -0.87,
    maxZ: -0.73,
    minY: 2.12,
    maxY: 2.75,
    kind: 'wall',
  };
  const ceil = clampCeilingWithOverheadColliders(0, -0.8, 0.28, 0, 2.75, [header]);
  assert.equal(ceil, 2.12);

  let s = tryStartJump(createInitialJumpState()).state;
  const maxAllowed = 2.12 - (EYE_HEIGHT + 0.16);
  for (let i = 0; i < 60; i++) {
    const res = stepPlayerJump(s, 1 / 60, 0, EYE_HEIGHT, ceil);
    s = res.state;
    assert.ok(s.offsetY <= maxAllowed + 1e-6, `head clipped header: ${s.offsetY} > ${maxAllowed}`);
  }
  assert.ok(JUMP_TARGET_HEIGHT > maxAllowed);
});

test('player can jump onto armchair, bed, stool, and crate while remaining blocked on floor and by tall wardrobe/railings', () => {
  const colliders = buildColliders();

  // Standing on floor: armchair (maxY=0.48) and bed (maxY=0.514) still block walking through
  const blockedArmchair = resolvePlayerCollisions({ x: 1.95, z: -3.85 }, PLAYER_RADIUS, colliders, 4, 0, 0);
  assert.ok(Math.hypot(blockedArmchair.x - 1.95, blockedArmchair.z - -3.85) > 0.2);

  // Airborne near jump peak: player smoothly clears armchair & bed tops
  const clearedArmchair = resolvePlayerCollisions(
    { x: 1.95, z: -3.85 },
    PLAYER_RADIUS,
    colliders,
    4,
    0.46,
    FURNITURE_STEP_FORGIVENESS,
  );
  assert.equal(clearedArmchair.x, 1.95);
  assert.equal(clearedArmchair.z, -3.85);

  // Support Y returns exact top heights for jumpable furniture
  assert.equal(sampleFurnitureSupportY(1.95, -3.85, PLAYER_RADIUS, 0, 0.52, colliders), 0.48);
  assert.equal(sampleFurnitureSupportY(-3.72, 2.75, PLAYER_RADIUS, 0, 0.56, colliders), 0.514);
  assert.equal(sampleFurnitureSupportY(0.45, -2.18, PLAYER_RADIUS, 0, 0.55, colliders), 0.5);
  assert.equal(sampleFurnitureSupportY(3.62, -0.02, PLAYER_RADIUS, 0, 0.58, colliders), 0.56);

  // Tall wardrobe (maxY=2.26) and walls stay blocked even at peak jump height
  const blockedWardrobe = resolvePlayerCollisions(
    { x: -2.74, z: -4.65 },
    PLAYER_RADIUS,
    colliders,
    4,
    0.58,
    FURNITURE_STEP_FORGIVENESS,
  );
  assert.ok(Math.hypot(blockedWardrobe.x - -2.74, blockedWardrobe.z - -4.65) > 0.2);

  const railing: ColliderBox = {
    id: 'sw_f5_east_rail',
    minX: 0.36,
    maxX: 1.9,
    minZ: 7.02,
    maxZ: 7.18,
    minY: 6.0,
    maxY: 7.2,
    kind: 'wall',
  };
  const blockedRail = resolvePlayerCollisions(
    { x: 1.0, z: 7.1 },
    PLAYER_RADIUS,
    [railing],
    4,
    6.58,
    FURNITURE_STEP_FORGIVENESS,
  );
  assert.ok(Math.abs(blockedRail.z - 7.1) > 0.2);

  // Stepping off the bed transitions smoothly into a gravity fall back to floor y=0
  const groundedOnBed = createInitialJumpState();
  const dropped = resolveVerticalSupportTransition(0.514, groundedOnBed, 0);
  assert.equal(dropped.groundY, 0);
  assert.equal(dropped.jumpState.isGrounded, false);
  assert.ok(Math.abs(dropped.jumpState.offsetY - 0.514) < 1e-6);

  // Switching support from floor to bed while descending keeps world feetY continuous
  const descending = { ...createInitialJumpState(), isGrounded: false, offsetY: 0.55, velY: -1.2 };
  const landed = resolveVerticalSupportTransition(0, descending, 0.514);
  assert.equal(landed.groundY, 0.514);
  assert.ok(Math.abs(landed.groundY + landed.jumpState.offsetY - 0.55) < 1e-6);
});

test('player health clamps cleanly to 0..100 and maps horror visual tiers accurately', () => {
  assert.equal(clampPlayerHealth(140), 100);
  assert.equal(clampPlayerHealth(-25), 0);
  assert.equal(clampPlayerHealth(42.5), 42.5);
  assert.equal(clampPlayerHealth(Number.NaN), 100);

  assert.equal(getHealthTier(100), 'healthy');
  assert.equal(getHealthTier(60), 'healthy');
  assert.equal(getHealthTier(59), 'wounded');
  assert.equal(getHealthTier(30), 'wounded');
  assert.equal(getHealthTier(29), 'critical');
  assert.equal(getHealthTier(1), 'critical');
  assert.equal(getHealthTier(0), 'dead');
});

test('sprint triggers only when dragging strictly above joystick outer rim and stamina drains over 10s then recovers smoothly', () => {
  // Dragging to knob edge (34px) or exact outer ring (54px) must NOT trigger sprint
  assert.equal(isPastJoystickSprintZone(0, -34), false);
  assert.equal(isPastJoystickSprintZone(0, -JOYSTICK_OUTER_RADIUS), false);
  assert.equal(isPastJoystickSprintZone(0, -(JOYSTICK_OUTER_RADIUS + SPRINT_PAST_RIM_PX - 1)), false);
  // Dragging strictly past outer rim + threshold activates sprint
  assert.equal(isPastJoystickSprintZone(0, -(JOYSTICK_OUTER_RADIUS + SPRINT_PAST_RIM_PX)), true);
  assert.equal(isPastJoystickSprintZone(25, -(JOYSTICK_OUTER_RADIUS + SPRINT_PAST_RIM_PX + 20)), true);
  // Far sideways or downward never sprints
  assert.equal(isPastJoystickSprintZone(90, -100), false);
  assert.equal(isPastJoystickSprintZone(0, 80), false);

  assert.equal(getJoystickSprintPullProgress(0, -JOYSTICK_OUTER_RADIUS), 0);
  assert.ok(Math.abs(getJoystickSprintPullProgress(0, -(JOYSTICK_OUTER_RADIUS + SPRINT_PAST_RIM_PX * 0.5)) - 0.5) < 1e-6);
  assert.equal(getJoystickSprintPullProgress(0, -(JOYSTICK_OUTER_RADIUS + SPRINT_PAST_RIM_PX + 10)), 1);

  assert.equal(computeEffectiveMoveSpeed(2.05, 0), 2.05);
  assert.ok(Math.abs(computeEffectiveMoveSpeed(2.05, 1) - 2.05 * SPRINT_SPEED_MULT) < 1e-6);

  // Exact 10-second continuous sprint drains stamina 100 -> 0 and triggers exhaustion lockout
  let st = createInitialStaminaState();
  for (let i = 0; i < 199; i++) {
    const r = stepPlayerStamina(st, 0.05, true);
    st = r.state;
    assert.equal(r.isSprinting, true);
  }
  const finalTick = stepPlayerStamina(st, 0.05, true);
  st = finalTick.state;
  assert.equal(st.value, 0);
  assert.equal(st.exhausted, true);

  // Holding sprint while exhausted must keep sprinting OFF and slowly recover
  const stillTired = stepPlayerStamina(st, 0.05, true);
  assert.equal(stillTired.isSprinting, false);

  // Recover smoothly when resting (after short pause)
  for (let i = 0; i < 200; i++) {
    st = stepPlayerStamina(st, 0.05, false).state;
  }
  assert.equal(st.value, 100);
  assert.equal(st.exhausted, false);

  // Smooth running arm motion lowers posture and smoothly rises/falls over a stride
  const idleArm = computeRunningArmMotion(1.0, 0);
  assert.equal(idleArm.offsetY, 0);
  const lowArm = computeRunningArmMotion(-Math.PI / 2, 1);
  const highArm = computeRunningArmMotion(Math.PI / 2, 1);
  assert.ok(highArm.offsetY > lowArm.offsetY + 0.06);
  assert.ok(highArm.rotX > lowArm.rotX + 0.12);

  // Raised sprint zone requires pulling significantly above outer rim (>= 100px from center)
  assert.ok(JOYSTICK_OUTER_RADIUS + SPRINT_PAST_RIM_PX >= 100);
  assert.equal(isPastJoystickSprintZone(0, -90), false);
});

test('tired breathing stays silent at or above 50% stamina and intensifies/speeds up below 50%', () => {
  assert.equal(BREATHING_STAMINA_THRESHOLD, 50);
  assert.equal(computeFatigueBreathParams(100, 100, true).active, false);
  assert.equal(computeFatigueBreathParams(50, 100, true).active, false);

  const mild = computeFatigueBreathParams(46, 100, true);
  const heavy = computeFatigueBreathParams(8, 100, true);
  const exhausted = computeFatigueBreathParams(0, 100, false);

  assert.equal(mild.active, true);
  assert.equal(heavy.active, true);
  assert.equal(exhausted.active, true);
  assert.ok(heavy.intensity > mild.intensity, 'breathing must grow louder as stamina drops');
  assert.ok(heavy.cycleSec < mild.cycleSec, 'breathing must speed up as stamina drops');
  assert.ok(exhausted.cycleSec < 1.35 && exhausted.cycleSec > 1.0);
});
