import test from 'node:test';
import assert from 'node:assert/strict';
import { BEDROOM_DOOR_SPEC, buildColliders, PLAYER_RADIUS, PLAYER_SPAWN } from './layout';
import { computeMovementDelta, detectApartmentZone, resolvePlayerCollisions } from './collision';

const colliders = buildColliders();

test('spawn position is clear of all walls and furniture', () => {
  const resolved = resolvePlayerCollisions(
    { x: PLAYER_SPAWN.x, z: PLAYER_SPAWN.z },
    PLAYER_RADIUS,
    colliders,
  );
  assert.equal(resolved.x, PLAYER_SPAWN.x);
  assert.equal(resolved.z, PLAYER_SPAWN.z);
  assert.equal(detectApartmentZone(resolved.x, resolved.z), 'corridor');
});

test('all three doorway openings permit unobstructed passage', () => {
  // Living room doorway at (0, -0.8)
  const lrDoor = resolvePlayerCollisions({ x: 0, z: -0.8 }, PLAYER_RADIUS, colliders);
  assert.equal(lrDoor.x, 0);
  assert.equal(lrDoor.z, -0.8);

  // Bedroom doorway at (-1.1, 1.6)
  const brDoor = resolvePlayerCollisions({ x: -1.1, z: 1.6 }, PLAYER_RADIUS, colliders);
  assert.equal(brDoor.x, -1.1);
  assert.equal(brDoor.z, 1.6);

  // Pantry doorway at (1.1, 0.72)
  const paDoor = resolvePlayerCollisions({ x: 1.1, z: 0.72 }, PLAYER_RADIUS, colliders);
  assert.equal(paDoor.x, 1.1);
  assert.equal(paDoor.z, 0.72);
});

test('solid walls block player from passing through', () => {
  // Attempt to walk into corridor south wall (inner face at z = 4.6)
  const pushedSouth = resolvePlayerCollisions({ x: 0, z: 4.55 }, PLAYER_RADIUS, colliders);
  assert.ok(pushedSouth.z <= 4.6 - PLAYER_RADIUS + 0.001, `expected inside south wall, got ${pushedSouth.z}`);

  // Attempt to push into corridor east wall away from doorway (inner face at x = 1.03)
  const pushedEast = resolvePlayerCollisions({ x: 0.96, z: 3.1 }, PLAYER_RADIUS, colliders);
  assert.ok(pushedEast.x <= 1.03 - PLAYER_RADIUS + 0.001, `expected pushed back from east wall, got ${pushedEast.x}`);
});

test('furniture collider prevents walking through living room table', () => {
  const insideTable = resolvePlayerCollisions({ x: -0.1, z: -3.05 }, PLAYER_RADIUS, colliders);
  const dx = Math.abs(insideTable.x - -0.1);
  const dz = Math.abs(insideTable.z - -3.05);
  assert.ok(dx >= 0.78 + PLAYER_RADIUS - 0.01 || dz >= 0.43 + PLAYER_RADIUS - 0.01);
});

test('detectApartmentZone identifies all 4 rooms', () => {
  assert.equal(detectApartmentZone(0, 3.0), 'corridor');
  assert.equal(detectApartmentZone(0, -3.5), 'living');
  assert.equal(detectApartmentZone(-3.0, 2.0), 'bedroom');
  assert.equal(detectApartmentZone(2.5, 1.0), 'pantry');
});

test('camera-relative movement moves forward along -Z at yaw 0', () => {
  const delta = computeMovementDelta(0, 1, 0, 2.0, 0.5);
  assert.ok(Math.abs(delta.x) < 1e-6);
  assert.ok(Math.abs(delta.z - -1.0) < 1e-6);

  // Turning left (+90 deg) makes forward point along -X
  const deltaLeft = computeMovementDelta(0, 1, Math.PI / 2, 2.0, 0.5);
  assert.ok(Math.abs(deltaLeft.x - -1.0) < 1e-6);
  assert.ok(Math.abs(deltaLeft.z) < 1e-6);
});

test('wardrobe carcass and open right door block player without blocking front view', () => {
  // Carcass center should push player out cleanly
  const inCarcass = resolvePlayerCollisions({ x: -2.6, z: -4.65 }, PLAYER_RADIUS, colliders);
  assert.ok(inCarcass.x >= -2.40 + PLAYER_RADIUS - 0.01, `expected pushed east of carcass, got ${inCarcass.x}`);

  // Open right door segment (near tip around -1.96, -5.06) should block player
  const inOpenDoor = resolvePlayerCollisions({ x: -1.96, z: -5.06 }, PLAYER_RADIUS, colliders);
  const movedDist = Math.hypot(inOpenDoor.x - -1.96, inOpenDoor.z - -5.06);
  assert.ok(movedDist >= PLAYER_RADIUS * 0.5, `expected pushed out of open door, moved ${movedDist}`);

  // Standing in front of the open bay viewing shelves stays unobstructed
  const viewPos = { x: -1.65, z: -4.45 };
  const resolvedView = resolvePlayerCollisions(viewPos, PLAYER_RADIUS, colliders);
  assert.equal(resolvedView.x, viewPos.x);
  assert.equal(resolvedView.z, viewPos.z);
});

test('bedroom door OBB blocks player from both faces while keeping doorway open', () => {
  const doorCollider = colliders.find((c) => c.id === BEDROOM_DOOR_SPEC.id);
  assert.ok(doorCollider?.obb, 'expected bedroom door to define an exact OBB collider');

  const { centerX, centerZ, halfWidth, rotationY } = doorCollider.obb;
  const nx = Math.cos(rotationY);
  const nz = -Math.sin(rotationY);

  // Pushing into the door center directly must eject player cleanly to surface + PLAYER_RADIUS
  const inside = resolvePlayerCollisions({ x: centerX, z: centerZ }, PLAYER_RADIUS, colliders);
  const projInside = Math.abs((inside.x - centerX) * nx + (inside.z - centerZ) * nz);
  assert.ok(projInside >= halfWidth + PLAYER_RADIUS - 0.01, `expected pushed outside door face, got ${projInside}`);

  // Approaching from the south/front face stays outside the door leaf
  const frontProbe = { x: centerX + nx * 0.1, z: centerZ + nz * 0.1 };
  const frontResolved = resolvePlayerCollisions(frontProbe, PLAYER_RADIUS, colliders);
  const frontDist = (frontResolved.x - centerX) * nx + (frontResolved.z - centerZ) * nz;
  assert.ok(frontDist >= halfWidth + PLAYER_RADIUS - 0.01, `expected blocked on front face, got ${frontDist}`);

  // Approaching from the north/back face stays outside the door leaf
  const backProbe = { x: centerX - nx * 0.1, z: centerZ - nz * 0.1 };
  const backResolved = resolvePlayerCollisions(backProbe, PLAYER_RADIUS, colliders);
  const backDist = -((backResolved.x - centerX) * nx + (backResolved.z - centerZ) * nz);
  assert.ok(backDist >= halfWidth + PLAYER_RADIUS - 0.01, `expected blocked on back face, got ${backDist}`);

  // Walking straight through the open bedroom doorway remains clear
  const doorwayClear = resolvePlayerCollisions({ x: -1.1, z: 1.65 }, PLAYER_RADIUS, colliders);
  assert.equal(doorwayClear.x, -1.1);
  assert.equal(doorwayClear.z, 1.65);

  // Stepping inside the bedroom past the open door edge remains unobstructed
  const insideBedroom = resolvePlayerCollisions({ x: -1.65, z: 1.95 }, PLAYER_RADIUS, colliders);
  assert.equal(insideBedroom.x, -1.65);
  assert.equal(insideBedroom.z, 1.95);
});


