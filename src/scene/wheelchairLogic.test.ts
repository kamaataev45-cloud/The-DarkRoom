import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOOD_POOL_SPEC,
  BLOOD_TRAIL_POINTS,
  getBloodTrailLength,
  getFlightWestUndersideY,
  getWheelchairFootprint,
  WHEELCHAIR_DECAL_Y,
  WHEELCHAIR_FLOOR_Y,
  WHEELCHAIR_SPEC,
} from './wheelchairLogic';
import { buildStairwellColliders, FLOOR_Y, SHAFT_MIN_X, STAIR_LANDING_SOUTH_Z, STAIR_MID_SOUTH_Z, WELL_HALF_X } from '../stairwell';

test('wheelchair sits cleanly inside the Floor 1 west under-stair alcove with generous headroom', () => {
  assert.equal(WHEELCHAIR_SPEC.y, FLOOR_Y[1]);
  assert.equal(WHEELCHAIR_FLOOR_Y, FLOOR_Y[1]);

  const fp = getWheelchairFootprint();
  // Inside west alcove X: [-1.90, -0.36], Z: [7.10, 11.40]
  assert.ok(fp.minX > SHAFT_MIN_X + 0.05, `minX ${fp.minX} too close to west wall`);
  assert.ok(fp.maxX < -WELL_HALF_X - 0.05, `maxX ${fp.maxX} overlaps lightwell`);
  assert.ok(fp.minZ > STAIR_LANDING_SOUTH_Z + 0.15, `minZ ${fp.minZ} clips railing`);
  assert.ok(fp.maxZ < STAIR_MID_SOUTH_Z - 1.0, `maxZ ${fp.maxZ} too deep under back slab`);

  // Check headroom beneath flight_west_f1 soffit across the entire wheelchair Z footprint
  const lowestSoffitY = getFlightWestUndersideY(fp.maxZ);
  const clearance = lowestSoffitY - fp.maxY;
  assert.ok(clearance >= 0.50, `headroom clearance ${clearance.toFixed(2)}m is too tight`);
});

test('stairwell colliders include sw_f1_wheelchair matching the wheelchair footprint', () => {
  const colliders = buildStairwellColliders();
  const wcCol = colliders.find((c) => c.id === WHEELCHAIR_SPEC.id);
  assert.ok(wcCol, 'missing sw_f1_wheelchair collider');
  assert.equal(wcCol.kind, 'furniture');
  const fp = getWheelchairFootprint();
  assert.ok(Math.abs(wcCol.minX - fp.minX) < 1e-4);
  assert.ok(Math.abs(wcCol.maxX - fp.maxX) < 1e-4);
  assert.ok(Math.abs(wcCol.minZ - fp.minZ) < 1e-4);
  assert.ok(Math.abs(wcCol.maxZ - fp.maxZ) < 1e-4);
});

test('blood trail starts directly beneath wheelchair, crosses under railing, and extends > 3.5m to exit steps', () => {
  const first = BLOOD_TRAIL_POINTS[0];
  const last = BLOOD_TRAIL_POINTS[BLOOD_TRAIL_POINTS.length - 1];

  // Starts beneath wheelchair / pool
  assert.ok(Math.hypot(first.x - WHEELCHAIR_SPEC.x, first.z - WHEELCHAIR_SPEC.z) < 0.25);
  assert.ok(Math.hypot(BLOOD_POOL_SPEC.x - WHEELCHAIR_SPEC.x, BLOOD_POOL_SPEC.z - WHEELCHAIR_SPEC.z) < 0.25);

  // Sits slightly above Floor 1 concrete/tile slab (y = -6.0) without Z-fighting
  assert.ok(WHEELCHAIR_DECAL_Y > FLOOR_Y[1] && WHEELCHAIR_DECAL_Y < FLOOR_Y[1] + 0.02);

  // Crosses beneath the Floor 1 green railing (z = 7.10) into the main lobby
  assert.ok(first.z > STAIR_LANDING_SOUTH_Z);
  assert.ok(last.z < STAIR_LANDING_SOUTH_Z - 2.0);

  // Total length is long & unmistakable (>= 3.5m)
  const len = getBloodTrailLength();
  assert.ok(len >= 3.5, `blood trail too short: ${len.toFixed(2)}m`);
});
