import * as THREE from 'three';

export interface PeepholeShadowsRig {
  group: THREE.Group;
  coverMesh: THREE.Mesh;
  coverMat: THREE.MeshBasicMaterial;
  distantMesh: THREE.Mesh;
  distantMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

/**
 * 128×128 dense pitch-black silhouette with softly feathered organic edges
 * for blocking the peephole lens right after the 7 heavy knocks.
 */
function createCoverSilhouetteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size * 0.5;

  // Pitch-black organic shoulder/head/palm mass swallowing the circular eyepiece
  ctx.clearRect(0, 0, size, size);
  const bg = ctx.createRadialGradient(half, half, size * 0.30, half, half, half);
  bg.addColorStop(0.0, 'rgba(2, 2, 3, 1.0)');
  bg.addColorStop(0.72, 'rgba(3, 3, 4, 0.99)');
  bg.addColorStop(0.88, 'rgba(4, 4, 6, 0.72)');
  bg.addColorStop(1.0, 'rgba(4, 4, 6, 0.0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Darker inner core slightly biased like a person leaning close to the lens
  const core = ctx.createRadialGradient(half - 4, half + 6, size * 0.12, half - 2, half + 4, size * 0.42);
  core.addColorStop(0.0, 'rgba(0, 0, 0, 1.0)');
  core.addColorStop(0.8, 'rgba(2, 2, 3, 0.98)');
  core.addColorStop(1.0, 'rgba(2, 2, 3, 0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 128×128 elongated eerie blurred human silhouette for rare distant sightings
 * across the stairwell landing/railings.
 */
function createDistantShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft blurry dark head
  const drawBlob = (cx: number, cy: number, rx: number, ry: number, alpha: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
    g.addColorStop(0.0, `rgba(2, 3, 4, ${alpha})`);
    g.addColorStop(0.65, `rgba(3, 4, 6, ${alpha * 0.72})`);
    g.addColorStop(1.0, 'rgba(3, 4, 6, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // Head
  drawBlob(64, 24, 15, 19, 0.95);
  // Hunched shoulders
  drawBlob(64, 52, 28, 17, 0.9);
  // Elongated torso & coat silhouette fading toward floor
  drawBlob(64, 82, 24, 38, 0.85);
  drawBlob(64, 108, 22, 22, 0.55);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight pre-created shadow planes for peephole events (zero runtime textures/allocations).
 * Both meshes start hidden (visible = false) and are included in startup GPU pre-warm.
 */
export function createPeepholeShadowsRig(): PeepholeShadowsRig {
  const group = new THREE.Group();
  group.name = 'Peephole_Shadows_Rig';

  const coverTex = createCoverSilhouetteTexture();
  const coverGeo = new THREE.PlaneGeometry(1.45, 1.45);
  const coverMat = new THREE.MeshBasicMaterial({
    map: coverTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
  });
  const coverMesh = new THREE.Mesh(coverGeo, coverMat);
  coverMesh.name = 'Peephole_Cover_Silhouette';
  coverMesh.visible = false;
  coverMesh.renderOrder = 25;
  coverMesh.frustumCulled = false;
  group.add(coverMesh);

  const distantTex = createDistantShadowTexture();
  const distantGeo = new THREE.PlaneGeometry(1.15, 2.25);
  const distantMat = new THREE.MeshBasicMaterial({
    map: distantTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const distantMesh = new THREE.Mesh(distantGeo, distantMat);
  distantMesh.name = 'Peephole_Distant_Shadow';
  distantMesh.visible = false;
  distantMesh.renderOrder = 12;
  distantMesh.frustumCulled = false;
  group.add(distantMesh);

  return {
    group,
    coverMesh,
    coverMat,
    distantMesh,
    distantMat,
    dispose: () => {
      coverGeo.dispose();
      coverMat.dispose();
      coverTex.dispose();
      distantGeo.dispose();
      distantMat.dispose();
      distantTex.dispose();
    },
  };
}
