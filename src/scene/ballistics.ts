import * as THREE from 'three';
import {
  CONCRETE_DECAL_LIFETIME_SEC,
  GLASS_DECAL_LIFETIME_SEC,
  HitSurfaceType,
  METAL_DECAL_LIFETIME_SEC,
} from './pistolLogic';

const DECAL_POOL_SIZE = 28;
const SPARK_POOL_SIZE = 42;
const DUST_POOL_SIZE = 28;

const _normalQuat = new THREE.Quaternion();
const _rollQuat = new THREE.Quaternion();
const _worldQuat = new THREE.Quaternion();
const _anchorWorldQuat = new THREE.Quaternion();
const _invAnchorMatrix = new THREE.Matrix4();
const _offsetWorldPos = new THREE.Vector3();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _tangentA = new THREE.Vector3();
const _tangentB = new THREE.Vector3();
const _refUp = new THREE.Vector3(0, 1, 0);
const _refAlt = new THREE.Vector3(1, 0, 0);

/** Converts a decal's world position and quaternion into an anchor object's local frame. */
export function attachDecalLocalTransform(
  anchor: THREE.Object3D,
  worldPos: THREE.Vector3,
  worldQuat: THREE.Quaternion,
  outLocalPos: THREE.Vector3,
  outLocalQuat: THREE.Quaternion,
): void {
  anchor.updateWorldMatrix(true, false);
  _invAnchorMatrix.copy(anchor.matrixWorld).invert();
  outLocalPos.copy(worldPos).applyMatrix4(_invAnchorMatrix);
  anchor.getWorldQuaternion(_anchorWorldQuat);
  outLocalQuat.copy(_anchorWorldQuat).invert().multiply(worldQuat);
}

/** Updates a decal mesh's world position and quaternion from its anchor object's current transform. */
export function syncDecalWorldTransform(
  anchor: THREE.Object3D,
  localPos: THREE.Vector3,
  localQuat: THREE.Quaternion,
  outMesh: THREE.Object3D,
): void {
  anchor.updateWorldMatrix(true, false);
  outMesh.position.copy(localPos).applyMatrix4(anchor.matrixWorld);
  anchor.getWorldQuaternion(_anchorWorldQuat);
  outMesh.quaternion.copy(_anchorWorldQuat).multiply(localQuat);
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** 128×128 crisp concrete bullet hole: deep dark core, chipped pale crater rim, fine radial cracks. */
function createConcreteBulletHoleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(4109);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle dusty halo around crater
  const dust = ctx.createRadialGradient(cx, cy, 8, cx, cy, 56);
  dust.addColorStop(0, 'rgba(135, 130, 122, 0.34)');
  dust.addColorStop(0.55, 'rgba(92, 88, 82, 0.16)');
  dust.addColorStop(1, 'rgba(70, 68, 64, 0)');
  ctx.fillStyle = dust;
  ctx.fillRect(0, 0, size, size);

  // Fine radial hairline cracks
  const crackCount = 7;
  for (let i = 0; i < crackCount; i++) {
    let ang = (i / crackCount) * Math.PI * 2 + (rng() - 0.5) * 0.55;
    let x = cx + Math.cos(ang) * 14;
    let y = cy + Math.sin(ang) * 14;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 3 + Math.floor(rng() * 3);
    for (let s = 0; s < segs; s++) {
      ang += (rng() - 0.5) * 0.55;
      const step = 6 + rng() * 9;
      x += Math.cos(ang) * step;
      y += Math.sin(ang) * step;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(20, 18, 16, 0.78)';
    ctx.lineWidth = 1.6 - i * 0.06;
    ctx.stroke();
  }

  // Chipped pale concrete crater rim (irregular jagged polygon)
  ctx.beginPath();
  const pts = 18;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = 20 + rng() * 11;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const rimGrad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 32);
  rimGrad.addColorStop(0, 'rgba(62, 58, 52, 0.96)');
  rimGrad.addColorStop(0.55, 'rgba(176, 171, 160, 0.92)');
  rimGrad.addColorStop(1, 'rgba(128, 124, 116, 0.0)');
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Scattered light chip flecks
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const d = 22 + rng() * 22;
    ctx.fillStyle = rng() > 0.4 ? 'rgba(195, 190, 180, 0.65)' : 'rgba(30, 28, 25, 0.6)';
    ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 2.2, 2.2);
  }

  // Deep dark central bullet bore
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 10 + rng() * 4.5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 15);
  core.addColorStop(0, 'rgba(4, 4, 5, 1)');
  core.addColorStop(0.7, 'rgba(14, 13, 12, 0.98)');
  core.addColorStop(1, 'rgba(42, 38, 34, 0.85)');
  ctx.fillStyle = core;
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** 128×128 crisp metal bullet puncture: dark hole, bright torn steel rim, light gunpowder soot. */
function createMetalBulletHoleTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(9917);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle dark soot halo
  const soot = ctx.createRadialGradient(cx, cy, 8, cx, cy, 48);
  soot.addColorStop(0, 'rgba(8, 8, 10, 0.62)');
  soot.addColorStop(0.45, 'rgba(18, 18, 22, 0.28)');
  soot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = soot;
  ctx.fillRect(0, 0, size, size);

  // Thin bright shiny metallic torn rim petals
  ctx.beginPath();
  const pts = 18;
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const r = 13 + (i % 2 === 0 ? 4.5 : 1.5) + rng() * 3.5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const metalRim = ctx.createLinearGradient(cx - 20, cy - 20, cx + 20, cy + 20);
  metalRim.addColorStop(0, 'rgba(242, 246, 252, 0.96)');
  metalRim.addColorStop(0.45, 'rgba(148, 156, 168, 0.92)');
  metalRim.addColorStop(1, 'rgba(220, 226, 236, 0.95)');
  ctx.fillStyle = metalRim;
  ctx.fill();

  // Sharp dark steel puncture core
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = 9.5 + rng() * 2.5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 13);
  core.addColorStop(0, 'rgba(2, 2, 4, 1)');
  core.addColorStop(0.75, 'rgba(12, 13, 16, 0.99)');
  core.addColorStop(1, 'rgba(40, 44, 52, 0.85)');
  ctx.fillStyle = core;
  ctx.fill();

  // Tiny glint highlights around torn lip
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 12.5, -Math.PI * 0.85, -Math.PI * 0.25);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** 256×256 crisp shattered glass bullet hole: dark puncture, frosted crushed collar, radial spiderweb cracks & concentric rings. */
function createGlassBulletCrackTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(7331);
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Subtle frosted halo from pulverized glass dust around impact
  const frost = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
  frost.addColorStop(0, 'rgba(225, 240, 250, 0.72)');
  frost.addColorStop(0.45, 'rgba(205, 224, 238, 0.32)');
  frost.addColorStop(1, 'rgba(190, 215, 232, 0)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, 0, size, size);

  // Radial spiderweb fracture arms (with slight jagged bends & forked branches)
  const armCount = 11;
  const armAngles: number[] = [];
  const armPoints: Array<Array<{ x: number; y: number }>> = [];
  for (let i = 0; i < armCount; i++) {
    let ang = (i / armCount) * Math.PI * 2 + (rng() - 0.5) * 0.28;
    armAngles.push(ang);
    const maxLen = 58 + rng() * 58;
    const pts: Array<{ x: number; y: number }> = [];
    let r = 8;
    while (r < maxLen) {
      ang += (rng() - 0.5) * 0.14;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      pts.push({ x, y });
      r += 12 + rng() * 14;
    }
    armPoints.push(pts);

    // Subtle dark backing line for contrast on bright/frosted panes
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = 'rgba(28, 42, 54, 0.46)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Bright icy-white glass refraction crack line
    ctx.beginPath();
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x + 0.6, p.y - 0.6) : ctx.lineTo(p.x + 0.6, p.y - 0.6)));
    ctx.strokeStyle = 'rgba(235, 246, 255, 0.92)';
    ctx.lineWidth = 1.45;
    ctx.stroke();

    // Occasional forked secondary fracture
    if (pts.length >= 3 && rng() < 0.62) {
      const bStart = pts[1 + Math.floor(rng() * Math.max(1, pts.length - 2))];
      const bAng = ang + (rng() < 0.5 ? 1 : -1) * (0.4 + rng() * 0.45);
      const bLen = 16 + rng() * 24;
      const bx = bStart.x + Math.cos(bAng) * bLen;
      const by = bStart.y + Math.sin(bAng) * bLen;
      ctx.beginPath();
      ctx.moveTo(bStart.x, bStart.y);
      ctx.lineTo(bx, by);
      ctx.strokeStyle = 'rgba(225, 240, 252, 0.72)';
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
  }

  // Concentric spiderweb ring fractures connecting adjacent radial arms
  const ringRadii = [22, 38, 56, 76];
  for (let ri = 0; ri < ringRadii.length; ri++) {
    const baseR = ringRadii[ri];
    for (let i = 0; i < armCount; i++) {
      if (ri >= 2 && rng() < 0.34) continue; // broken/partial outer rings read naturally
      const a0 = armAngles[i];
      const a1 = armAngles[(i + 1) % armCount] + (i === armCount - 1 ? Math.PI * 2 : 0);
      const r0 = baseR + (rng() - 0.5) * 5;
      const r1 = baseR + (rng() - 0.5) * 5;
      const x0 = cx + Math.cos(a0) * r0;
      const y0 = cy + Math.sin(a0) * r0;
      const x1 = cx + Math.cos(a1) * r1;
      const y1 = cy + Math.sin(a1) * r1;

      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.strokeStyle = 'rgba(228, 244, 255, 0.78)';
      ctx.lineWidth = ri === 0 ? 1.5 : 1.05;
      ctx.stroke();
    }
  }

  // Jagged crushed frosted white glass ring right around bullet hole
  ctx.beginPath();
  const ringPts = 16;
  for (let i = 0; i < ringPts; i++) {
    const a = (i / ringPts) * Math.PI * 2;
    const r = 10 + (i % 2 === 0 ? 5.5 : 1.5) + rng() * 3.5;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(220, 238, 248, 0.88)';
  ctx.fill();

  // Sharp dark central puncture through the glass
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = 6.2 + rng() * 2.8;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const core = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, 9);
  core.addColorStop(0, 'rgba(2, 6, 12, 0.96)');
  core.addColorStop(0.75, 'rgba(10, 18, 28, 0.92)');
  core.addColorStop(1, 'rgba(180, 210, 228, 0.5)');
  ctx.fillStyle = core;
  ctx.fill();

  // Crisp top-left glass chip glint
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 10.5, -Math.PI * 0.9, -Math.PI * 0.3);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural bright white-gold fiery muzzle flash star texture. */
function createMuzzleFlashTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);

  // Hot white-gold core + rich amber outer bloom
  const bloom = ctx.createRadialGradient(cx, cy, 4, cx, cy, 122);
  bloom.addColorStop(0, 'rgba(255, 255, 248, 1)');
  bloom.addColorStop(0.18, 'rgba(255, 232, 160, 0.98)');
  bloom.addColorStop(0.42, 'rgba(255, 165, 58, 0.72)');
  bloom.addColorStop(0.72, 'rgba(255, 92, 18, 0.25)');
  bloom.addColorStop(1, 'rgba(255, 55, 8, 0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, 0, size, size);

  // Jagged 8-petal supersonic flame spikes
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 124 : 84;
    const halfW = i % 2 === 0 ? 16 : 11;
    const g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, 'rgba(255, 255, 246, 0.98)');
    g.addColorStop(0.35, 'rgba(255, 206, 98, 0.85)');
    g.addColorStop(0.72, 'rgba(255, 118, 28, 0.35)');
    g.addColorStop(1, 'rgba(255, 65, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -halfW);
    ctx.lineTo(len, 0);
    ctx.lineTo(0, halfW);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Wide soft radial glow simulating light scattering through air/powder smoke around the muzzle. */
function createMuzzleFlashHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 224, 152, 0.65)');
  g.addColorStop(0.35, 'rgba(255, 154, 54, 0.32)');
  g.addColorStop(0.72, 'rgba(255, 96, 22, 0.10)');
  g.addColorStop(1, 'rgba(255, 60, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSoftParticleTexture(inner: string, outer: string): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, outer);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface DecalSlot {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  lifetime: number;
  surface: HitSurfaceType;
  seq: number;
  anchor: THREE.Object3D | null;
  localPos: THREE.Vector3;
  localQuat: THREE.Quaternion;
}

interface ParticleState {
  active: boolean;
  age: number;
  lifetime: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface BallisticsVfxSystem {
  group: THREE.Group;
  decalMeshes: THREE.Mesh[];
  sparkPoints: THREE.Points;
  dustPoints: THREE.Points;
  spawnDecal: (
    point: THREE.Vector3,
    worldNormal: THREE.Vector3,
    surface: HitSurfaceType,
    anchor?: THREE.Object3D | null,
  ) => void;
  spawnSparks: (point: THREE.Vector3, worldNormal: THREE.Vector3) => void;
  spawnDust: (point: THREE.Vector3, worldNormal: THREE.Vector3) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createBallisticsVfxSystem(): BallisticsVfxSystem {
  const group = new THREE.Group();
  group.name = 'Ballistics_VFX_Pool';

  const concreteTex = createConcreteBulletHoleTexture();
  const metalTex = createMetalBulletHoleTexture();
  const glassTex = createGlassBulletCrackTexture();
  const sparkTex = createSoftParticleTexture('rgba(255,244,185,1)', 'rgba(255,156,42,0.85)');
  const dustTex = createSoftParticleTexture('rgba(176,170,158,0.68)', 'rgba(128,124,116,0.28)');

  const decalGeo = new THREE.PlaneGeometry(0.068, 0.068);
  const concreteMat = new THREE.MeshBasicMaterial({
    map: concreteTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const metalMat = new THREE.MeshBasicMaterial({
    map: metalTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const glassMat = new THREE.MeshBasicMaterial({
    map: glassTex,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const decals: DecalSlot[] = [];
  const decalMeshes: THREE.Mesh[] = [];
  let seqCounter = 1;

  for (let i = 0; i < DECAL_POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(decalGeo, concreteMat);
    mesh.visible = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    group.add(mesh);
    decalMeshes.push(mesh);
    decals.push({
      mesh,
      active: false,
      age: 0,
      lifetime: CONCRETE_DECAL_LIFETIME_SEC,
      surface: 'concrete',
      seq: 0,
      anchor: null,
      localPos: new THREE.Vector3(),
      localQuat: new THREE.Quaternion(),
    });
  }

  // Reusable spark particle pool (additive bright orange-yellow)
  const sparkPosArr = new Float32Array(SPARK_POOL_SIZE * 3);
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPosAttr = new THREE.BufferAttribute(sparkPosArr, 3);
  sparkGeo.setAttribute('position', sparkPosAttr);
  sparkGeo.setDrawRange(0, SPARK_POOL_SIZE);

  const sparkMat = new THREE.PointsMaterial({
    map: sparkTex,
    size: 0.048,
    color: 0xffd26a,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    sizeAttenuation: true,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  sparkPoints.renderOrder = 5;
  group.add(sparkPoints);

  const sparks: ParticleState[] = Array.from({ length: SPARK_POOL_SIZE }, (_, i) => {
    sparkPosArr[i * 3 + 1] = -9999;
    return { active: false, age: 0, lifetime: 0.35, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0 };
  });

  // Reusable concrete dust particle pool
  const dustPosArr = new Float32Array(DUST_POOL_SIZE * 3);
  const dustGeo = new THREE.BufferGeometry();
  const dustPosAttr = new THREE.BufferAttribute(dustPosArr, 3);
  dustGeo.setAttribute('position', dustPosAttr);
  dustGeo.setDrawRange(0, DUST_POOL_SIZE);

  const dustMat = new THREE.PointsMaterial({
    map: dustTex,
    size: 0.14,
    color: 0xc2bcb0,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  dustPoints.renderOrder = 4;
  group.add(dustPoints);

  const dusts: ParticleState[] = Array.from({ length: DUST_POOL_SIZE }, (_, i) => {
    dustPosArr[i * 3 + 1] = -9999;
    return { active: false, age: 0, lifetime: 0.45, x: 0, y: -9999, z: 0, vx: 0, vy: 0, vz: 0 };
  });

  let sparkCursor = 0;
  let dustCursor = 0;

  const buildBasis = (n: THREE.Vector3) => {
    const ref = Math.abs(n.y) < 0.92 ? _refUp : _refAlt;
    _tangentA.crossVectors(ref, n).normalize();
    _tangentB.crossVectors(n, _tangentA).normalize();
  };

  const spawnDecal = (
    point: THREE.Vector3,
    worldNormal: THREE.Vector3,
    surface: HitSurfaceType,
    anchor: THREE.Object3D | null = null,
  ) => {
    let slot = decals.find((d) => !d.active);
    if (!slot) {
      // Recycle oldest decal slot
      slot = decals[0];
      for (let i = 1; i < decals.length; i++) {
        if (decals[i].seq < slot.seq) slot = decals[i];
      }
    }

    slot.active = true;
    slot.age = 0;
    slot.surface = surface;
    slot.lifetime =
      surface === 'glass'
        ? GLASS_DECAL_LIFETIME_SEC
        : surface === 'metal'
          ? METAL_DECAL_LIFETIME_SEC
          : CONCRETE_DECAL_LIFETIME_SEC;
    slot.seq = seqCounter++;

    const m = slot.mesh;
    m.material = surface === 'glass' ? glassMat : surface === 'metal' ? metalMat : concreteMat;
    // Offset 5 mm strictly along world hit normal to guarantee zero Z-fighting
    _offsetWorldPos.copy(point).addScaledVector(worldNormal, 0.005);
    _normalQuat.setFromUnitVectors(_zAxis, worldNormal);
    _rollQuat.setFromAxisAngle(_zAxis, Math.random() * Math.PI * 2);
    _worldQuat.copy(_normalQuat).multiply(_rollQuat);
    m.position.copy(_offsetWorldPos);
    m.quaternion.copy(_worldQuat);

    if (anchor) {
      slot.anchor = anchor;
      attachDecalLocalTransform(anchor, _offsetWorldPos, _worldQuat, slot.localPos, slot.localQuat);
    } else {
      slot.anchor = null;
    }

    const scale =
      surface === 'glass'
        ? 1.75 + Math.random() * 0.55
        : surface === 'metal'
          ? 0.78 + Math.random() * 0.18
          : 0.92 + Math.random() * 0.24;
    m.scale.setScalar(scale);
    m.visible = true;
  };

  const spawnSparks = (point: THREE.Vector3, worldNormal: THREE.Vector3) => {
    buildBasis(worldNormal);
    const count = 8 + Math.floor(Math.random() * 7); // 8–14 bright sparks
    for (let i = 0; i < count; i++) {
      const p = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_POOL_SIZE;
      const spreadA = (Math.random() - 0.5) * 2.8;
      const spreadB = (Math.random() - 0.5) * 2.8;
      const out = 1.4 + Math.random() * 2.8;
      p.active = true;
      p.age = 0;
      p.lifetime = 0.25 + Math.random() * 0.2; // 0.25–0.45 s
      p.x = point.x + worldNormal.x * 0.014;
      p.y = point.y + worldNormal.y * 0.014;
      p.z = point.z + worldNormal.z * 0.014;
      p.vx = worldNormal.x * out + _tangentA.x * spreadA + _tangentB.x * spreadB;
      p.vy = worldNormal.y * out + _tangentA.y * spreadA + _tangentB.y * spreadB + 0.65;
      p.vz = worldNormal.z * out + _tangentA.z * spreadA + _tangentB.z * spreadB;
      const idx = i;
      void idx;
    }
    sparkPoints.visible = true;
  };

  const spawnDust = (point: THREE.Vector3, worldNormal: THREE.Vector3) => {
    buildBasis(worldNormal);
    const count = 4 + Math.floor(Math.random() * 3); // 4–6 dust chips
    for (let i = 0; i < count; i++) {
      const p = dusts[dustCursor];
      dustCursor = (dustCursor + 1) % DUST_POOL_SIZE;
      const spreadA = (Math.random() - 0.5) * 0.9;
      const spreadB = (Math.random() - 0.5) * 0.9;
      const out = 0.35 + Math.random() * 0.7;
      p.active = true;
      p.age = 0;
      p.lifetime = 0.35 + Math.random() * 0.15; // 0.35–0.50 s
      p.x = point.x + worldNormal.x * 0.02;
      p.y = point.y + worldNormal.y * 0.02;
      p.z = point.z + worldNormal.z * 0.02;
      p.vx = worldNormal.x * out + _tangentA.x * spreadA + _tangentB.x * spreadB;
      p.vy = worldNormal.y * out + _tangentA.y * spreadA + _tangentB.y * spreadB + 0.18;
      p.vz = worldNormal.z * out + _tangentA.z * spreadA + _tangentB.z * spreadB;
    }
    dustPoints.visible = true;
  };

  const update = (dt: number) => {
    if (dt <= 0) return;

    // Auto-expire decals back to pool and keep anchored decals glued to moving objects
    for (let i = 0; i < decals.length; i++) {
      const d = decals[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.lifetime || (d.anchor && !d.anchor.parent)) {
        d.active = false;
        d.anchor = null;
        d.mesh.visible = false;
        continue;
      }
      if (d.anchor) {
        syncDecalWorldTransform(d.anchor, d.localPos, d.localQuat, d.mesh);
      }
    }

    // Update sparks (ballistic arc + gravity)
    let sparkDirty = false;
    let maxSparkLifeFrac = 0;
    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const p = sparks[i];
      if (!p.active) continue;
      sparkDirty = true;
      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
        sparkPosArr[i * 3 + 1] = -9999;
        continue;
      }
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      sparkPosArr[i * 3] = p.x;
      sparkPosArr[i * 3 + 1] = p.y;
      sparkPosArr[i * 3 + 2] = p.z;
      const frac = 1 - p.age / p.lifetime;
      if (frac > maxSparkLifeFrac) maxSparkLifeFrac = frac;
    }
    if (sparkDirty) {
      sparkPosAttr.needsUpdate = true;
      sparkMat.opacity = maxSparkLifeFrac;
    }

    // Update concrete dust puffs
    let dustDirty = false;
    let maxDustLifeFrac = 0;
    for (let i = 0; i < DUST_POOL_SIZE; i++) {
      const p = dusts[i];
      if (!p.active) continue;
      dustDirty = true;
      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
        dustPosArr[i * 3 + 1] = -9999;
        continue;
      }
      const drag = Math.exp(-3.2 * dt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy = p.vy * drag - 0.55 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      dustPosArr[i * 3] = p.x;
      dustPosArr[i * 3 + 1] = p.y;
      dustPosArr[i * 3 + 2] = p.z;
      const frac = 1 - p.age / p.lifetime;
      if (frac > maxDustLifeFrac) maxDustLifeFrac = frac;
    }
    if (dustDirty) {
      dustPosAttr.needsUpdate = true;
      dustMat.opacity = 0.48 * maxDustLifeFrac;
    }
  };

  const dispose = () => {
    decalGeo.dispose();
    concreteMat.dispose();
    metalMat.dispose();
    glassMat.dispose();
    concreteTex.dispose();
    metalTex.dispose();
    glassTex.dispose();
    sparkGeo.dispose();
    sparkMat.dispose();
    sparkTex.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    dustTex.dispose();
  };

  return { group, decalMeshes, sparkPoints, dustPoints, spawnDecal, spawnSparks, spawnDust, update, dispose };
}

export interface MuzzleFlashRig {
  group: THREE.Group;
  setVisualState: (opacity: number) => void;
  dispose: () => void;
}

/** Crossed-plane fiery muzzle flash core + wide scattering halo glow mounted at barrel tip. */
export function createMuzzleFlashRig(): MuzzleFlashRig {
  const group = new THREE.Group();
  group.name = 'Pistol_Muzzle_Flash';
  group.visible = false;

  const tex = createMuzzleFlashTexture();
  const coreGeo = new THREE.PlaneGeometry(0.34, 0.34);
  const coreMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

  const p1 = new THREE.Mesh(coreGeo, coreMat);
  p1.frustumCulled = false;
  const p2 = new THREE.Mesh(coreGeo, coreMat);
  p2.rotation.y = Math.PI / 2;
  p2.frustumCulled = false;
  const p3 = new THREE.Mesh(coreGeo, coreMat);
  p3.rotation.x = Math.PI / 2;
  p3.frustumCulled = false;

  const haloTex = createMuzzleFlashHaloTexture();
  const haloGeo = new THREE.PlaneGeometry(0.72, 0.72);
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const h1 = new THREE.Mesh(haloGeo, haloMat);
  h1.frustumCulled = false;
  const h2 = new THREE.Mesh(haloGeo, haloMat);
  h2.rotation.y = Math.PI / 2;
  h2.frustumCulled = false;

  group.add(p1, p2, p3, h1, h2);

  const setVisualState = (opacity: number) => {
    const o = Math.max(0, Math.min(1, opacity));
    coreMat.opacity = 0.98 * o;
    haloMat.opacity = 0.68 * o;
  };

  const dispose = () => {
    coreGeo.dispose();
    coreMat.dispose();
    tex.dispose();
    haloGeo.dispose();
    haloMat.dispose();
    haloTex.dispose();
  };

  return { group, setVisualState, dispose };
}
