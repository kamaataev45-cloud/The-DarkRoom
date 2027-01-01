import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCloseWallLightGain,
  computeWallPullback,
  isPullbackObstacle,
  measureHandWallPullback,
  PULLBACK_FAR,
  PULLBACK_NEAR,
  raycastObstacles2D,
} from './wallPullback';
import { ColliderBox } from './types';

test('computeWallPullback maps distances cleanly with smoothstep easing', () => {
  assert.equal(computeWallPullback(null), 0);
  assert.equal(computeWallPullback(PULLBACK_FAR), 0);
  assert.equal(computeWallPullback(1.5), 0);
  assert.equal(computeWallPullback(PULLBACK_NEAR), 1);
  assert.equal(computeWallPullback(0.1), 1);

  const mid = computeWallPullback((PULLBACK_FAR + PULLBACK_NEAR) / 2);
  assert.ok(mid > 0.45 && mid < 0.55, `Expected mid ~0.5, got ${mid}`);
});

test('isPullbackObstacle includes walls, doors, tall furniture and ignores void barrier & low props', () => {
  const wall: ColliderBox = { id: 'cor_east_south', minX: 1, maxX: 1.14, minZ: 0, maxZ: 4, kind: 'wall' };
  const door: ColliderBox = { id: 'br_door', minX: -1.5, maxX: -1, minZ: 1, maxZ: 2, kind: 'door' };
  const wardrobe: ColliderBox = { id: 'lr_wardrobe', minX: -3, maxX: -2.4, minZ: -5, maxZ: -4, kind: 'furniture' };
  const voidBarrier: ColliderBox = { id: 'ent_void_barrier', minX: -0.6, maxX: 0.6, minZ: 4.74, maxZ: 6, kind: 'wall' };
  const stool: ColliderBox = { id: 'lr_stool', minX: 0.2, maxX: 0.6, minZ: -2.4, maxZ: -2, kind: 'furniture' };

  assert.equal(isPullbackObstacle(wall), true);
  assert.equal(isPullbackObstacle(door), true);
  assert.equal(isPullbackObstacle(wardrobe), true);
  assert.equal(isPullbackObstacle(voidBarrier), false);
  assert.equal(isPullbackObstacle(stool), false);
});

test('raycastObstacles2D hits AABB wall and ignores low furniture', () => {
  const colliders: ColliderBox[] = [
    { id: 'lr_stool', minX: -0.2, maxX: 0.2, minZ: -0.5, maxZ: -0.3, kind: 'furniture' },
    { id: 'north_wall', minX: -2, maxX: 2, minZ: -0.7, maxZ: -0.56, kind: 'wall' },
  ];

  const hit = raycastObstacles2D(0, 0, 0, -1, 1.0, colliders);
  assert.ok(hit !== null);
  assert.ok(Math.abs(hit - 0.56) < 1e-4, `Expected wall hit at 0.56m, got ${hit}`);
});

test('raycastObstacles2D respects rotated door OBB', () => {
  const rot = -Math.PI / 4; // 45 degrees
  const obbDoor: ColliderBox = {
    id: 'br_door',
    minX: -1,
    maxX: 1,
    minZ: -1,
    maxZ: 1,
    kind: 'door',
    obb: {
      centerX: 0,
      centerZ: -0.55,
      halfWidth: 0.03,
      halfDepth: 0.55,
      rotationY: rot,
    },
  };

  // Shooting straight along -Z should hit right near the door center ~0.55m - thickness
  const hit = raycastObstacles2D(0, 0, 0, -1, 1.0, [obbDoor]);
  assert.ok(hit !== null);
  assert.ok(hit > 0.48 && hit < 0.55, `Expected OBB hit near 0.51m, got ${hit}`);

  // Shooting parallel far to the right should miss the rotated door leaf completely
  const miss = raycastObstacles2D(0.52, 0, 0, -1, 1.0, [obbDoor]);
  assert.equal(miss, null);
});

test('measureHandWallPullback detects corner on right hand offset ray', () => {
  // Wall starts at x = 0.12 (to the right of camera center x = 0, but directly in front of right hand at x = 0.16)
  const cornerWall: ColliderBox = {
    id: 'corner_wall',
    minX: 0.12,
    maxX: 0.5,
    minZ: -0.45,
    maxZ: -0.31,
    kind: 'wall',
  };

  const pullback = measureHandWallPullback(0, 0, 0, [cornerWall]);
  assert.ok(pullback > 0.65, `Expected strong pullback from right-hand ray hitting corner, got ${pullback}`);

  // Open corridor well beyond PULLBACK_FAR returns 0
  const open = measureHandWallPullback(0, 2.0, 0, [cornerWall]);
  assert.equal(open, 0);
});

test('computeCloseWallLightGain keeps open rooms at 1.0 and dims softly close to walls', () => {
  assert.equal(computeCloseWallLightGain(null), 1);
  assert.equal(computeCloseWallLightGain(1.5), 1);
  assert.equal(computeCloseWallLightGain(1.02), 1);
  const mid = computeCloseWallLightGain(0.63);
  assert.ok(mid > 0.3 && mid < 0.45, `Expected mid gain ~0.36, got ${mid}`);
  const near = computeCloseWallLightGain(0.28);
  assert.ok(near >= 0.14 && near < 0.18, `Expected near gain ~0.14, got ${near}`);
});
