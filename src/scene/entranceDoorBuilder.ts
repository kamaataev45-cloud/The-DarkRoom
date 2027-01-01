import * as THREE from 'three';
import { ENTRANCE_DOOR_SPEC } from './entranceDoorLogic';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function configureTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(Math.max(1, anisotropy), 8);
  tex.needsUpdate = true;
  return tex;
}

interface DoorPbrSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

/** Aged Soviet dark walnut / mahogany veneer PBR set (256x512, lightweight VRAM). */
function createAgedWoodDoorPbr(anisotropy: number): DoorPbrSet {
  const W = 256;
  const H = 512;
  const col = document.createElement('canvas');
  col.width = W;
  col.height = H;
  const ctx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = W;
  bmp.height = H;
  const bCtx = bmp.getContext('2d')!;

  const rgh = document.createElement('canvas');
  rgh.width = W;
  rgh.height = H;
  const rCtx = rgh.getContext('2d')!;

  const rnd = mulberry32(4419);

  // Rich readable aged Soviet walnut base (prevents collapsing to black in sRGB->linear lighting)
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#8a6243');
  bg.addColorStop(0.5, '#966c4b');
  bg.addColorStop(1, '#6f4d34');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, W, H);

  rCtx.fillStyle = '#a6a6a6'; // warm satin-worn varnish (~0.65)
  rCtx.fillRect(0, 0, W, H);

  // Vertical flowing wood grain fibers & pores
  for (let i = 0; i < 420; i++) {
    const x = rnd() * W;
    const width = 0.7 + rnd() * 2.4;
    const dark = rnd() < 0.62;
    const alpha = dark ? 0.14 + rnd() * 0.24 : 0.08 + rnd() * 0.12;
    ctx.strokeStyle = dark
      ? `rgba(42, 24, 13, ${alpha.toFixed(3)})`
      : `rgba(176, 132, 86, ${alpha.toFixed(3)})`;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    let cx = x;
    for (let y = 0; y <= H; y += 32) {
      cx += Math.sin(y * 0.015 + i * 0.7) * 1.4 + (rnd() - 0.5) * 0.9;
      ctx.lineTo(cx, y);
    }
    ctx.stroke();

    const bv = dark ? 98 + Math.floor(rnd() * 24) : 138 + Math.floor(rnd() * 22);
    bCtx.strokeStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bCtx.lineWidth = width * 0.9;
    bCtx.beginPath();
    bCtx.moveTo(x, 0);
    bCtx.lineTo(cx, H);
    bCtx.stroke();
  }

  // Subtle vertical plank join seams
  for (const sx of [64, 128, 192]) {
    ctx.fillStyle = 'rgba(12, 7, 4, 0.24)';
    ctx.fillRect(sx - 1, 0, 2, H);
    bCtx.fillStyle = 'rgba(42, 42, 42, 0.55)';
    bCtx.fillRect(sx - 1, 0, 2, H);
  }

  // Subtle aged knots
  for (let i = 0; i < 4; i++) {
    const kx = 28 + rnd() * (W - 56);
    const ky = 48 + rnd() * (H - 96);
    const rx = 5 + rnd() * 7;
    const ry = 12 + rnd() * 18;
    const grad = ctx.createRadialGradient(kx, ky, 1, kx, ky, ry);
    grad.addColorStop(0, 'rgba(18, 10, 6, 0.6)');
    grad.addColorStop(0.55, 'rgba(42, 22, 12, 0.32)');
    grad.addColorStop(1, 'rgba(42, 22, 12, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(kx, ky, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Edge grime / dark patina along top & bottom edges
  const botGrime = ctx.createLinearGradient(0, H - 96, 0, H);
  botGrime.addColorStop(0, 'rgba(28, 19, 13, 0)');
  botGrime.addColorStop(1, 'rgba(28, 19, 13, 0.42)');
  ctx.fillStyle = botGrime;
  ctx.fillRect(0, H - 96, W, 96);

  const botRough = rCtx.createLinearGradient(0, H - 90, 0, H);
  botRough.addColorStop(0, 'rgba(220, 220, 220, 0)');
  botRough.addColorStop(1, 'rgba(238, 238, 238, 0.85)');
  rCtx.fillStyle = botRough;
  rCtx.fillRect(0, H - 90, W, 90);

  // Subtle hand-rubbed satin sheen near handle height (slightly lower roughness = catches flashlight)
  const wear = rCtx.createRadialGradient(W * 0.84, H * 0.52, 8, W * 0.84, H * 0.52, 58);
  wear.addColorStop(0, 'rgba(92, 92, 92, 0.72)');
  wear.addColorStop(1, 'rgba(92, 92, 92, 0)');
  rCtx.fillStyle = wear;
  rCtx.fillRect(W * 0.52, H * 0.34, W * 0.48, H * 0.36);

  // Fine scuff scratches
  for (let i = 0; i < 42; i++) {
    const x = rnd() * W;
    const y = rnd() * H;
    const len = 8 + rnd() * 28;
    ctx.strokeStyle = `rgba(116, 78, 48, ${(0.08 + rnd() * 0.14).toFixed(3)})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * len);
    ctx.stroke();
  }

  return {
    map: configureTex(col, anisotropy, true),
    bumpMap: configureTex(bmp, anisotropy, false),
    roughnessMap: configureTex(rgh, anisotropy, false),
  };
}

/** Quilted Soviet dark-brown dermatin texture for the exterior stairwell face (+Z). */
function createExteriorDermatinPbr(anisotropy: number): DoorPbrSet {
  const W = 256;
  const H = 512;
  const col = document.createElement('canvas');
  col.width = W;
  col.height = H;
  const ctx = col.getContext('2d')!;

  const bmp = document.createElement('canvas');
  bmp.width = W;
  bmp.height = H;
  const bCtx = bmp.getContext('2d')!;

  const rnd = mulberry32(4499);
  ctx.fillStyle = '#3c2118';
  ctx.fillRect(0, 0, W, H);
  bCtx.fillStyle = '#929292';
  bCtx.fillRect(0, 0, W, H);

  // Soft diamond leather quilt pillows
  const cell = 64;
  for (let y = -cell; y < H + cell; y += cell) {
    for (let x = -cell; x < W + cell; x += cell) {
      const cx = x + cell * 0.5;
      const cy = y + cell * 0.5;
      const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, cell * 0.62);
      grad.addColorStop(0, 'rgba(98, 56, 40, 0.24)');
      grad.addColorStop(0.75, 'rgba(0, 0, 0, 0)');
      grad.addColorStop(1, 'rgba(12, 6, 4, 0.44)');
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, cell, cell);

      const bGrad = bCtx.createRadialGradient(cx, cy, 2, cx, cy, cell * 0.52);
      bGrad.addColorStop(0, '#dadada');
      bGrad.addColorStop(1, '#363636');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(x, y, cell, cell);
    }
  }

  // Diagonal stitched seam lines
  ctx.strokeStyle = 'rgba(16, 8, 5, 0.65)';
  ctx.lineWidth = 2.0;
  bCtx.strokeStyle = '#242424';
  bCtx.lineWidth = 2.5;
  for (let k = -H; k < W + H; k += cell) {
    ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k + H, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(k, H); ctx.lineTo(k + H, 0); ctx.stroke();
    bCtx.beginPath(); bCtx.moveTo(k, 0); bCtx.lineTo(k + H, H); bCtx.stroke();
    bCtx.beginPath(); bCtx.moveTo(k, H); bCtx.lineTo(k + H, 0); bCtx.stroke();
  }

  // Subtle leather grain noise
  for (let i = 0; i < 600; i++) {
    const px = rnd() * W;
    const py = rnd() * H;
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(130,85,62,0.06)';
    ctx.fillRect(px, py, 2, 2);
  }

  return {
    map: configureTex(col, anisotropy, true),
    bumpMap: configureTex(bmp, anisotropy, false),
  };
}

/**
 * Adds a volumetric mitered architrave molding frame around a recessed rectangular door panel.
 * Built from 4 chamfered-step box rails (ultra-low poly, crisp shadow relief under flashlight).
 */
function addMoldedPanel(
  parent: THREE.Group,
  cx: number,
  cy: number,
  zFace: number,
  outerW: number,
  outerH: number,
  faceSign: -1 | 1,
  trimMat: THREE.Material,
  innerPanelMat: THREE.Material,
  darkGrooveMat: THREE.Material,
): void {
  const mW = 0.042;
  const mD = 0.015;
  const zTrim = zFace + faceSign * (mD * 0.5);

  // Subtle dark shadow groove inset
  const groove = new THREE.Mesh(
    new THREE.BoxGeometry(outerW - mW * 0.4, outerH - mW * 0.4, 0.004),
    darkGrooveMat,
  );
  groove.position.set(cx, cy, zFace + faceSign * 0.001);
  parent.add(groove);

  // Outer molding bars (top, bottom, left, right)
  const top = new THREE.Mesh(new THREE.BoxGeometry(outerW, mW, mD), trimMat);
  top.position.set(cx, cy + outerH * 0.5 - mW * 0.5, zTrim);
  top.receiveShadow = true;
  parent.add(top);

  const bot = new THREE.Mesh(new THREE.BoxGeometry(outerW, mW, mD), trimMat);
  bot.position.set(cx, cy - outerH * 0.5 + mW * 0.5, zTrim);
  bot.receiveShadow = true;
  parent.add(bot);

  const sideH = outerH - mW * 2;
  const left = new THREE.Mesh(new THREE.BoxGeometry(mW, sideH, mD), trimMat);
  left.position.set(cx - outerW * 0.5 + mW * 0.5, cy, zTrim);
  left.receiveShadow = true;
  parent.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(mW, sideH, mD), trimMat);
  right.position.set(cx + outerW * 0.5 - mW * 0.5, cy, zTrim);
  right.receiveShadow = true;
  parent.add(right);

  // Raised chamfered inner floating wood panel (creates double-stepped profile highlights!)
  const innerW = outerW - mW * 2 - 0.036;
  const innerH = outerH - mW * 2 - 0.036;
  const stepA = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.009), innerPanelMat);
  stepA.position.set(cx, cy, zFace + faceSign * 0.0055);
  stepA.receiveShadow = true;
  parent.add(stepA);

  const stepB = new THREE.Mesh(
    new THREE.BoxGeometry(innerW - 0.055, innerH - 0.055, 0.007),
    trimMat,
  );
  stepB.position.set(cx, cy, zFace + faceSign * 0.0115);
  stepB.receiveShadow = true;
  parent.add(stepB);
}

/**
 * Builds the detailed Soviet apartment entrance door strictly honoring ENTRANCE_DOOR_SPEC
 * pivot, dimensions, and orientation so all animations, collisions, and interactions stay intact.
 * Interior corridor side = -Z, exterior stairwell side = +Z.
 * Hinge edge = local X=0 (world X=+0.52), latch edge = local X=-width (world X=-0.52).
 */
export function buildDetailedEntranceDoor(anisotropy = 4): THREE.Group {
  const pivot = new THREE.Group();
  pivot.name = 'Entrance_Door_Detailed';
  pivot.position.set(ENTRANCE_DOOR_SPEC.pivotX, 0, ENTRANCE_DOOR_SPEC.pivotZ);

  const W = ENTRANCE_DOOR_SPEC.width; // 1.04
  const H = ENTRANCE_DOOR_SPEC.height; // 2.12
  const T = ENTRANCE_DOOR_SPEC.thickness; // 0.06
  const cx = -W * 0.5; // -0.52
  const cy = H * 0.5; // 1.06

  const woodPbr = createAgedWoodDoorPbr(anisotropy);
  const dermPbr = createExteriorDermatinPbr(anisotropy);
  pivot.userData.entranceDoorTextures = [
    woodPbr.map,
    woodPbr.bumpMap,
    ...(woodPbr.roughnessMap ? [woodPbr.roughnessMap] : []),
    dermPbr.map,
    dermPbr.bumpMap,
  ];

  // Shared materials inside the door
  const woodMainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: woodPbr.map,
    bumpMap: woodPbr.bumpMap,
    bumpScale: 0.015,
    roughnessMap: woodPbr.roughnessMap,
    roughness: 0.72,
    metalness: 0.03,
    dithering: true,
    side: THREE.FrontSide,
  });
  woodMainMat.userData.surfaceType = 'wood';

  const woodTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe6d2bc,
    map: woodPbr.map,
    bumpMap: woodPbr.bumpMap,
    bumpScale: 0.017,
    roughness: 0.64,
    metalness: 0.04,
    dithering: true,
    side: THREE.FrontSide,
  });
  woodTrimMat.userData.surfaceType = 'wood';

  const woodGrooveMat = new THREE.MeshStandardMaterial({
    color: 0x20130c,
    roughness: 0.92,
    metalness: 0.0,
    side: THREE.FrontSide,
  });

  const dermatinMat = new THREE.MeshStandardMaterial({
    color: 0xd8c2b4,
    map: dermPbr.map,
    bumpMap: dermPbr.bumpMap,
    bumpScale: 0.022,
    roughness: 0.74,
    metalness: 0.04,
    dithering: true,
    side: THREE.FrontSide,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a156,
    roughness: 0.30,
    metalness: 0.78,
    dithering: true,
    side: THREE.FrontSide,
  });
  brassMat.userData.surfaceType = 'metal';

  const agedBrassMat = new THREE.MeshStandardMaterial({
    color: 0x9b7944,
    roughness: 0.44,
    metalness: 0.72,
    dithering: true,
    side: THREE.FrontSide,
  });
  agedBrassMat.userData.surfaceType = 'metal';

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x262624,
    roughness: 0.58,
    metalness: 0.76,
    dithering: true,
    side: THREE.FrontSide,
  });
  darkIronMat.userData.surfaceType = 'metal';

  const peepGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1116,
    roughness: 0.08,
    metalness: 0.35,
    side: THREE.FrontSide,
  });

  // 1. Core solid door slab (slightly recessed so outer stiles & rails pop with real 3D depth)
  const coreT = T - 0.008; // 0.052
  const coreSlab = new THREE.Mesh(new THREE.BoxGeometry(W, H, coreT), woodMainMat);
  coreSlab.position.set(cx, cy, 0);
  coreSlab.castShadow = true;
  coreSlab.receiveShadow = true;
  pivot.add(coreSlab);

  // Subtle recessed metallic edge strike strip on latch side (-W)
  const latchEdgeStrip = new THREE.Mesh(new THREE.BoxGeometry(0.008, H - 0.04, 0.032), darkIronMat);
  latchEdgeStrip.position.set(-W - 0.001, cy, 0);
  pivot.add(latchEdgeStrip);
  const strikeLatch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.034, 0.018), brassMat);
  strikeLatch.position.set(-W - 0.006, 1.0, -0.004);
  pivot.add(strikeLatch);
  const deadboltTongue = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.028, 0.016), agedBrassMat);
  deadboltTongue.position.set(-W - 0.006, 1.24, -0.004);
  pivot.add(deadboltTongue);

  // === 2. INTERIOR CORRIDOR FACE (-Z) — Rich paneled Soviet walnut door ===
  const zIn = -coreT * 0.5; // -0.026
  const stileW = 0.115;
  const railD = 0.014;
  const zRail = zIn - railD * 0.5;

  // Vertical perimeter stiles (hinge left + latch right)
  const stileL = new THREE.Mesh(new THREE.BoxGeometry(stileW, H, railD), woodTrimMat);
  stileL.position.set(-stileW * 0.5, cy, zRail);
  stileL.receiveShadow = true;
  pivot.add(stileL);

  const stileR = new THREE.Mesh(new THREE.BoxGeometry(stileW, H, railD), woodTrimMat);
  stileR.position.set(-W + stileW * 0.5, cy, zRail);
  stileR.receiveShadow = true;
  pivot.add(stileR);

  // Horizontal rails (bottom kick rail, mid lock rail, top rail)
  const midSpanW = W - stileW * 2;
  const botRail = new THREE.Mesh(new THREE.BoxGeometry(midSpanW, 0.22, railD), woodTrimMat);
  botRail.position.set(cx, 0.11, zRail);
  botRail.receiveShadow = true;
  pivot.add(botRail);

  const midRail = new THREE.Mesh(new THREE.BoxGeometry(midSpanW, 0.13, railD), woodTrimMat);
  midRail.position.set(cx, 0.96, zRail);
  midRail.receiveShadow = true;
  pivot.add(midRail);

  const topRail = new THREE.Mesh(new THREE.BoxGeometry(midSpanW, 0.135, railD), woodTrimMat);
  topRail.position.set(cx, H - 0.0675, zRail);
  topRail.receiveShadow = true;
  pivot.add(topRail);

  // Upper & lower recessed molded double-stepped panels
  addMoldedPanel(pivot, cx, 1.505, zIn, 0.77, 0.90, -1, woodTrimMat, woodMainMat, woodGrooveMat);
  addMoldedPanel(pivot, cx, 0.555, zIn, 0.77, 0.62, -1, woodTrimMat, woodMainMat, woodGrooveMat);

  // Lower brushed-bronze scuff kickplate + 4 rivets
  const kickPlate = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.135, 0.006), agedBrassMat);
  kickPlate.position.set(cx, 0.088, zIn - railD - 0.003);
  kickPlate.receiveShadow = true;
  pivot.add(kickPlate);
  const rivetGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 6);
  rivetGeo.rotateX(Math.PI / 2);
  for (const rx of [-0.44, 0.44]) {
    for (const ry of [0.036, 0.14]) {
      const rv = new THREE.Mesh(rivetGeo, darkIronMat);
      rv.position.set(cx + rx, ry, zIn - railD - 0.0065);
      pivot.add(rv);
    }
  }

  // Aged brass lever handle & vertical escutcheon lock plate (latch side, X ≈ -0.94)
  const hx = -W + 0.072; // -0.968
  const zHw = zIn - railD; // -0.040
  const escPlate = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.23, 0.009), agedBrassMat);
  escPlate.position.set(hx, 0.975, zHw - 0.004);
  pivot.add(escPlate);

  // Escutcheon mounting screws
  for (const sy of [0.88, 1.07]) {
    const sc = new THREE.Mesh(rivetGeo, darkIronMat);
    sc.position.set(hx, sy, zHw - 0.009);
    pivot.add(sc);
  }

  // Turned spindle neck + rosette ring + sculpted lever pointing inward toward door center
  const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.012, 10), brassMat);
  rosette.rotation.x = Math.PI / 2;
  rosette.position.set(hx, 1.005, zHw - 0.012);
  pivot.add(rosette);

  const leverStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.048, 8), brassMat);
  leverStem.rotation.x = Math.PI / 2;
  leverStem.position.set(hx, 1.005, zHw - 0.034);
  pivot.add(leverStem);

  const leverGrip = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.022, 0.018), brassMat);
  leverGrip.position.set(hx + 0.052, 1.005, zHw - 0.056);
  pivot.add(leverGrip);
  const leverTip = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), brassMat);
  leverTip.scale.set(0.9, 1.0, 0.85);
  leverTip.position.set(hx + 0.112, 1.005, zHw - 0.056);
  pivot.add(leverTip);

  // Cylinder keyhole / thumbturn below lever
  const cylRing = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.012, 10), brassMat);
  cylRing.rotation.x = Math.PI / 2;
  cylRing.position.set(hx, 0.915, zHw - 0.011);
  pivot.add(cylRing);
  const keySlot = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.018, 0.006), woodGrooveMat);
  keySlot.position.set(hx, 0.915, zHw - 0.017);
  pivot.add(keySlot);

  // Upper Soviet rim deadbolt lock box (накладной замок) at Y = 1.24
  const lockBox = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.092, 0.034), darkIronMat);
  lockBox.position.set(hx + 0.008, 1.24, zHw - 0.016);
  pivot.add(lockBox);
  const lockTrim = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.084, 0.005), agedBrassMat);
  lockTrim.position.set(hx + 0.008, 1.24, zHw - 0.033);
  pivot.add(lockTrim);
  const thumbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.014, 10), brassMat);
  thumbBase.rotation.x = Math.PI / 2;
  thumbBase.position.set(hx + 0.008, 1.24, zHw - 0.04);
  pivot.add(thumbBase);
  const thumbBar = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.012, 0.014), brassMat);
  thumbBar.rotation.z = 0.28;
  thumbBar.position.set(hx + 0.008, 1.24, zHw - 0.048);
  pivot.add(thumbBar);

  // Security door chain slide rail & subtle hanging brass chain loop at Y = 1.41
  const chainPlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.012), agedBrassMat);
  chainPlate.position.set(hx + 0.035, 1.41, zHw - 0.006);
  pivot.add(chainPlate);
  const chainCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(hx + 0.07, 1.41, zHw - 0.016),
    new THREE.Vector3(hx + 0.03, 1.335, zHw - 0.024),
    new THREE.Vector3(hx - 0.02, 1.355, zHw - 0.02),
    new THREE.Vector3(hx - 0.04, 1.425, zHw - 0.012),
  ]);
  const chainTube = new THREE.Mesh(
    new THREE.TubeGeometry(chainCurve, 8, 0.0045, 5, false),
    brassMat,
  );
  pivot.add(chainTube);

  // Realistic stepped brass optical peephole (глазок) with dark glass lens + privacy cover flap
  const peepOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.016, 12), brassMat);
  peepOuter.rotation.x = Math.PI / 2;
  peepOuter.position.set(cx, 1.56, zIn - 0.018);
  pivot.add(peepOuter);
  const peepInner = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), agedBrassMat);
  peepInner.rotation.x = Math.PI / 2;
  peepInner.position.set(cx, 1.56, zIn - 0.02);
  pivot.add(peepInner);
  const peepLens = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), peepGlassMat);
  peepLens.scale.set(1, 1, 0.45);
  peepLens.position.set(cx, 1.56, zIn - 0.029);
  pivot.add(peepLens);
  // Tiny privacy shutter swung gently to the side
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.004), brassMat);
  shutter.position.set(cx + 0.018, 1.576, zIn - 0.028);
  shutter.rotation.z = -0.78;
  pivot.add(shutter);

  // Heavy cylindrical barrel hinges along the right/hinge edge (local X ≈ 0)
  for (const hy of [0.34, 1.78]) {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.115, 8), agedBrassMat);
    barrel.position.set(-0.004, hy, zIn - 0.016);
    pivot.add(barrel);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), brassMat);
    pin.position.set(-0.004, hy + 0.058, zIn - 0.016);
    pivot.add(pin);
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.092, 0.006), agedBrassMat);
    strap.position.set(-0.028, hy, zIn - railD - 0.003);
    pivot.add(strap);
  }

  // === 3. EXTERIOR STAIRWELL FACE (+Z) — Padded dark-brown dermatin + brass studs + hardware ===
  const zOut = coreT * 0.5; // +0.026
  const dermPanel = new THREE.Mesh(new THREE.BoxGeometry(W - 0.02, H - 0.02, 0.014), dermatinMat);
  dermPanel.position.set(cx, cy, zOut + 0.007);
  dermPanel.receiveShadow = true;
  pivot.add(dermPanel);

  // Padded perimeter bolster rolls
  const rollV = new THREE.CylinderGeometry(0.018, 0.018, H - 0.05, 8);
  const rollH = new THREE.CylinderGeometry(0.018, 0.018, W - 0.05, 8);
  rollH.rotateZ(Math.PI / 2);
  for (const rx of [-0.032, -W + 0.032]) {
    const rv = new THREE.Mesh(rollV, dermatinMat);
    rv.position.set(rx, cy, zOut + 0.016);
    pivot.add(rv);
  }
  for (const ry of [0.04, H - 0.04]) {
    const rh = new THREE.Mesh(rollH, dermatinMat);
    rh.position.set(cx, ry, zOut + 0.016);
    pivot.add(rh);
  }

  // Instanced brass upholstery studs across exterior quilted intersections
  const studGeo = new THREE.SphereGeometry(0.008, 6, 4);
  studGeo.scale(1, 1, 0.55);
  const studCoords: Array<[number, number]> = [];
  for (let row = 0; row < 5; row++) {
    const sy = 0.34 + row * 0.36;
    for (let col = 0; col < 3; col++) {
      const sx = -0.22 - col * 0.30;
      studCoords.push([sx, sy]);
    }
  }
  const studs = new THREE.InstancedMesh(studGeo, agedBrassMat, studCoords.length);
  const dummy = new THREE.Object3D();
  studCoords.forEach(([sx, sy], i) => {
    dummy.position.set(sx, sy, zOut + 0.015);
    dummy.updateMatrix();
    studs.setMatrixAt(i, dummy.matrix);
  });
  studs.computeBoundingBox();
  studs.computeBoundingSphere();
  pivot.add(studs);

  // Exterior handle escutcheon + lever + deadbolt + peephole barrel
  const extEsc = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.22, 0.01), agedBrassMat);
  extEsc.position.set(hx, 0.99, zOut + 0.018);
  pivot.add(extEsc);
  const extStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.045, 8), brassMat);
  extStem.rotation.x = Math.PI / 2;
  extStem.position.set(hx, 1.005, zOut + 0.04);
  pivot.add(extStem);
  const extLever = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.022, 0.018), brassMat);
  extLever.position.set(hx + 0.052, 1.005, zOut + 0.062);
  pivot.add(extLever);
  const extDead = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.02, 10), brassMat);
  extDead.rotation.x = Math.PI / 2;
  extDead.position.set(hx + 0.008, 1.24, zOut + 0.02);
  pivot.add(extDead);
  const extPeep = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.023, 0.02, 10), brassMat);
  extPeep.rotation.x = Math.PI / 2;
  extPeep.position.set(cx, 1.56, zOut + 0.019);
  pivot.add(extPeep);
  const extPeepLens = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), peepGlassMat);
  extPeepLens.scale.set(1, 1, 0.45);
  extPeepLens.position.set(cx, 1.56, zOut + 0.029);
  pivot.add(extPeepLens);

  // Store exact local peephole anchors so screen projection & camera move cleanly with the door leaf
  pivot.userData.peepholeInnerLocalPos = new THREE.Vector3(cx, 1.56, zIn - 0.032);
  pivot.userData.peepholeOuterLocalPos = new THREE.Vector3(cx, 1.56, zOut + 0.029);

  return pivot;
}

/**
 * Volumetric stepped entrance doorway casing with molded architrave, inner stop rabbet,
 * and dark metal-edged threshold sill (matches ENTRANCE_DOOR_SPEC opening cleanly).
 */
export function addDetailedEntranceDoorFrame(
  parent: THREE.Group,
  x: number,
  z: number,
  width: number,
  height: number,
  trimMat: THREE.Material,
  metalMat: THREE.Material,
): void {
  const jambThick = 0.072;
  const jambDepth = 0.22;
  const g = new THREE.Group();
  g.position.set(x, 0, z);

  // Main deep jambs & lintel
  const left = new THREE.Mesh(new THREE.BoxGeometry(jambThick, height, jambDepth), trimMat);
  left.position.set(-width * 0.5 - jambThick * 0.5 + 0.012, height * 0.5, 0);
  left.castShadow = true;
  left.receiveShadow = true;
  g.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(jambThick, height, jambDepth), trimMat);
  right.position.set(width * 0.5 + jambThick * 0.5 - 0.012, height * 0.5, 0);
  right.castShadow = true;
  right.receiveShadow = true;
  g.add(right);

  const top = new THREE.Mesh(
    new THREE.BoxGeometry(width + jambThick * 2 - 0.01, jambThick, jambDepth),
    trimMat,
  );
  top.position.set(0, height + jambThick * 0.5 - 0.012, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Stepped interior molded architrave trim (gives strong depth framing on corridor side)
  const archW = 0.056;
  const archD = 0.022;
  const zArch = -jambDepth * 0.5 - archD * 0.3;
  const aL = new THREE.Mesh(new THREE.BoxGeometry(archW, height + archW + 0.02, archD), trimMat);
  aL.position.set(-width * 0.5 - jambThick * 0.72, (height + archW) * 0.5, zArch);
  aL.receiveShadow = true;
  g.add(aL);

  const aR = new THREE.Mesh(new THREE.BoxGeometry(archW, height + archW + 0.02, archD), trimMat);
  aR.position.set(width * 0.5 + jambThick * 0.72, (height + archW) * 0.5, zArch);
  aR.receiveShadow = true;
  g.add(aR);

  const aT = new THREE.Mesh(
    new THREE.BoxGeometry(width + jambThick * 2 + 0.04, archW, archD),
    trimMat,
  );
  aT.position.set(0, height + jambThick * 0.65, zArch);
  aT.receiveShadow = true;
  g.add(aT);

  // Low dark worn threshold sill with slim metallic wear strip
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.022, jambDepth + 0.02), trimMat);
  sill.position.set(0, 0.011, 0);
  sill.receiveShadow = true;
  g.add(sill);

  const sillStrip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.008, 0.036), metalMat);
  sillStrip.position.set(0, 0.024, -0.02);
  g.add(sillStrip);

  parent.add(g);
}
