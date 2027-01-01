import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canCollectKey,
  KEY_PICKUP_RADIUS,
  KEY_PLACEMENTS,
  TOTAL_KEYS,
} from './keyLogic';
import { buildColliders, PLAYER_SPAWN } from './layout';

const colliders = buildColliders();
const byId = (id: string) => {
  const k = KEY_PLACEMENTS.find((p) => p.id === id);
  assert.ok(k, `missing key placement: ${id}`);
  return k;
};

test('TOTAL_KEYS is 10 and apartment places exactly 4 unique keys', () => {
  assert.equal(TOTAL_KEYS, 10);
  assert.equal(KEY_PLACEMENTS.length, 4);
  assert.equal(new Set(KEY_PLACEMENTS.map((k) => k.id)).size, 4);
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
