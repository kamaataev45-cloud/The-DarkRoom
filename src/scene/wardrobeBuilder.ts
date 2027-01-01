import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(
  width: number,
  height = width,
  logicalWidth = width,
  logicalHeight = height,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  if (logicalWidth !== width || logicalHeight !== height) {
    ctx.scale(width / logicalWidth, height / logicalHeight);
  }
  return { canvas, ctx };
}

function configureTex(
  canvas: HTMLCanvasElement,
  opts: { colorSpace?: THREE.ColorSpace; repeatX?: number; repeatY?: number; anisotropy: number },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = opts.colorSpace ?? THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(opts.anisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

interface WoodPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Rich aged dark walnut/oak wood PBR texture set (color + bump + roughness)
 * with subtle knots, fine grain pores, edge scuffs, and light dust variation.
 */
function createAgedWalnutTextures(
  anisotropy: number,
  seed: number,
  tint: { base: string; grainDark: string; grainWarm: string; wear: string; baseRough: number },
  repeatX = 1,
  repeatY = 1,
): WoodPbrSet {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(256, 256, size, size);
  const rgh = makeCanvas(256, 256, size, size);
  const rng = mulberry32(seed);

  const c = col.ctx;
  const b = bmp.ctx;
  const r = rgh.ctx;

  c.fillStyle = tint.base;
  c.fillRect(0, 0, size, size);

  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);

  const rByte = Math.round(tint.baseRough * 255);
  r.fillStyle = `rgb(${rByte},${rByte},${rByte})`;
  r.fillRect(0, 0, size, size);

  // Broad vertical wood tone bands (quarter-sawn aged walnut look)
  for (let i = 0; i < 42; i++) {
    const x = rng() * size;
    const w = 8 + rng() * 34;
    const alpha = 0.05 + rng() * 0.14;
    c.fillStyle = rng() > 0.42 ? tint.grainDark : tint.grainWarm;
    c.globalAlpha = alpha;
    c.fillRect(x, 0, w, size);

    const bTone = rng() > 0.5 ? 142 : 112;
    b.fillStyle = `rgb(${bTone},${bTone},${bTone})`;
    b.globalAlpha = alpha * 0.9;
    b.fillRect(x, 0, w, size);
  }
  c.globalAlpha = 1;
  b.globalAlpha = 1;

  // Fine wavy cathedral grain streaks
  for (let i = 0; i < 240; i++) {
    const baseX = (i / 240) * size + (rng() - 0.5) * 3;
    const amp = 2 + rng() * 7;
    const freq = 0.008 + rng() * 0.015;
    const phase = rng() * Math.PI * 2;
    const lineW = 0.7 + rng() * 2.1;
    const dark = rng() > 0.28;

    c.strokeStyle = dark ? tint.grainDark : tint.grainWarm;
    c.globalAlpha = dark ? 0.14 + rng() * 0.22 : 0.08 + rng() * 0.12;
    c.lineWidth = lineW;
    c.beginPath();

    b.strokeStyle = dark ? '#585858' : '#a4a4a4';
    b.globalAlpha = dark ? 0.28 : 0.18;
    b.lineWidth = lineW;
    b.beginPath();

    for (let y = 0; y <= size; y += 16) {
      const dx = Math.sin(y * freq + phase) * amp + Math.sin(y * 0.032 + phase * 1.7) * (amp * 0.35);
      const px = baseX + dx;
      if (y === 0) {
        c.moveTo(px, y);
        b.moveTo(px, y);
      } else {
        c.lineTo(px, y);
        b.lineTo(px, y);
      }
    }
    c.stroke();
    b.stroke();
  }
  c.globalAlpha = 1;
  b.globalAlpha = 1;

  // Subtle wood knots
  const knotCount = 3 + Math.floor(rng() * 3);
  for (let k = 0; k < knotCount; k++) {
    const kx = 48 + rng() * (size - 96);
    const ky = 48 + rng() * (size - 96);
    const rx = 6 + rng() * 10;
    const ry = 18 + rng() * 28;
    for (let ring = 4; ring >= 1; ring--) {
      const t = ring / 4;
      c.fillStyle = ring === 1 ? '#18100a' : tint.grainDark;
      c.globalAlpha = ring === 1 ? 0.55 : 0.16;
      c.beginPath();
      c.ellipse(kx, ky, rx * t, ry * t, 0, 0, Math.PI * 2);
      c.fill();

      b.strokeStyle = '#404040';
      b.globalAlpha = 0.26;
      b.lineWidth = 1.5;
      b.beginPath();
      b.ellipse(kx, ky, rx * t, ry * t, 0, 0, Math.PI * 2);
      b.stroke();
    }
  }
  c.globalAlpha = 1;
  b.globalAlpha = 1;

  // Open pores / micro scratches for realistic specular breakup under flashlight
  for (let i = 0; i < 650; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const len = 5 + rng() * 26;
    c.fillStyle = rng() > 0.25 ? 'rgba(18,12,8,0.22)' : 'rgba(128,104,78,0.12)';
    c.fillRect(px, py, 1.1, len);
    b.fillStyle = 'rgba(42,42,42,0.32)';
    b.fillRect(px, py, 1.1, len);
    r.fillStyle = rng() > 0.5 ? 'rgba(235,235,235,0.22)' : 'rgba(185,185,185,0.18)';
    r.fillRect(px, py, 1.6, len);
  }

  // Light wear / rubbed lighter patches and subtle aged grime clouds
  for (let i = 0; i < 24; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    const rad = 32 + rng() * 88;
    const isWear = rng() > 0.52;
    const grad = c.createRadialGradient(gx, gy, rad * 0.1, gx, gy, rad);
    grad.addColorStop(0, isWear ? tint.wear : 'rgba(16,12,9,0.20)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.arc(gx, gy, rad, 0, Math.PI * 2);
    c.fill();

    // Slightly smoother where hand-rubbed, rougher where dusty
    const rGrad = r.createRadialGradient(gx, gy, rad * 0.1, gx, gy, rad);
    rGrad.addColorStop(0, isWear ? 'rgba(178,178,178,0.25)' : 'rgba(242,242,242,0.28)');
    rGrad.addColorStop(1, 'rgba(128,128,128,0)');
    r.fillStyle = rGrad;
    r.beginPath();
    r.arc(gx, gy, rad, 0, Math.PI * 2);
    r.fill();
  }

  return {
    map: configureTex(col.canvas, { colorSpace: THREE.SRGBColorSpace, repeatX, repeatY, anisotropy }),
    bumpMap: configureTex(bmp.canvas, { repeatX, repeatY, anisotropy }),
    roughnessMap: configureTex(rgh.canvas, { repeatX, repeatY, anisotropy }),
  };
}

/** Soft aged dusty linen texture for folded cloth on the middle shelf. */
function createDustyLinenTextures(anisotropy: number): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 256;
  const col = makeCanvas(size);
  const bmp = makeCanvas(size);
  const rng = mulberry32(3191);

  col.ctx.fillStyle = '#8b8373';
  col.ctx.fillRect(0, 0, size, size);
  bmp.ctx.fillStyle = '#808080';
  bmp.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < size; i += 3) {
    col.ctx.fillStyle = i % 6 === 0 ? 'rgba(255,248,230,0.06)' : 'rgba(30,24,18,0.07)';
    col.ctx.fillRect(i, 0, 1.2, size);
    col.ctx.fillRect(0, i, size, 1.2);
    bmp.ctx.fillStyle = i % 6 === 0 ? 'rgba(168,168,168,0.34)' : 'rgba(92,92,92,0.30)';
    bmp.ctx.fillRect(i, 0, 1.2, size);
    bmp.ctx.fillRect(0, i, size, 1.2);
  }

  for (let i = 0; i < 12; i++) {
    const gx = rng() * size;
    const gy = rng() * size;
    const rad = 20 + rng() * 52;
    const g = col.ctx.createRadialGradient(gx, gy, 4, gx, gy, rad);
    g.addColorStop(0, 'rgba(48,40,30,0.18)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.ctx.fillStyle = g;
    col.ctx.beginPath();
    col.ctx.arc(gx, gy, rad, 0, Math.PI * 2);
    col.ctx.fill();
  }

  return {
    map: configureTex(col.canvas, { colorSpace: THREE.SRGBColorSpace, repeatX: 1, repeatY: 1, anisotropy }),
    bumpMap: configureTex(bmp.canvas, { repeatX: 1, repeatY: 1, anisotropy }),
  };
}

/**
 * Builds a mitered 3-sided classic antique crown cornice wrapping Front (+X), Left (+Z), and Right (-Z),
 * keeping the rear (-X) flush so the wardrobe never penetrates the wall behind it.
 */
function createMiteredCrownGeometry(
  backX: number,
  frontInnerX: number,
  halfInnerZ: number,
  baseY: number,
  profile: Array<[number, number]>, // [outwardOffset, heightOffset]
): THREE.BufferGeometry {
  // Path vertices from back-right (-Z) -> front-right -> front-left (+Z) -> back-left
  // At each vertex store [x, z, miterOutX, miterOutZ]
  const path: Array<[number, number, number, number]> = [
    [backX, -halfInnerZ, 0, -1],
    [frontInnerX, -halfInnerZ, 1, -1],
    [frontInnerX, halfInnerZ, 1, 1],
    [backX, halfInnerZ, 0, 1],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Build hard-faceted strip per profile segment so molding steps catch crisp specular highlights
  let arcDist = 0;
  const segLengths = [0];
  for (let s = 1; s < path.length; s++) {
    const dx = path[s][0] - path[s - 1][0];
    const dz = path[s][1] - path[s - 1][1];
    arcDist += Math.hypot(dx, dz);
    segLengths.push(arcDist);
  }

  const pushQuad = (
    ax: number, ay: number, az: number, au: number, av: number,
    bx: number, by: number, bz: number, bu: number, bv: number,
    cx: number, cy: number, cz: number, cu: number, cv: number,
    dx: number, dy: number, dz: number, du: number, dv: number,
  ) => {
    const base = positions.length / 3;
    positions.push(
      ax, ay, az,
      bx, by, bz,
      cx, cy, cz,
      dx, dy, dz,
    );
    uvs.push(au, av, bu, bv, cu, cv, du, dv);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let s = 0; s < path.length - 1; s++) {
    const [x0, z0, mx0, mz0] = path[s];
    const [x1, z1, mx1, mz1] = path[s + 1];
    const u0 = segLengths[s] * 0.85;
    const u1 = segLengths[s + 1] * 0.85;

    for (let p = 0; p < profile.length - 1; p++) {
      const [outA, yA] = profile[p];
      const [outB, yB] = profile[p + 1];
      const vA = yA * 2.2;
      const vB = yB * 2.2;

      const ax = x0 + mx0 * outA;
      const ay = baseY + yA;
      const az = z0 + mz0 * outA;

      const bx = x1 + mx1 * outA;
      const by = baseY + yA;
      const bz = z1 + mz1 * outA;

      const cx = x1 + mx1 * outB;
      const cy = baseY + yB;
      const cz = z1 + mz1 * outB;

      const dx = x0 + mx0 * outB;
      const dy = baseY + yB;
      const dz = z0 + mz0 * outB;

      // Ensure outward winding (normal facing away from carcass center)
      pushQuad(ax, ay, az, u0, vA, dx, dy, dz, u0, vB, cx, cy, cz, u1, vB, bx, by, bz, u1, vA);
    }
  }

  // Close the two small rear end caps at backX so there are zero hollow ends from side angles
  const capBack = (sideSign: -1 | 1) => {
    const zBase = sideSign * halfInnerZ;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    for (const [out, hy] of profile) {
      shape.lineTo(out, hy);
    }
    shape.lineTo(0, profile[profile.length - 1][1]);
    shape.closePath();

    const g = new THREE.ShapeGeometry(shape);
    const posAttr = g.attributes.position;
    const uvAttr = g.attributes.uv;
    const idx = g.index!;
    const vOffset = positions.length / 3;
    for (let i = 0; i < posAttr.count; i++) {
      const out = posAttr.getX(i);
      const hy = posAttr.getY(i);
      positions.push(backX, baseY + hy, zBase + sideSign * out);
      uvs.push(uvAttr.getX(i), uvAttr.getY(i));
    }
    for (let i = 0; i < idx.count; i += 3) {
      const a = idx.getX(i);
      const b = idx.getX(i + 1);
      const c = idx.getX(i + 2);
      if (sideSign < 0) {
        indices.push(vOffset + a, vOffset + c, vOffset + b);
      } else {
        indices.push(vOffset + a, vOffset + b, vOffset + c);
      }
    }
    g.dispose();
  };

  capBack(-1);
  capBack(1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Short turned antique wooden bun-bracket foot resting flush on y = 0. */
function createTurnedFootGeometry(height = 0.068): THREE.BufferGeometry {
  const s = height / 0.068;
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.038, 0.008 * s),
    new THREE.Vector2(0.028, 0.017 * s),
    new THREE.Vector2(0.046, 0.034 * s),
    new THREE.Vector2(0.045, 0.046 * s),
    new THREE.Vector2(0.033, 0.056 * s),
    new THREE.Vector2(0.042, 0.064 * s),
    new THREE.Vector2(0.042, 0.068 * s),
    new THREE.Vector2(0.0, 0.068 * s),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

/** Classic turned antique brass door knob. */
function createBrassKnobGeometry(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.011, 0.0),
    new THREE.Vector2(0.008, 0.014),
    new THREE.Vector2(0.016, 0.020),
    new THREE.Vector2(0.021, 0.030),
    new THREE.Vector2(0.019, 0.039),
    new THREE.Vector2(0.010, 0.044),
    new THREE.Vector2(0.0, 0.046),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.rotateZ(-Math.PI / 2); // protrude along +X from door face
  geo.computeVertexNormals();
  return geo;
}

function addMesh(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  parent.add(m);
  return m;
}

function rotateBoxUVs90(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, v, u);
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Builds one paneled (филёнчатая) wardrobe door with beveled frame rails/stiles,
 * 2 recessed raised-field panels (front & back), brass handle/escutcheon, and optional astragal lip.
 * Returned group has its origin at the HINGE edge (z = 0, front face at x = 0, door extends along +dirZ * width).
 */
function buildPaneledDoor(opts: {
  width: number;
  height: number;
  thickness: number;
  hingeSignZ: 1 | -1; // 1 = hinge on -Z side, door extends +Z; -1 = hinge on +Z side, door extends -Z
  addAstragal: boolean;
  frameMat: THREE.Material;
  panelMat: THREE.Material;
  brassMat: THREE.Material;
  keyholeMat: THREE.Material;
}): THREE.Group {
  const { width, height, thickness, hingeSignZ, addAstragal, frameMat, panelMat, brassMat, keyholeMat } = opts;
  const g = new THREE.Group();

  // Door body sits behind front face (x in [-thickness, 0]), centered around z = hingeSignZ * width / 2
  const cx = -thickness / 2;
  const cz = hingeSignZ * (width / 2);

  const stileW = 0.088;
  const topRailH = 0.115;
  const midRailH = 0.105;
  const botRailH = 0.145;
  const innerW = width - stileW * 2;
  const halfH = height / 2;
  const midRailY = -0.09; // slightly lower middle rail => classic tall upper panel

  // Outer stiles (full height, vertical wood grain)
  const stileGeo = new RoundedBoxGeometry(thickness, height, stileW, 2, 0.004);
  addMesh(g, stileGeo, frameMat, cx, 0, cz - hingeSignZ * (width / 2 - stileW / 2));
  addMesh(g, stileGeo, frameMat, cx, 0, cz + hingeSignZ * (width / 2 - stileW / 2));

  // Horizontal rails (strictly between stiles, wood grain rotated 90 deg along rail length)
  addMesh(g, rotateBoxUVs90(new RoundedBoxGeometry(thickness, topRailH, innerW, 2, 0.004)), frameMat, cx, halfH - topRailH / 2, cz);
  addMesh(g, rotateBoxUVs90(new RoundedBoxGeometry(thickness, midRailH, innerW, 2, 0.004)), frameMat, cx, midRailY, cz);
  addMesh(g, rotateBoxUVs90(new RoundedBoxGeometry(thickness, botRailH, innerW, 2, 0.004)), frameMat, cx, -halfH + botRailH / 2, cz);

  // Two recessed raised-field panels (upper & lower)
  const addRecessedPanel = (yBottom: number, yTop: number) => {
    const pH = yTop - yBottom;
    const pY = (yBottom + yTop) / 2;
    const pW = innerW + 0.006; // slightly seated inside frame grooves — no gap/light leak!
    const fieldThick = 0.012;
    // Recessed backing panel
    addMesh(g, new THREE.BoxGeometry(fieldThick, pH, pW), panelMat, cx, pY, cz, true, true);
    // Raised chamfered inner field block (both front and back faces catch light cleanly)
    const raisedThick = 0.020;
    const inset = 0.042;
    if (pH > inset * 2 + 0.08 && pW > inset * 2 + 0.08) {
      addMesh(
        g,
        new RoundedBoxGeometry(raisedThick, pH - inset * 2, pW - inset * 2, 2, 0.006),
        frameMat,
        cx,
        pY,
        cz,
        true,
        true,
      );
    }
  };

  addRecessedPanel(midRailY + midRailH / 2, halfH - topRailH);
  addRecessedPanel(-halfH + botRailH, midRailY - midRailH / 2);

  // Astragal trim strip on the meeting edge of the closed door
  if (addAstragal) {
    const lipZ = hingeSignZ * (width + 0.004);
    addMesh(g, new RoundedBoxGeometry(0.014, height - 0.02, 0.028, 2, 0.003), frameMat, 0.007, 0, lipZ, true, true);
  }

  // Brass escutcheon backplate, keyhole slot & turned knob near the meeting edge
  const handleZ = hingeSignZ * (width - 0.056);
  const handleY = -0.09;
  const plateGeo = new RoundedBoxGeometry(0.007, 0.148, 0.036, 2, 0.003);
  addMesh(g, plateGeo, brassMat, 0.004, handleY - 0.02, handleZ, false, true);
  // Keyhole slot (dark inset)
  addMesh(g, new THREE.BoxGeometry(0.004, 0.022, 0.007), keyholeMat, 0.008, handleY - 0.062, handleZ, false, false);
  // Turned brass knob protruding outward (+X)
  addMesh(g, createBrassKnobGeometry(), brassMat, 0.006, handleY + 0.015, handleZ, true, true);

  return g;
}

/** Small stack of 4 worn hardcover books resting flush on y = 0. */
function buildBookStack(
  anisotropy: number,
  texturesOut: THREE.Texture[],
): THREE.Group {
  const g = new THREE.Group();
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xb7ab90,
    roughness: 0.92,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const palette = [0x4c2422, 0x2a3b30, 0x5c4427, 0x2e2a36];
  const specs = [
    { w: 0.24, h: 0.042, d: 0.175, rot: 0.06, dx: 0, dz: 0 },
    { w: 0.22, h: 0.036, d: 0.165, rot: -0.08, dx: 0.008, dz: -0.004 },
    { w: 0.21, h: 0.034, d: 0.155, rot: 0.16, dx: -0.006, dz: 0.005 },
    { w: 0.185, h: 0.030, d: 0.145, rot: -0.22, dx: 0.010, dz: 0.008 },
  ];

  // Subtle cloth/leather grain shared across books
  const bumpCanvas = makeCanvas(128);
  bumpCanvas.ctx.fillStyle = '#808080';
  bumpCanvas.ctx.fillRect(0, 0, 128, 128);
  const rng = mulberry32(417);
  for (let i = 0; i < 420; i++) {
    const v = 95 + Math.floor(rng() * 70);
    bumpCanvas.ctx.fillStyle = `rgb(${v},${v},${v})`;
    bumpCanvas.ctx.fillRect(rng() * 128, rng() * 128, 2, 2);
  }
  const coverBump = configureTex(bumpCanvas.canvas, { anisotropy });
  texturesOut.push(coverBump);

  let curY = 0;
  specs.forEach((b, idx) => {
    const bg = new THREE.Group();
    bg.position.set(b.dx, curY + b.h / 2, b.dz);
    bg.rotation.y = b.rot;
    const coverMat = new THREE.MeshStandardMaterial({
      color: palette[idx],
      bumpMap: coverBump,
      bumpScale: 0.006,
      roughness: 0.85,
      metalness: 0.02,
      dithering: true,
      side: THREE.FrontSide,
    });
    // Spine + top/bottom covers
    addMesh(bg, new RoundedBoxGeometry(b.w, b.h, b.d, 1, 0.004), coverMat, 0, 0, 0, true, true);
    // Slightly inset aged paper block protruding softly on the front/side away from spine
    addMesh(bg, new THREE.BoxGeometry(b.w - 0.006, b.h - 0.009, b.d - 0.012), pageMat, 0.007, 0, 0.002, false, true);
    g.add(bg);
    curY += b.h;
  });

  return g;
}

/** Stack of 3 folded dusty linen towels/sheets resting flush on y = 0. */
function buildFoldedLinenStack(anisotropy: number, texturesOut: THREE.Texture[]): THREE.Group {
  const g = new THREE.Group();
  const tex = createDustyLinenTextures(anisotropy);
  texturesOut.push(tex.map, tex.bumpMap);

  const colors = [0x9c9484, 0x7d8078, 0xb0a692];
  const layers = [
    { w: 0.30, h: 0.068, d: 0.34, rot: 0.05 },
    { w: 0.28, h: 0.062, d: 0.31, rot: -0.09 },
    { w: 0.25, h: 0.056, d: 0.27, rot: 0.14 },
  ];

  let curY = 0;
  layers.forEach((l, i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: colors[i],
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.009,
      roughness: 0.94,
      metalness: 0.0,
      dithering: true,
      side: THREE.FrontSide,
    });
    const slab = addMesh(g, new RoundedBoxGeometry(l.w, l.h, l.d, 2, 0.020), mat, 0, curY + l.h / 2, 0, true, true);
    slab.rotation.y = l.rot;
    curY += l.h * 0.94; // tiny natural compression where soft cloth settles
  });

  return g;
}

/** Old wooden/cardboard storage box with overlapping lid & brass label plate resting flush on y = 0. */
function buildStorageBox(brassMat: THREE.Material, boxMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const w = 0.32;
  const h = 0.18;
  const d = 0.40;
  addMesh(g, new RoundedBoxGeometry(w, h, d, 1, 0.005), boxMat, 0, h / 2, 0, true, true);
  // Lid overlaps slightly, sits cleanly above body top (no coplanar top face)
  addMesh(g, new RoundedBoxGeometry(w + 0.018, 0.042, d + 0.018, 1, 0.005), boxMat, 0, h - 0.01, 0, true, true);
  // Brass card holder on front (+X)
  addMesh(g, new THREE.BoxGeometry(0.006, 0.036, 0.088), brassMat, w / 2 + 0.004, h * 0.45, 0, false, true);
  return g;
}

/**
 * Rebuilds the antique living-room wardrobe with:
 * - Solid carcass (back, sides, top, deck, interior cleats) — zero gaps or Z-fighting
 * - Turned bun feet sitting flush on y = 0 + molded plinth base
 * - Mitered 3-sided classic stepped/cove crown molding + solid top dust cap
 * - Two paneled doors (left/+Z CLOSED with astragal; right/-Z OPEN outward 66 deg via hinge-edge pivot)
 * - Brass handles, escutcheons, keyhole slots & metallic barrel hinges on the open door
 * - Four fitted interior wooden shelves populated with antique books, folded linen & storage box
 */
export function buildRealisticWardrobe(
  brassMat: THREE.Material,
  metalMat: THREE.Material,
  maxAnisotropy = 4,
): THREE.Group {
  const g = new THREE.Group();
  const generatedTextures: THREE.Texture[] = [];

  const cappedAniso = Math.min(maxAnisotropy, 8);

  // Dark aged walnut outer/frame texture set (vertical grain)
  const walnutMain = createAgedWalnutTextures(
    cappedAniso,
    901,
    {
      base: '#3b2619',
      grainDark: '#1c110b',
      grainWarm: '#5a3c28',
      wear: 'rgba(116,86,58,0.20)',
      baseRough: 0.80,
    },
    1,
    1.5,
  );
  generatedTextures.push(walnutMain.map, walnutMain.bumpMap, walnutMain.roughnessMap);

  // Slightly darker recessed trim/interior wood for depth & tonal hierarchy
  const walnutDark = createAgedWalnutTextures(
    cappedAniso,
    1423,
    {
      base: '#2b1b11',
      grainDark: '#140c07',
      grainWarm: '#422c1d',
      wear: 'rgba(92,68,46,0.16)',
      baseRough: 0.85,
    },
    1.2,
    1.2,
  );
  generatedTextures.push(walnutDark.map, walnutDark.bumpMap, walnutDark.roughnessMap);

  const woodMainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: walnutMain.map,
    bumpMap: walnutMain.bumpMap,
    bumpScale: 0.012,
    roughnessMap: walnutMain.roughnessMap,
    roughness: 0.86, // multiplied with roughnessMap (~0.80) => effective ~0.69–0.85 matte aged satin
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });

  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: walnutDark.map,
    bumpMap: walnutDark.bumpMap,
    bumpScale: 0.011,
    roughnessMap: walnutDark.roughnessMap,
    roughness: 0.90,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });

  const keyholeMat = new THREE.MeshStandardMaterial({
    color: 0x0b0806,
    roughness: 0.92,
    metalness: 0.1,
    dithering: true,
    side: THREE.FrontSide,
  });

  const storageBoxMat = new THREE.MeshStandardMaterial({
    color: 0x5d4c3b,
    bumpMap: walnutDark.bumpMap,
    bumpScale: 0.008,
    roughness: 0.90,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  // === KEY CARCASS CONSTANTS (local frame, front faces +X, placed at (-2.72, 0, -4.65)) ===
  const backOuterX = -0.360;
  const backInnerX = -0.340; // back panel thickness = 0.020
  const frontX = 0.280; // carcass depth = 0.640 (sits cleanly clear of west wall at -3.20 / local -0.48)
  const halfOuterZ = 0.760; // carcass outer width = 1.520
  const sideThick = 0.036;
  const halfInnerZ = halfOuterZ - sideThick; // 0.724

  const footH = 0.068; // y: 0.000 .. 0.068
  const plinthTopY = 0.130; // plinth skirt: y: 0.068 .. 0.130
  const deckTopY = 0.162; // bottom deck: y: 0.130 .. 0.162
  const ceilingBotY = 2.060; // interior height: 1.898
  const ceilingTopY = 2.095; // top deck: y: 2.060 .. 2.095

  const carcassMidX = (backInnerX + frontX) / 2;
  const carcassDepth = frontX - backInnerX; // 0.620
  const sideHeight = ceilingBotY - deckTopY; // 1.898
  const sideMidY = (deckTopY + ceilingBotY) / 2;

  // === 1. TURNED BUN FEET (flush on y = 0.000) ===
  const footGeo = createTurnedFootGeometry(footH);
  const footPositions: Array<[number, number]> = [
    [-0.295, -0.705],
    [-0.295, 0.705],
    [0.240, -0.705],
    [0.240, 0.705],
  ];
  for (const [fx, fz] of footPositions) {
    addMesh(g, footGeo, woodDarkMat, fx, 0, fz, true, true);
  }

  // === 2. PLINTH BASE & MOLDED TRIM (y: 0.068 .. 0.130) ===
  const plinthProfile: Array<[number, number]> = [
    [0.010, 0.0],
    [0.032, 0.0],
    [0.034, 0.018],
    [0.024, 0.030],
    [0.018, 0.044],
    [0.012, 0.062],
  ];
  // Solid plinth core behind molding
  addMesh(
    g,
    new THREE.BoxGeometry(frontX - backOuterX, plinthTopY - footH, halfOuterZ * 2),
    woodDarkMat,
    (backOuterX + frontX) / 2,
    (footH + plinthTopY) / 2,
    0,
    true,
    true,
  );
  // Mitered 3-sided stepped plinth molding (flush at backX)
  addMesh(
    g,
    createMiteredCrownGeometry(backOuterX, frontX, halfOuterZ, footH, plinthProfile),
    woodDarkMat,
    0,
    0,
    0,
    true,
    true,
  );

  // === 3. CARCASS DECK, SIDE WALLS, BACK PANEL & TOP ===
  // Bottom deck (y: 0.130 .. 0.162)
  addMesh(
    g,
    new THREE.BoxGeometry(frontX - backOuterX, deckTopY - plinthTopY, halfOuterZ * 2),
    woodDarkMat,
    (backOuterX + frontX) / 2,
    (plinthTopY + deckTopY) / 2,
    0,
    true,
    true,
  );

  // Solid full-width back wall (y: 0.162 .. 2.060, X: -0.360 .. -0.340) — zero gaps!
  addMesh(
    g,
    new THREE.BoxGeometry(backInnerX - backOuterX, sideHeight, halfOuterZ * 2),
    woodDarkMat,
    (backOuterX + backInnerX) / 2,
    sideMidY,
    0,
    true,
    true,
  );

  // Side walls (y: 0.162 .. 2.060)
  for (const sign of [-1, 1] as const) {
    const sideCenterZ = sign * (halfInnerZ + sideThick / 2);
    addMesh(g, new THREE.BoxGeometry(carcassDepth, sideHeight, sideThick), woodMainMat, carcassMidX, sideMidY, sideCenterZ, true, true);

    // Complete decorative outer side frame (horizontal rails + vertical stiles enclosing recessed side panel)
    const trimXMid = carcassMidX;
    const outerFaceZ = sign * (halfOuterZ + 0.005);
    const barThick = 0.042;
    const railLen = carcassDepth - 0.08;
    const topBarY = ceilingBotY - 0.075;
    const botBarY = deckTopY + 0.075;
    const vLen = topBarY - botBarY - barThick;
    addMesh(g, rotateBoxUVs90(new RoundedBoxGeometry(railLen, barThick, 0.010, 1, 0.003)), woodDarkMat, trimXMid, topBarY, outerFaceZ, false, true);
    addMesh(g, rotateBoxUVs90(new RoundedBoxGeometry(railLen, barThick, 0.010, 1, 0.003)), woodDarkMat, trimXMid, botBarY, outerFaceZ, false, true);
    addMesh(g, new RoundedBoxGeometry(barThick, vLen, 0.010, 1, 0.003), woodDarkMat, trimXMid - railLen / 2 + barThick / 2, sideMidY, outerFaceZ, false, true);
    addMesh(g, new RoundedBoxGeometry(barThick, vLen, 0.010, 1, 0.003), woodDarkMat, trimXMid + railLen / 2 - barThick / 2, sideMidY, outerFaceZ, false, true);

    // Subtle chamfered front corner pilaster framing the doors
    addMesh(
      g,
      new RoundedBoxGeometry(0.026, sideHeight + 0.004, sideThick + 0.010, 2, 0.004),
      woodMainMat,
      frontX - 0.002,
      sideMidY,
      sign * (halfInnerZ + sideThick / 2 + 0.002),
      true,
      true,
    );
  }

  // Top deck (y: 2.060 .. 2.095)
  addMesh(
    g,
    new THREE.BoxGeometry(frontX - backOuterX, ceilingTopY - ceilingBotY, halfOuterZ * 2),
    woodMainMat,
    (backOuterX + frontX) / 2,
    (ceilingBotY + ceilingTopY) / 2,
    0,
    true,
    true,
  );

  // === 4. MASSIVE MITERED CROWN CORNICE (y: 2.095 .. 2.245) ===
  const crownProfile: Array<[number, number]> = [
    [0.000, 0.000],
    [0.018, 0.006],
    [0.022, 0.024],
    [0.015, 0.036],
    [0.036, 0.068],
    [0.048, 0.092],
    [0.066, 0.112],
    [0.068, 0.146],
    [0.056, 0.150],
  ];
  // Inner solid core tucked strictly behind the swept molding
  addMesh(
    g,
    new THREE.BoxGeometry(frontX - backOuterX, 0.136, halfOuterZ * 2),
    woodDarkMat,
    (backOuterX + frontX) / 2,
    ceilingTopY + 0.068,
    0,
    true,
    true,
  );
  // Swept 3-sided mitered cornice molding (stays flush at backOuterX so wall never clips)
  addMesh(
    g,
    createMiteredCrownGeometry(backOuterX, frontX, halfOuterZ, ceilingTopY, crownProfile),
    woodMainMat,
    0,
    0,
    0,
    true,
    true,
  );
  // Solid recessed top dust cap tucked cleanly inside the upper crown rim
  addMesh(
    g,
    new THREE.BoxGeometry(frontX - backOuterX + 0.054, 0.012, halfOuterZ * 2 + 0.108),
    woodDarkMat,
    (backOuterX + frontX) / 2 + 0.027,
    ceilingTopY + 0.138,
    0,
    true,
    true,
  );

  // === 5. FOUR FITTED INTERIOR SHELVES (flush wall-to-wall & against back wall) ===
  const shelfThick = 0.026;
  const shelfBackX = backInnerX + 0.001; // 1mm clearance from back wall (no Z-fighting)
  const shelfFrontX = 0.232; // strictly behind closed door back (0.246)
  const shelfDepth = shelfFrontX - shelfBackX;
  const shelfMidX = (shelfBackX + shelfFrontX) / 2;
  const shelfSpanZ = halfInnerZ * 2 - 0.002; // 1mm tolerance each end (zero Z-fighting, zero visible gap)

  const shelfTopLevels = [0.560, 0.990, 1.420, 1.790];
  for (const sy of shelfTopLevels) {
    // Main shelf board
    addMesh(g, new THREE.BoxGeometry(shelfDepth, shelfThick, shelfSpanZ), woodMainMat, shelfMidX, sy - shelfThick / 2, 0, true, true);
    // Subtle beveled front edge strip
    addMesh(
      g,
      new RoundedBoxGeometry(0.012, shelfThick + 0.004, shelfSpanZ, 1, 0.003),
      woodDarkMat,
      shelfFrontX + 0.006,
      sy - shelfThick / 2,
      0,
      false,
      true,
    );
    // Tiny side cleats supporting each shelf under both ends
    for (const sign of [-1, 1] as const) {
      addMesh(
        g,
        new THREE.BoxGeometry(shelfDepth - 0.06, 0.020, 0.014),
        woodDarkMat,
        shelfMidX - 0.01,
        sy - shelfThick - 0.010,
        sign * (halfInnerZ - 0.008),
        false,
        true,
      );
    }
  }

  // === 6. ATMOSPHERIC LOW-POLY INTERIOR PROPS ===
  // Shelf 1 (y = 0.560): Old wooden/cardboard storage box visible through open right door
  const storageBox = buildStorageBox(brassMat, storageBoxMat);
  storageBox.position.set(-0.02, 0.560, -0.34);
  storageBox.rotation.y = 0.19;
  g.add(storageBox);

  // Shelf 2 (y = 0.990): Soft stack of folded dusty linen
  const linenStack = buildFoldedLinenStack(cappedAniso, generatedTextures);
  linenStack.position.set(-0.04, 0.990, -0.30);
  g.add(linenStack);

  // Shelf 3 (y = 1.420): Stack of 4 old hardcover books
  const bookStack = buildBookStack(cappedAniso, generatedTextures);
  bookStack.position.set(-0.02, 1.420, -0.38);
  g.add(bookStack);

  // Shelf 4 (y = 1.790): Small secondary box/tin tucked toward the back corner
  const upperBox = buildStorageBox(brassMat, woodDarkMat);
  upperBox.scale.set(0.72, 0.78, 0.65);
  upperBox.position.set(-0.08, 1.790, -0.44);
  upperBox.rotation.y = -0.24;
  g.add(upperBox);

  // === 7. PANELED DOORS (Left/+Z CLOSED, Right/-Z OPEN outward 66 deg via hinge pivot) ===
  const doorH = ceilingBotY - deckTopY - 0.012; // 1.886 (6mm top/bottom reveal)
  const doorW = 0.714; // 1.428 combined + 4mm side reveal + 8mm center reveal = 1.444
  const doorThick = 0.034;
  const doorCenterY = (deckTopY + ceilingBotY) / 2;
  const doorFrontX = frontX; // flush with outer front rails

  // Left door (+Z side, closer to living room doorway) — CLOSED
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(doorFrontX, doorCenterY, 0.718);
  leftDoorPivot.add(
    buildPaneledDoor({
      width: doorW,
      height: doorH,
      thickness: doorThick,
      hingeSignZ: -1,
      addAstragal: true,
      frameMat: woodMainMat,
      panelMat: woodDarkMat,
      brassMat,
      keyholeMat,
    }),
  );
  g.add(leftDoorPivot);

  // Right door (-Z side, north side) — OPEN outward ~66 degrees so view of interior is completely unobstructed
  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(doorFrontX, doorCenterY, -0.718);
  rightDoorPivot.rotation.y = 1.15; // +66 deg around +Y swings +Z door outward toward +X!
  rightDoorPivot.add(
    buildPaneledDoor({
      width: doorW,
      height: doorH,
      thickness: doorThick,
      hingeSignZ: 1,
      addAstragal: false,
      frameMat: woodMainMat,
      panelMat: woodDarkMat,
      brassMat,
      keyholeMat,
    }),
  );

  // Metallic barrel hinges bolted to the INSIDE of the open door (3 along hinge edge)
  const hingeYs = [-0.72, 0.0, 0.72]; // local to door center Y
  const pinGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.072, 8);
  const doorLeafGeo = new THREE.BoxGeometry(0.004, 0.056, 0.042);
  const jambLeafGeo = new THREE.BoxGeometry(0.036, 0.056, 0.004);
  for (const hy of hingeYs) {
    // Hinge knuckle cylinder sitting directly on the pivot axis
    addMesh(g, pinGeo, metalMat, doorFrontX, doorCenterY + hy, -0.718, false, true);
    // Static jamb leaf on inside carcass wall (-Z)
    addMesh(g, jambLeafGeo, metalMat, doorFrontX - 0.018, doorCenterY + hy, -halfInnerZ + 0.003, false, true);
    // Moving leaf attached to the inner face of the open right door
    addMesh(rightDoorPivot, doorLeafGeo, metalMat, -doorThick - 0.002, hy, 0.022, false, true);

    // Subtle closed-door outer barrel knuckle for symmetry
    addMesh(g, pinGeo, metalMat, doorFrontX, doorCenterY + hy, 0.718, false, true);
  }

  g.add(rightDoorPivot);

  g.userData.wardrobeTextures = generatedTextures;
  return g;
}
