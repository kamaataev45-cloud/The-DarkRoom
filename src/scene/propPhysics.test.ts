import assert from 'node:assert/strict';
import test from 'node:test';
import { buildColliders } from './layout';
import {
  applyBulletImpulse,
  canShowCandleRelight,
  computeOrientedHalfY,
  createCardboardScrapPool,
  createDynamicPropState,
  getPropWorldCenter,
  resetDynamicPropToSpawn,
  resolveDynamicPropPairCollision,
  spawnCardboardScrapBurst,
  spawnFragileShardBurst,
  stepCardboardScrapPool,
  stepDynamicProp,
  stepFragileShardPool,
} from './propPhysics';

test('cardboard box hops/bounces on shots 1 and 2, then tears apart and disappears on shot 3', () => {
  const box = createDynamicPropState({
    id: 'sw_f5_box',
    kind: 'box',
    x: 1.66,
    y: 6.21,
    z: 5.10,
    yaw: 0.18,
    centerOffsetY: 0,
    halfExtents: { x: 0.27, y: 0.21, z: 0.23 },
    floorY: 6.0,
    bounds: { minX: -1.98, maxX: 1.98, minZ: 4.80, maxZ: 7.02 },
    maxHits: 3,
  });

  // Shot 1: launches box upward & backward, does NOT destroy
  const hit1 = applyBulletImpulse(box, { x: 1.60, y: 6.24, z: 5.33 }, { x: 0.1, y: -0.05, z: -1 }, () => 0.5);
  assert.equal(hit1.applied, true);
  assert.equal(hit1.destroyedNow, false);
  assert.equal(hit1.hitCount, 1);
  assert.equal(box.destroyed, false);
  assert.ok(box.vel.y > 2.0, `Expected upward hop on hit 1, got vy=${box.vel.y}`);

  // Simulate 2 seconds -> bounces & settles safely on Floor 5 (never falls below floorY)
  let sawBounce = false;
  for (let i = 0; i < 120; i++) {
    const res = stepDynamicProp(box, 1 / 60);
    if (res.bouncedOnFloor) sawBounce = true;
    const minY = 6.0 + computeOrientedHalfY(box.halfExtents, box.quat) - 0.005;
    assert.ok(box.pos.y >= minY, `Box clipped through floor: y=${box.pos.y} < ${minY}`);
    assert.ok(box.pos.x >= -1.98 && box.pos.x <= 1.98, `Box escaped X bounds: ${box.pos.x}`);
    assert.ok(box.pos.z >= 4.80 && box.pos.z <= 7.02, `Box escaped Z bounds: ${box.pos.z}`);
  }
  assert.equal(sawBounce, true, 'Expected box to physically bounce at least once');
  assert.equal(box.sleeping, true, 'Expected box to settle cleanly to sleep');
  assert.equal(box.colliderDisabled, true, 'Expected static collider disabled once box shifted');

  // Shot 2: still intact, hops again
  const hit2 = applyBulletImpulse(box, { x: box.pos.x, y: box.pos.y, z: box.pos.z + 0.2 }, { x: -0.2, y: 0, z: -1 }, () => 0.4);
  assert.equal(hit2.destroyedNow, false);
  assert.equal(hit2.hitCount, 2);
  assert.equal(box.destroyed, false);
  assert.equal(box.sleeping, false);

  // Shot 3: tears apart and disappears!
  const hit3 = applyBulletImpulse(box, { x: box.pos.x, y: box.pos.y, z: box.pos.z + 0.2 }, { x: 0, y: 0, z: -1 }, () => 0.6);
  assert.equal(hit3.destroyedNow, true);
  assert.equal(box.destroyed, true);
  assert.equal(box.colliderDisabled, true);

  // Further hits are ignored
  const hit4 = applyBulletImpulse(box, { x: box.pos.x, y: box.pos.y, z: box.pos.z }, { x: 0, y: 0, z: -1 });
  assert.equal(hit4.applied, false);
});

test('apartment candle knocked off table falls to apartment floor and keeps center aligned', () => {
  const candle = createDynamicPropState({
    id: 'candle_lr_main',
    kind: 'candle',
    x: -0.26,
    y: 0.768,
    z: -3.02,
    centerOffsetY: 0.11,
    halfExtents: { x: 0.068, y: 0.125, z: 0.068 },
    floorY: 0,
    supportSurface: { minX: -0.88, maxX: 0.68, minZ: -3.48, maxZ: -2.62, topY: 0.76 },
    bounds: { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 },
  });

  // Strong horizontal shot pushing candle south off the table
  applyBulletImpulse(candle, { x: -0.26, y: 0.88, z: -3.05 }, { x: 0.05, y: 0.0, z: 1.0 }, () => 0.5);

  for (let i = 0; i < 180; i++) {
    stepDynamicProp(candle, 1 / 60);
  }

  const center = getPropWorldCenter(candle);
  const halfY = computeOrientedHalfY(candle.halfExtents, candle.quat);
  assert.ok(candle.pos.z > -2.55, `Expected candle knocked off table edge, z=${candle.pos.z}`);
  assert.ok(center.y >= halfY - 0.01 && center.y < 0.45, `Expected candle resting on floor, centerY=${center.y}`);
  assert.equal(candle.sleeping, true);
});

test('wooden stool tips/slides on shot, respects wall bounds, and settles cleanly', () => {
  const stool = createDynamicPropState({
    id: 'sw_f5_stool',
    kind: 'stool',
    x: 1.64,
    y: 6.0,
    z: 5.74,
    yaw: -0.14,
    centerOffsetY: 0.24,
    halfExtents: { x: 0.19, y: 0.24, z: 0.19 },
    floorY: 6.0,
    bounds: { minX: -1.98, maxX: 1.98, minZ: 4.80, maxZ: 7.02 },
  });

  applyBulletImpulse(stool, { x: 1.60, y: 6.44, z: 5.90 }, { x: 0.9, y: -0.1, z: -0.2 }, () => 0.5);
  for (let i = 0; i < 180; i++) {
    stepDynamicProp(stool, 1 / 60);
  }

  const center = getPropWorldCenter(stool);
  assert.ok(center.x <= 1.98, `Stool escaped east wall: ${center.x}`);
  assert.ok(center.y >= 6.0 + 0.18, `Stool sank into Floor 5: ${center.y}`);
  assert.equal(stool.sleeping, true);
});

test('cardboard scrap burst launches, flutters down to floor, and expires cleanly', () => {
  const pool = createCardboardScrapPool(20);
  spawnCardboardScrapBurst(pool, { x: 1.6, y: 6.2, z: 5.1 }, { x: 0, y: 0, z: -1 }, 6.0, 20, true, () => 0.5);
  assert.equal(pool.filter((s) => s.active).length, 20);

  let stillActive = true;
  for (let i = 0; i < 240; i++) {
    stillActive = stepCardboardScrapPool(pool, 1 / 60);
  }
  assert.equal(stillActive, false, 'Expected all cardboard scraps to fade out and recycle');
});

test('stool and cardboard box separate cleanly without overlapping', () => {
  const box = createDynamicPropState({
    id: 'sw_f5_box',
    kind: 'box',
    x: 1.66,
    y: 6.21,
    z: 5.10,
    centerOffsetY: 0,
    halfExtents: { x: 0.27, y: 0.21, z: 0.23 },
    floorY: 6.0,
    bounds: { minX: -1.98, maxX: 1.98, minZ: 4.80, maxZ: 7.02 },
  });
  const stool = createDynamicPropState({
    id: 'sw_f5_stool',
    kind: 'stool',
    x: 1.66,
    y: 6.0,
    z: 5.42,
    centerOffsetY: 0.24,
    halfExtents: { x: 0.19, y: 0.24, z: 0.19 },
    floorY: 6.0,
    bounds: { minX: -1.98, maxX: 1.98, minZ: 4.80, maxZ: 7.02 },
  });
  stool.vel.z = -1.6;
  stool.sleeping = false;

  const collided = resolveDynamicPropPairCollision(box, stool);
  assert.equal(collided, true);
  assert.ok(Math.abs(stool.pos.z - box.pos.z) >= 0.42, `Props still overlapped: box=${box.pos.z}, stool=${stool.pos.z}`);
  assert.ok(box.vel.z < 0, 'Expected moving stool to bump box forward');
});

test('glass bottle and ceramic vase shatter on first pistol hit', () => {
  const bottle = createDynamicPropState({
    id: 'lr_glass_bottle',
    kind: 'glass_bottle',
    x: 0.24,
    y: 0.768,
    z: -3.27,
    centerOffsetY: 0.13,
    halfExtents: { x: 0.04, y: 0.135, z: 0.04 },
    floorY: 0,
    bounds: { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 },
    maxHits: 1,
  });
  const bHit = applyBulletImpulse(bottle, { x: 0.24, y: 0.88, z: -3.23 }, { x: 0, y: 0, z: -1 });
  assert.equal(bHit.applied, true);
  assert.equal(bHit.destroyedNow, true);
  assert.equal(bottle.destroyed, true);
  assert.equal(applyBulletImpulse(bottle, { x: 0.24, y: 0.88, z: -3.23 }, { x: 0, y: 0, z: -1 }).applied, false);

  const vase = createDynamicPropState({
    id: 'lr_ceramic_vase',
    kind: 'ceramic_vase',
    x: 2.78,
    y: 0.888,
    z: -1.87,
    centerOffsetY: 0.13,
    halfExtents: { x: 0.08, y: 0.13, z: 0.08 },
    floorY: 0,
    bounds: { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 },
    maxHits: 1,
  });
  const vHit = applyBulletImpulse(vase, { x: 2.78, y: 1.0, z: -1.87 }, { x: 1, y: 0, z: 0 });
  assert.equal(vHit.applied, true);
  assert.equal(vHit.destroyedNow, true);
  assert.equal(vase.destroyed, true);
});

test('fragile shard pool bounces crisply to floor and expires cleanly', () => {
  const pool = createCardboardScrapPool(22);
  spawnFragileShardBurst(pool, { x: 0.24, y: 0.9, z: -3.27 }, { x: 0, y: 0, z: -1 }, 0, 22, false, () => 0.5);
  assert.equal(pool.filter((s) => s.active).length, 22);

  let anyActive = true;
  let reachedFloor = false;
  for (let i = 0; i < 240; i++) {
    anyActive = stepFragileShardPool(pool, 1 / 60);
    if (pool.some((s) => s.active && s.pos.y <= 0.01)) {
      reachedFloor = true;
    }
  }
  assert.equal(reachedFloor, true, 'Expected glass/ceramic shards to fall to floor');
  assert.equal(anyActive, false, 'Expected fragile shards to expire and recycle');
});

test('candle relight gates by lit/displaced/distance/facing/LOS and resets cleanly to spawn', () => {
  const colliders = buildColliders();
  const candle = createDynamicPropState({
    id: 'candle_lr_main',
    kind: 'candle',
    x: -0.26,
    y: 0.768,
    z: -3.02,
    yaw: 0.35,
    centerOffsetY: 0.11,
    halfExtents: { x: 0.068, y: 0.125, z: 0.068 },
    floorY: 0,
    supportSurface: { minX: -0.88, maxX: 0.68, minZ: -3.48, maxZ: -2.62, topY: 0.76 },
    bounds: { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 },
  });

  // Knock candle southward onto open living room floor
  applyBulletImpulse(candle, { x: -0.26, y: 0.88, z: -3.05 }, { x: 0.02, y: 0, z: 1 }, () => 0.5);
  for (let i = 0; i < 180; i++) {
    stepDynamicProp(candle, 1 / 60);
  }
  assert.notEqual(candle.pos.z, candle.spawnZ);

  // Player standing 1.0m south facing north (yaw = 0)
  const px = candle.pos.x;
  const pz = candle.pos.z + 1.0;
  assert.equal(canShowCandleRelight(px, pz, 0, candle.pos, false, true, colliders), true);
  // Still lit -> hidden
  assert.equal(canShowCandleRelight(px, pz, 0, candle.pos, true, true, colliders), false);
  // Not displaced -> hidden
  assert.equal(canShowCandleRelight(px, pz, 0, candle.pos, false, false, colliders), false);
  // Facing away (south, yaw = PI) -> hidden
  assert.equal(canShowCandleRelight(px, pz, Math.PI, candle.pos, false, true, colliders), false);
  // Too far away -> hidden
  assert.equal(canShowCandleRelight(px, candle.pos.z + 2.5, 0, candle.pos, false, true, colliders), false);

  // Restore to spawn
  resetDynamicPropToSpawn(candle);
  assert.equal(candle.pos.x, -0.26);
  assert.equal(candle.pos.y, 0.768);
  assert.equal(candle.pos.z, -3.02);
  assert.equal(candle.sleeping, true);
  assert.equal(candle.hits, 0);
  assert.equal(candle.destroyed, false);
});
