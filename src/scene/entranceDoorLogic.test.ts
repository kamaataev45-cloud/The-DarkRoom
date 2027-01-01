import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUrgentKnockOffsets,
  canInteractWithEntranceDoor,
  computeEntranceDoorObb,
  computeKnockShakeStrength,
  DOOR_ANIM_DURATION,
  DOOR_INTERACT_RADIUS,
  DOOR_OPEN_ANGLE,
  DOOR_UNLOCK_SECONDS,
  easeInOutCubic,
  ENTRANCE_DOOR_SPEC,
} from './entranceDoorLogic';
import { resolvePlayerCollisions } from './collision';
import { buildColliders, PLAYER_RADIUS } from './layout';

test('entrance door unlocks strictly at 4 minutes (240 seconds)', () => {
  assert.equal(DOOR_UNLOCK_SECONDS, 240);
  assert.ok(DOOR_ANIM_DURATION >= 0.9 && DOOR_ANIM_DURATION <= 1.2);
  assert.ok(DOOR_INTERACT_RADIUS >= 1.6 && DOOR_INTERACT_RADIUS <= 1.8);
  assert.ok(Math.abs(DOOR_OPEN_ANGLE) >= (85 * Math.PI) / 180 && Math.abs(DOOR_OPEN_ANGLE) <= (95 * Math.PI) / 180);
});

test('urgent knock schedule produces exactly 7 fast strikes spaced 0.18–0.28s apart', () => {
  const offsets = buildUrgentKnockOffsets();
  assert.equal(offsets.length, 7);
  assert.equal(offsets[0], 0);
  for (let i = 1; i < offsets.length; i++) {
    const gap = offsets[i] - offsets[i - 1];
    assert.ok(gap >= 0.18 - 1e-6 && gap <= 0.28 + 1e-6, `unexpected knock gap ${gap}`);
  }
});

test('entrance door interact button requires unlocked, close distance, and facing door', () => {
  // Locked: never visible even right next to door facing +Z (yaw = PI)
  assert.equal(canInteractWithEntranceDoor(0, 3.8, Math.PI, false), false);
  // Unlocked & close & facing south (+Z, yaw = PI): visible
  assert.equal(canInteractWithEntranceDoor(0, 3.5, Math.PI, true), true);
  // Unlocked & facing away (north, yaw = 0): hidden
  assert.equal(canInteractWithEntranceDoor(0, 3.5, 0, true), false);
  // Unlocked & facing door but too far away: hidden
  assert.equal(canInteractWithEntranceDoor(0, 2.5, Math.PI, true), false);
});

test('closed door blocks passage; open door opens doorway while keeping door leaf and void boundary solid', () => {
  const baseColliders = buildColliders();
  const doorIdx = baseColliders.findIndex((c) => c.id === ENTRANCE_DOOR_SPEC.id);
  assert.ok(doorIdx >= 0, 'missing entrance door collider');

  // Closed door blocks walking past z = 4.52 - PLAYER_RADIUS (4.24)
  const blockedClosed = resolvePlayerCollisions({ x: 0, z: 4.4 }, PLAYER_RADIUS, baseColliders);
  assert.ok(blockedClosed.z <= 4.52 - PLAYER_RADIUS + 0.005, `expected blocked by closed door, got ${blockedClosed.z}`);

  // Open door (-90 deg inward)
  const openObb = computeEntranceDoorObb(DOOR_OPEN_ANGLE);
  const openColliders = baseColliders.slice();
  openColliders[doorIdx] = {
    ...openColliders[doorIdx],
    obb: openObb,
  };

  // Player can step further into doorway frame than when closed
  const inDoorway = resolvePlayerCollisions({ x: 0, z: 4.38 }, PLAYER_RADIUS, openColliders);
  assert.ok(inDoorway.z > 4.30, `expected doorway walkable when open, got ${inDoorway.z}`);

  // With the old void barrier removed, walking past the open doorway enters the 3rd-floor landing freely
  const ontoLanding = resolvePlayerCollisions({ x: 0, z: 5.2 }, PLAYER_RADIUS, openColliders);
  assert.ok(Math.abs(ontoLanding.z - 5.2) < 1e-4, `expected open passage to landing, got ${ontoLanding.z}`);

  // Open door leaf along x = +0.52 blocks player from passing through it
  const hitOpenLeaf = resolvePlayerCollisions({ x: 0.52, z: 4.0 }, PLAYER_RADIUS, openColliders);
  assert.ok(Math.abs(hitOpenLeaf.x - 0.52) >= openObb.halfDepth + PLAYER_RADIUS - 0.01);
});

test('easeInOutCubic starts at 0, crosses 0.5, ends at 1, and knock shake only fires near corridor door', () => {
  assert.equal(easeInOutCubic(0), 0);
  assert.equal(easeInOutCubic(0.5), 0.5);
  assert.equal(easeInOutCubic(1), 1);
  assert.ok(computeKnockShakeStrength(0, 3.8, 'corridor') > 0.7);
  assert.equal(computeKnockShakeStrength(0, -3.0, 'living'), 0);
});
