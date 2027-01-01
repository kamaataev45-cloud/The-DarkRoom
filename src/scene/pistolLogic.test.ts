import assert from 'node:assert/strict';
import test from 'node:test';
import { buildColliders } from './layout';
import {
  canShowPistolPickup,
  classifyHitSurface,
  computeMuzzleFlashLightIntensity,
  computeMuzzleFlashVisual,
  createInitialPistolRecoilState,
  filterPistolRootMotionTracks,
  MUZZLE_FLASH_DURATION_SEC,
  MUZZLE_LIGHT_DISTANCE,
  MUZZLE_LIGHT_DURATION_SEC,
  MUZZLE_LIGHT_PEAK_INTENSITY,
  PISTOL_BED_PLACEMENT,
  PISTOL_COOLDOWN_SEC,
  PISTOL_DAMAGE,
  RECOIL_CAMERA_KICK_RAD,
  RECOIL_KICK_TIME_SEC,
  RECOIL_TOTAL_TIME_SEC,
  stepPistolRecoil,
  triggerPistolRecoil,
} from './pistolLogic';

test('pistol bed placement is realistic Glock 17 scale on accessible north-east edge of bed', () => {
  const p = PISTOL_BED_PLACEMENT;
  assert.ok(p.targetLength >= 0.20 && p.targetLength <= 0.215);
  assert.ok(p.microGap >= 0.002 && p.microGap <= 0.004);
  assert.equal(PISTOL_DAMAGE, 35);
  assert.ok(PISTOL_COOLDOWN_SEC >= 0.22 && PISTOL_COOLDOWN_SEC <= 0.28);

  // Bed collider br_bed: X [-4.795, -2.645], Z [2.01, 3.49]
  assert.ok(p.x > -4.6 && p.x < -2.75);
  assert.ok(p.z > 2.08 && p.z < 2.70);
});

test('canShowPistolPickup gates by range, facing direction, LOS, and picked-up state', () => {
  const colliders = buildColliders();
  const { x: px, z: pz } = PISTOL_BED_PLACEMENT;

  // Standing on north walkway of bed facing south (+Z -> yaw = PI)
  assert.equal(canShowPistolPickup(px, pz - 0.85, Math.PI, false, colliders), true);

  // Already picked up -> hidden
  assert.equal(canShowPistolPickup(px, pz - 0.85, Math.PI, true, colliders), false);

  // Facing north away from bed -> hidden
  assert.equal(canShowPistolPickup(px, pz - 0.85, 0, false, colliders), false);

  // Too far away -> hidden
  assert.equal(canShowPistolPickup(px + 2.4, pz - 0.4, Math.PI / 2, false, colliders), false);

  // Standing on far side of corridor/bedroom wall -> blocked by LOS
  assert.equal(canShowPistolPickup(-0.2, pz, Math.PI / 2, false, colliders), false);
});

test('filterPistolRootMotionTracks strips Glock17_Root transform tracks while keeping slide/casing/trigger', () => {
  const tracks = [
    { name: 'Glock17_Root.position' },
    { name: 'Glock17_Root.quaternion' },
    { name: 'TriggerSafety.quaternion' },
    { name: 'Trigger.quaternion' },
    { name: 'Slide.position' },
    { name: 'Barrel.position' },
    { name: 'Barrel.quaternion' },
    { name: 'SpentCasing.position' },
    { name: 'SpentCasing.quaternion' },
    { name: 'SpentCasing.scale' },
  ];
  const { kept, removedNames } = filterPistolRootMotionTracks(tracks, ['Glock17_Root']);
  assert.deepEqual(removedNames, ['Glock17_Root.position', 'Glock17_Root.quaternion']);
  assert.equal(kept.length, 8);
  assert.ok(kept.some((t) => t.name === 'Slide.position'));
  assert.ok(kept.some((t) => t.name === 'SpentCasing.scale'));
});

test('classifyHitSurface favors explicit userData tags, then metalness, then name heuristics', () => {
  assert.equal(classifyHitSurface({ objectSurfaceType: 'metal' }), 'metal');
  assert.equal(classifyHitSurface({ materialSurfaceType: 'metal' }), 'metal');
  assert.equal(classifyHitSurface({ parentSurfaceType: 'metal' }), 'metal');
  assert.equal(classifyHitSurface({ objectSurfaceType: 'concrete', metalness: 0.9 }), 'concrete');
  assert.equal(classifyHitSurface({ metalness: 0.55 }), 'metal');
  assert.equal(classifyHitSurface({ metalness: 0.1, objectName: 'Wall_North' }), 'concrete');
  assert.equal(classifyHitSurface({ objectName: 'SteelDoorLeaf' }), 'metal');
  assert.equal(classifyHitSurface({ materialName: 'rustCabinetMat' }), 'metal');
  assert.equal(classifyHitSurface({ objectSurfaceType: 'glass', metalness: 0.86 }), 'glass');
  assert.equal(classifyHitSurface({ materialSurfaceType: 'glass', metalness: 0.9 }), 'glass');
  assert.equal(classifyHitSurface({ parentSurfaceType: 'glass' }), 'glass');
  assert.equal(classifyHitSurface({ objectName: 'Apartment_WindowGlass' }), 'glass');
  assert.equal(classifyHitSurface({ objectName: 'Bedroom_FloorMirrorGlass', metalness: 0.86 }), 'glass');
  assert.equal(classifyHitSurface({ materialName: 'stairwellWindowPaneMat' }), 'glass');
  assert.equal(classifyHitSurface({}), 'concrete');
});

test('recoil curve kicks camera and arm rapidly up, then returns cleanly to zero across repeated shots', () => {
  let state = createInitialPistolRecoilState();
  assert.equal(state.active, false);
  assert.equal(state.camPitchOffsetRad, 0);

  for (let shot = 0; shot < 5; shot++) {
    state = triggerPistolRecoil(state);
    assert.equal(state.active, true);
    assert.equal(state.cooldownLeft, PISTOL_COOLDOWN_SEC);

    // Peak around RECOIL_KICK_TIME_SEC
    state = stepPistolRecoil(state, RECOIL_KICK_TIME_SEC);
    assert.equal(state.active, true);
    assert.ok(Math.abs(state.camPitchOffsetRad - RECOIL_CAMERA_KICK_RAD) < 1e-6);
    assert.ok(state.kickZ > 0.04);
    assert.ok(state.pitchRad > 0.15);

    // Halfway through return it is smaller than peak
    state = stepPistolRecoil(state, 0.08);
    assert.ok(state.kickZ < 0.03);
    assert.ok(state.camPitchOffsetRad < RECOIL_CAMERA_KICK_RAD * 0.6);

    // Past end of recoil duration everything resets cleanly to exactly 0
    state = stepPistolRecoil(state, RECOIL_TOTAL_TIME_SEC);
    assert.equal(state.active, false);
    assert.equal(state.kickZ, 0);
    assert.equal(state.kickY, 0);
    assert.equal(state.pitchRad, 0);
    assert.equal(state.camPitchOffsetRad, 0);
    assert.equal(state.cooldownLeft, 0);
  }
});

test('muzzle flash light and visual bloom peak sharply, scatter wide, and fade cleanly to zero', () => {
  assert.ok(MUZZLE_LIGHT_PEAK_INTENSITY >= 35);
  assert.ok(MUZZLE_LIGHT_DISTANCE >= 18);
  assert.ok(MUZZLE_LIGHT_DURATION_SEC > MUZZLE_FLASH_DURATION_SEC);

  const lightStart = computeMuzzleFlashLightIntensity(MUZZLE_LIGHT_DURATION_SEC);
  const lightMid = computeMuzzleFlashLightIntensity(MUZZLE_LIGHT_DURATION_SEC * 0.5);
  const lightLate = computeMuzzleFlashLightIntensity(MUZZLE_LIGHT_DURATION_SEC * 0.15);
  assert.ok(Math.abs(lightStart - MUZZLE_LIGHT_PEAK_INTENSITY) < 1e-6);
  assert.ok(lightMid > lightLate && lightMid < lightStart);
  assert.ok(lightLate > 0);
  assert.equal(computeMuzzleFlashLightIntensity(0), 0);
  assert.equal(computeMuzzleFlashLightIntensity(-0.05), 0);

  const visStart = computeMuzzleFlashVisual(MUZZLE_FLASH_DURATION_SEC);
  const visMid = computeMuzzleFlashVisual(MUZZLE_FLASH_DURATION_SEC * 0.5);
  const visEnd = computeMuzzleFlashVisual(0);
  assert.ok(Math.abs(visStart.opacity - 1) < 1e-6);
  assert.ok(visMid.scale > visStart.scale);
  assert.ok(visMid.opacity > 0 && visMid.opacity < visStart.opacity);
  assert.equal(visEnd.opacity, 0);
  assert.equal(computeMuzzleFlashVisual(-0.01).opacity, 0);
});

