import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { attachDecalLocalTransform, syncDecalWorldTransform } from './ballistics';
import { DOOR_OPEN_ANGLE, ENTRANCE_DOOR_SPEC } from './entranceDoorLogic';

function assertVecNear(actual: THREE.Vector3, expected: THREE.Vector3, eps = 1e-5) {
  assert.ok(
    Math.abs(actual.x - expected.x) < eps &&
      Math.abs(actual.y - expected.y) < eps &&
      Math.abs(actual.z - expected.z) < eps,
    `Expected (${expected.x}, ${expected.y}, ${expected.z}), got (${actual.x}, ${actual.y}, ${actual.z})`,
  );
}

test('anchored bullet decal swings identically with entrance door pivot from closed to open', () => {
  const root = new THREE.Group();
  const doorPivot = new THREE.Group();
  doorPivot.position.set(ENTRANCE_DOOR_SPEC.pivotX, 0, ENTRANCE_DOOR_SPEC.pivotZ);
  root.add(doorPivot);

  // Simulate interior hit point near center of closed door leaf facing -Z (into corridor)
  const hitPoint = new THREE.Vector3(
    ENTRANCE_DOOR_SPEC.pivotX - ENTRANCE_DOOR_SPEC.width * 0.5,
    1.25,
    ENTRANCE_DOOR_SPEC.pivotZ - ENTRANCE_DOOR_SPEC.thickness * 0.5 - 0.005,
  );
  const hitNormal = new THREE.Vector3(0, 0, -1);
  const hitQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), hitNormal);

  const localPos = new THREE.Vector3();
  const localQuat = new THREE.Quaternion();
  attachDecalLocalTransform(doorPivot, hitPoint, hitQuat, localPos, localQuat);

  // Put a reference marker directly inside doorPivot to compare exact ground-truth transform
  const refMarker = new THREE.Object3D();
  refMarker.position.copy(localPos);
  refMarker.quaternion.copy(localQuat);
  doorPivot.add(refMarker);

  const decalMesh = new THREE.Object3D();

  // Check closed, mid-swing, and fully open angles
  for (const frac of [0, 0.35, 0.7, 1.0]) {
    doorPivot.rotation.y = DOOR_OPEN_ANGLE * frac;
    syncDecalWorldTransform(doorPivot, localPos, localQuat, decalMesh);
    doorPivot.updateMatrixWorld(true);

    const expectedPos = new THREE.Vector3();
    const expectedQuat = new THREE.Quaternion();
    refMarker.getWorldPosition(expectedPos);
    refMarker.getWorldQuaternion(expectedQuat);

    assertVecNear(decalMesh.position, expectedPos);
    assert.ok(
      Math.abs(decalMesh.quaternion.dot(expectedQuat)) > 1 - 1e-6,
      `Decal quaternion drifted at fraction ${frac}`,
    );

    // Ensure decal normal stays perpendicular to door leaf face
    const decalForward = new THREE.Vector3(0, 0, 1).applyQuaternion(decalMesh.quaternion);
    const doorForward = new THREE.Vector3(0, 0, -1).applyQuaternion(doorPivot.quaternion);
    assertVecNear(decalForward, doorForward);
  }
});

test('decal shot on open door stays glued when door closes again', () => {
  const root = new THREE.Group();
  const doorPivot = new THREE.Group();
  doorPivot.position.set(ENTRANCE_DOOR_SPEC.pivotX, 0, ENTRANCE_DOOR_SPEC.pivotZ);
  doorPivot.rotation.y = DOOR_OPEN_ANGLE;
  root.add(doorPivot);

  const doorLeafLocalHit = new THREE.Vector3(-0.35, 1.4, ENTRANCE_DOOR_SPEC.thickness * 0.5 + 0.005);
  const doorLeafLocalNormal = new THREE.Vector3(0, 0, 1);

  doorPivot.updateMatrixWorld(true);
  const worldHit = doorLeafLocalHit.clone().applyMatrix4(doorPivot.matrixWorld);
  const worldNormal = doorLeafLocalNormal.clone().applyQuaternion(doorPivot.quaternion);
  const worldQuat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    worldNormal,
  );

  const localPos = new THREE.Vector3();
  const localQuat = new THREE.Quaternion();
  attachDecalLocalTransform(doorPivot, worldHit, worldQuat, localPos, localQuat);

  // Close the door completely
  doorPivot.rotation.y = 0;
  const decalMesh = new THREE.Object3D();
  syncDecalWorldTransform(doorPivot, localPos, localQuat, decalMesh);

  const expectedClosed = doorLeafLocalHit
    .clone()
    .add(new THREE.Vector3(ENTRANCE_DOOR_SPEC.pivotX, 0, ENTRANCE_DOOR_SPEC.pivotZ));
  assertVecNear(decalMesh.position, expectedClosed);
  const decalForward = new THREE.Vector3(0, 0, 1).applyQuaternion(decalMesh.quaternion);
  assertVecNear(decalForward, doorLeafLocalNormal);
});
