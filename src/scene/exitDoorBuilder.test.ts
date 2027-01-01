import test from 'node:test';
import assert from 'node:assert/strict';
import { EXIT_DOOR_SPEC } from './exitDoorBuilder';
import { KEY_PLACEMENTS } from './keyLogic';
import { buildStairwellColliders, LOBBY_BOTTOM_Y, LOBBY_VESTIBULE_NORTH_Z } from '../stairwell';

test('EXIT_DOOR_SPEC aligns flush with Floor 1 vestibule and clears the hanging gate key', () => {
  assert.equal(EXIT_DOOR_SPEC.y, LOBBY_BOTTOM_Y);
  assert.equal(EXIT_DOOR_SPEC.z, LOBBY_VESTIBULE_NORTH_Z);

  const gateKey = KEY_PLACEMENTS.find((k) => k.id === 'key_f1_gate_wall');
  assert.ok(gateKey, 'expected key_f1_gate_wall placement');

  // Door protrusion must stay clear of key_f1_gate_wall along Z on the west wall
  const doorFrontZ = EXIT_DOOR_SPEC.z + EXIT_DOOR_SPEC.maxDepthZ;
  assert.ok(gateKey.z > doorFrontZ + 0.15, `gate key z=${gateKey.z} too close to door front z=${doorFrontZ}`);

  // Collider remains permanently present and locked
  const colliders = buildStairwellColliders();
  const locked = colliders.find((c) => c.id === 'sw_locked_entrance_doors');
  assert.ok(locked, 'missing sw_locked_entrance_doors collider');
  assert.equal(locked.kind, 'door');
});

test('buildDetailedExitDoor stays strictly low-poly and batched for mobile performance', async () => {
  const { buildDetailedExitDoor } = await import('./exitDoorBuilder');
  const prevDoc = (globalThis as { document?: unknown }).document;
  const stubCtx = new Proxy(
    {},
    { get: () => (...args: unknown[]) => (args.length ? { addColorStop() {} } : {}) },
  );
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({ width: 512, height: 512, getContext: () => stubCtx }),
  };
  try {
    const built = buildDetailedExitDoor();
    try {
      assert.ok(built.triangleCount > 500 && built.triangleCount < 8000, `unexpected triangleCount=${built.triangleCount}`);
      assert.ok(built.meshCount <= 16, `expected batched draw calls <= 16, got ${built.meshCount}`);
    } finally {
      built.dispose();
    }
  } finally {
    if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = prevDoc;
  }
});
