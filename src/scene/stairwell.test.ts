import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildStairwellColliders,
  FLOOR_Y,
  LOBBY_BOTTOM_Y,
  LOBBY_STAIR_NORTH_Z,
  LOBBY_VESTIBULE_NORTH_Z,
  sampleStairwellGroundY,
  STAIR_FLIGHT_SOUTH_Z,
  STAIR_LANDING_SOUTH_Z,
  STAIR_MID_SOUTH_Z,
  STAIR_NORTH_Z,
} from '../stairwell';
import { detectApartmentZone, resolvePlayerCollisions } from './collision';
import { buildColliders, PLAYER_RADIUS } from './layout';
import { ZONE_LABELS } from './types';
import { measureHandWallPullback } from './wallPullback';

const allColliders = [...buildColliders(), ...buildStairwellColliders()];

test('stairwell ground height climbs continuously from Floor 3 up to Floor 5 and down to Floor 1 vestibule', () => {
  // Walk straight out of apartment doorway (0, 4.74) onto Floor 3 landing
  let y = sampleStairwellGroundY(0, 5.5, 0);
  assert.equal(y, FLOOR_Y[3]);

  // Walk UP East flight (x = +1.1) from Floor 3 -> Mid-landing 3.5
  for (let z = STAIR_LANDING_SOUTH_Z; z <= STAIR_FLIGHT_SOUTH_Z; z += 0.25) {
    y = sampleStairwellGroundY(1.1, z, y);
  }
  y = sampleStairwellGroundY(1.1, STAIR_FLIGHT_SOUTH_Z, y);
  assert.ok(Math.abs(y - 1.5) < 0.01, `Expected Mid 3.5 height ~1.5, got ${y}`);

  // Cross Mid-landing 3.5 (z = 10.4) to West flight (x = -1.1)
  y = sampleStairwellGroundY(-1.1, 10.4, y);
  assert.equal(y, 1.5);

  // Walk UP West flight (z: 9.70 -> 7.10) to Floor 4
  for (let z = STAIR_FLIGHT_SOUTH_Z; z >= STAIR_LANDING_SOUTH_Z; z -= 0.25) {
    y = sampleStairwellGroundY(-1.1, z, y);
  }
  y = sampleStairwellGroundY(-1.1, STAIR_LANDING_SOUTH_Z, y);
  assert.ok(Math.abs(y - FLOOR_Y[4]) < 0.01, `Expected Floor 4 height ~3.0, got ${y}`);

  // Climb Floor 4 -> Floor 5
  for (let z = STAIR_LANDING_SOUTH_Z; z <= STAIR_FLIGHT_SOUTH_Z; z += 0.25) {
    y = sampleStairwellGroundY(1.1, z, y);
  }
  y = sampleStairwellGroundY(1.1, STAIR_FLIGHT_SOUTH_Z, y);
  y = sampleStairwellGroundY(-1.1, 10.4, y);
  for (let z = STAIR_FLIGHT_SOUTH_Z; z >= STAIR_LANDING_SOUTH_Z; z -= 0.25) {
    y = sampleStairwellGroundY(-1.1, z, y);
  }
  y = sampleStairwellGroundY(-1.1, STAIR_LANDING_SOUTH_Z, y);
  assert.ok(Math.abs(y - FLOOR_Y[5]) < 0.01, `Expected Floor 5 height ~6.0, got ${y}`);

  // Descend Floor 3 -> Floor 2 -> Floor 1
  y = FLOOR_Y[3];
  for (let z = STAIR_LANDING_SOUTH_Z; z <= STAIR_FLIGHT_SOUTH_Z; z += 0.25) {
    y = sampleStairwellGroundY(-1.1, z, y);
  }
  y = sampleStairwellGroundY(-1.1, STAIR_FLIGHT_SOUTH_Z, y);
  assert.ok(Math.abs(y - -1.5) < 0.01, `Expected Mid 2.5 height ~-1.5, got ${y}`);
  for (let z = STAIR_FLIGHT_SOUTH_Z; z >= STAIR_LANDING_SOUTH_Z; z -= 0.25) {
    y = sampleStairwellGroundY(1.1, z, y);
  }
  y = sampleStairwellGroundY(1.1, STAIR_LANDING_SOUTH_Z, y);
  assert.ok(Math.abs(y - FLOOR_Y[2]) < 0.01, `Expected Floor 2 height ~-3.0, got ${y}`);
  for (let z = STAIR_LANDING_SOUTH_Z; z <= STAIR_FLIGHT_SOUTH_Z; z += 0.25) {
    y = sampleStairwellGroundY(-1.1, z, y);
  }
  y = sampleStairwellGroundY(-1.1, STAIR_FLIGHT_SOUTH_Z, y);
  for (let z = STAIR_FLIGHT_SOUTH_Z; z >= STAIR_LANDING_SOUTH_Z; z -= 0.25) {
    y = sampleStairwellGroundY(1.1, z, y);
  }
  y = sampleStairwellGroundY(1.1, STAIR_LANDING_SOUTH_Z, y);
  assert.ok(Math.abs(y - FLOOR_Y[1]) < 0.01, `Expected Floor 1 height ~-6.0, got ${y}`);

  // Descend 5 concrete steps from Floor 1 lobby north toward locked steel doors
  for (let z = STAIR_NORTH_Z; z >= LOBBY_STAIR_NORTH_Z; z -= 0.15) {
    y = sampleStairwellGroundY(0, z, y);
  }
  y = sampleStairwellGroundY(0, LOBBY_STAIR_NORTH_Z, y);
  assert.ok(Math.abs(y - LOBBY_BOTTOM_Y) < 0.01, `Expected vestibule bottom ~-6.90, got ${y}`);
  y = sampleStairwellGroundY(0, 2.3, y);
  assert.equal(y, LOBBY_BOTTOM_Y);
});

test('multi-story colliders stay isolated per floor and block railings, props, and locked steel doors', () => {
  // Floor 4 structural column (x in [1.15, 1.65], z in [4.74, 5.28]) must BLOCK Floor 4 but NOT Floor 3
  const f4Hit = resolvePlayerCollisions({ x: 1.4, z: 5.20 }, PLAYER_RADIUS, allColliders, 4, FLOOR_Y[4]);
  assert.ok(f4Hit.z >= 5.28 + PLAYER_RADIUS - 0.01 || f4Hit.x <= 1.15 - PLAYER_RADIUS + 0.01 || f4Hit.x >= 1.65 + PLAYER_RADIUS - 0.01);

  const f3Clear = resolvePlayerCollisions({ x: 1.4, z: 5.20 }, PLAYER_RADIUS, allColliders, 4, FLOOR_Y[3]);
  assert.equal(f3Clear.x, 1.4);
  assert.equal(f3Clear.z, 5.20);

  // Floor 5 unused East UP flight railing blocks walking off into empty shaft
  const f5Rail = resolvePlayerCollisions({ x: 1.1, z: 7.05 }, PLAYER_RADIUS, allColliders, 4, FLOOR_Y[5]);
  assert.ok(f5Rail.z <= 7.02 - PLAYER_RADIUS + 0.01, `Expected stopped by Floor 5 railing, got ${f5Rail.z}`);

  // Floor 1 unused West DOWN flight railing blocks walking off
  const f1Rail = resolvePlayerCollisions({ x: -1.1, z: 7.05 }, PLAYER_RADIUS, allColliders, 4, FLOOR_Y[1]);
  assert.ok(f1Rail.z <= 7.02 - PLAYER_RADIUS + 0.01, `Expected stopped by Floor 1 railing, got ${f1Rail.z}`);

  // Central lightwell gap blocks walking between flights on any floor
  const wellHit = resolvePlayerCollisions({ x: 0, z: 8.2 }, PLAYER_RADIUS, allColliders, 4, FLOOR_Y[3]);
  assert.ok(Math.abs(wellHit.x) >= 0.36 + PLAYER_RADIUS - 0.01);

  // Floor 1 locked double steel entrance doors block exiting the building permanently
  const doorHit = resolvePlayerCollisions({ x: 0, z: LOBBY_VESTIBULE_NORTH_Z + 0.1 }, PLAYER_RADIUS, allColliders, 4, LOBBY_BOTTOM_Y);
  assert.ok(doorHit.z >= LOBBY_VESTIBULE_NORTH_Z + 0.08 + PLAYER_RADIUS - 0.01, `Expected blocked by locked steel doors, got ${doorHit.z}`);

  // Standing in the middle of Floor 1 vestibule below apartment corridor must stay completely clear
  const vestClear = resolvePlayerCollisions({ x: 0, z: 2.6 }, PLAYER_RADIUS, allColliders, 4, LOBBY_BOTTOM_Y);
  assert.equal(vestClear.x, 0);
  assert.equal(vestClear.z, 2.6);

  // Check south mid-landing wall blocks walking past STAIR_MID_SOUTH_Z
  const southWallHit = resolvePlayerCollisions({ x: 0, z: STAIR_MID_SOUTH_Z - 0.1 }, PLAYER_RADIUS, allColliders, 4, FLOOR_Y[2] + 1.5);
  assert.ok(southWallHit.z <= STAIR_MID_SOUTH_Z - PLAYER_RADIUS + 0.01);
});

test('pullback raycast respects stairwell walls on current floor and detects locked steel entrance doors', () => {
  // Looking straight north toward locked steel doors at Floor 1 bottom vestibule
  const nearSteelDoor = measureHandWallPullback(0, 2.35, 0, allColliders, LOBBY_BOTTOM_Y);
  assert.ok(nearSteelDoor > 0.7, `Expected pullback near locked steel doors, got ${nearSteelDoor}`);

  // Floor 4 column at (1.4, 5.0) triggers pullback when standing south facing north on Floor 4, NOT on Floor 3
  const f4Pull = measureHandWallPullback(1.4, 5.65, 0, allColliders, FLOOR_Y[4]);
  const f3Pull = measureHandWallPullback(1.4, 5.65, 0, allColliders, FLOOR_Y[3]);
  assert.ok(f4Pull > 0.8, `Expected Floor 4 column pullback, got ${f4Pull}`);
  assert.ok(f3Pull < 0.2, `Expected no Floor 4 column pullback on Floor 3, got ${f3Pull}`);
});

test('detectApartmentZone reports exact HUD labels for all 5 stairwell floors', () => {
  assert.equal(detectApartmentZone(0, 3.0, 0), 'corridor');
  assert.equal(detectApartmentZone(0, 5.5, FLOOR_Y[3]), 'stairwell_3');
  assert.equal(detectApartmentZone(0, 5.5, FLOOR_Y[4]), 'stairwell_4');
  assert.equal(detectApartmentZone(0, 5.5, FLOOR_Y[5]), 'stairwell_5');
  assert.equal(detectApartmentZone(0, 5.5, FLOOR_Y[2]), 'stairwell_2');
  assert.equal(detectApartmentZone(0, 5.5, FLOOR_Y[1]), 'stairwell_1');
  assert.equal(detectApartmentZone(0, 2.5, LOBBY_BOTTOM_Y), 'stairwell_1');

  assert.equal(ZONE_LABELS.stairwell_1, 'Подъезд • 1 этаж');
  assert.equal(ZONE_LABELS.stairwell_2, 'Подъезд • 2 этаж');
  assert.equal(ZONE_LABELS.stairwell_3, 'Подъезд • 3 этаж');
  assert.equal(ZONE_LABELS.stairwell_4, 'Подъезд • 4 этаж');
  assert.equal(ZONE_LABELS.stairwell_5, 'Подъезд • 5 этаж');
});
