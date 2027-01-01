import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCollectKey,
  getWallNailTransform,
  isPlayerOnKeyFloor,
  KEY_PICKUP_RADIUS,
  KEY_PLACEMENTS,
  TOTAL_KEYS,
} from './keyLogic';
import { buildColliders, PLAYER_SPAWN } from './layout';
import { buildStairwellColliders, FLOOR_Y, LOBBY_BOTTOM_Y, STAIR_NORTH_Z } from '../stairwell';

const colliders = buildColliders();
const stairwellColliders = buildStairwellColliders();
const f5Colliders = stairwellColliders.filter(
  (c) => (c.minY ?? -Infinity) <= FLOOR_Y[5] + 3.1 && (c.maxY ?? Infinity) >= FLOOR_Y[5] - 1.1,
);
const f1Colliders = stairwellColliders.filter(
  (c) => (c.minY ?? -Infinity) <= FLOOR_Y[1] + 3.1 && (c.maxY ?? Infinity) >= FLOOR_Y[1] - 2.0,
);
const byId = (id: string) => {
  const k = KEY_PLACEMENTS.find((p) => p.id === id);
  assert.ok(k, `missing key placement: ${id}`);
  return k;
};

test('TOTAL_KEYS is 10 and world currently places exactly 6 unique keys (4 apartment + 2 stairwell)', () => {
  assert.equal(TOTAL_KEYS, 10);
  assert.equal(KEY_PLACEMENTS.length, 6);
  assert.equal(new Set(KEY_PLACEMENTS.map((k) => k.id)).size, 6);
  assert.equal(KEY_PLACEMENTS.filter((k) => k.location === 'stairwell').length, 2);
  assert.ok(KEY_PICKUP_RADIUS >= 0.85 && KEY_PICKUP_RADIUS <= 1.05);
});

test('corridor key near spawn is NOT picked up at spawn, only after stepping closer', () => {
  const corridorKey = byId('key_corridor_floor');
  assert.equal(canCollectKey(PLAYER_SPAWN.x, PLAYER_SPAWN.z, corridorKey, colliders), false);
  // Stepping right next to it picks it up cleanly
  assert.equal(canCollectKey(0.35, 3.05, corridorKey, colliders), true);
});

test('living room table key requires standing right by the table', () => {
  const tableKey = byId('key_living_table');
  // Standing far away in center/doorway does not pick up
  assert.equal(canCollectKey(0, -1.2, tableKey, colliders), false);
  // Standing right next to south edge of table picks up
  assert.equal(canCollectKey(-0.18, -2.30, tableKey, colliders), true);
});

test('wardrobe key is blocked by closed left door & back wall, reachable at open right bay', () => {
  const wardrobeKey = byId('key_living_wardrobe');
  // Behind west wall / wardrobe back
  assert.equal(canCollectKey(-3.4, -4.81, wardrobeKey, colliders), false);
  // In front of closed left (+Z) door
  assert.equal(canCollectKey(-2.1, -4.15, wardrobeKey, colliders), false);
  // Directly in front of the open right (-Z) bay
  assert.equal(canCollectKey(-2.05, -4.81, wardrobeKey, colliders), true);
  // Far away across living room
  assert.equal(canCollectKey(-1.2, -4.81, wardrobeKey, colliders), false);
});

test('bedroom wall key behind door is strictly blocked from corridor, doorway, and front side of door', () => {
  const bedKey = byId('key_bedroom_wall');
  // From corridor next to wall (horizontally close, separated by cor_west_north)
  assert.equal(canCollectKey(-0.82, 0.72, bedKey, colliders), false);
  // From bedroom doorway threshold
  assert.equal(canCollectKey(-1.1, 1.45, bedKey, colliders), false);
  // From bedroom front side of half-open door
  assert.equal(canCollectKey(-1.55, 1.55, bedKey, colliders), false);
  // Only after walking around the door behind it inside the bedroom
  assert.equal(canCollectKey(-1.60, 0.72, bedKey, colliders), true);
});

test('Floor 5 key hangs on north wall left of Door 49 with correct nail transform and floor gating', () => {
  const f5Key = byId('key_f5_door49_wall');
  assert.equal(f5Key.location, 'stairwell');
  assert.equal(f5Key.floor, 5);
  assert.equal(f5Key.orientation, 'wall');

  // Nail sits flush on Floor 5 north wall (z = STAIR_NORTH_Z) facing +Z
  const nail = getWallNailTransform(f5Key);
  assert.equal(nail.x, f5Key.x);
  assert.ok(Math.abs(nail.z - STAIR_NORTH_Z) < 1e-6);
  assert.equal(nail.rotationY, Math.PI / 2);

  // Only collectible on Floor 5, never from Floor 3 or Floor 1
  assert.equal(isPlayerOnKeyFloor(FLOOR_Y[5], f5Key), true);
  assert.equal(isPlayerOnKeyFloor(0, f5Key), false);
  assert.equal(isPlayerOnKeyFloor(LOBBY_BOTTOM_Y, f5Key), false);

  // Blocked from behind the north wall, reachable from Floor 5 landing directly in front
  assert.equal(canCollectKey(f5Key.x, STAIR_NORTH_Z - 0.35, f5Key, f5Colliders, undefined, []), false);
  assert.equal(canCollectKey(f5Key.x, STAIR_NORTH_Z + 1.4, f5Key, f5Colliders, undefined, []), false);
  assert.equal(canCollectKey(f5Key.x, STAIR_NORTH_Z + 0.55, f5Key, f5Colliders, undefined, []), true);
});

test('Floor 1 vestibule key hangs beside locked steel doors with correct nail transform and floor gating', () => {
  const f1Key = byId('key_f1_gate_wall');
  assert.equal(f1Key.location, 'stairwell');
  assert.equal(f1Key.floor, 1);
  assert.equal(f1Key.orientation, 'wall');

  // Nail sits flush on Floor 1 vestibule west wall (x = -1.35) facing +X
  const nail = getWallNailTransform(f1Key);
  assert.ok(Math.abs(nail.x - -1.35) < 1e-6);
  assert.equal(nail.z, f1Key.z);
  assert.equal(nail.rotationY, Math.PI);

  // Only collectible inside Floor 1 vestibule (around y = -6.90), never from Floor 3 or Floor 5
  assert.equal(isPlayerOnKeyFloor(LOBBY_BOTTOM_Y, f1Key), true);
  assert.equal(isPlayerOnKeyFloor(0, f1Key), false);
  assert.equal(isPlayerOnKeyFloor(FLOOR_Y[5], f1Key), false);

  // Blocked from outside the west wall, too far from center, reachable standing beside left gate wall
  assert.equal(canCollectKey(-1.75, f1Key.z, f1Key, f1Colliders, undefined, []), false);
  assert.equal(canCollectKey(0, f1Key.z, f1Key, f1Colliders, undefined, []), false);
  assert.equal(canCollectKey(-0.85, f1Key.z, f1Key, f1Colliders, undefined, []), true);
});
