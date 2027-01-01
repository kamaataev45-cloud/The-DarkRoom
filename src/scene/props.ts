import * as THREE from 'three';
import { TextureBundle } from './textures';

export interface CandleRig {
  group: THREE.Group;
  flameMesh: THREE.Mesh;
  glowSprite: THREE.Sprite;
  waxMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
  baseIntensity: number;
  baseFlameScaleY: number;
  phase: number;
  isDying: boolean;
}

/** Shared helper for creating a shadow-receiving wooden box part. */
function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

/** Multi-part shabby wooden dining/living room table (bottom-center pivot). */
export function buildShabbyTable(woodMat: THREE.Material, darkTrimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Top plank: bottom = 0.7045, top = 0.7595
  addBox(g, 1.56, 0.055, 0.86, 0, 0.732, 0, woodMat);
  // Apron skirt sits strictly BELOW tabletop bottom (top = 0.702 < 0.7045)
  addBox(g, 1.38, 0.08, 0.70, 0, 0.662, 0, darkTrimMat);
  // 4 tapered legs ending cleanly inside apron skirt
  const legPositions = [
    [-0.64, -0.30],
    [0.64, -0.30],
    [-0.64, 0.30],
    [0.64, 0.30],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.66, 8), darkTrimMat);
    leg.position.set(lx, 0.33, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    g.add(leg);
  }
  // Stretcher crossbar underneath
  addBox(g, 1.24, 0.03, 0.04, 0, 0.19, 0, darkTrimMat);
  // Dusty aged book on the table (>= 0.008m gap above tabletop y=0.7595)
  const bookMat = new THREE.MeshStandardMaterial({
    color: 0x3b2620,
    roughness: 0.92,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });
  addBox(g, 0.22, 0.032, 0.28, 0.42, 0.785, 0.12, bookMat);
  // Aged paper sheet raised >= 0.008m with polygonOffset
  const paperMat = new THREE.MeshStandardMaterial({
    color: 0x9b9079,
    roughness: 0.96,
    metalness: 0,
    dithering: true,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const paper = addBox(g, 0.28, 0.004, 0.2, -0.45, 0.77, 0.18, paperMat, false, true);
  paper.rotation.y = 0.24;
  // Empty dark glass bottle (>= 0.008m gap above tabletop)
  const bottleMat = new THREE.MeshStandardMaterial({
    color: 0x263529,
    roughness: 0.28,
    metalness: 0.08,
    transparent: true,
    opacity: 0.72,
    dithering: true,
    side: THREE.FrontSide,
  });
  const bottlePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.038, 0),
    new THREE.Vector2(0.038, 0.14),
    new THREE.Vector2(0.016, 0.20),
    new THREE.Vector2(0.015, 0.255),
    new THREE.Vector2(0.02, 0.265),
  ];
  const bottle = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 14), bottleMat);
  bottle.name = 'LivingRoom_GlassBottle';
  bottle.userData.surfaceType = 'glass';
  bottle.position.set(0.32, 0.768, -0.22);
  bottle.castShadow = true;
  g.add(bottle);
  g.userData.glassBottle = bottle;

  return g;
}

/** Tall antique wardrobe with crown molding and slightly ajar right door. */
export function buildWardrobe(woodMat: THREE.Material, darkTrimMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Carcass back, sides, top, bottom, interior shelf (non-overlapping bounds)
  addBox(g, 0.70, 0.08, 1.56, 0, 0.04, 0, darkTrimMat); // y: 0.00..0.08
  addBox(g, 0.66, 2.02, 0.04, -0.02, 1.09, -0.75, darkTrimMat); // y: 0.08..2.10
  addBox(g, 0.66, 2.02, 0.04, -0.02, 1.09, 0.75, darkTrimMat); // y: 0.08..2.10
  addBox(g, 0.04, 2.02, 1.46, -0.34, 1.09, 0, darkTrimMat); // y: 0.08..2.10
  addBox(g, 0.74, 0.10, 1.62, 0.02, 2.15, 0, woodMat); // y: 2.10..2.20
  addBox(g, 0.78, 0.06, 1.68, 0.03, 2.23, 0, darkTrimMat); // y: 2.20..2.26
  // Interior shelf
  addBox(g, 0.58, 0.03, 1.42, -0.04, 1.38, 0, darkTrimMat, false, true);

  // Left door (closed)
  const leftDoor = new THREE.Group();
  leftDoor.position.set(0.31, 1.1, -0.73);
  addBox(leftDoor, 0.035, 1.98, 0.72, 0, 0, 0.36, woodMat);
  const knobL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), brassMat);
  knobL.position.set(0.035, -0.06, 0.64);
  leftDoor.add(knobL);
  g.add(leftDoor);

  // Right door (ajar inward/outward — eerie reveal)
  const rightDoor = new THREE.Group();
  rightDoor.position.set(0.31, 1.1, 0.73);
  rightDoor.rotation.y = 0.28;
  addBox(rightDoor, 0.035, 1.98, 0.72, 0, 0, -0.36, woodMat);
  const knobR = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), brassMat);
  knobR.position.set(0.035, -0.06, -0.64);
  rightDoor.add(knobR);
  g.add(rightDoor);

  return g;
}

/** Worn vintage armchair (multi-part cushions, armrests, legs). */
export function buildArmchair(fabricMat: THREE.Material, woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Legs
  for (const [lx, lz] of [[-0.36, -0.34], [0.36, -0.34], [-0.36, 0.34], [0.36, 0.34]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.22, 8), woodMat);
    leg.position.set(lx, 0.11, lz);
    leg.castShadow = true;
    leg.receiveShadow = true;
    g.add(leg);
  }
  // Base frame + seat cushion
  addBox(g, 0.86, 0.14, 0.82, 0, 0.29, 0, fabricMat);
  addBox(g, 0.64, 0.12, 0.68, 0, 0.42, 0.05, fabricMat);
  // Slanted backrest
  const back = addBox(g, 0.84, 0.62, 0.18, 0, 0.68, -0.31, fabricMat);
  back.rotation.x = -0.14;
  // Armrests with wood cap trim (cap sits cleanly above fabric armrest, no overlap)
  addBox(g, 0.13, 0.29, 0.78, -0.37, 0.505, 0.01, fabricMat);
  addBox(g, 0.13, 0.29, 0.78, 0.37, 0.505, 0.01, fabricMat);
  addBox(g, 0.14, 0.03, 0.76, -0.37, 0.668, 0.02, woodMat);
  addBox(g, 0.14, 0.03, 0.76, 0.37, 0.668, 0.02, woodMat);
  return g;
}

/** Sideboard cabinet with brass handles and dusty vase. */
export function buildSideboard(woodMat: THREE.Material, darkTrimMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Legs: y = 0.00..0.10
  for (const [lx, lz] of [[-0.22, -0.62], [0.22, -0.62], [-0.22, 0.62], [0.22, 0.62]]) {
    addBox(g, 0.05, 0.1, 0.05, lx, 0.05, lz, darkTrimMat);
  }
  // Carcass body strictly BELOW top plank (y = 0.10..0.825; top plank starts at 0.84)
  addBox(g, 0.54, 0.725, 1.36, 0, 0.4625, 0, darkTrimMat);
  // Recessed support collar so no gap reads visually while top surface stays strictly single-mesh
  addBox(g, 0.48, 0.015, 1.30, 0, 0.8325, 0, darkTrimMat);
  // Single tabletop slab: y = 0.84..0.88
  addBox(g, 0.58, 0.04, 1.42, 0, 0.86, 0, woodMat);
  // Drawer fronts placed clearly in front of carcass face (-0.27)
  for (const dz of [-0.42, 0, 0.42]) {
    addBox(g, 0.025, 0.22, 0.38, -0.285, 0.62, dz, woodMat);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.02, 0.08), brassMat);
    pull.position.set(-0.312, 0.62, dz);
    g.add(pull);
  }
  // Ceramic vase (>= 0.008m gap above tabletop y=0.88)
  const vaseMat = new THREE.MeshStandardMaterial({
    color: 0x4b473f,
    roughness: 0.78,
    metalness: 0.05,
    dithering: true,
    side: THREE.FrontSide,
  });
  const vasePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.055, 0),
    new THREE.Vector2(0.08, 0.09),
    new THREE.Vector2(0.042, 0.2),
    new THREE.Vector2(0.052, 0.26),
  ];
  const vase = new THREE.Mesh(new THREE.LatheGeometry(vasePts, 14), vaseMat);
  vase.name = 'LivingRoom_CeramicVase';
  vase.userData.surfaceType = 'ceramic';
  vase.position.set(-0.04, 0.888, 0.38);
  vase.castShadow = true;
  g.add(vase);
  g.userData.ceramicVase = vase;
  return g;
}

/** Simple worn wooden stool. */
export function buildStool(woodMat: THREE.Material, darkTrimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.04, 14), woodMat);
  seat.position.y = 0.48;
  seat.castShadow = true;
  seat.receiveShadow = true;
  g.add(seat);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.017, 0.48, 7), darkTrimMat);
    leg.position.set(Math.cos(a) * 0.12, 0.24, Math.sin(a) * 0.12);
    leg.rotation.z = -Math.cos(a) * 0.08;
    leg.rotation.x = Math.sin(a) * 0.08;
    leg.castShadow = true;
    g.add(leg);
  }
  return g;
}

/** Curtained dark window mounted flush against a wall (faces +Z local). */
export function buildCurtainedWindow(fabricMat: THREE.Material, woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const frameW = 1.65;
  const frameH = 1.48;
  // Subtle eerie frosted night glass (very faint cold blue-grey luminance so window silhouette reads)
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x161d24,
    emissive: 0x0b121c,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.15,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(frameW - 0.14, frameH - 0.14), glassMat);
  glass.name = 'Apartment_WindowGlass';
  glass.userData.surfaceType = 'glass';
  glassMat.userData.surfaceType = 'glass';
  glass.position.z = 0.01;
  g.add(glass);

  // Outer wood frame + mullions + windowsill
  addBox(g, frameW, 0.08, 0.12, 0, frameH / 2, 0.04, woodMat, false, true);
  addBox(g, frameW + 0.14, 0.06, 0.22, 0, -frameH / 2, 0.08, woodMat, true, true);
  addBox(g, 0.08, frameH, 0.12, -frameW / 2, 0, 0.04, woodMat, false, true);
  addBox(g, 0.08, frameH, 0.12, frameW / 2, 0, 0.04, woodMat, false, true);
  addBox(g, 0.045, frameH - 0.1, 0.06, 0, 0, 0.03, woodMat, false, true);
  addBox(g, frameW - 0.1, 0.045, 0.06, 0, 0.18, 0.03, woodMat, false, true);

  // Curtain rod
  const rodMat = new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.45, metalness: 0.72 });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, frameW + 0.48, 10), rodMat);
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, frameH / 2 + 0.12, 0.15);
  g.add(rod);

  // Pleated hanging drapes on left and right sides
  for (const side of [-1, 1]) {
    for (let p = 0; p < 4; p++) {
      const drape = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.082, frameH + 0.68, 9),
        fabricMat,
      );
      drape.position.set(side * (0.42 + p * 0.14), -0.18, 0.14 + (p % 2) * 0.025);
      drape.scale.set(1.1, 1, 0.52);
      drape.castShadow = true;
      drape.receiveShadow = true;
      g.add(drape);
    }
  }
  return g;
}

/** Old wooden bedroom bed with rumpled quilt and sagging pillows. */
export function buildBed(woodMat: THREE.Material, sheetMat: THREE.Material, blanketMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Frame & legs
  addBox(g, 2.08, 0.22, 1.44, 0, 0.25, 0, woodMat);
  for (const [lx, lz] of [[-1.0, -0.68], [1.0, -0.68], [-1.0, 0.68], [1.0, 0.68]]) {
    addBox(g, 0.08, 0.34, 0.08, lx, 0.17, lz, woodMat);
  }
  // Headboard (west edge) & footboard
  addBox(g, 0.08, 0.96, 1.48, -1.04, 0.58, 0, woodMat);
  addBox(g, 0.07, 0.52, 1.48, 1.04, 0.38, 0, woodMat);
  // Mattress
  addBox(g, 1.98, 0.18, 1.36, 0, 0.44, 0, sheetMat);
  // Rumpled dark quilt
  const quilt = addBox(g, 1.42, 0.195, 1.4, 0.24, 0.455, 0, blanketMat);
  quilt.rotation.z = -0.015;
  // Two pillows
  for (const pz of [-0.34, 0.34]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.54), sheetMat);
    pillow.position.set(-0.74, 0.57, pz);
    pillow.rotation.z = 0.12;
    pillow.rotation.y = pz > 0 ? 0.08 : -0.1;
    pillow.castShadow = true;
    pillow.receiveShadow = true;
    g.add(pillow);
  }
  return g;
}

/** Bedroom dresser with one drawer ominously pulled halfway open. */
export function buildDresser(woodMat: THREE.Material, darkTrimMat: THREE.Material, brassMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  addBox(g, 1.12, 0.86, 0.52, 0, 0.45, 0, darkTrimMat);
  addBox(g, 1.18, 0.04, 0.56, 0, 0.9, 0, woodMat);
  for (let row = 0; row < 3; row++) {
    const openOffset = row === 1 ? 0.18 : 0;
    addBox(g, 1.02, 0.22, 0.46, 0, 0.22 + row * 0.27, 0.04 + openOffset, woodMat);
    const pull = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.025), brassMat);
    pull.position.set(0, 0.22 + row * 0.27, 0.28 + openOffset);
    g.add(pull);
  }
  return g;
}

/** Old leaning bedroom floor mirror. */
export function buildFloorMirror(woodMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const holder = new THREE.Group();
  holder.rotation.x = -0.12;
  addBox(holder, 0.52, 1.62, 0.05, 0, 0.81, 0, woodMat);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3b4045,
    roughness: 0.16,
    metalness: 0.86,
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.48), glassMat);
  glass.name = 'Bedroom_FloorMirrorGlass';
  glass.userData.surfaceType = 'glass';
  glassMat.userData.surfaceType = 'glass';
  glass.position.set(0, 0.81, 0.028);
  holder.add(glass);
  g.add(holder);
  return g;
}

/** Old kitchen counter & sink cabinet with faucet and stacked dirty dishes. */
export function buildKitchenCounter(woodMat: THREE.Material, darkTrimMat: THREE.Material, metalMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Carcass body strictly BELOW countertop slab (y = 0.00..0.825; slab starts at 0.84)
  addBox(g, 0.64, 0.825, 1.68, 0, 0.4125, 0, darkTrimMat);
  // Recessed support shadow reveal
  addBox(g, 0.58, 0.015, 1.60, 0, 0.8325, 0, darkTrimMat);
  const topMat = new THREE.MeshStandardMaterial({
    color: 0x45433c,
    roughness: 0.84,
    metalness: 0.04,
    dithering: true,
    side: THREE.FrontSide,
  });
  // Countertop slab: y = 0.84..0.89
  addBox(g, 0.68, 0.05, 1.72, 0, 0.865, 0, topMat);
  // Sink basin rim lifted strictly above countertop top (y=0.89 -> bottom 0.898)
  addBox(g, 0.46, 0.018, 0.52, 0.02, 0.907, -0.32, metalMat);
  // Faucet neck
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.22, 8), metalMat);
  faucet.position.set(0.24, 0.998, -0.32);
  g.add(faucet);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8), metalMat);
  spout.rotation.z = Math.PI / 2;
  spout.position.set(0.16, 1.098, -0.32);
  g.add(spout);
  // Metal pot (>= 0.008m gap above countertop y=0.89)
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.13, 14), metalMat);
  pot.position.set(-0.04, 0.963, 0.46);
  pot.castShadow = true;
  g.add(pot);
  // Stacked cracked plates (>= 0.008m gap above countertop y=0.89)
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x7c7669,
    roughness: 0.82,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });
  for (let i = 0; i < 3; i++) {
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12 - i * 0.008, 0.09, 0.018, 12), plateMat);
    plate.position.set(0.02 + (i % 2) * 0.015, 0.908 + i * 0.022, 0.14);
    g.add(plate);
  }
  // Cabinet doors set cleanly outside carcass front face (-0.32)
  addBox(g, 0.025, 0.7, 0.76, -0.338, 0.42, -0.4, woodMat);
  addBox(g, 0.025, 0.7, 0.76, -0.338, 0.42, 0.4, woodMat);
  return g;
}

/** Rusty old compact refrigerator. */
export function buildFridge(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x5c5b52, roughness: 0.68, metalness: 0.25 });
  const rustTrim = new THREE.MeshStandardMaterial({ color: 0x3b2c20, roughness: 0.88, metalness: 0.18 });
  addBox(g, 0.68, 1.66, 0.64, 0, 0.83, 0, bodyMat);
  // Freezer line & handles
  addBox(g, 0.02, 0.015, 0.62, -0.34, 1.18, 0, rustTrim);
  addBox(g, 0.04, 0.28, 0.03, -0.37, 0.92, -0.22, rustTrim);
  addBox(g, 0.04, 0.18, 0.03, -0.37, 1.38, -0.22, rustTrim);
  return g;
}

/** Pantry wooden rack with jars and tin cans. */
export function buildPantryShelf(woodMat: THREE.Material, metalMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  for (const [lx, lz] of [[-0.58, -0.18], [0.58, -0.18], [-0.58, 0.18], [0.58, 0.18]]) {
    addBox(g, 0.04, 1.78, 0.04, lx, 0.89, lz, woodMat);
  }
  const jarMat = new THREE.MeshStandardMaterial({ color: 0x4b5346, roughness: 0.24, metalness: 0.05 });
  const shelfHeights = [0.28, 0.72, 1.16, 1.6];
  shelfHeights.forEach((sy, sIdx) => {
    addBox(g, 1.2, 0.03, 0.4, 0, sy, 0, woodMat);
    for (let j = 0; j < 4; j++) {
      if ((sIdx + j) % 3 === 0) continue;
      const isJar = j % 2 === 0;
      const item = new THREE.Mesh(
        new THREE.CylinderGeometry(isJar ? 0.045 : 0.038, isJar ? 0.048 : 0.038, isJar ? 0.15 : 0.11, 10),
        isJar ? jarMat : metalMat,
      );
      item.position.set(-0.42 + j * 0.26, sy + (isJar ? 0.09 : 0.07), (j % 2 === 0 ? 0.04 : -0.05));
      g.add(item);
    }
  });
  return g;
}

/** Wooden crate / low table holding the dying pantry candle (zero coplanar top faces). */
export function buildCrate(woodMat: THREE.Material, darkTrimMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  // Carcass strictly BELOW lid bottom (y = 0.00..0.505; lid starts at 0.52)
  addBox(g, 0.44, 0.505, 0.44, 0, 0.2525, 0, darkTrimMat);
  // Recessed collar between carcass and lid
  addBox(g, 0.39, 0.015, 0.39, 0, 0.5125, 0, darkTrimMat);
  // Single lid slab: y = 0.52..0.56
  addBox(g, 0.46, 0.04, 0.46, 0, 0.54, 0, woodMat);
  return g;
}

/** Flickering wax candle with brass saucer, teardrop flame mesh, additive glow sprite, and shadowless PointLight. */
export function buildCandle(
  textures: TextureBundle,
  opts: {
    scale: number;
    lightIntensity: number;
    distance: number;
    color: number;
    phase: number;
    isDying?: boolean;
  },
): CandleRig {
  const group = new THREE.Group();

  // Brass holder dish (bottom sits cleanly at local y = 0; placement adds >= 0.008m lift)
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x7b5c34,
    roughness: 0.48,
    metalness: 0.76,
    dithering: true,
    side: THREE.FrontSide,
  });
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.062 * opts.scale, 0.048 * opts.scale, 0.016 * opts.scale, 14), brassMat);
  dish.position.y = 0.008 * opts.scale;
  group.add(dish);

  // Melted wax cylinder (cleanly above dish surface)
  const waxHeight = 0.16 * opts.scale;
  const waxMat = new THREE.MeshStandardMaterial({
    color: 0xd6c7a8,
    emissive: opts.color,
    emissiveIntensity: 0.08,
    roughness: 0.84,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * opts.scale, 0.029 * opts.scale, waxHeight, 12), waxMat);
  wax.position.y = 0.016 * opts.scale + waxHeight / 2 + 0.003;
  group.add(wax);

  // Small wax drip bead
  const drip = new THREE.Mesh(new THREE.SphereGeometry(0.012 * opts.scale, 8, 6), waxMat);
  drip.position.set(0.022 * opts.scale, 0.016 * opts.scale + waxHeight * 0.75, 0.01 * opts.scale);
  drip.scale.set(0.7, 1.8, 0.7);
  group.add(drip);

  // Dark wick
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.002 * opts.scale, 0.0025 * opts.scale, 0.022 * opts.scale, 6),
    new THREE.MeshBasicMaterial({ color: 0x1a120d }),
  );
  const flameBaseY = 0.016 * opts.scale + waxHeight + 0.018 * opts.scale;
  wick.position.y = flameBaseY - 0.008 * opts.scale;
  group.add(wick);

  // Elongated teardrop flame mesh
  const flamePts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.011 * opts.scale, 0.012 * opts.scale),
    new THREE.Vector2(0.009 * opts.scale, 0.03 * opts.scale),
    new THREE.Vector2(0.003 * opts.scale, 0.052 * opts.scale),
    new THREE.Vector2(0, 0.062 * opts.scale),
  ];
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xffd584,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
  });
  const flameMesh = new THREE.Mesh(new THREE.LatheGeometry(flamePts, 10), flameMat);
  flameMesh.position.y = flameBaseY;
  group.add(flameMesh);

  // Soft additive glow sprite
  const spriteMat = new THREE.SpriteMaterial({
    map: textures.flameSprite,
    color: opts.color,
    blending: THREE.AdditiveBlending,
    transparent: true,
    opacity: opts.isDying ? 0.55 : 0.78,
    depthWrite: false,
  });
  const glowSprite = new THREE.Sprite(spriteMat);
  glowSprite.position.y = flameBaseY + 0.028 * opts.scale;
  const spriteSize = 0.34 * opts.scale;
  glowSprite.scale.set(spriteSize, spriteSize * 1.15, 1);
  group.add(glowSprite);

  // Warm PointLight with NO shadow map for crisp 60 FPS on mobile
  const light = new THREE.PointLight(opts.color, opts.lightIntensity, opts.distance, 2);
  light.castShadow = false;
  light.position.set(0, flameBaseY + 0.06 * opts.scale, 0);
  group.add(light);

  return {
    group,
    flameMesh,
    glowSprite,
    waxMat,
    light,
    baseIntensity: opts.lightIntensity,
    baseFlameScaleY: 1,
    phase: opts.phase,
    isDying: Boolean(opts.isDying),
  };
}

/** Floating dust motes scattered throughout the apartment. */
export function buildDustMotes(textures: TextureBundle, count = 160): {
  points: THREE.Points;
  basePositions: Float32Array;
  phases: Float32Array;
} {
  const positions = new Float32Array(count * 3);
  const basePositions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  let seed = 909;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    // Distribute across living room, corridor, bedroom, pantry
    const pick = rand();
    let x = 0;
    let z = 0;
    if (pick < 0.42) {
      x = -3.0 + rand() * 6.0;
      z = -5.4 + rand() * 4.4;
    } else if (pick < 0.65) {
      x = -0.95 + rand() * 1.9;
      z = -0.6 + rand() * 5.0;
    } else if (pick < 0.85) {
      x = -4.8 + rand() * 3.5;
      z = 0.0 + rand() * 3.8;
    } else {
      x = 1.3 + rand() * 2.6;
      z = -0.2 + rand() * 2.8;
    }
    const y = 0.35 + rand() * 2.15;

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    basePositions[i * 3] = x;
    basePositions[i * 3 + 1] = y;
    basePositions[i * 3 + 2] = z;
    phases[i] = rand() * Math.PI * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    map: textures.dustSprite,
    color: 0xd8cbb8,
    size: 0.036,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, basePositions, phases };
}
