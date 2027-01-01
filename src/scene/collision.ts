import { FLOOR_ZONES } from './layout';
import { ApartmentZone, ColliderBox, Vec2 } from './types';

function resolveCircleBoxLocal(
  lx: number,
  lz: number,
  halfW: number,
  halfD: number,
  radius: number,
): Vec2 | null {
  const closestX = Math.max(-halfW, Math.min(lx, halfW));
  const closestZ = Math.max(-halfD, Math.min(lz, halfD));

  const dx = lx - closestX;
  const dz = lz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return null;
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const overlap = radius - dist;
    return { x: (dx / dist) * overlap, z: (dz / dist) * overlap };
  }

  // Center landed strictly inside the box — push out via shortest face
  const penLeft = Math.abs(lx + halfW);
  const penRight = Math.abs(halfW - lx);
  const penBack = Math.abs(lz + halfD);
  const penFront = Math.abs(halfD - lz);
  const minPen = Math.min(penLeft, penRight, penBack, penFront);

  if (minPen === penLeft) return { x: -halfW - radius - lx, z: 0 };
  if (minPen === penRight) return { x: halfW + radius - lx, z: 0 };
  if (minPen === penBack) return { x: 0, z: -halfD - radius - lz };
  return { x: 0, z: halfD + radius - lz };
}

export function isColliderActiveAtHeight(
  collider: ColliderBox,
  playerY: number,
  stepForgiveness = 0,
): boolean {
  const cMin = collider.minY ?? 0.0;
  const cMax = collider.maxY ?? 2.2;
  const bodyMin = playerY + 0.15;
  const bodyMax = playerY + 1.55;
  if (stepForgiveness > 0 && collider.kind === 'furniture' && playerY >= cMax - stepForgiveness) {
    return false;
  }
  return bodyMax >= cMin && bodyMin <= cMax;
}

/**
 * Resolves a circular player footprint against axis-aligned and oriented collision boxes.
 * Filters colliders against playerY so multi-story stairwell levels stay isolated.
 */
export function resolvePlayerCollisions(
  position: Vec2,
  radius: number,
  colliders: readonly ColliderBox[],
  iterations = 4,
  playerY = 0,
  stepForgiveness = 0,
): Vec2 {
  let x = position.x;
  let z = position.z;

  for (let pass = 0; pass < iterations; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      if (!isColliderActiveAtHeight(b, playerY, stepForgiveness)) continue;

      if (b.obb) {
        const { centerX, centerZ, halfWidth, halfDepth, rotationY } = b.obb;
        const cos = Math.cos(rotationY);
        const sin = Math.sin(rotationY);
        // Three.js Y-rotation local basis: X = (cos, -sin), Z = (sin, cos)
        const rx = x - centerX;
        const rz = z - centerZ;
        const lx = rx * cos - rz * sin;
        const lz = rx * sin + rz * cos;

        const push = resolveCircleBoxLocal(lx, lz, halfWidth, halfDepth, radius);
        if (push) {
          x += push.x * cos + push.z * sin;
          z += -push.x * sin + push.z * cos;
        }
        continue;
      }

      const centerX = (b.minX + b.maxX) * 0.5;
      const centerZ = (b.minZ + b.maxZ) * 0.5;
      const push = resolveCircleBoxLocal(
        x - centerX,
        z - centerZ,
        (b.maxX - b.minX) * 0.5,
        (b.maxZ - b.minZ) * 0.5,
        radius,
      );
      if (push) {
        x += push.x;
        z += push.z;
      }
    }
  }

  return { x, z };
}

export function detectApartmentZone(x: number, z: number, playerY = 0): ApartmentZone {
  if (z > 4.72 || playerY < -1.0 || playerY > 1.0) {
    if (playerY >= 4.5) return 'stairwell_5';
    if (playerY >= 1.5) return 'stairwell_4';
    if (playerY >= -1.5) return 'stairwell_3';
    if (playerY >= -4.5) return 'stairwell_2';
    return 'stairwell_1';
  }
  // Check non-corridor rooms first so doorways resolve decisively
  for (let i = 0; i < FLOOR_ZONES.length; i++) {
    const f = FLOOR_ZONES[i];
    if (f.zone === 'corridor') continue;
    if (x >= f.minX && x <= f.maxX && z >= f.minZ && z <= f.maxZ) {
      return f.zone;
    }
  }
  return 'corridor';
}

export function computeMovementDelta(
  inputX: number,
  inputY: number,
  yaw: number,
  speed: number,
  dt: number,
): Vec2 {
  const mag = Math.hypot(inputX, inputY);
  if (mag < 1e-4) {
    return { x: 0, z: 0 };
  }
  const clampedMag = Math.min(1, mag);
  const nx = (inputX / mag) * clampedMag;
  const ny = (inputY / mag) * clampedMag;

  // Forward direction when yaw = 0 is (0, -1). Positive yaw turns left (+CCW around Y).
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  // inputY > 0 is forward (pushing joystick up or pressing W)
  const moveX = (forwardX * ny + rightX * nx) * speed * dt;
  const moveZ = (forwardZ * ny + rightZ * nx) * speed * dt;
  return { x: moveX, z: moveZ };
}
