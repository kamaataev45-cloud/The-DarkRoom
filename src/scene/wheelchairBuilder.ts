import * as THREE from 'three';
import {
  BLOOD_POOL_SPEC,
  BLOOD_TRAIL_POINTS,
  WHEELCHAIR_DECAL_Y,
  WHEELCHAIR_SPEC,
} from './wheelchairLogic';

export interface BuiltWheelchairScene {
  root: THREE.Group;
  wheelchairGroup: THREE.Group;
  bloodGroup: THREE.Group;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface TexturePair {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function createHospitalVinylTextures(withStencil: boolean, bloodAmount: number): TexturePair {
  const W = 512;
  const H = 512;
  const rnd = seededRand(withStencil ? 4107 : 8821);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = W;
  rc.height = H;
  const rctx = rc.getContext('2d')!;

  // Base weathered dark Soviet hospital dermatin (faded olive-brown-charcoal leatherette)
  const baseGrad = ctx.createLinearGradient(0, 0, W, H);
  baseGrad.addColorStop(0, '#3a2d27');
  baseGrad.addColorStop(0.5, '#2e241f');
  baseGrad.addColorStop(1, '#261d19');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  rctx.fillStyle = '#9a9a9a'; // medium-matte leatherette
  rctx.fillRect(0, 0, W, H);

  // Subtle leatherette grain & age scuffs
  for (let i = 0; i < 4800; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const sz = 1 + rnd() * 2.5;
    const dark = rnd() < 0.52;
    ctx.fillStyle = dark
      ? `rgba(12,8,6,${0.08 + rnd() * 0.14})`
      : `rgba(92,74,62,${0.06 + rnd() * 0.12})`;
    ctx.fillRect(x, y, sz, sz);
  }

  // Worn lighter creases along seat/backrest center
  for (let i = 0; i < 24; i++) {
    ctx.strokeStyle = `rgba(95, 76, 62, ${0.12 + rnd() * 0.16})`;
    ctx.lineWidth = 1.5 + rnd() * 3;
    ctx.beginPath();
    const x0 = rnd() * W;
    const y0 = rnd() * H;
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(
      x0 + (rnd() - 0.5) * 140,
      y0 + (rnd() - 0.5) * 40,
      x0 + (rnd() - 0.5) * 200,
      y0 + (rnd() - 0.5) * 60,
    );
    ctx.stroke();
  }

  // Horizontal stitched panel seams
  for (const sy of [88, 178, 268, 358, 448]) {
    ctx.strokeStyle = 'rgba(14, 10, 8, 0.72)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(16, sy);
    ctx.lineTo(W - 16, sy);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(105, 88, 72, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(18, sy - 3);
    ctx.lineTo(W - 18, sy - 3);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Border stitching & grime
  const edgeGrad = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.25, W * 0.5, H * 0.5, W * 0.65);
  edgeGrad.addColorStop(0, 'rgba(0,0,0,0)');
  edgeGrad.addColorStop(1, 'rgba(10,7,6,0.52)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, W, H);

  // Small torn corner showing yellowed old foam cushion
  if (!withStencil) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(352, 378);
    ctx.lineTo(418, 356);
    ctx.lineTo(405, 412);
    ctx.lineTo(364, 424);
    ctx.closePath();
    ctx.fillStyle = '#9c8652';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#18110e';
    ctx.stroke();
    ctx.restore();
  }

  // Faded Soviet clinic inventory stencil on the backrest
  if (withStencil) {
    ctx.save();
    ctx.translate(W * 0.5, 134);
    ctx.rotate(-0.02);
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(202, 190, 158, 0.56)';
    ctx.fillText('ИНВ. №14', 0, 0);
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(182, 168, 138, 0.38)';
    ctx.fillText('ОТД. 3', 0, 44);
    ctx.restore();
  }

  // Dried & semi-wet blood smears on vinyl (soft organic sheen, no shiny round dots)
  const blobCount = Math.round(18 * bloodAmount);
  for (let i = 0; i < blobCount; i++) {
    const bx = withStencil ? 140 + rnd() * 250 : 100 + rnd() * 310;
    const by = withStencil ? 225 + rnd() * 240 : 120 + rnd() * 310;
    const rx = 20 + rnd() * 62;
    const ry = 14 + rnd() * 44;
    const maxR = Math.max(rx, ry);
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, maxR);
    g.addColorStop(0, 'rgba(84, 9, 10, 0.86)');
    g.addColorStop(0.55, 'rgba(54, 6, 7, 0.68)');
    g.addColorStop(1, 'rgba(30, 4, 4, 0)');
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate((rnd() - 0.5) * 1.4);
    ctx.scale(rx / maxR, ry / maxR);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, maxR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Subtle matte-damp roughness variation (prevents circular bright polka-dot glare)
    const rg = rctx.createRadialGradient(bx, by, 2, bx, by, maxR);
    rg.addColorStop(0, 'rgba(116, 116, 116, 0.72)');
    rg.addColorStop(1, 'rgba(154, 154, 154, 0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(bx, by, maxR, 0, Math.PI * 2);
    rctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function createBloodPoolTextures(): TexturePair {
  const S = 512;
  const rnd = seededRand(6613);

  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const rc = document.createElement('canvas');
  rc.width = S;
  rc.height = S;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, S, S);

  // Irregular organic multi-lobe dark crimson pool
  const lobes = [
    { x: 0.50, y: 0.50, rx: 0.32, ry: 0.34, a: 0.96 },
    { x: 0.40, y: 0.46, rx: 0.22, ry: 0.24, a: 0.92 },
    { x: 0.62, y: 0.54, rx: 0.22, ry: 0.20, a: 0.92 },
    { x: 0.52, y: 0.34, rx: 0.23, ry: 0.20, a: 0.88 },
    { x: 0.48, y: 0.69, rx: 0.21, ry: 0.23, a: 0.90 },
  ];
  for (const lb of lobes) {
    const cx = lb.x * S;
    const cy = lb.y * S;
    const r = Math.max(lb.rx, lb.ry) * S;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(lb.rx / Math.max(lb.rx, lb.ry), lb.ry / Math.max(lb.rx, lb.ry));
    const g = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
    g.addColorStop(0, `rgba(116, 10, 12, ${lb.a})`);
    g.addColorStop(0.55, `rgba(82, 7, 9, ${lb.a * 0.94})`);
    g.addColorStop(0.84, `rgba(48, 5, 6, ${lb.a * 0.78})`);
    g.addColorStop(1, 'rgba(30, 3, 3, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Damp crimson core, matte dried outer crust
    rctx.save();
    rctx.translate(cx, cy);
    rctx.scale(lb.rx / Math.max(lb.rx, lb.ry), lb.ry / Math.max(lb.rx, lb.ry));
    const rg = rctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
    rg.addColorStop(0, 'rgba(68, 68, 68, 0.92)');
    rg.addColorStop(0.65, 'rgba(98, 98, 98, 0.85)');
    rg.addColorStop(1, 'rgba(200, 200, 200, 0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(0, 0, r, 0, Math.PI * 2);
    rctx.fill();
    rctx.restore();
  }

  // Scattered organic droplets & splashes around pool perimeter
  for (let i = 0; i < 68; i++) {
    const ang = rnd() * Math.PI * 2;
    const dist = (0.28 + rnd() * 0.21) * S;
    const dx = S * 0.5 + Math.cos(ang) * dist;
    const dy = S * 0.5 + Math.sin(ang) * dist;
    const rr = 2.5 + rnd() * 11;
    ctx.fillStyle = `rgba(${72 + Math.floor(rnd() * 44)}, 6, 7, ${0.65 + rnd() * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(dx, dy, rr, rr * (0.65 + rnd() * 0.55), rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function createBloodTrailTextures(): TexturePair {
  const W = 1024; // u = 0 (at wheelchair) -> u = 1 (end of trail near steps)
  const H = 256; // v = 0..1 across width
  const rnd = seededRand(9143);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const rc = document.createElement('canvas');
  rc.width = W;
  rc.height = H;
  const rctx = rc.getContext('2d')!;
  rctx.fillStyle = '#d4d4d4';
  rctx.fillRect(0, 0, W, H);

  // Broad sinuous smeared body drag core + thinner outer smears
  for (let i = 0; i < 260; i++) {
    const u = i / 259;
    const fadeEnd = u > 0.80 ? Math.max(0.10, 1 - (u - 0.80) / 0.20) : 1.0;
    const x = u * W;
    const wobble = Math.sin(u * 13.0) * 14 + Math.cos(u * 29.0) * 6;
    const y = H * 0.5 + wobble + (rnd() - 0.5) * 16;
    const rx = 24 + rnd() * 36;
    const ry = (32 + rnd() * 42) * (1 - u * 0.42) * (0.68 + fadeEnd * 0.32);

    const g = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    const rCol = Math.round(122 - u * 34 + rnd() * 18);
    const alpha = (0.42 + rnd() * 0.38) * fadeEnd;
    g.addColorStop(0, `rgba(${rCol}, 8, 10, ${alpha})`);
    g.addColorStop(0.58, `rgba(${Math.round(rCol * 0.72)}, 5, 6, ${alpha * 0.86})`);
    g.addColorStop(1, 'rgba(34, 4, 4, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Damp glossy center line fading toward matte dried smears near steps
    const wet = Math.round(58 + u * 96);
    const rg = rctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    rg.addColorStop(0, `rgba(${wet}, ${wet}, ${wet}, ${0.8 * fadeEnd})`);
    rg.addColorStop(1, 'rgba(212, 212, 212, 0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    rctx.fill();
  }

  // Dual scraped heel/limb & wheel-edge smear streaks running lengthwise
  for (const offset of [-38, -14, 12, 34]) {
    ctx.beginPath();
    const startU = 0.01 + rnd() * 0.06;
    const endU = 0.74 + rnd() * 0.25;
    const steps = 40;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const u = startU + (endU - startU) * t;
      const px = u * W;
      const py = H * 0.5 + offset * (1 - u * 0.35) + Math.sin(u * 16 + offset) * 9;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = `rgba(98, 7, 9, ${0.58 + rnd() * 0.24})`;
    ctx.lineWidth = 5 + rnd() * 9;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Bloody dragged handprint smear impressions along the side edges
  const handSpots = [0.22, 0.42, 0.62, 0.80];
  handSpots.forEach((u, idx) => {
    const side = idx % 2 === 0 ? -1 : 1;
    const hx = u * W;
    const hy = H * 0.5 + side * (58 - u * 16);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(side * 0.25);
    // Palm smear
    ctx.fillStyle = 'rgba(88, 6, 8, 0.78)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    // Dragged finger smears
    for (let f = -1.5; f <= 1.5; f += 1) {
      ctx.beginPath();
      ctx.moveTo(8, f * 5.2);
      ctx.lineTo(36 + rnd() * 14, f * 5.8 + (rnd() - 0.5) * 2);
      ctx.strokeStyle = 'rgba(92, 7, 8, 0.72)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
  });

  // Scattered small splatters along the outer margins
  for (let i = 0; i < 140; i++) {
    const u = rnd() * 0.98;
    const fadeEnd = u > 0.82 ? Math.max(0.15, 1 - (u - 0.82) / 0.18) : 1.0;
    const x = u * W;
    const side = rnd() < 0.5 ? -1 : 1;
    const y = H * 0.5 + side * (24 + rnd() * 90);
    const rx = 2.5 + rnd() * 11;
    const ry = 2 + rnd() * 6.5;
    ctx.fillStyle = `rgba(${78 + Math.floor(rnd() * 38)}, 6, 7, ${(0.52 + rnd() * 0.36) * fadeEnd})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, (rnd() - 0.5) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function buildCurvedTrailGeometry(): THREE.BufferGeometry {
  const curvePts = BLOOD_TRAIL_POINTS.map((p) => new THREE.Vector3(p.x, WHEELCHAIR_DECAL_Y, p.z));
  const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.45);
  const segs = 96;
  const positions = new Float32Array((segs + 1) * 2 * 3);
  const normals = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const indices: number[] = [];

  const sampleWidth = (u: number): number => {
    const maxIdx = BLOOD_TRAIL_POINTS.length - 1;
    const f = Math.max(0, Math.min(maxIdx, u * maxIdx));
    const i0 = Math.floor(f);
    const i1 = Math.min(maxIdx, i0 + 1);
    const t = f - i0;
    return BLOOD_TRAIL_POINTS[i0].width * (1 - t) + BLOOD_TRAIL_POINTS[i1].width * t;
  };

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const p = curve.getPointAt(u);
    const tangent = curve.getTangentAt(u);
    // Horizontal right-hand perpendicular normal in XZ
    const nx = -tangent.z;
    const nz = tangent.x;
    const nLen = Math.hypot(nx, nz) || 1;
    const rx = (nx / nLen) * sampleWidth(u) * 0.5;
    const rz = (nz / nLen) * sampleWidth(u) * 0.5;

    const vIdx = i * 2;
    positions[vIdx * 3] = p.x - rx;
    positions[vIdx * 3 + 1] = WHEELCHAIR_DECAL_Y;
    positions[vIdx * 3 + 2] = p.z - rz;

    positions[(vIdx + 1) * 3] = p.x + rx;
    positions[(vIdx + 1) * 3 + 1] = WHEELCHAIR_DECAL_Y;
    positions[(vIdx + 1) * 3 + 2] = p.z + rz;

    normals[vIdx * 3] = 0;
    normals[vIdx * 3 + 1] = 1;
    normals[vIdx * 3 + 2] = 0;
    normals[(vIdx + 1) * 3] = 0;
    normals[(vIdx + 1) * 3 + 1] = 1;
    normals[(vIdx + 1) * 3 + 2] = 0;

    uvs[vIdx * 2] = u;
    uvs[vIdx * 2 + 1] = 0;
    uvs[(vIdx + 1) * 2] = u;
    uvs[(vIdx + 1) * 2 + 1] = 1;

    if (i < segs) {
      const a = vIdx;
      const b = vIdx + 1;
      const cIdx = vIdx + 2;
      const d = vIdx + 3;
      // CCW winding when viewed from +Y so face normals point strictly UP (+Y)
      indices.push(a, b, cIdx);
      indices.push(b, d, cIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Builds the detailed vintage hospital wheelchair (local origin on floor y=0,
 * +Z front footrests, -Z push handles) and its long Floor 1 blood trail.
 */
export function buildWheelchairAndBloodTrail(): BuiltWheelchairScene {
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMats.push(m);
    return m;
  };

  // === MATERIALS ===
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaab0b4,
      metalness: 0.88,
      roughness: 0.34,
      dithering: true,
    }),
  );
  chromeMat.userData.surfaceType = 'metal';

  const agedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x565c5e,
      metalness: 0.78,
      roughness: 0.48,
      dithering: true,
    }),
  );
  agedSteelMat.userData.surfaceType = 'metal';

  const rustAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5b3b29,
      metalness: 0.55,
      roughness: 0.78,
      dithering: true,
    }),
  );
  rustAccentMat.userData.surfaceType = 'metal';

  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1c1d1e,
      metalness: 0.08,
      roughness: 0.86,
      dithering: true,
    }),
  );

  const guardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x494f51,
      metalness: 0.78,
      roughness: 0.42,
      side: THREE.DoubleSide,
    }),
  );
  guardMat.userData.surfaceType = 'metal';

  const bloodAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b0708,
      metalness: 0.04,
      roughness: 0.38,
      dithering: true,
    }),
  );

  const seatTex = createHospitalVinylTextures(false, 1.0);
  ownedTexs.push(seatTex.map, seatTex.roughnessMap);
  const seatVinylMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: seatTex.map,
      roughnessMap: seatTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const backTex = createHospitalVinylTextures(true, 0.75);
  ownedTexs.push(backTex.map, backTex.roughnessMap);
  const backVinylMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: backTex.map,
      roughnessMap: backTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      side: THREE.DoubleSide,
    }),
  );

  const root = new THREE.Group();
  root.name = 'wheelchair_scene_f1';
  root.userData.noBatch = true;

  // === WHEELCHAIR ===
  const wheelchairGroup = new THREE.Group();
  wheelchairGroup.name = WHEELCHAIR_SPEC.id;
  wheelchairGroup.position.set(WHEELCHAIR_SPEC.x, WHEELCHAIR_SPEC.y, WHEELCHAIR_SPEC.z);
  wheelchairGroup.rotation.y = WHEELCHAIR_SPEC.rotationY;
  wheelchairGroup.userData.noBatch = true;

  const rearR = WHEELCHAIR_SPEC.rearWheelRadius; // 0.305 m
  const rearTireTube = 0.023;
  const rearTireMaj = rearR - rearTireTube; // 0.282 m
  const rearAxleY = rearR; // flush on floor y = 0
  const rearAxleZ = -0.14;
  const rearWheelX = 0.305;

  const rearTireGeo = trackGeo(new THREE.TorusGeometry(rearTireMaj, rearTireTube, 12, 32));
  const rearRimGeo = trackGeo(new THREE.TorusGeometry(rearTireMaj - 0.023, 0.011, 8, 28));
  const pushRimGeo = trackGeo(new THREE.TorusGeometry(rearTireMaj - 0.048, 0.0082, 8, 28));
  const rearHubGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.056, 12));
  rearHubGeo.rotateZ(Math.PI / 2);
  const rearCapGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.072, 10));
  rearCapGeo.rotateZ(Math.PI / 2);
  const spokeLen = rearTireMaj - 0.028;
  const spokeGeo = trackGeo(new THREE.CylinderGeometry(0.0022, 0.0022, spokeLen, 4));
  const bracketGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.010, 0.010));

  for (const side of [-1, 1] as const) {
    const wG = new THREE.Group();
    wG.position.set(side * rearWheelX, rearAxleY, rearAxleZ);
    // Slight asymmetry in wheel rotation angle
    wG.rotation.x = side === -1 ? 0.19 : -0.34;
    // Wheel lies in YZ plane
    const wheelDisk = new THREE.Group();
    wheelDisk.rotation.y = Math.PI / 2;

    const tire = new THREE.Mesh(rearTireGeo, rubberMat);
    wheelDisk.add(tire);
    const rim = new THREE.Mesh(rearRimGeo, chromeMat);
    wheelDisk.add(rim);

    // Outer push-rim offset toward outside of chair
    const pRim = new THREE.Mesh(pushRimGeo, chromeMat);
    pRim.position.z = side * 0.036;
    wheelDisk.add(pRim);

    // 6 stand-off brackets connecting push-rim to main rim
    for (let b = 0; b < 6; b++) {
      const ang = (b / 6) * Math.PI * 2;
      const br = new THREE.Mesh(bracketGeo, agedSteelMat);
      br.rotation.y = Math.PI / 2;
      br.position.set(
        Math.cos(ang) * (rearTireMaj - 0.035),
        Math.sin(ang) * (rearTireMaj - 0.035),
        side * 0.018,
      );
      wheelDisk.add(br);
    }

    // 20 thin criss-crossed tangential wire spokes
    const spokeCount = 20;
    const spokes = new THREE.InstancedMesh(spokeGeo, chromeMat, spokeCount);
    const dummy = new THREE.Object3D();
    for (let s = 0; s < spokeCount; s++) {
      const ang = (s / spokeCount) * Math.PI * 2;
      const slant = s % 2 === 0 ? 0.24 : -0.24;
      const zOff = s % 2 === 0 ? -0.014 : 0.014;
      dummy.position.set(
        Math.cos(ang) * spokeLen * 0.48,
        Math.sin(ang) * spokeLen * 0.48,
        zOff,
      );
      dummy.rotation.set(0, 0, ang - Math.PI / 2 + slant);
      dummy.updateMatrix();
      spokes.setMatrixAt(s, dummy.matrix);
    }
    spokes.computeBoundingBox();
    spokes.computeBoundingSphere();
    wheelDisk.add(spokes);

    wG.add(wheelDisk);

    const hub = new THREE.Mesh(rearHubGeo, agedSteelMat);
    wG.add(hub);
    const cap = new THREE.Mesh(rearCapGeo, chromeMat);
    cap.position.x = side * 0.012;
    wG.add(cap);

    // Subtle dried blood smear along lower patch of left tire
    if (side === -1) {
      const drip = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(rearTireMaj + 0.002, 0.0245, 8, 10, 0.55)),
        bloodAccentMat,
      );
      drip.rotation.y = Math.PI / 2;
      drip.rotation.z = -Math.PI * 0.65;
      wG.add(drip);
    }

    wheelchairGroup.add(wG);
  }

  // === FRONT SWIVEL CASTER WHEELS ===
  const frontR = WHEELCHAIR_SPEC.frontWheelRadius; // 0.098 m
  const frontTireTube = 0.018;
  const frontTireMaj = frontR - frontTireTube; // 0.080 m
  const frontZ = 0.34;
  const frontX = 0.248;

  const frontTireGeo = trackGeo(new THREE.TorusGeometry(frontTireMaj, frontTireTube, 10, 20));
  const frontHubGeo = trackGeo(new THREE.CylinderGeometry(0.056, 0.056, 0.022, 14));
  frontHubGeo.rotateZ(Math.PI / 2);
  const frontAxleGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.068, 8));
  frontAxleGeo.rotateZ(Math.PI / 2);
  const forkBladeGeo = trackGeo(new THREE.BoxGeometry(0.008, 0.125, 0.026));
  const forkCrownGeo = trackGeo(new THREE.BoxGeometry(0.064, 0.018, 0.036));
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.095, 10));

  for (const side of [-1, 1] as const) {
    const casterPivot = new THREE.Group();
    casterPivot.position.set(side * frontX, frontR, frontZ);
    // Natural slightly turned front casters as if shoved under stairs
    casterPivot.rotation.y = side === -1 ? 0.28 : 0.18;

    const cWheel = new THREE.Group();
    cWheel.rotation.y = Math.PI / 2;
    cWheel.add(new THREE.Mesh(frontTireGeo, rubberMat));
    casterPivot.add(cWheel);
    casterPivot.add(new THREE.Mesh(frontHubGeo, agedSteelMat));
    casterPivot.add(new THREE.Mesh(frontAxleGeo, chromeMat));

    // Fork arms hugging the caster wheel
    for (const fs of [-1, 1] as const) {
      const blade = new THREE.Mesh(forkBladeGeo, agedSteelMat);
      blade.position.set(fs * 0.027, 0.052, -0.016);
      blade.rotation.x = 0.26;
      casterPivot.add(blade);
    }
    const crown = new THREE.Mesh(forkCrownGeo, agedSteelMat);
    crown.position.set(0, 0.112, -0.032);
    casterPivot.add(crown);

    const stem = new THREE.Mesh(stemGeo, chromeMat);
    stem.position.set(0, 0.162, -0.032);
    casterPivot.add(stem);

    wheelchairGroup.add(casterPivot);
  }

  // === TUBULAR STEEL SIDE FRAMES & ERGONOMIC PUSH HANDLES ===
  const frameX = 0.248;
  const seatY = 0.50;
  const tubeR = 0.013;

  const makeTube = (pts: THREE.Vector3[], r: number, mat: THREE.Material, segs = 28) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = trackGeo(new THREE.TubeGeometry(curve, segs, r, 8, false));
    return new THREE.Mesh(geo, mat);
  };

  const gripGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.017, 0.135, 10));
  gripGeo.rotateX(Math.PI / 2);
  const gripEndGeo = trackGeo(new THREE.SphereGeometry(0.017, 8, 6));
  const brakeLeverGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.15, 6));
  const brakeKnobGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.010, 0.038, 8));
  const brakePadGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.032, 0.052));
  const lowerRailGeo = trackGeo(new THREE.CylinderGeometry(tubeR, tubeR, 0.49, 8));
  lowerRailGeo.rotateX(Math.PI / 2);
  const tipCapGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.04, 8));
  tipCapGeo.rotateX(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const sx = side * frameX;

    // Main continuous curved side rail: front downtube -> horizontal seat rail -> backrest upright -> curved push handle
    const mainLoop = makeTube(
      [
        new THREE.Vector3(sx, 0.24, 0.31),
        new THREE.Vector3(sx, 0.47, 0.28),
        new THREE.Vector3(sx, seatY, 0.22),
        new THREE.Vector3(sx, seatY, -0.17),
        new THREE.Vector3(sx, 0.64, -0.22),
        new THREE.Vector3(sx, 0.89, -0.29),
        new THREE.Vector3(sx, 0.92, -0.35),
        new THREE.Vector3(sx, 0.91, -0.44),
      ],
      tubeR,
      chromeMat,
      36,
    );
    wheelchairGroup.add(mainLoop);

    // Rear lower vertical post down to axle & tip-assist lever
    const rearLeg = makeTube(
      [
        new THREE.Vector3(sx, seatY, -0.17),
        new THREE.Vector3(sx, rearAxleY, rearAxleZ),
        new THREE.Vector3(sx, 0.23, -0.18),
        new THREE.Vector3(sx, 0.21, -0.34),
      ],
      tubeR,
      agedSteelMat,
      18,
    );
    wheelchairGroup.add(rearLeg);

    // Tip-assist black rubber cap
    const tipCap = new THREE.Mesh(tipCapGeo, rubberMat);
    tipCap.position.set(sx, 0.21, -0.35);
    wheelchairGroup.add(tipCap);

    // Lower horizontal rail tying front downtube to rear upright
    const lowerRail = new THREE.Mesh(lowerRailGeo, agedSteelMat);
    lowerRail.position.set(sx, 0.26, 0.06);
    wheelchairGroup.add(lowerRail);

    // Ribbed black rubber push-handle grip
    const grip = new THREE.Mesh(gripGeo, side === -1 ? bloodAccentMat : rubberMat);
    grip.position.set(sx, 0.91, -0.42);
    grip.rotation.x = 0.06;
    wheelchairGroup.add(grip);
    const gripEnd = new THREE.Mesh(gripEndGeo, rubberMat);
    gripEnd.position.set(sx, 0.906, -0.488);
    wheelchairGroup.add(gripEnd);

    // Parking brake clamp assembly near front rim of rear wheel
    const brakeX = side * (frameX + 0.042);
    const bPad = new THREE.Mesh(brakePadGeo, rustAccentMat);
    bPad.position.set(brakeX, 0.42, 0.145);
    wheelchairGroup.add(bPad);
    const bLever = new THREE.Mesh(brakeLeverGeo, chromeMat);
    bLever.position.set(brakeX, 0.49, 0.175);
    bLever.rotation.x = 0.34;
    wheelchairGroup.add(bLever);
    const bKnob = new THREE.Mesh(brakeKnobGeo, rubberMat);
    bKnob.position.set(brakeX, 0.56, 0.205);
    bKnob.rotation.x = 0.34;
    wheelchairGroup.add(bKnob);

    // === ARMREST & CLOTHING GUARD ===
    const guard = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.35, 0.19)),
      guardMat,
    );
    guard.rotation.y = Math.PI / 2;
    guard.position.set(sx - side * 0.012, 0.61, 0.02);
    wheelchairGroup.add(guard);

    const armTube = makeTube(
      [
        new THREE.Vector3(sx, seatY, 0.21),
        new THREE.Vector3(sx, 0.69, 0.21),
        new THREE.Vector3(sx, 0.72, 0.16),
        new THREE.Vector3(sx, 0.72, -0.19),
        new THREE.Vector3(sx, 0.68, -0.22),
      ],
      0.011,
      chromeMat,
      20,
    );
    wheelchairGroup.add(armTube);

    const armPad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.056, 0.028, 0.33)),
      side === 1 ? bloodAccentMat : rubberMat,
    );
    armPad.position.set(sx, 0.735, -0.01);
    wheelchairGroup.add(armPad);

    // === SWING-AWAY FOOTRESTS ===
    const ftTube = makeTube(
      [
        new THREE.Vector3(sx, 0.38, 0.30),
        new THREE.Vector3(sx, 0.30, 0.42),
        new THREE.Vector3(sx, 0.135, 0.46),
        new THREE.Vector3(sx * 0.78, 0.125, 0.47),
      ],
      0.010,
      chromeMat,
      16,
    );
    wheelchairGroup.add(ftTube);

    // Ribbed flip-down footplate (right plate left slightly tilted for eerie abandoned feel)
    const fpPivot = new THREE.Group();
    fpPivot.position.set(sx * 0.72, 0.125, 0.48);
    if (side === 1) fpPivot.rotation.z = -0.22;
    const footplate = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.155, 0.014, 0.165)),
      agedSteelMat,
    );
    footplate.position.set(-side * 0.072, 0, 0.068);
    fpPivot.add(footplate);
    const treadPad = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.135, 0.008, 0.14)),
      rubberMat,
    );
    treadPad.position.set(-side * 0.072, 0.009, 0.068);
    fpPivot.add(treadPad);
    wheelchairGroup.add(fpPivot);
  }

  // Woven heel/calf strap across footrest hangers
  const calfStrap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.068, 0.008)),
    rubberMat,
  );
  calfStrap.position.set(0, 0.27, 0.43);
  wheelchairGroup.add(calfStrap);

  // === ICONIC FOLDING X-BRACE CROSS-FRAME UNDER SEAT ===
  const braceA = makeTube(
    [
      new THREE.Vector3(-frameX, 0.26, 0.12),
      new THREE.Vector3(0, 0.38, 0.05),
      new THREE.Vector3(frameX, seatY - 0.02, -0.02),
    ],
    0.012,
    agedSteelMat,
    8,
  );
  const braceB = makeTube(
    [
      new THREE.Vector3(frameX, 0.26, 0.12),
      new THREE.Vector3(0, 0.38, 0.05),
      new THREE.Vector3(-frameX, seatY - 0.02, -0.02),
    ],
    0.012,
    agedSteelMat,
    8,
  );
  const braceC = makeTube(
    [
      new THREE.Vector3(-frameX, 0.26, -0.08),
      new THREE.Vector3(0, 0.38, -0.08),
      new THREE.Vector3(frameX, seatY - 0.02, -0.08),
    ],
    0.011,
    rustAccentMat,
    8,
  );
  const braceD = makeTube(
    [
      new THREE.Vector3(frameX, 0.26, -0.08),
      new THREE.Vector3(0, 0.38, -0.08),
      new THREE.Vector3(-frameX, seatY - 0.02, -0.08),
    ],
    0.011,
    rustAccentMat,
    8,
  );
  wheelchairGroup.add(braceA, braceB, braceC, braceD);

  // Center pivot bolts on X-brace
  const boltGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.028, 8));
  boltGeo.rotateX(Math.PI / 2);
  const boltFront = new THREE.Mesh(boltGeo, chromeMat);
  boltFront.position.set(0, 0.38, 0.05);
  const boltRear = new THREE.Mesh(boltGeo, chromeMat);
  boltRear.position.set(0, 0.38, -0.08);
  wheelchairGroup.add(boltFront, boltRear);

  // === SAGGING WEATHERED VINYL SEAT SLING ===
  const seatGeo = trackGeo(new THREE.PlaneGeometry(0.47, 0.41, 10, 8));
  seatGeo.rotateX(-Math.PI / 2);
  const sPos = seatGeo.attributes.position;
  for (let i = 0; i < sPos.count; i++) {
    const x = sPos.getX(i);
    const z = sPos.getZ(i);
    const sag = -0.026 * (1 - Math.pow(x / 0.24, 2)) * (1 - Math.pow(z / 0.22, 2) * 0.5);
    sPos.setY(i, sag);
  }
  seatGeo.computeVertexNormals();
  const seatMesh = new THREE.Mesh(seatGeo, seatVinylMat);
  seatMesh.position.set(0, seatY + 0.008, 0.025);
  wheelchairGroup.add(seatMesh);

  // Thick front/back seat trim rolls
  const seatRollGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.47, 8));
  seatRollGeo.rotateZ(Math.PI / 2);
  const seatFrontRoll = new THREE.Mesh(seatRollGeo, seatVinylMat);
  seatFrontRoll.position.set(0, seatY + 0.002, 0.225);
  const seatRearRoll = new THREE.Mesh(seatRollGeo, seatVinylMat);
  seatRearRoll.position.set(0, seatY + 0.002, -0.175);
  wheelchairGroup.add(seatFrontRoll, seatRearRoll);

  // === RECLINED PADDED BACKREST WITH SOVIET STENCIL ===
  const backGeo = trackGeo(new THREE.BoxGeometry(0.47, 0.38, 0.024, 6, 6, 1));
  const backMesh = new THREE.Mesh(backGeo, backVinylMat);
  backMesh.position.set(0, 0.72, -0.242);
  backMesh.rotation.x = -0.24; // leans backward along the upright tubes
  wheelchairGroup.add(backMesh);

  // Brass mounting grommets along backrest sides
  const rivetGeo = trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.032, 6));
  rivetGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1] as const) {
    for (const ry of [0.59, 0.68, 0.77, 0.85]) {
      const t = (ry - 0.59) / 0.26;
      const rv = new THREE.Mesh(rivetGeo, rustAccentMat);
      rv.position.set(side * 0.226, ry, -0.212 - t * 0.064);
      rv.rotation.x = -0.24;
      wheelchairGroup.add(rv);
    }
  }

  root.add(wheelchairGroup);

  // === LONG GLOSSY FLOOR 1 BLOOD POOL & DRAG TRAIL ===
  const bloodGroup = new THREE.Group();
  bloodGroup.name = 'blood_trail_f1';
  bloodGroup.userData.noBatch = true;

  const poolTex = createBloodPoolTextures();
  ownedTexs.push(poolTex.map, poolTex.roughnessMap);
  const poolMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: poolTex.map,
      roughnessMap: poolTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.06,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const poolGeo = trackGeo(
    new THREE.PlaneGeometry(BLOOD_POOL_SPEC.radiusX * 2, BLOOD_POOL_SPEC.radiusZ * 2),
  );
  poolGeo.rotateX(-Math.PI / 2);
  const poolMesh = new THREE.Mesh(poolGeo, poolMat);
  poolMesh.position.set(BLOOD_POOL_SPEC.x, WHEELCHAIR_DECAL_Y - 0.0005, BLOOD_POOL_SPEC.z);
  poolMesh.rotation.y = BLOOD_POOL_SPEC.rotationY;
  bloodGroup.add(poolMesh);

  const trailTex = createBloodTrailTextures();
  ownedTexs.push(trailTex.map, trailTex.roughnessMap);
  const trailMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trailTex.map,
      roughnessMap: trailTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.07,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  const trailGeo = trackGeo(buildCurvedTrailGeometry());
  const trailMesh = new THREE.Mesh(trailGeo, trailMat);
  bloodGroup.add(trailMesh);

  root.add(bloodGroup);

  // Set conservative culling bounds
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = true;
      m.frustumCulled = true;
      if (m.geometry && !m.geometry.boundingSphere) {
        m.geometry.computeBoundingSphere();
      }
    }
  });

  const dispose = () => {
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    ownedTexs.forEach((t) => t.dispose());
  };

  return { root, wheelchairGroup, bloodGroup, dispose };
}
