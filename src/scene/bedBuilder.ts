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

/** Deterministic smooth value noise for natural cloth folds & creases. */
function hash2(ix: number, iz: number): number {
  const s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function noise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number, octaves = 3): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += (noise2(x * freq, z * freq) * 2 - 1) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }
  return sum / norm;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function makeCanvas(size = 512, logicalSize = size): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (logicalSize !== size) {
    ctx.scale(size / logicalSize, size / logicalSize);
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
  tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

interface FabricPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Aged striped ticking mattress fabric (color + bump + roughness) with damp rings & wear. */
function createMattressFabricTextures(anisotropy: number): FabricPbrSet {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(256, size);
  const rgh = makeCanvas(256, size);
  const rng = mulberry32(811);

  const c = col.ctx;
  const b = bmp.ctx;
  const r = rgh.ctx;

  // Faded off-white aged cotton ticking base
  c.fillStyle = '#8b8374';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#e0e0e0'; // ~0.88 matte
  r.fillRect(0, 0, size, size);

  // Classic faded ticking stripes
  for (let x = 0; x < size; x += 32) {
    c.fillStyle = 'rgba(54, 59, 64, 0.34)';
    c.fillRect(x, 0, 5, size);
    c.fillStyle = 'rgba(66, 70, 74, 0.18)';
    c.fillRect(x + 9, 0, 2, size);
  }

  // Fine twill weave threads
  for (let i = 0; i < size; i += 4) {
    c.fillStyle = i % 8 === 0 ? 'rgba(255,248,232,0.06)' : 'rgba(26,22,18,0.08)';
    c.fillRect(i, 0, 1.5, size);
    c.fillRect(0, i, size, 1.5);

    b.fillStyle = i % 8 === 0 ? 'rgba(182,182,182,0.34)' : 'rgba(84,84,84,0.32)';
    b.fillRect(i, 0, 1.5, size);
    b.fillStyle = i % 8 === 0 ? 'rgba(165,165,165,0.28)' : 'rgba(96,96,96,0.28)';
    b.fillRect(0, i, size, 1.5);
  }

  // Quilted diamond stitch lines
  c.strokeStyle = 'rgba(42, 36, 28, 0.2)';
  c.lineWidth = 1.6;
  b.strokeStyle = 'rgba(40, 40, 40, 0.55)';
  b.lineWidth = 2.4;
  const step = 64;
  for (let d = -size; d < size * 2; d += step) {
    c.beginPath();
    c.moveTo(d, 0);
    c.lineTo(d + size, size);
    c.moveTo(d, size);
    c.lineTo(d + size, 0);
    c.stroke();

    b.beginPath();
    b.moveTo(d, 0);
    b.lineTo(d + size, size);
    b.moveTo(d, size);
    b.lineTo(d + size, 0);
    b.stroke();
  }

  // Yellowed age & damp water stains
  for (let i = 0; i < 16; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const rad = 28 + rng() * 92;
    const g = c.createRadialGradient(sx, sy, rad * 0.1, sx, sy, rad);
    const warm = rng() > 0.35;
    g.addColorStop(0, warm ? 'rgba(66, 51, 30, 0.28)' : 'rgba(34, 30, 24, 0.3)');
    g.addColorStop(0.75, warm ? 'rgba(58, 44, 24, 0.16)' : 'rgba(28, 25, 20, 0.14)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);

    // Stain ring slightly changes matte roughness
    const rg = r.createRadialGradient(sx, sy, 2, sx, sy, rad);
    rg.addColorStop(0, 'rgba(242, 242, 242, 0.35)');
    rg.addColorStop(1, 'rgba(220, 220, 220, 0)');
    r.fillStyle = rg;
    r.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
  }

  // Micro dust speckling
  for (let i = 0; i < 4200; i++) {
    const nx = rng() * size;
    const ny = rng() * size;
    c.fillStyle = rng() > 0.5 ? 'rgba(24,20,16,0.12)' : 'rgba(195,185,168,0.08)';
    c.fillRect(nx, ny, 2, 2);
  }

  return {
    map: configureTex(col.canvas, { colorSpace: THREE.SRGBColorSpace, repeatX: 2, repeatY: 1.5, anisotropy }),
    bumpMap: configureTex(bmp.canvas, { repeatX: 2, repeatY: 1.5, anisotropy }),
    roughnessMap: configureTex(rgh.canvas, { repeatX: 2, repeatY: 1.5, anisotropy }),
  };
}

/** Worn off-white cotton pillow & top sheet fabric with creases & subtle dirt. */
function createPillowSheetTextures(anisotropy: number): FabricPbrSet {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(256, size);
  const rgh = makeCanvas(256, size);
  const rng = mulberry32(822);

  const c = col.ctx;
  const b = bmp.ctx;
  const r = rgh.ctx;

  c.fillStyle = '#9e9584';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#e8e8e8'; // ~0.91 matte cotton
  r.fillRect(0, 0, size, size);

  // Fine crisp linen weave
  for (let i = 0; i < size; i += 3) {
    c.fillStyle = i % 6 === 0 ? 'rgba(255,248,236,0.065)' : 'rgba(38,32,24,0.06)';
    c.fillRect(i, 0, 1.4, size);
    c.fillRect(0, i, size, 1.4);

    b.fillStyle = i % 6 === 0 ? 'rgba(176,176,176,0.34)' : 'rgba(92,92,92,0.3)';
    b.fillRect(i, 0, 1.4, size);
    b.fillRect(0, i, size, 1.4);
  }

  // Soft fabric crease striations
  for (let i = 0; i < 24; i++) {
    const x1 = rng() * size;
    const y1 = rng() * size;
    const ang = rng() * Math.PI * 2;
    const len = 60 + rng() * 160;
    const x2 = x1 + Math.cos(ang) * len;
    const y2 = y1 + Math.sin(ang) * len;

    c.strokeStyle = 'rgba(42, 36, 28, 0.1)';
    c.lineWidth = 4 + rng() * 8;
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo((x1 + x2) / 2 + (rng() - 0.5) * 32, (y1 + y2) / 2 + (rng() - 0.5) * 32, x2, y2);
    c.stroke();

    b.strokeStyle = rng() > 0.5 ? 'rgba(195,195,195,0.22)' : 'rgba(55,55,55,0.22)';
    b.lineWidth = 5 + rng() * 7;
    b.beginPath();
    b.moveTo(x1, y1);
    b.quadraticCurveTo((x1 + x2) / 2 + (rng() - 0.5) * 32, (y1 + y2) / 2 + (rng() - 0.5) * 32, x2, y2);
    b.stroke();
  }

  // Subtle grime, sweat & yellowing blotches
  for (let i = 0; i < 14; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const rad = 40 + rng() * 110;
    const g = c.createRadialGradient(sx, sy, 4, sx, sy, rad);
    g.addColorStop(0, 'rgba(74, 58, 36, 0.22)');
    g.addColorStop(1, 'rgba(74, 58, 36, 0)');
    c.fillStyle = g;
    c.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);

    const rg = r.createRadialGradient(sx, sy, 4, sx, sy, rad);
    rg.addColorStop(0, 'rgba(252, 252, 252, 0.28)');
    rg.addColorStop(1, 'rgba(232, 232, 232, 0)');
    r.fillStyle = rg;
    r.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
  }

  // Fine lint & worn fibers
  for (let i = 0; i < 3600; i++) {
    c.fillStyle = rng() > 0.45 ? 'rgba(28,24,18,0.09)' : 'rgba(218,208,190,0.07)';
    c.fillRect(rng() * size, rng() * size, 2, 1.5);
  }

  return {
    map: configureTex(col.canvas, { colorSpace: THREE.SRGBColorSpace, repeatX: 1, repeatY: 1, anisotropy }),
    bumpMap: configureTex(bmp.canvas, { repeatX: 1, repeatY: 1, anisotropy }),
    roughnessMap: configureTex(rgh.canvas, { repeatX: 1, repeatY: 1, anisotropy }),
  };
}

/** Heavy weathered wool/cotton quilted blanket with faded woven pattern & grime. */
function createBlanketTextures(anisotropy: number): FabricPbrSet {
  const size = 512;
  const col = makeCanvas(size);
  const bmp = makeCanvas(256, size);
  const rgh = makeCanvas(256, size);
  const rng = mulberry32(833);

  const c = col.ctx;
  const b = bmp.ctx;
  const r = rgh.ctx;

  // Moody faded olive-charcoal wool blanket (reads rich & tactile in flashlight beam)
  c.fillStyle = '#4f544a';
  c.fillRect(0, 0, size, size);
  b.fillStyle = '#808080';
  b.fillRect(0, 0, size, size);
  r.fillStyle = '#ededed'; // ~0.93 soft wool matte
  r.fillRect(0, 0, size, size);

  // Subtle vintage faded blanket plaid stripes
  for (let p = 0; p < size; p += 64) {
    c.fillStyle = 'rgba(30, 32, 28, 0.28)';
    c.fillRect(p, 0, 14, size);
    c.fillRect(0, p, size, 14);
    c.fillStyle = 'rgba(116, 108, 86, 0.14)';
    c.fillRect(p + 28, 0, 4, size);
    c.fillRect(0, p + 28, size, 4);
  }

  // Heavy cross-hatch wool weave (clearly catches raking flashlight!)
  for (let i = 0; i < size; i += 4) {
    const shade = (i / 4) % 2 === 0;
    c.fillStyle = shade ? 'rgba(20, 22, 18, 0.2)' : 'rgba(128, 126, 114, 0.08)';
    c.fillRect(i, 0, 2, size);
    c.fillStyle = !shade ? 'rgba(20, 22, 18, 0.18)' : 'rgba(120, 118, 106, 0.08)';
    c.fillRect(0, i, size, 2);

    b.fillStyle = shade ? 'rgba(198, 198, 198, 0.42)' : 'rgba(62, 62, 62, 0.42)';
    b.fillRect(i, 0, 2, size);
    b.fillStyle = !shade ? 'rgba(182, 182, 182, 0.35)' : 'rgba(72, 72, 72, 0.35)';
    b.fillRect(0, i, size, 2);
  }

  // Subtle quilted stitch rows
  b.strokeStyle = 'rgba(32, 32, 32, 0.5)';
  b.lineWidth = 2.6;
  for (let y = 32; y < size; y += 64) {
    b.beginPath();
    b.moveTo(0, y);
    b.lineTo(size, y);
    b.stroke();
    c.fillStyle = 'rgba(22, 24, 20, 0.18)';
    c.fillRect(0, y - 1, size, 2);
  }

  // Worn scuff patches & dirt
  for (let i = 0; i < 20; i++) {
    const sx = rng() * size;
    const sy = rng() * size;
    const rad = 32 + rng() * 88;
    const g = c.createRadialGradient(sx, sy, 2, sx, sy, rad);
    const dusty = rng() > 0.45;
    g.addColorStop(0, dusty ? 'rgba(104, 96, 80, 0.18)' : 'rgba(18, 16, 12, 0.32)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = g;
    c.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);

    const rg = r.createRadialGradient(sx, sy, 2, sx, sy, rad);
    rg.addColorStop(0, dusty ? 'rgba(255, 255, 255, 0.25)' : 'rgba(218, 218, 218, 0.25)');
    rg.addColorStop(1, 'rgba(237, 237, 237, 0)');
    r.fillStyle = rg;
    r.fillRect(sx - rad, sy - rad, rad * 2, rad * 2);
  }

  // Wool fuzz/pilling grain
  for (let i = 0; i < 5500; i++) {
    const nx = rng() * size;
    const ny = rng() * size;
    c.fillStyle = rng() > 0.5 ? 'rgba(18,18,15,0.16)' : 'rgba(150,148,132,0.09)';
    c.fillRect(nx, ny, 2.2, 2.2);
    const bv = Math.floor(105 + rng() * 55);
    b.fillStyle = `rgba(${bv},${bv},${bv},0.25)`;
    b.fillRect(nx, ny, 2, 2);
  }

  return {
    map: configureTex(col.canvas, { colorSpace: THREE.SRGBColorSpace, repeatX: 2.2, repeatY: 2.0, anisotropy }),
    bumpMap: configureTex(bmp.canvas, { repeatX: 2.2, repeatY: 2.0, anisotropy }),
    roughnessMap: configureTex(rgh.canvas, { repeatX: 2.2, repeatY: 2.0, anisotropy }),
  };
}

/** Creates a turned vintage wooden bed leg (LatheGeometry). */
function createTurnedLegGeometry(height: number): THREE.LatheGeometry {
  const s = height / 0.26;
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.032, 0.0),
    new THREE.Vector2(0.034, 0.015 * s),
    new THREE.Vector2(0.024, 0.038 * s),
    new THREE.Vector2(0.042, 0.075 * s), // bun foot swell
    new THREE.Vector2(0.041, 0.11 * s),
    new THREE.Vector2(0.024, 0.145 * s), // narrow neck
    new THREE.Vector2(0.036, 0.168 * s), // turned ring
    new THREE.Vector2(0.027, 0.188 * s),
    new THREE.Vector2(0.038, 0.23 * s),
    new THREE.Vector2(0.04, 0.26 * s),
    new THREE.Vector2(0.0, 0.26 * s),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

/** Creates a small turned wooden post finial knob. */
function createFinialGeometry(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.038, 0.0),
    new THREE.Vector2(0.036, 0.012),
    new THREE.Vector2(0.023, 0.024),
    new THREE.Vector2(0.039, 0.048),
    new THREE.Vector2(0.041, 0.072),
    new THREE.Vector2(0.026, 0.098),
    new THREE.Vector2(0.008, 0.114),
    new THREE.Vector2(0.0, 0.12),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

/** Extruded arched wooden headboard/footboard panel with smooth bevels. */
function createArchedPanelGeometry(
  width: number,
  baseHeight: number,
  archRise: number,
  thickness: number,
): THREE.ExtrudeGeometry {
  const half = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-half, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, baseHeight);
  shape.bezierCurveTo(half * 0.65, baseHeight + archRise * 0.95, half * 0.28, baseHeight + archRise, 0, baseHeight + archRise);
  shape.bezierCurveTo(-half * 0.28, baseHeight + archRise, -half * 0.65, baseHeight + archRise * 0.95, -half, baseHeight);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.013,
    bevelSize: 0.011,
    bevelSegments: 3,
    curveSegments: 22,
  });
  geo.center();
  // Rotate so panel width aligns along Z and thickness along X (matching bedroom west/east orientation)
  geo.rotateY(Math.PI / 2);

  // Normalize UVs to world-space meters for realistic wood grain
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const ny = Math.abs(norm.getY(i));
    const nx = Math.abs(norm.getX(i));
    if (nx > 0.5) {
      uv.setXY(i, pos.getZ(i) * 1.1, pos.getY(i) * 1.1);
    } else if (ny > 0.5) {
      uv.setXY(i, pos.getZ(i) * 1.1, pos.getX(i) * 1.1);
    } else {
      uv.setXY(i, pos.getX(i) * 1.1, pos.getY(i) * 1.1);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/** High-segment upholstered mattress with rounded edges, sleeping sag & tuft dimples. */
function createSculptedMattressGeometry(): THREE.BufferGeometry {
  const w = 1.96;
  const h = 0.21;
  const d = 1.35;
  const geo = new THREE.BoxGeometry(w, h, d, 36, 8, 28);
  const pos = geo.attributes.position;
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / hw; // -1..1
    const ny = y / hh; // -1..1
    const nz = z / hd; // -1..1

    // Soft superellipsoid corner rounding so edges feel stuffed, never razor-sharp
    const cornerR = Math.pow(Math.abs(nx), 6) + Math.pow(Math.abs(nz), 6);
    if (cornerR > 0.72) {
      const shrink = 1 - (cornerR - 0.72) * 0.045;
      x *= Math.max(0.92, shrink);
      z *= Math.max(0.92, shrink);
    }

    // Soft crown puff on top surface and rounded bullnose along side edges
    const edgeDist = Math.max(Math.abs(nx), Math.abs(nz));
    const edgeRound = Math.pow(smoothstep(0.76, 1.0, edgeDist), 1.8);
    if (ny > 0) {
      const crown = (1 - nx * nx * 0.45) * (1 - nz * nz * 0.45) * 0.018;
      // Subtle sagging body impression near middle-head
      const dx = (x + 0.08) / 0.62;
      const dz = (z - 0.04) / 0.42;
      const sag = Math.exp(-(dx * dx + dz * dz)) * 0.026;
      // Gentle quilted tufting dimples in a grid
      const tuftX = Math.pow(Math.abs(Math.cos(x * Math.PI * 2.2)), 14);
      const tuftZ = Math.pow(Math.abs(Math.cos(z * Math.PI * 2.2)), 14);
      const tuft = (1 - edgeRound) * tuftX * tuftZ * 0.008;
      // Subtle fabric surface irregularity
      const micro = fbm2(x * 3.1 + 1.2, z * 3.1 - 0.8, 2) * 0.004;

      y += ny * (crown - sag - tuft + micro - edgeRound * 0.032);
    } else if (ny < 0) {
      y -= ny * edgeRound * 0.012;
    }

    // Slight gentle belly outward around the vertical mid-side
    const sideBelly = (1 - ny * ny) * 0.012 * edgeRound;
    x += nx * sideBelly;
    z += nz * sideBelly;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/** Creates a mattress perimeter piping welt cord. */
function createMattressPiping(w: number, d: number, y: number, radius = 0.008): THREE.TubeGeometry {
  const hw = w / 2 - 0.01;
  const hd = d / 2 - 0.01;
  const cr = 0.07;
  const pts: THREE.Vector3[] = [];
  const corners: Array<[number, number, number]> = [
    [hw - cr, -hd + cr, -Math.PI / 2],
    [hw - cr, hd - cr, 0],
    [-hw + cr, hd - cr, Math.PI / 2],
    [-hw + cr, -hd + cr, Math.PI],
  ];
  for (const [cx, cz, startAngle] of corners) {
    for (let s = 0; s <= 5; s++) {
      const a = startAngle + (s / 5) * (Math.PI / 2);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * cr, y, cz + Math.sin(a) * cr));
    }
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 64, radius, 6, true);
}

/**
 * High-segment sculpted pillow with soft pinched seam border,
 * depressed sleeping center, and realistic corner/radial creases.
 */
function createSculptedPillowGeometry(
  width: number,
  height: number,
  depth: number,
  seed: number,
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(width, height, depth, 28, 8, 34);
  const pos = geo.attributes.position;
  const hw = width / 2;
  const hh = height / 2;
  const hd = depth / 2;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const nx = x / hw; // -1..1
    const ny = y / hh; // -1..1
    const nz = z / hd; // -1..1

    // Pinch pillow perimeter into soft plump tapered seam edge
    const rEdgeX = Math.max(0, 1 - nx * nx);
    const rEdgeZ = Math.max(0, 1 - nz * nz);
    const dome = Math.pow(rEdgeX, 0.42) * Math.pow(rEdgeZ, 0.42);

    // Subtle ear corners pulled slightly outward organically
    const cornerFactor = Math.pow(Math.abs(nx * nz), 1.5);
    x += Math.sign(nx) * cornerFactor * 0.02;
    z += Math.sign(nz) * cornerFactor * 0.024;

    // Head dent depression near the center of the top face
    const r2 = nx * nx * 1.1 + nz * nz * 0.85;
    const headDent = ny > 0 ? Math.exp(-r2 * 4.0) * 0.042 : 0;

    // Radial fabric creases fanning outward from the pressed center
    const angle = Math.atan2(nz, nx);
    const wrinkleMask = smoothstep(0.1, 0.55, Math.sqrt(r2)) * smoothstep(1.05, 0.42, Math.sqrt(r2));
    const radialCrease =
      Math.sin(angle * 7 + seed * 2.1 + fbm2(nx * 2 + seed, nz * 2, 2) * 2.1) *
      0.0075 *
      wrinkleMask;

    // Soft organic fluff noise across the entire pillow
    const fluff = fbm2(nx * 2.5 + seed * 4.7, nz * 2.5 - seed * 2.3, 3) * 0.012;

    // Plump puffed profile on top, gently rounded slightly flatter bottom
    const seamFactor = 1 - dome;
    const baseThick = hh * (0.14 + dome * 1.24);

    if (ny >= 0) {
      y = ny * baseThick - headDent + radialCrease + fluff * dome - seamFactor * 0.003;
    } else {
      y = ny * (hh * (0.12 + dome * 0.82)) + fluff * 0.25 * dome;
    }

    const seamWave = fbm2(nx * 4 + seed, nz * 4 + seed, 2) * 0.005 * seamFactor;
    y += seamWave;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Thick manifold sculpted blanket draped across the bed with rumpled folds,
 * diagonal pulled-back cuff, and a heavy hanging edge spilling down the north side (-Z).
 */
function createDrapedBlanketGeometry(): THREE.BufferGeometry {
  const segX = 56;
  const segZ = 52;
  const thickness = 0.019;

  // Parametric cloth surface in bed-local space:
  // u in [0..1] along length (X): slightly diagonal pulled-back top edge near pillows -> footboard
  // v in [0..1] across width (Z): v=0 hangs down north side (-Z, visible from doorway!), v=1 rests on south side (+Z)
  const evalClothPoint = (u: number, v: number, target: THREE.Vector3): void => {
    // Diagonal casual pull-back at head edge (u = 0)
    const headPullBack = -0.34 + v * 0.16 + Math.sin(v * Math.PI * 2.1 + 0.4) * 0.045;
    const footEdge = 0.96 - Math.sin(v * Math.PI * 1.7 + 0.8) * 0.025;
    let x = THREE.MathUtils.lerp(headPullBack, footEdge, u);

    // Subtle organic wave along the hem edge
    const overhangWave = fbm2(u * 4.5 + 3.1, 0.5, 3);
    const overhangAmt = smoothstep(0.02, 0.24, u) * smoothstep(1.0, 0.86, u); // deepest in the middle

    // Parametric arc from hanging edge (v = 0) -> rounded shoulder -> bed top -> south edge (v = 1)
    let z = 0;
    let y = 0;

    // North side drapes cleanly OUTSIDE the side rail (rail outer face = -0.734)
    const drapeEnd = 0.29;
    const mattressTopY = 0.514; // strictly ABOVE mattress crown (~0.488) so mattress never pokes through!
    const northEdgeZ = -0.685;
    const southEdgeZ = 0.675;
    const topZ = northEdgeZ + 0.065;
    const outerZ = -0.798;
    const rollBottomY = mattressTopY - 0.065;

    const computePleats = (uVal: number, hTVal: number): number => {
      const depth = (1 - hTVal * 0.58) * 0.036;
      const wave =
        Math.sin(uVal * 23 + Math.sin(uVal * 7.5) * 1.4) * 0.62 +
        Math.sin(uVal * 41 - 1.2) * 0.24 +
        fbm2(uVal * 8.2, hTVal * 2.5, 2) * 0.32;
      return wave * depth;
    };

    const computeTopOffset = (xVal: number, zVal: number, uVal: number, tVal: number): number => {
      // Matching mattress body sag so blanket hugs the mattress without intersecting it
      const dx = (xVal + 0.08) / 0.62;
      const dz = (zVal - 0.04) / 0.42;
      const mattressSag = Math.exp(-(dx * dx + dz * dz)) * 0.022;

      // Rumpled diagonal fabric folds & bunching waves (clamped >= 0 above mattress!)
      const diag1 = Math.sin(xVal * 7.4 + zVal * 5.0 + fbm2(xVal * 2.1, zVal * 2.1, 2) * 1.8) * 0.019;
      const diag2 = Math.cos(xVal * 13.0 - zVal * 8.4 + 1.1) * 0.0085;
      const largeBunch = fbm2(xVal * 2.3 + 1.7, zVal * 2.3 - 2.3, 3) * 0.022;
      const headBunch = Math.exp(-uVal * 13.0) * (0.022 + 0.014 * Math.sin(tVal * 16.0 + 0.8));

      const folds = Math.max(0.0, diag1 + diag2 + largeBunch + headBunch + 0.012);
      const southCurve = smoothstep(0.84, 1.0, tVal);
      return -mattressSag + folds - southCurve * 0.042;
    };

    if (v < drapeEnd) {
      // s = 0 at very bottom hem, s = 1 at flat shoulder on mattress top
      const s = v / drapeEnd;
      const hangDrop = (0.31 + 0.06 * overhangWave) * (0.64 + 0.36 * overhangAmt);
      if (s < 0.70) {
        // Vertical hanging drape strictly OUTSIDE side rail (z <= -0.76) with deep gravity pleats
        const hT = s / 0.70; // 0 bottom -> 1 corner bend
        const flareOut = (1 - hT) * (0.048 + 0.016 * Math.sin(u * 14 + 0.5));
        const pleatOffset = computePleats(u, hT);

        // Center hang at -0.798 so innermost pleat stays strictly outside rail (-0.734)
        z = outerZ - flareOut + pleatOffset;
        // Slight scalloped bottom hem length variation
        y = rollBottomY - (1 - hT) * hangDrop + pleatOffset * 0.42 * (1 - hT);
        // Subtle horizontal bunching pulls the hem inward slightly at folds
        x += Math.sin(u * 19 + 0.7) * 0.012 * (1 - hT);
      } else {
        // Smooth C1 gravity roll arcing from vertical hang (cT=0, ang=0) to bed top shoulder (cT=1, ang=PI/2)
        const cT = (s - 0.70) / 0.30; // 0 outer hang (-0.798) -> 1 top shoulder (topZ)
        const ang = cT * (Math.PI / 2);
        const startPleat = computePleats(u, 1.0);
        const targetTopY = mattressTopY + computeTopOffset(x, topZ, u, 0);
        const pleatZ = startPleat * (1 - cT);
        z = THREE.MathUtils.lerp(outerZ, topZ, 1 - Math.cos(ang)) + pleatZ;
        y = THREE.MathUtils.lerp(rollBottomY, targetTopY, Math.sin(ang));
      }
    } else {
      // Top of bed (v in [0.29..1.0])
      const t = (v - drapeEnd) / (1 - drapeEnd); // 0 north shoulder -> 1 south edge
      z = THREE.MathUtils.lerp(topZ, southEdgeZ, t);
      y = mattressTopY + computeTopOffset(x, z, u, t);

      // Subtle lateral bunching at the south edge
      if (t > 0.86) {
        const southCurve = smoothstep(0.84, 1.0, t);
        z += Math.sin(u * 16 + 2.0) * 0.014 * southCurve;
      }
    }

    target.set(x, y, z);
  };

  // Evaluate grid positions
  const cols = segX + 1;
  const rows = segZ + 1;
  const gridCount = cols * rows;
  const topPos = new Float32Array(gridCount * 3);
  const topUvs = new Float32Array(gridCount * 2);
  const tmp = new THREE.Vector3();

  for (let ix = 0; ix <= segX; ix++) {
    const u = ix / segX;
    for (let iz = 0; iz <= segZ; iz++) {
      const v = iz / segZ;
      evalClothPoint(u, v, tmp);
      const idx = iz * cols + ix;
      topPos[idx * 3] = tmp.x;
      topPos[idx * 3 + 1] = tmp.y;
      topPos[idx * 3 + 2] = tmp.z;
      topUvs[idx * 2] = u;
      topUvs[idx * 2 + 1] = v;
    }
  }

  // Compute smooth surface normals for extruding manifold cloth thickness
  const topGeo = new THREE.BufferGeometry();
  topGeo.setAttribute('position', new THREE.BufferAttribute(topPos, 3));
  const topIndices: number[] = [];
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      topIndices.push(a, c, b, b, c, d);
    }
  }
  topGeo.setIndex(topIndices);
  topGeo.computeVertexNormals();
  const topNorm = topGeo.attributes.normal.array as Float32Array;
  topGeo.dispose();

  // Build closed thick manifold mesh: top face + bottom face + stitched 4 perimeter edges
  const totalVerts = gridCount * 2;
  const positions = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  for (let i = 0; i < gridCount; i++) {
    const px = topPos[i * 3];
    const py = topPos[i * 3 + 1];
    const pz = topPos[i * 3 + 2];
    const nx = topNorm[i * 3];
    const ny = topNorm[i * 3 + 1];
    const nz = topNorm[i * 3 + 2];

    // Top vertex
    positions[i * 3] = px;
    positions[i * 3 + 1] = py;
    positions[i * 3 + 2] = pz;
    uvs[i * 2] = topUvs[i * 2];
    uvs[i * 2 + 1] = topUvs[i * 2 + 1];

    // Bottom vertex offset opposite normal
    const bi = gridCount + i;
    positions[bi * 3] = px - nx * thickness;
    positions[bi * 3 + 1] = py - ny * thickness;
    positions[bi * 3 + 2] = pz - nz * thickness;
    uvs[bi * 2] = topUvs[i * 2];
    uvs[bi * 2 + 1] = topUvs[i * 2 + 1];
  }

  const indices: number[] = [];
  // Top face (CCW outward)
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  // Bottom face (reversed winding)
  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = gridCount + iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Perimeter stitched hems (gives blanket plush solid thickness along every edge)
  const stitchEdge = (aTop: number, bTop: number) => {
    const aBot = gridCount + aTop;
    const bBot = gridCount + bTop;
    indices.push(aTop, bTop, aBot, bTop, bBot, aBot);
  };
  for (let ix = 0; ix < segX; ix++) {
    stitchEdge(ix, ix + 1); // v = 0 (hanging north hem)
    stitchEdge(segZ * cols + ix + 1, segZ * cols + ix); // v = 1 (south edge)
  }
  for (let iz = 0; iz < segZ; iz++) {
    stitchEdge((iz + 1) * cols, iz * cols); // u = 0 (folded head edge)
    stitchEdge(iz * cols + segX, (iz + 1) * cols + segX); // u = 1 (foot edge)
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Gently rumpled sheet cuff peeking beneath the blanket's turned-back edge. */
function createSheetPeekGeometry(): THREE.BufferGeometry {
  const segX = 18;
  const segZ = 34;
  const geo = new THREE.PlaneGeometry(0.46, 1.32, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dx = (x - 0.14) / 0.62;
    const dz = (z - 0.04) / 0.42;
    const sag = Math.exp(-(dx * dx + dz * dz)) * 0.02;
    const wrinkle =
      Math.sin(z * 11.5 + x * 6.0) * 0.008 +
      fbm2(x * 5 + 2, z * 4.5 - 1, 2) * 0.011;
    const curlEdge = Math.exp(-Math.pow((x + 0.23) / 0.08, 2)) * 0.014;
    pos.setY(i, 0.495 - sag + Math.max(0.0, wrinkle) + curlEdge);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the detailed realistic vintage bedroom bed with beveled wood frame,
 * turned legs, arched headboard/footboard, sculpted tufted mattress,
 * two organically creased pillows, and a rumpled draped blanket.
 */
export function buildRealisticBed(
  woodMat: THREE.Material,
  darkTrimMat: THREE.Material,
  maxAnisotropy = 4,
): THREE.Group {
  const g = new THREE.Group();
  const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));

  // Procedural worn PBR fabric textures specifically for the bed
  const mattressTex = createMattressFabricTextures(anisotropy);
  const pillowTex = createPillowSheetTextures(anisotropy);
  const blanketTex = createBlanketTextures(anisotropy);

  const mattressMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: mattressTex.map,
    bumpMap: mattressTex.bumpMap,
    bumpScale: 0.013,
    roughnessMap: mattressTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: pillowTex.map,
    bumpMap: pillowTex.bumpMap,
    bumpScale: 0.012,
    roughnessMap: pillowTex.roughnessMap,
    roughness: 0.94,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const sheetMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe4,
    map: pillowTex.map,
    bumpMap: pillowTex.bumpMap,
    bumpScale: 0.01,
    roughnessMap: pillowTex.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: blanketTex.map,
    bumpMap: blanketTex.bumpMap,
    bumpScale: 0.015,
    roughnessMap: blanketTex.roughnessMap,
    roughness: 0.95,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const pipingMat = new THREE.MeshStandardMaterial({
    color: 0x5c574d,
    roughness: 0.9,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  // === 1. TURNED LEGS & CORNER POSTS ===
  const legGeo = createTurnedLegGeometry(0.26);
  const finialGeo = createFinialGeometry();
  const legCoords: Array<[number, number, boolean]> = [
    [-1.02, -0.71, true],
    [-1.02, 0.71, true],
    [1.02, -0.71, false],
    [1.02, 0.71, false],
  ];

  for (const [lx, lz, isHead] of legCoords) {
    // Turned wooden lower leg resting cleanly on floor y=0
    const leg = new THREE.Mesh(legGeo, darkTrimMat);
    leg.position.set(lx, 0, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    g.add(leg);

    // Beveled vertical corner post above leg
    const postH = isHead ? 0.86 : 0.42;
    const postGeo = new RoundedBoxGeometry(0.088, postH, 0.088, 3, 0.014);
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(lx, 0.25 + postH / 2, lz);
    post.castShadow = true;
    post.receiveShadow = true;
    g.add(post);

    // Turned wooden finial knob crowning each post
    const finial = new THREE.Mesh(finialGeo, darkTrimMat);
    finial.position.set(lx, 0.25 + postH - 0.005, lz);
    finial.castShadow = true;
    g.add(finial);
  }

  // === 2. BEVELED SIDE RAILS & SUPPORT SLATS ===
  const sideRailGeo = new RoundedBoxGeometry(1.98, 0.145, 0.048, 3, 0.012);
  for (const sz of [-0.71, 0.71]) {
    const rail = new THREE.Mesh(sideRailGeo, woodMat);
    rail.position.set(0, 0.235, sz);
    rail.castShadow = true;
    rail.receiveShadow = true;
    g.add(rail);
  }

  // Recessed wooden slats strictly beneath mattress (y = 0.22..0.245, mattress bottom = 0.26)
  const slatGeo = new RoundedBoxGeometry(0.11, 0.022, 1.36, 2, 0.004);
  for (let i = 0; i < 9; i++) {
    const slat = new THREE.Mesh(slatGeo, darkTrimMat);
    slat.position.set(-0.8 + i * 0.2, 0.232, 0);
    slat.receiveShadow = true;
    g.add(slat);
  }

  // === 3. ARCHED BEVELED HEADBOARD (west edge, x = -1.02) ===
  const hbPanelGeo = createArchedPanelGeometry(1.36, 0.56, 0.22, 0.042);
  const hbPanel = new THREE.Mesh(hbPanelGeo, woodMat);
  hbPanel.position.set(-1.02, 0.66, 0);
  hbPanel.castShadow = true;
  hbPanel.receiveShadow = true;
  g.add(hbPanel);

  // Inner proud molding trim on headboard (+X face) for rich depth in flashlight beam
  const hbInsetGeo = createArchedPanelGeometry(1.12, 0.36, 0.15, 0.016);
  const hbInset = new THREE.Mesh(hbInsetGeo, darkTrimMat);
  hbInset.position.set(-0.985, 0.68, 0);
  hbInset.receiveShadow = true;
  g.add(hbInset);

  // === 4. ARCHED BEVELED FOOTBOARD (east edge, x = +1.02) ===
  const fbPanelGeo = createArchedPanelGeometry(1.36, 0.30, 0.09, 0.038);
  const fbPanel = new THREE.Mesh(fbPanelGeo, woodMat);
  fbPanel.position.set(1.02, 0.43, 0);
  fbPanel.castShadow = true;
  fbPanel.receiveShadow = true;
  g.add(fbPanel);

  const fbInsetGeo = createArchedPanelGeometry(1.1, 0.17, 0.055, 0.014);
  const fbInset = new THREE.Mesh(fbInsetGeo, darkTrimMat);
  fbInset.position.set(0.988, 0.42, 0);
  fbInset.receiveShadow = true;
  g.add(fbInset);

  // === 5. SCULPTED TUFTED MATTRESS ===
  const mattressGeo = createSculptedMattressGeometry();
  const mattress = new THREE.Mesh(mattressGeo, mattressMat);
  mattress.position.set(0, 0.365, 0); // bottom = 0.26, crown top ≈ 0.472
  mattress.castShadow = true;
  mattress.receiveShadow = true;
  g.add(mattress);

  // Upper & lower mattress seam piping cords
  const topPiping = new THREE.Mesh(createMattressPiping(1.94, 1.33, 0.448, 0.0075), pipingMat);
  topPiping.receiveShadow = true;
  g.add(topPiping);
  const botPiping = new THREE.Mesh(createMattressPiping(1.94, 1.33, 0.278, 0.0075), pipingMat);
  botPiping.receiveShadow = true;
  g.add(botPiping);

  // === 6. PEEKING RUMPLED SHEET CUFF ===
  const sheetPeek = new THREE.Mesh(createSheetPeekGeometry(), sheetMat);
  sheetPeek.position.set(-0.24, 0, 0);
  sheetPeek.receiveShadow = true;
  g.add(sheetPeek);

  // === 7. TWO SCULPTED PLUSH CREASED PILLOWS ===
  const pillowL = new THREE.Mesh(createSculptedPillowGeometry(0.47, 0.215, 0.62, 1.3), pillowMat);
  pillowL.position.set(-0.73, 0.565, -0.33);
  pillowL.rotation.set(0.02, -0.12, 0.21);
  pillowL.castShadow = true;
  pillowL.receiveShadow = true;
  g.add(pillowL);

  const pillowR = new THREE.Mesh(createSculptedPillowGeometry(0.46, 0.21, 0.61, 4.7), pillowMat);
  pillowR.position.set(-0.70, 0.558, 0.34);
  pillowR.rotation.set(-0.03, 0.14, 0.17);
  pillowR.castShadow = true;
  pillowR.receiveShadow = true;
  g.add(pillowR);

  // === 8. RUMPLED HEAVY BLANKET WITH DRAPED NORTH SIDE (-Z) ===
  const blanket = new THREE.Mesh(createDrapedBlanketGeometry(), blanketMat);
  blanket.castShadow = true;
  blanket.receiveShadow = true;
  g.add(blanket);

  // Smooth high-segment folded-back top blanket collar roll aligned to the pulled-back edge
  const cuffPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const v = 0.29 + t * 0.71;
    const cz = THREE.MathUtils.lerp(-0.63, 0.65, t);
    const cx = -0.34 + v * 0.16 + Math.sin(v * Math.PI * 2.1 + 0.4) * 0.045 + 0.015;
    const dx = (cx + 0.08) / 0.62;
    const dz = (cz - 0.04) / 0.42;
    const sag = Math.exp(-(dx * dx + dz * dz)) * 0.022;
    const southCurve = smoothstep(0.84, 1.0, t);
    const wave = Math.sin(t * 16.0 + 0.8) * 0.014 + fbm2(cx * 5, cz * 5, 2) * 0.008;
    const cy = 0.538 - sag + Math.max(0.0, wave) - southCurve * 0.038;
    cuffPts.push(new THREE.Vector3(cx, cy, cz));
  }
  const cuffCurve = new THREE.CatmullRomCurve3(cuffPts);
  const cuffGeo = new THREE.TubeGeometry(cuffCurve, 44, 0.028, 10, false);
  const cPos = cuffGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const cx = cPos.getX(i);
    const cy = cPos.getY(i);
    const cz = cPos.getZ(i);
    // Preserve curve height and add gentle organic cloth undulation
    cPos.setY(i, cy + fbm2(cx * 8, cz * 7, 2) * 0.006);
  }
  cuffGeo.computeVertexNormals();
  const cuff = new THREE.Mesh(cuffGeo, blanketMat);
  cuff.castShadow = true;
  cuff.receiveShadow = true;
  g.add(cuff);

  // Track generated bed CanvasTextures so apartment disposal frees GPU memory cleanly
  g.userData.bedTextures = [
    mattressTex.map,
    mattressTex.bumpMap,
    mattressTex.roughnessMap,
    pillowTex.map,
    pillowTex.bumpMap,
    pillowTex.roughnessMap,
    blanketTex.map,
    blanketTex.bumpMap,
    blanketTex.roughnessMap,
  ];

  return g;
}
