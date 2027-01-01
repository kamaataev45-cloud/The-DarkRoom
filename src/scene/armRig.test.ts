import fs from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import {
  createSafeArmSkinMaterial,
  ensureSafeVertexTangents,
  extractGlbBaseColorImage,
  setupArmRigFromGltf,
} from './armRig';

test('ensureSafeVertexTangents computes unit orthonormal tangents and repairs degenerate UVs', () => {
  const geo = new THREE.BufferGeometry();
  // Two triangles: first healthy, second has collinear/degenerate UVs (all V = 0.635)
  const positions = new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
    2, 0, 0,
    3, 0, 0,
    2, 1, 0,
  ]);
  const normals = new Float32Array([
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
    0, 0, 1,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    0, 1,
    0.1, 0.635,
    0.2, 0.635,
    0.3, 0.635,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex([0, 1, 2, 3, 4, 5]);

  assert.equal(ensureSafeVertexTangents(geo), true);
  const tan = geo.getAttribute('tangent');
  assert.ok(tan, 'tangent attribute must be created');
  for (let i = 0; i < 6; i++) {
    const tx = tan.getX(i);
    const ty = tan.getY(i);
    const tz = tan.getZ(i);
    const tw = tan.getW(i);
    const len = Math.hypot(tx, ty, tz);
    assert.ok(Number.isFinite(len) && Math.abs(len - 1) < 1e-4, `vertex ${i} tangent must be unit length`);
    assert.ok(Number.isFinite(tw) && (tw === 1 || tw === -1), `vertex ${i} tangent.w must be ±1`);
    // Dot with normal (0,0,1) must be ~0
    assert.ok(Math.abs(tz) < 1e-4, `vertex ${i} tangent must be orthogonal to normal`);
  }
});

test('extractGlbBaseColorImage reads the PNG baseColorTexture directly from public/arm.glb', () => {
  const fileBuf = fs.readFileSync('public/arm.glb');
  const ab = fileBuf.buffer.slice(fileBuf.byteOffset, fileBuf.byteOffset + fileBuf.byteLength);
  const extracted = extractGlbBaseColorImage(ab);
  assert.ok(extracted, 'must extract baseColorTexture from arm.glb');
  assert.equal(extracted.mimeType, 'image/png');
  assert.ok(extracted.bytes.byteLength > 100_000, 'arm skin PNG must be non-trivial size');
  // Verify PNG magic signature 89 50 4E 47
  assert.deepEqual(Array.from(extracted.bytes.slice(0, 4)), [0x89, 0x50, 0x4e, 0x47]);
});

test('createSafeArmSkinMaterial preserves authored sRGB skin map, strips PBR/normal/env maps, and disables PMREM IBL', () => {
  const map = new THREE.Texture();
  map.anisotropy = 16;
  map.flipY = false;
  const normalMap = new THREE.Texture();
  const src = new THREE.MeshStandardMaterial({
    name: 'Human_Skin_PBR',
    map,
    normalMap,
    roughness: 0.2,
    metalness: 0.5,
  });

  const matte = createSafeArmSkinMaterial(src, 4);
  assert.equal(matte.isMeshLambertMaterial, true);
  assert.equal(matte.map, map);
  assert.equal(matte.map?.flipY, false);
  assert.equal(matte.map?.colorSpace, THREE.SRGBColorSpace);
  assert.equal(matte.map?.wrapS, THREE.RepeatWrapping);
  assert.equal(matte.map?.wrapT, THREE.ClampToEdgeWrapping);
  assert.equal(matte.map?.anisotropy, 4);
  assert.equal(matte.color.getHex(), 0xffffff);
  assert.equal(matte.reflectivity, 0);
  assert.equal(matte.envMap, null);
  assert.equal(matte.flatShading, false);
  assert.equal(matte.dithering, false);
  assert.equal(matte.side, THREE.FrontSide);
  assert.equal(matte.transparent, false);
  assert.equal(matte.depthWrite, true);
  assert.equal(matte.depthTest, true);
  assert.equal((matte as unknown as { normalMap?: THREE.Texture | null }).normalMap ?? null, null);

  // Confirm onBeforeCompile strips getIBLIrradiance from lights_fragment_maps
  const shader = { fragmentShader: '#include <lights_fragment_maps>' } as THREE.WebGLProgramParametersWithUniforms;
  matte.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.equal(shader.fragmentShader.includes('getIBLIrradiance'), false);
  assert.equal(matte.customProgramCacheKey(), 'arm-matte-no-ibl-v1');

  matte.dispose();
  src.dispose();
  map.dispose();
  normalMap.dispose();
});

test('setupArmRigFromGltf swaps in CPU overrideSkinMap, closes replaced ImageBitmap, disables shadows, and drops tangents', () => {
  const geo = new THREE.BoxGeometry(0.1, 0.1, 0.2);
  geo.computeTangents();
  assert.ok(geo.getAttribute('tangent'), 'precondition: mesh starts with tangent attribute');
  let bitmapClosed = false;
  const origMap = new THREE.Texture({ close: () => { bitmapClosed = true; } });
  origMap.anisotropy = 16;
  const overrideMap = new THREE.Texture();
  overrideMap.flipY = false;
  const normalMap = new THREE.Texture();
  normalMap.anisotropy = 16;
  const mat = new THREE.MeshStandardMaterial({
    map: origMap,
    normalMap,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.2,
    metalness: 0.5,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'FPS_Human_Arm_Right';
  const raw = new THREE.Group();
  raw.add(mesh);

  const rig = setupArmRigFromGltf(raw, 4, overrideMap);
  assert.equal(mesh.castShadow, false);
  assert.equal(mesh.receiveShadow, false);
  assert.equal(mesh.frustumCulled, false);
  const matte = (mesh.material as unknown) as THREE.MeshLambertMaterial;
  assert.equal(matte.isMeshLambertMaterial, true);
  assert.equal(matte.map, overrideMap);
  assert.equal(bitmapClosed, true, 'original ImageBitmap must be closed when replaced by CanvasTexture');
  assert.equal(matte.map?.anisotropy, 4);
  assert.equal(matte.map?.colorSpace, THREE.SRGBColorSpace);
  assert.equal(matte.reflectivity, 0);
  assert.equal(matte.envMap, null);
  assert.equal(geo.getAttribute('tangent'), undefined, 'arm geometry must not retain tangent attribute');

  rig.dispose();
  overrideMap.dispose();
});
