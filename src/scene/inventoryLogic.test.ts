import assert from 'node:assert/strict';
import test from 'node:test';
import { buildColliders } from './layout';
import { KEY_PLACEMENTS } from './keyLogic';
import {
  beginEquipSwap,
  canSelectInventorySlot,
  canShowKnifePickup,
  createInitialEquipSwapState,
  INVENTORY_SLOT_COUNT,
  KNIFE_TABLE_PLACEMENT,
  SLOT_FLASHLIGHT,
  SLOT_KNIFE,
  SLOT_NONE,
  SLOT_PISTOL,
  stepEquipSwap,
  SWAP_DROP_MAX_Y,
  SWAP_HALF_DURATION,
} from './inventoryLogic';

test('inventory has exactly 5 slots with flashlight always selectable and knife/pistol gated', () => {
  assert.equal(INVENTORY_SLOT_COUNT, 5);
  assert.equal(canSelectInventorySlot(SLOT_FLASHLIGHT, false), true);
  assert.equal(canSelectInventorySlot(SLOT_FLASHLIGHT, true), true);
  assert.equal(canSelectInventorySlot(SLOT_KNIFE, false), false);
  assert.equal(canSelectInventorySlot(SLOT_KNIFE, true), true);
  assert.equal(canSelectInventorySlot(SLOT_PISTOL, true, true, false), false);
  assert.equal(canSelectInventorySlot(SLOT_PISTOL, false, true, true), true);
  assert.equal(canSelectInventorySlot(3, true, true, true), false);
  assert.equal(canSelectInventorySlot(4, true, true, true), false);
  assert.equal(canSelectInventorySlot(-1, true, true, true), false);
  assert.equal(canSelectInventorySlot(5, true, true, true), false);
  assert.equal(canSelectInventorySlot(1.5, true, true, true), false);
});

test('knife table placement sits inside living room tabletop with 3-5mm gap and clear of key', () => {
  const k = KNIFE_TABLE_PLACEMENT;
  assert.ok(k.targetLength >= 0.24 && k.targetLength <= 0.30);
  assert.ok(k.microGap >= 0.003 && k.microGap <= 0.005);
  // Shabby table bounds: X [-0.88, 0.68], Z [-3.48, -2.62]
  assert.ok(k.x > -0.80 && k.x < 0.60);
  assert.ok(k.z > -3.40 && k.z < -2.65);

  const tableKey = KEY_PLACEMENTS.find((p) => p.id === 'key_living_table');
  assert.ok(tableKey);
  const distToKey = Math.hypot(k.x - tableKey.x, k.z - tableKey.z);
  assert.ok(distToKey >= 0.14 && distToKey <= 0.35, `Expected knife close to key, got ${distToKey}`);
});

test('canShowKnifePickup respects distance, facing angle, LOS, and picked-up state', () => {
  const colliders = buildColliders();
  const { x: kx, z: kz } = KNIFE_TABLE_PLACEMENT;

  // Standing in front of the table (south side, z > kz) facing north (yaw = 0 -> -Z)
  assert.equal(canShowKnifePickup(kx, kz + 0.9, 0, false, colliders), true);

  // Already picked up -> hidden immediately
  assert.equal(canShowKnifePickup(kx, kz + 0.9, 0, true, colliders), false);

  // Looking away (yaw = PI -> +Z) -> hidden
  assert.equal(canShowKnifePickup(kx, kz + 0.9, Math.PI, false, colliders), false);

  // Too far away -> hidden
  assert.equal(canShowKnifePickup(kx, kz + 2.4, 0, false, colliders), false);

  // Blocked by corridor/room wall -> hidden
  assert.equal(canShowKnifePickup(2.5, kz + 0.4, Math.PI / 2, false, colliders), false);
});

test('equip-swap state machine lowers, swaps at bottom, and raises smoothly back to idle', () => {
  let state = createInitialEquipSwapState(SLOT_FLASHLIGHT);
  assert.equal(state.phase, 'idle');
  assert.equal(state.activeSlot, SLOT_FLASHLIGHT);

  // Selecting already active slot is a no-op
  assert.equal(beginEquipSwap(state, SLOT_FLASHLIGHT).phase, 'idle');

  // Begin swap to knife
  state = beginEquipSwap(state, SLOT_KNIFE);
  assert.equal(state.phase, 'lowering');

  // Mid-lowering: still holding flashlight, moved partway down
  const midDown = stepEquipSwap(state, SWAP_HALF_DURATION * 0.5);
  state = midDown.state;
  assert.equal(midDown.didSwapItem, false);
  assert.equal(state.activeSlot, SLOT_FLASHLIGHT);
  assert.ok(midDown.swapDropY < -0.1 && midDown.swapDropY > SWAP_DROP_MAX_Y);

  // Cross bottom point -> item swaps to knife and phase becomes raising
  const crossed = stepEquipSwap(state, SWAP_HALF_DURATION * 0.55);
  state = crossed.state;
  assert.equal(crossed.didSwapItem, true);
  assert.equal(state.activeSlot, SLOT_KNIFE);
  assert.equal(state.phase, 'raising');
  assert.ok(crossed.swapDropY <= SWAP_DROP_MAX_Y * 0.95);

  // Finish raising -> idle at 0 offset holding knife
  const done = stepEquipSwap(state, SWAP_HALF_DURATION);
  state = done.state;
  assert.equal(state.phase, 'idle');
  assert.equal(state.activeSlot, SLOT_KNIFE);
  assert.equal(done.swapDropY, 0);
  assert.equal(done.swapPitchRad, 0);
  assert.equal(done.didSwapItem, false);
});

test('equip-swap cleanly reverses if user switches back mid-raise', () => {
  let state = beginEquipSwap(createInitialEquipSwapState(SLOT_FLASHLIGHT), SLOT_KNIFE);
  state = stepEquipSwap(state, SWAP_HALF_DURATION + 0.08).state;
  assert.equal(state.phase, 'raising');
  assert.equal(state.activeSlot, SLOT_KNIFE);

  // User taps flashlight again while knife is raising
  state = beginEquipSwap(state, SLOT_FLASHLIGHT);
  assert.equal(state.phase, 'lowering');
  assert.equal(state.pendingSlot, SLOT_FLASHLIGHT);

  // Completes back into flashlight
  state = stepEquipSwap(state, SWAP_HALF_DURATION).state;
  assert.equal(state.activeSlot, SLOT_FLASHLIGHT);
  assert.equal(state.phase, 'raising');
  const finalStep = stepEquipSwap(state, SWAP_HALF_DURATION);
  assert.equal(finalStep.state.phase, 'idle');
  assert.equal(finalStep.state.activeSlot, SLOT_FLASHLIGHT);
  assert.equal(finalStep.swapDropY, 0);
});

test('handheld charging holsters arm below screen, disables slot 1, and raises cleanly on completion or knife select', () => {
  assert.equal(canSelectInventorySlot(SLOT_FLASHLIGHT, true, false), false);
  assert.equal(canSelectInventorySlot(SLOT_KNIFE, true, false), true);

  let state = beginEquipSwap(createInitialEquipSwapState(SLOT_FLASHLIGHT), SLOT_NONE);
  assert.equal(state.phase, 'lowering');
  assert.equal(state.pendingSlot, SLOT_NONE);

  // At bottom -> enters holstered and triggers item hide
  const atBottom = stepEquipSwap(state, SWAP_HALF_DURATION + 0.01);
  state = atBottom.state;
  assert.equal(state.phase, 'holstered');
  assert.equal(state.activeSlot, SLOT_NONE);
  assert.equal(atBottom.didSwapItem, true);
  assert.equal(atBottom.swapDropY, SWAP_DROP_MAX_Y);

  // Remains fully lowered while waiting for charge timer
  const hold = stepEquipSwap(state, 3.0);
  state = hold.state;
  assert.equal(state.phase, 'holstered');
  assert.equal(hold.swapDropY, SWAP_DROP_MAX_Y);
  assert.equal(hold.didSwapItem, false);

  // Raise flashlight automatically when 10s finishes
  const raisingFl = beginEquipSwap(state, SLOT_FLASHLIGHT);
  assert.equal(raisingFl.phase, 'raising');
  assert.equal(raisingFl.activeSlot, SLOT_FLASHLIGHT);
  const doneFl = stepEquipSwap(raisingFl, SWAP_HALF_DURATION);
  assert.equal(doneFl.state.phase, 'idle');
  assert.equal(doneFl.state.activeSlot, SLOT_FLASHLIGHT);
  assert.equal(doneFl.swapDropY, 0);

  // Or raise knife mid-charge directly from holstered
  const raisingKnife = beginEquipSwap(state, SLOT_KNIFE);
  assert.equal(raisingKnife.phase, 'raising');
  assert.equal(raisingKnife.activeSlot, SLOT_KNIFE);
});

test('mid-lower holster redirect to knife seamlessly swaps to knife without sticking holstered', () => {
  let state = beginEquipSwap(createInitialEquipSwapState(SLOT_FLASHLIGHT), SLOT_NONE);
  state = stepEquipSwap(state, SWAP_HALF_DURATION * 0.4).state;
  state = beginEquipSwap(state, SLOT_KNIFE);
  assert.equal(state.phase, 'lowering');
  assert.equal(state.pendingSlot, SLOT_KNIFE);

  const crossed = stepEquipSwap(state, SWAP_HALF_DURATION * 0.7);
  assert.equal(crossed.state.phase, 'raising');
  assert.equal(crossed.state.activeSlot, SLOT_KNIFE);
  assert.equal(crossed.didSwapItem, true);
});
