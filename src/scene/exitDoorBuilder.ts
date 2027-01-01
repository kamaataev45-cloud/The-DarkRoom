import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface BuiltExitDoorScene {
  root: THREE.Group;
  triangleCount: number;
  meshCount: number;
  dispose: () => void;
}

/** Exact Floor 1 vestibule door placement constants (matches stairwell.ts). */
export const EXIT_DOOR_SPEC = {
  id: 'sw_f1_exit_door_detailed',
  x: 0,
  y: -6.90, // LOBBY_BOTTOM_Y
  z: 1.85, // LOBBY_VESTIBULE_NORTH_Z
  openingWidth: 2.70,
  openingHeight: 2.40,
  maxDepthZ: 0.23, // keeps >= 0.18m clearance before key_f1_gate_wall at z=2.26
} as const;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface TextureTriple {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Paired PBR procedural textures for weathered Soviet dark slate-green hammered steel door leaves
 * (paint wear, fine rust drips, kick scuffs, subtle rivet panel tone, chipped primer near handle).
 */
function createWeatheredDoorSteelMaps(): TextureTriple {
  const W = 512;
  const H = 1024;
  const rnd = seededRand(1979);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = W;
  bc.height = H;
  const bctx = bc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = W;
  rc.height = H;
  const rctx = rc.getContext('2d')!;

  // Base muted Soviet painted steel (dark pine-slate green-grey)
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#2e3834');
  bg.addColorStop(0.45, '#2b3531');
  bg.addColorStop(0.82, '#272f2b');
  bg.addColorStop(1, '#232724');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, W, H);

  rctx.fillStyle = '#8c8c8c'; // satin painted steel (~0.55)
  rctx.fillRect(0, 0, W, H);

  // Subtle hammered/roller paint speckle across leaf
  for (let i = 0; i < 6500; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const sz = 1 + rnd() * 2.6;
    const lighter = rnd() < 0.48;
    ctx.fillStyle = lighter
      ? `rgba(82,96,90,${0.05 + rnd() * 0.08})`
      : `rgba(14,18,16,${0.08 + rnd() * 0.12})`;
    ctx.fillRect(x, y, sz, sz);

    const bv = lighter ? 142 : 114;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Fine vertical condensation & rust drip streaks
  for (let i = 0; i < 42; i++) {
    const x = rnd() * W;
    const y = rnd() * H * 0.85;
    const h = 30 + rnd() * 140;
    const w = 1.5 + rnd() * 5;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    const rusty = rnd() < 0.55;
    if (rusty) {
      g.addColorStop(0, 'rgba(92,48,26,0.34)');
      g.addColorStop(0.55, 'rgba(72,38,20,0.20)');
      g.addColorStop(1, 'rgba(42,24,14,0)');
    } else {
      g.addColorStop(0, 'rgba(18,22,20,0.30)');
      g.addColorStop(1, 'rgba(18,22,20,0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);

    if (rusty) {
      rctx.fillStyle = 'rgba(218,218,218,0.45)'; // matte rust
      rctx.fillRect(x, y, w, h * 0.7);
    }
  }

  // Heavy lower grime & boot kick marks (y > 0.78)
  const botGrad = ctx.createLinearGradient(0, H * 0.72, 0, H);
  botGrad.addColorStop(0, 'rgba(18,16,14,0)');
  botGrad.addColorStop(0.6, 'rgba(28,22,18,0.42)');
  botGrad.addColorStop(1, 'rgba(44,28,18,0.68)');
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H * 0.72, W, H * 0.28);

  for (let i = 0; i < 36; i++) {
    const sx = rnd() * W;
    const sy = H * 0.76 + rnd() * H * 0.22;
    ctx.strokeStyle = `rgba(92,58,36,${0.18 + rnd() * 0.24})`;
    ctx.lineWidth = 2 + rnd() * 5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rnd() - 0.5) * 44, sy + (rnd() - 0.5) * 14);
    ctx.stroke();
  }

  // Subtle metallic wear & paint chips along outer edges and handle zone
  for (let i = 0; i < 85; i++) {
    const nearEdge = rnd() < 0.72;
    const x = nearEdge ? (rnd() < 0.5 ? rnd() * 44 : W - rnd() * 44) : W * 0.25 + rnd() * W * 0.5;
    const y = rnd() < 0.35 ? H * 0.42 + rnd() * 180 : rnd() * H;
    const rx = 2 + rnd() * 10;
    const ry = 2 + rnd() * 14;
    const bareSteel = rnd() < 0.52;
    ctx.fillStyle = bareSteel ? 'rgba(116,124,126,0.34)' : 'rgba(96,50,24,0.46)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rnd() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    rctx.fillStyle = bareSteel ? 'rgba(72,72,72,0.75)' : 'rgba(220,220,220,0.68)';
    rctx.beginPath();
    rctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
    bctx.fillStyle = bareSteel ? 'rgba(155,155,155,0.6)' : 'rgba(95,95,95,0.6)';
    bctx.beginPath();
    bctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bctx.fill();
  }

  // Subtle rectangular recessed panel shadow lines
  ctx.strokeStyle = 'rgba(12,16,14,0.52)';
  ctx.lineWidth = 6;
  ctx.strokeRect(42, 48, W - 84, H * 0.48);
  ctx.strokeRect(42, H * 0.56, W - 84, H * 0.30);

  // Scratches
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    ctx.strokeStyle = `rgba(136,144,142,${0.12 + rnd() * 0.22})`;
    ctx.lineWidth = 1 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 38, y + (rnd() - 0.5) * 28);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = 4;

  return { map, bumpMap, roughnessMap };
}

/** Cold night exterior wired/frosted security glass with corner grime. */
function createWiredGlassTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 384;
  const rnd = seededRand(4409);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // Deep cold midnight blue-slate gradient (hints at dark cold street outside)
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#101822');
  g.addColorStop(0.55, '#192633');
  g.addColorStop(1, '#0e1318');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Soft frosted exterior streetlight haze glow
  const glow = ctx.createRadialGradient(W * 0.38, H * 0.30, 8, W * 0.38, H * 0.30, 125);
  glow.addColorStop(0, 'rgba(120,148,176,0.30)');
  glow.addColorStop(0.55, 'rgba(64,88,112,0.14)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Embedded safety diamond wire mesh
  ctx.strokeStyle = 'rgba(78,90,98,0.42)';
  ctx.lineWidth = 1.4;
  const step = 28;
  for (let d = -H; d < W + H; d += step) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + H, H);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(d, H);
    ctx.lineTo(d + H, 0);
    ctx.stroke();
  }

  // Dirty condensation specks & grime edges
  const grime = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.25, W * 0.5, H * 0.5, W * 0.72);
  grime.addColorStop(0, 'rgba(0,0,0,0)');
  grime.addColorStop(1, 'rgba(12,14,12,0.72)');
  ctx.fillStyle = grime;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = `rgba(145,152,146,${0.04 + rnd() * 0.08})`;
    ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 5, 2 + rnd() * 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Crisp Soviet/Russian Vizit-style intercom keypad & speaker faceplate. */
function createDetailedIntercomTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // Brushed dark aluminum plate
  ctx.fillStyle = '#323638';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#5e6466';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  // Speaker grille dot matrix
  ctx.fillStyle = '#111314';
  for (let r = 0; r < 6; r++) {
    for (let col = 0; col < 10; col++) {
      const gx = 42 + col * 19;
      const gy = 38 + r * 14;
      ctx.beginPath();
      ctx.arc(gx, gy, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Mini dark red 7-segment display bezel
  ctx.fillStyle = '#141111';
  ctx.fillRect(46, 140, W - 92, 46);
  ctx.strokeStyle = '#525658';
  ctx.lineWidth = 2;
  ctx.strokeRect(46, 140, W - 92, 46);
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ff3828';
  ctx.fillText('ЗАКР', W * 0.5, 164);

  // Keypad grid (1-9, *, 0, #)
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
  for (let i = 0; i < keys.length; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const bx = 42 + col * 62;
    const by = 212 + row * 48;
    ctx.fillStyle = '#202325';
    ctx.fillRect(bx, by, 48, 36);
    ctx.strokeStyle = '#6c7274';
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, 48, 36);
    ctx.fillStyle = '#d4d8d4';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(keys[i], bx + 24, by + 19);
  }

  // Call button ("ВЫЗОВ")
  ctx.fillStyle = '#1c3a28';
  ctx.fillRect(42, 408, 172, 30);
  ctx.strokeStyle = '#4e785c';
  ctx.strokeRect(42, 408, 172, 30);
  ctx.fillStyle = '#cde2d2';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('ВЫЗОВ', W * 0.5, 424);

  // Circular RFID touch key reader recess
  ctx.beginPath();
  ctx.arc(W * 0.5, 470, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#161718';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#8b2420';
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Small weathered Soviet enamel plate ("ВЫХОД"). */
function createExitSignTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 96;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#1f362a';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#b4b8aa';
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, W - 16, H - 16);

  ctx.fillStyle = '#ced1c0';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ВЫХОД', W * 0.5, H * 0.52);

  // Slight corner rust chip
  ctx.fillStyle = 'rgba(84,42,20,0.68)';
  ctx.beginPath();
  ctx.arc(16, 16, 12, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds a realistic, low-poly (~2,000–2,800 triangles total) locked double steel
 * stairwell entrance gate/door with wired security glass, bars, hydraulic closer,
 * magnetic lock, padlock + chain, welded hinges, bolts, and Vizit intercom panel.
 */
export function buildDetailedExitDoor(): BuiltExitDoorScene {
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

  const doorSteelMaps = createWeatheredDoorSteelMaps();
  ownedTexs.push(doorSteelMaps.map, doorSteelMaps.bumpMap, doorSteelMaps.roughnessMap);

  const glassTex = createWiredGlassTexture();
  const intercomTex = createDetailedIntercomTexture();
  const exitSignTex = createExitSignTexture();
  ownedTexs.push(glassTex, intercomTex, exitSignTex);

  // === MATERIALS ===
  const leafSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: doorSteelMaps.map,
      bumpMap: doorSteelMaps.bumpMap,
      bumpScale: 0.018,
      roughnessMap: doorSteelMaps.roughnessMap,
      roughness: 1.0,
      metalness: 0.62,
      dithering: true,
    }),
  );
  leafSteelMat.userData.surfaceType = 'metal';

  const frameIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26292a,
      roughness: 0.62,
      metalness: 0.78,
      dithering: true,
    }),
  );
  frameIronMat.userData.surfaceType = 'metal';

  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3f40,
      roughness: 0.46,
      metalness: 0.84,
      dithering: true,
    }),
  );
  darkMetalMat.userData.surfaceType = 'metal';

  const brushedBrassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9b8248,
      roughness: 0.36,
      metalness: 0.86,
      dithering: true,
    }),
  );
  brushedBrassMat.userData.surfaceType = 'metal';

  const rustIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3526,
      roughness: 0.82,
      metalness: 0.45,
    }),
  );
  rustIronMat.userData.surfaceType = 'metal';

  const glassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: glassTex,
      roughness: 0.22,
      metalness: 0.25,
      emissive: 0x0b1520,
      emissiveIntensity: 0.35,
    }),
  );
  glassMat.userData.surfaceType = 'glass';

  const intercomFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: intercomTex,
      roughness: 0.45,
      metalness: 0.35,
      emissive: 0x1a0808,
      emissiveIntensity: 0.4,
    }),
  );

  const ledRedMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff2820 }),
  );

  const exitSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: exitSignTex,
      roughness: 0.48,
      metalness: 0.2,
    }),
  );

  const root = new THREE.Group();
  root.name = EXIT_DOOR_SPEC.id;
  root.position.set(EXIT_DOOR_SPEC.x, EXIT_DOOR_SPEC.y, EXIT_DOOR_SPEC.z);
  root.userData.noBatch = true;

  // Helper to place boxes concisely
  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    parent: THREE.Object3D = root,
  ) => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // === 1. HEAVY WELDED OUTER STEEL FRAME & DIAMOND-PLATE SILL ===
  addBox(2.74, 0.14, 0.22, 0, 2.36, 0.04, frameIronMat); // top header
  addBox(2.58, 0.05, 0.14, 0, 2.275, 0.07, darkMetalMat); // inner top rebate lip
  addBox(0.18, 2.43, 0.22, -1.28, 1.215, 0.04, frameIronMat); // left jamb
  addBox(0.18, 2.43, 0.22, 1.28, 1.215, 0.04, frameIronMat); // right jamb
  addBox(0.05, 2.30, 0.14, -1.175, 1.15, 0.06, darkMetalMat); // left inner rebate stop
  addBox(0.05, 2.30, 0.14, 1.175, 1.15, 0.06, darkMetalMat); // right inner rebate stop

  // Welded steel corner gussets on upper jambs
  addBox(0.11, 0.11, 0.018, -1.17, 2.25, 0.15, darkMetalMat);
  addBox(0.11, 0.11, 0.018, 1.17, 2.25, 0.15, darkMetalMat);

  // Heavy worn threshold sill resting flush on floor (y=0)
  addBox(2.68, 0.036, 0.26, 0, 0.018, 0.06, darkMetalMat);
  addBox(2.38, 0.014, 0.18, 0, 0.042, 0.08, rustIronMat);

  // === 2. DOUBLE ARMORED STEEL LEAVES (recessed molding, kickplate, glass & bars, hinges) ===
  const boltMatrices: THREE.Matrix4[] = [];
  const pushBolt = (x: number, y: number, z: number) => {
    const mtx = new THREE.Matrix4().makeTranslation(x, y, z);
    boltMatrices.push(mtx);
  };

  const leafW = 1.14;
  const leafH = 2.26;
  const hingeCylGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 8));
  const hingePlateGeo = trackGeo(new THREE.BoxGeometry(0.075, 0.16, 0.016));
  const barCylGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.46, 6));
  const barHorizGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6));
  barHorizGeo.rotateZ(Math.PI / 2);

  for (const side of [-1, 1] as const) {
    const lx = side * 0.59;
    const leafGroup = new THREE.Group();
    leafGroup.position.set(lx, 0.04, 0.02);

    // Main steel leaf slab
    const slab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(leafW, leafH, 0.085)), leafSteelMat);
    slab.position.set(0, leafH * 0.5, 0);
    leafGroup.add(slab);

    // Raised armored perimeter molding rails (top, bottom, left, right + middle divider)
    addBox(leafW - 0.06, 0.075, 0.024, 0, leafH - 0.07, 0.052, frameIronMat, leafGroup);
    addBox(leafW - 0.06, 0.075, 0.024, 0, 0.42, 0.052, frameIronMat, leafGroup);
    addBox(0.065, leafH - 0.08, 0.022, -leafW * 0.5 + 0.055, leafH * 0.5, 0.052, frameIronMat, leafGroup);
    addBox(0.065, leafH - 0.08, 0.022, leafW * 0.5 - 0.055, leafH * 0.5, 0.052, frameIronMat, leafGroup);
    addBox(leafW - 0.10, 0.062, 0.028, 0, 1.08, 0.054, frameIronMat, leafGroup);

    // Heavy bottom steel kick plate with bolt studs
    addBox(leafW - 0.04, 0.34, 0.022, 0, 0.17, 0.052, rustIronMat, leafGroup);
    for (const bx of [-0.46, -0.16, 0.16, 0.46]) {
      pushBolt(lx + bx, 0.04 + 0.31, 0.086);
      pushBolt(lx + bx, 0.04 + 0.05, 0.086);
    }

    // Recessed barred wired-glass security window
    const winY = 1.62;
    const winW = 0.34;
    const winH = 0.46;
    const winFrameZ = 0.056;
    // Window steel frame bezel (4 pieces)
    addBox(winW + 0.07, 0.04, 0.036, 0, winY + winH * 0.5 + 0.018, winFrameZ, darkMetalMat, leafGroup);
    addBox(winW + 0.07, 0.04, 0.036, 0, winY - winH * 0.5 - 0.018, winFrameZ, darkMetalMat, leafGroup);
    addBox(0.04, winH + 0.04, 0.036, -winW * 0.5 - 0.018, winY, winFrameZ, darkMetalMat, leafGroup);
    addBox(0.04, winH + 0.04, 0.036, winW * 0.5 + 0.018, winY, winFrameZ, darkMetalMat, leafGroup);
    // Corner bolts on window bezel
    pushBolt(lx - winW * 0.5 - 0.018, 0.04 + winY + winH * 0.5 + 0.018, 0.096);
    pushBolt(lx + winW * 0.5 + 0.018, 0.04 + winY + winH * 0.5 + 0.018, 0.096);
    pushBolt(lx - winW * 0.5 - 0.018, 0.04 + winY - winH * 0.5 - 0.018, 0.096);
    pushBolt(lx + winW * 0.5 + 0.018, 0.04 + winY - winH * 0.5 - 0.018, 0.096);

    // Wired glass pane
    const glass = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(winW, winH)), glassMat);
    glass.position.set(0, winY, 0.047);
    leafGroup.add(glass);

    // 3 vertical + 1 horizontal welded iron security bars across glass
    for (const gx of [-0.085, 0, 0.085]) {
      const vb = new THREE.Mesh(barCylGeo, frameIronMat);
      vb.position.set(gx, winY, 0.064);
      leafGroup.add(vb);
    }
    const hb = new THREE.Mesh(barHorizGeo, frameIronMat);
    hb.position.set(0, winY, 0.064);
    leafGroup.add(hb);

    // Heavy tubular pull handle near inner edge (vertical U-bar style, authentic for stairwell gates!)
    const hX = -side * 0.36;
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hX, 0.84, 0.048),
      new THREE.Vector3(hX, 0.85, 0.135),
      new THREE.Vector3(hX, 1.00, 0.145),
      new THREE.Vector3(hX, 1.15, 0.135),
      new THREE.Vector3(hX, 1.16, 0.048),
    ]);
    const handleTube = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(hCurve, 12, 0.018, 8, false)),
      brushedBrassMat,
    );
    leafGroup.add(handleTube);
    // Handle escutcheon backplate
    addBox(0.065, 0.38, 0.014, hX, 1.00, 0.052, darkMetalMat, leafGroup);

    // 2 heavy welded barrel hinges on outer edge
    for (const hy of [0.36, 1.88]) {
      const plate = new THREE.Mesh(hingePlateGeo, darkMetalMat);
      plate.position.set(side * (leafW * 0.5 - 0.015), hy, 0.056);
      leafGroup.add(plate);
      const barrel = new THREE.Mesh(hingeCylGeo, frameIronMat);
      barrel.position.set(side * (leafW * 0.5 + 0.012), hy, 0.072);
      leafGroup.add(barrel);
    }

    root.add(leafGroup);
  }

  // === 3. CENTER SEAM ASTRAGAL, DEADBOLT LOCK, FLOOR/TOP SLIDE BOLTS & CHAINED PADLOCK ===
  addBox(0.075, 2.26, 0.032, 0, 1.17, 0.072, frameIronMat); // center meeting strip

  // Upper & lower manual slide bolts on left leaf
  addBox(0.036, 0.18, 0.028, -0.09, 2.18, 0.088, darkMetalMat);
  addBox(0.036, 0.18, 0.028, -0.09, 0.16, 0.088, darkMetalMat);

  // Heavy mortise deadbolt box & cylinder keyhole on right leaf
  addBox(0.16, 0.19, 0.034, 0.12, 1.24, 0.082, darkMetalMat);
  const keyhole = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.018, 10)),
    brushedBrassMat,
  );
  keyhole.rotation.x = Math.PI / 2;
  keyhole.position.set(0.12, 1.24, 0.104);
  root.add(keyhole);

  // Locked steel chain & heavy brass padlock wrapped between the two vertical pull handles
  const chainLinkGeo = trackGeo(new THREE.TorusGeometry(0.022, 0.0055, 5, 10));
  const linkCount = 11;
  const links = new THREE.InstancedMesh(chainLinkGeo, darkMetalMat, linkCount);
  const linkDummy = new THREE.Object3D();
  for (let i = 0; i < linkCount; i++) {
    const t = i / (linkCount - 1);
    const x = -0.23 + t * 0.46;
    const sag = -Math.sin(t * Math.PI) * 0.085;
    linkDummy.position.set(x, 1.03 + sag, 0.165);
    linkDummy.rotation.set(i % 2 === 0 ? 0.35 : Math.PI * 0.5, 0, i % 2 === 0 ? 0 : 0.25);
    linkDummy.updateMatrix();
    links.setMatrixAt(i, linkDummy.matrix);
  }
  links.computeBoundingBox();
  links.computeBoundingSphere();
  root.add(links);

  // Heavy weathered brass padlock hanging at center of chain
  addBox(0.072, 0.084, 0.038, 0.0, 0.90, 0.172, brushedBrassMat);
  const shackle = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.024, 0.007, 6, 10, Math.PI)),
    darkMetalMat,
  );
  shackle.position.set(0, 0.942, 0.172);
  root.add(shackle);

  // === 4. ELECTROMAGNETIC LOCK (ЭМЗ) & OVERHEAD HYDRAULIC DOOR CLOSER ===
  // Magnetic lock mounted under top center header
  addBox(0.28, 0.072, 0.075, 0.14, 2.24, 0.115, darkMetalMat);
  addBox(0.24, 0.016, 0.06, 0.14, 2.198, 0.11, brushedBrassMat);

  // Hydraulic door closer body + articulated scissor arm on right leaf
  addBox(0.24, 0.072, 0.068, 0.72, 2.16, 0.098, darkMetalMat);
  const arm1 = addBox(0.26, 0.022, 0.020, 0.80, 2.23, 0.14, frameIronMat);
  arm1.rotation.z = 0.42;
  const arm2 = addBox(0.24, 0.018, 0.018, 0.94, 2.27, 0.14, frameIronMat);
  arm2.rotation.z = -0.18;
  addBox(0.06, 0.04, 0.05, 1.04, 2.28, 0.12, darkMetalMat); // frame arm bracket

  // === 5. WEATHERED "ВЫХОД" ENAMEL PLATE ABOVE DOOR ===
  const signMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.36, 0.135)), exitSignMat);
  signMesh.position.set(0, 2.365, 0.153);
  root.add(signMesh);

  // === 6. VIZIT-STYLE INTERCOM PANEL WITH RAIN HOOD & CONDUIT PIPE ===
  const icX = 1.25;
  const icY = 1.38;
  addBox(0.165, 0.34, 0.056, icX, icY, 0.175, frameIronMat); // housing body
  addBox(0.18, 0.016, 0.085, icX, icY + 0.176, 0.19, frameIronMat); // rain canopy hood
  const icFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.145, 0.305)), intercomFaceMat);
  icFace.position.set(icX, icY, 0.205);
  root.add(icFace);
  // Glowing red RFID/standby LED dot
  const led = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.009, 8, 6)), ledRedMat);
  led.position.set(icX + 0.032, icY + 0.095, 0.209);
  root.add(led);
  // Steel cable conduit running neatly from intercom top up to header ceiling
  const conduit = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.88, 6)),
    darkMetalMat,
  );
  conduit.position.set(icX + 0.045, icY + 0.60, 0.165);
  root.add(conduit);

  // === 7. INSTANCED HEX BOLTS (1 single draw call!) ===
  if (boltMatrices.length > 0) {
    const boltGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 6));
    boltGeo.rotateX(Math.PI / 2);
    const bolts = new THREE.InstancedMesh(boltGeo, darkMetalMat, boltMatrices.length);
    for (let i = 0; i < boltMatrices.length; i++) {
      bolts.setMatrixAt(i, boltMatrices[i]);
    }
    bolts.computeBoundingBox();
    bolts.computeBoundingSphere();
    root.add(bolts);
  }

  // Batch static non-instanced meshes by material (cuts ~75 draw calls down to ~10 on mobile GPUs)
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const toRemove: THREE.Mesh[] = [];
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return;
    const mat = m.material as THREE.Material;
    const g = m.geometry.clone();
    const rel = new THREE.Matrix4().multiplyMatrices(rootInv, m.matrixWorld);
    g.applyMatrix4(rel);
    const nonIdx = g.index ? g.toNonIndexed() : g;
    if (nonIdx !== g) g.dispose();
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    let list = buckets.get(mat);
    if (!list) {
      list = [];
      buckets.set(mat, list);
    }
    list.push(nonIdx);
    toRemove.push(m);
  });
  for (const [mat, geos] of buckets.entries()) {
    if (geos.length < 2) {
      geos.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) continue;
    trackGeo(merged);
    const batched = new THREE.Mesh(merged, mat);
    root.add(batched);
    toRemove.forEach((m) => {
      if (m.material === mat && m.parent) m.parent.remove(m);
    });
  }

  // Audit mesh & triangle counts and enforce mobile-safe culling flags
  let triangleCount = 0;
  let meshCount = 0;
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    meshCount += 1;
    m.castShadow = false;
    m.receiveShadow = true;
    m.frustumCulled = true;
    const g = m.geometry;
    if (g) {
      if (!g.boundingSphere) g.computeBoundingSphere();
      const baseTris = g.index
        ? g.index.count / 3
        : (g.attributes.position?.count ?? 0) / 3;
      const inst = m as THREE.InstancedMesh;
      triangleCount += inst.isInstancedMesh ? baseTris * inst.count : baseTris;
    }
  });

  const dispose = () => {
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
    ownedTexs.forEach((t) => t.dispose());
  };

  return { root, triangleCount: Math.round(triangleCount), meshCount, dispose };
}
