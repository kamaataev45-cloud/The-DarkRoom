import * as THREE from 'three';
import {
  activateGasJet,
  computeGasJetEnvelope,
  createGasJetPool,
  GAS_JET_DURATION_SEC,
  GAS_MAX_ACTIVE_JETS,
  stepGasJetPool,
} from './pipeGasLogic';

export interface PipeGasVfxSystem {
  group: THREE.Group;
  points: THREE.Points;
  ribbonGroups: THREE.Group[];
  spawnJet: (origin: THREE.Vector3, normal: THREE.Vector3, pressure?: number) => void;
  update: (dt: number, viewportHeightPx: number, fovDeg: number) => void;
  isAnyActive: () => boolean;
  dispose: () => void;
}

const _upAxis = new THREE.Vector3(0, 1, 0);
const _tmpDir = new THREE.Vector3();

function createGasPuffTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;

  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(242, 245, 246, 0.92)');
  grad.addColorStop(0.32, 'rgba(232, 236, 238, 0.58)');
  grad.addColorStop(0.68, 'rgba(218, 224, 226, 0.16)');
  grad.addColorStop(1.0, 'rgba(210, 216, 220, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFeatheredVaporTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const img = ctx.createImageData(w, h);
  const data = img.data;

  for (let y = 0; y < h; y++) {
    const v = 1.0 - y / (h - 1);
    const halfWidth = 0.075 + Math.pow(v, 0.78) * 0.405;
    const longitudinalFade =
      (v < 0.06 ? v / 0.06 : 1.0) * Math.pow(Math.max(0, 1.0 - v), 1.35);

    for (let x = 0; x < w; x++) {
      const u = x / (w - 1) - 0.5;
      const absU = Math.abs(u);
      const wave =
        Math.sin(v * 18.0 + u * 9.0) * 0.14 +
        Math.sin(v * 33.0 - u * 16.0) * 0.09 +
        Math.cos(v * 11.0 + Math.abs(u) * 21.0) * 0.07;
      const normR = absU / halfWidth;
      const radialFalloff =
        normR >= 1.0 ? 0.0 : Math.pow(1.0 - normR * normR, 1.85);
      const streak =
        0.74 +
        0.26 * Math.sin(u * 26.0 * (1.0 - v * 0.5) + v * 9.0) * (1.0 - v * 0.65);

      const alpha = Math.max(
        0,
        Math.min(1, radialFalloff * longitudinalFade * (0.9 + wave) * streak),
      );
      const lum = Math.round(220 + radialFalloff * 24);
      const idx = (y * w + x) * 4;
      data[idx] = Math.min(255, lum - 3);
      data[idx + 1] = Math.min(255, lum);
      data[idx + 2] = Math.min(255, lum + 2);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Mobile-optimized stairwell pipe/radiator pressurized gas leak VFX:
 * - Single THREE.Points draw call for up to 72 soft radial mist puffs
 * - 4 reusable crossed 3-plane feathered vapor ribbons (hidden when idle)
 * - Zero extra dynamic lights, zero per-frame allocations
 */
export function createPipeGasVfxSystem(): PipeGasVfxSystem {
  const pool = createGasJetPool();
  const group = new THREE.Group();
  group.name = 'Pipe_Gas_Jet_Pool';
  group.visible = false;

  const puffTex = createGasPuffTexture();
  const ribbonTex = createFeatheredVaporTexture();

  const pointsGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(pool.positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const sizeAttr = new THREE.BufferAttribute(pool.sizes, 1);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  const alphaAttr = new THREE.BufferAttribute(pool.alphas, 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);

  pointsGeo.setAttribute('position', posAttr);
  pointsGeo.setAttribute('aSize', sizeAttr);
  pointsGeo.setAttribute('aAlpha', alphaAttr);

  const pointsMat = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: puffTex },
      uPixelScale: { value: 420.0 },
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAlpha;
      varying float vAlpha;
      uniform float uPixelScale;
      void main() {
        vAlpha = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float dist = max(0.25, -mvPosition.z);
        gl_PointSize = clamp(aSize * uPixelScale / dist, 0.0, 128.0);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.005) discard;
        vec4 tex = texture2D(uMap, gl_PointCoord);
        float outAlpha = tex.a * vAlpha;
        if (outAlpha < 0.005) discard;
        gl_FragColor = vec4(tex.rgb, outAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const points = new THREE.Points(pointsGeo, pointsMat);
  points.frustumCulled = false;
  points.renderOrder = 14;
  group.add(points);

  const ribbonPlaneGeo = new THREE.PlaneGeometry(0.34, 0.88);
  ribbonPlaneGeo.translate(0, 0.44, 0);

  const ribbonGroups: THREE.Group[] = [];
  const ribbonMats: THREE.MeshBasicMaterial[] = [];

  for (let i = 0; i < GAS_MAX_ACTIVE_JETS; i++) {
    const rGroup = new THREE.Group();
    rGroup.visible = false;
    rGroup.renderOrder = 13;

    const rMat = new THREE.MeshBasicMaterial({
      map: ribbonTex,
      color: 0xeef2f3,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
    });
    ribbonMats.push(rMat);

    const spinPivot = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const plane = new THREE.Mesh(ribbonPlaneGeo, rMat);
      plane.rotation.y = (k * Math.PI) / 3;
      plane.frustumCulled = false;
      spinPivot.add(plane);
    }
    rGroup.add(spinPivot);
    rGroup.userData.spinPivot = spinPivot;

    group.add(rGroup);
    ribbonGroups.push(rGroup);
  }

  let clock = 0;

  return {
    group,
    points,
    ribbonGroups,
    spawnJet: (origin: THREE.Vector3, normal: THREE.Vector3, pressure = 1.0) => {
      const slotIdx = activateGasJet(pool, origin, normal, pressure, GAS_JET_DURATION_SEC);
      const slot = pool.slots[slotIdx];
      const rGroup = ribbonGroups[slotIdx];
      rGroup.position.set(slot.ox, slot.oy, slot.oz);
      _tmpDir.set(slot.dx, slot.dy, slot.dz).normalize();
      rGroup.quaternion.setFromUnitVectors(_upAxis, _tmpDir);
      rGroup.scale.set(0.85 * slot.pressure, 0.72 * slot.pressure, 0.85 * slot.pressure);
      rGroup.visible = true;
      ribbonMats[slotIdx].opacity = 0.54 * slot.pressure;

      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      group.visible = true;
      points.visible = true;
    },
    update: (dt: number, viewportHeightPx: number, fovDeg: number) => {
      if (!pool.anyVisible) return;
      clock += Math.max(0, Math.min(0.05, dt));

      const fovRad = (fovDeg * Math.PI) / 180;
      pointsMat.uniforms.uPixelScale.value =
        viewportHeightPx / (2 * Math.tan(fovRad * 0.5));

      const alive = stepGasJetPool(pool, dt);
      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;

      for (let i = 0; i < GAS_MAX_ACTIVE_JETS; i++) {
        const slot = pool.slots[i];
        const rGroup = ribbonGroups[i];
        const rMat = ribbonMats[i];
        if (!slot.active) {
          rGroup.visible = false;
          rMat.opacity = 0;
          continue;
        }
        const env = computeGasJetEnvelope(slot.age, slot.duration) * slot.pressure;
        if (env <= 0.01) {
          rGroup.visible = false;
          rMat.opacity = 0;
          continue;
        }
        const flutter = 0.92 + 0.08 * Math.sin(clock * 28.0 + i * 2.1);
        const reach = (0.52 + 0.56 * env) * flutter;
        const spread = 0.74 + 0.36 * (1.0 - env * 0.35);
        rGroup.scale.set(spread, reach, spread);
        (rGroup.userData.spinPivot as THREE.Group).rotation.y = clock * 2.6 + i * 1.4;
        rMat.opacity = Math.min(0.62, env * 0.56 * flutter);
        rGroup.visible = true;
      }

      points.visible = alive;
      group.visible = alive;
    },
    isAnyActive: () => pool.anyVisible,
    dispose: () => {
      pointsGeo.dispose();
      pointsMat.dispose();
      puffTex.dispose();
      ribbonPlaneGeo.dispose();
      for (let i = 0; i < ribbonMats.length; i++) {
        ribbonMats[i].dispose();
      }
      ribbonTex.dispose();
    },
  };
}
