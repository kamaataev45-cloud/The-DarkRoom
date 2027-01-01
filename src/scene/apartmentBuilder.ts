import * as THREE from 'three';
import { BEDROOM_DOOR_SPEC, CANDLE_PLACEMENTS, WALL_HEIGHT, WALL_SEGMENTS, WallSegmentSpec } from './layout';
import { buildRealisticBed } from './bedBuilder';
import { ENTRANCE_DOOR_SPEC } from './entranceDoorLogic';
import { addDetailedEntranceDoorFrame, buildDetailedEntranceDoor } from './entranceDoorBuilder';
import { buildRealisticWardrobe } from './wardrobeBuilder';
import {
  buildArmchair,
  buildCandle,
  buildCrate,
  buildCurtainedWindow,
  buildDresser,
  buildDustMotes,
  buildFloorMirror,
  buildFridge,
  buildKitchenCounter,
  buildPantryShelf,
  buildShabbyTable,
  buildSideboard,
  buildStool,
  CandleRig,
} from './props';
import { TextureBundle } from './textures';

export interface BuiltApartment {
  root: THREE.Group;
  interiorGroup: THREE.Group;
  candles: CandleRig[];
  stool?: THREE.Group;
  glassBottle?: THREE.Mesh;
  ceramicVase?: THREE.Mesh;
  entranceDoorPivot: THREE.Group;
  dust: {
    points: THREE.Points;
    basePositions: Float32Array;
    phases: Float32Array;
  };
  dispose: () => void;
}

/** Scales box UV coordinates to world-space meters so wallpaper repeats evenly. */
function makeWallBoxGeometry(w: number, h: number, d: number, bottomY = 0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;

  const tileX = 1.65; // meters per horizontal wallpaper repeat
  for (let i = 0; i < uv.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const worldY = bottomY + h / 2 + y;
    // Map V across full WALL_HEIGHT so damp bottom grime always sits at floor level with no mid-wall seam
    const v = Math.max(0, Math.min(1, worldY / WALL_HEIGHT));

    if (nx > 0.5) {
      uv.setXY(i, z / tileX, v);
    } else if (ny > 0.5) {
      uv.setXY(i, x / tileX, z / tileX);
    } else {
      uv.setXY(i, x / tileX, v);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function addBaseboard(
  parent: THREE.Group,
  wall: WallSegmentSpec,
  trimMat: THREE.Material,
): void {
  if ((wall.bottomY ?? 0) > 0.5) return;
  const isHorizontal = wall.width > wall.depth;
  const h = 0.12;
  const extra = 0.032; // slight micro-step past wall face to prevent z-fighting
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(
      isHorizontal ? wall.width : wall.depth + extra,
      h,
      isHorizontal ? wall.depth + extra : wall.width,
    ),
    trimMat,
  );
  if (isHorizontal) {
    mesh.position.set(wall.x, h / 2 + 0.008, wall.z);
  } else {
    mesh.geometry.dispose();
    mesh.geometry = new THREE.BoxGeometry(wall.width + extra, h, wall.depth);
    mesh.position.set(wall.x, h / 2 + 0.008, wall.z);
  }
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function addDoorFrame(
  parent: THREE.Group,
  x: number,
  z: number,
  width: number,
  height: number,
  axis: 'x' | 'z',
  trimMat: THREE.Material,
): void {
  const jambThick = 0.075;
  const jambDepth = 0.21;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  if (axis === 'z') g.rotation.y = Math.PI / 2;

  const left = new THREE.Mesh(new THREE.BoxGeometry(jambThick, height, jambDepth), trimMat);
  left.position.set(-width / 2 - jambThick / 2 + 0.02, height / 2, 0);
  left.castShadow = true;
  left.receiveShadow = true;
  g.add(left);

  const right = new THREE.Mesh(new THREE.BoxGeometry(jambThick, height, jambDepth), trimMat);
  right.position.set(width / 2 + jambThick / 2 - 0.02, height / 2, 0);
  right.castShadow = true;
  right.receiveShadow = true;
  g.add(right);

  const top = new THREE.Mesh(new THREE.BoxGeometry(width + jambThick * 2 - 0.02, jambThick, jambDepth), trimMat);
  top.position.set(0, height + jambThick / 2 - 0.02, 0);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  parent.add(g);
}

function addHangingDeadLamp(parent: THREE.Group, x: number, z: number, cordLength: number): void {
  const g = new THREE.Group();
  g.position.set(x, WALL_HEIGHT, z);

  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e1d1a, roughness: 0.78, metalness: 0.35 });
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.04, 10), darkMat);
  canopy.position.y = -0.02;
  g.add(canopy);

  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, cordLength, 6), darkMat);
  cord.position.y = -cordLength / 2;
  g.add(cord);

  // Conical shade
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.11, 14, 1, true), darkMat);
  shade.material.side = THREE.DoubleSide;
  shade.position.y = -cordLength - 0.02;
  g.add(shade);

  // Dead dusty glass bulb
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c584e, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.55 }),
  );
  bulb.position.y = -cordLength - 0.06;
  g.add(bulb);

  parent.add(g);
}

export function buildApartment(textures: TextureBundle, maxAnisotropy = 4): BuiltApartment {
  const root = new THREE.Group();
  root.name = 'Apartment_Root';
  const interiorGroup = new THREE.Group();
  interiorGroup.name = 'Apartment_Interior';
  root.add(interiorGroup);

  // Shared materials calibrated for smooth low-light candle & flashlight response (FrontSide on all solid surfaces)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.wallpaperMap,
    bumpMap: textures.wallpaperBump,
    bumpScale: 0.012,
    roughnessMap: textures.wallpaperRough,
    roughness: 0.9,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const floorWoodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorMap,
    bumpMap: textures.floorBump,
    bumpScale: 0.012,
    roughnessMap: textures.floorRough,
    roughness: 0.88,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const pantryFloorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.pantryTileMap,
    bumpMap: textures.pantryTileBump,
    bumpScale: 0.011,
    roughness: 0.84,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });

  const ceilingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.ceilingMap,
    bumpMap: textures.ceilingBump,
    bumpScale: 0.013,
    roughness: 0.94,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodMap,
    bumpMap: textures.woodBump,
    bumpScale: 0.01,
    roughness: 0.82,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x261c14,
    bumpMap: textures.woodBump,
    bumpScale: 0.008,
    roughness: 0.85,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });

  const fabricMat = new THREE.MeshStandardMaterial({
    color: 0x62534d,
    map: textures.fabricMap,
    bumpMap: textures.fabricBump,
    bumpScale: 0.011,
    roughness: 0.94,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const sheetMat = new THREE.MeshStandardMaterial({
    color: 0x878074,
    bumpMap: textures.fabricBump,
    bumpScale: 0.01,
    roughness: 0.94,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const blanketMat = new THREE.MeshStandardMaterial({
    color: 0x3b3d38,
    bumpMap: textures.fabricBump,
    bumpScale: 0.012,
    roughness: 0.95,
    metalness: 0.0,
    dithering: true,
    side: THREE.FrontSide,
  });

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.doorMap,
    bumpMap: textures.doorBump,
    bumpScale: 0.012,
    roughness: 0.82,
    metalness: 0.02,
    dithering: true,
    side: THREE.FrontSide,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9b7945,
    roughness: 0.42,
    metalness: 0.82,
    dithering: true,
    side: THREE.FrontSide,
  });
  brassMat.userData.surfaceType = 'metal';

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x686b6e,
    roughness: 0.52,
    metalness: 0.72,
    dithering: true,
    side: THREE.FrontSide,
  });
  metalMat.userData.surfaceType = 'metal';

  // === WALLS & BASEBOARDS (keep south entrance doorway wall on root so stairwell never sees a hole) ===
  const ENTRANCE_WALL_IDS = new Set(['cor_south_left', 'cor_south_right', 'ent_door_header']);
  for (const w of WALL_SEGMENTS) {
    const h = w.height ?? WALL_HEIGHT;
    const bottomY = w.bottomY ?? 0;
    const targetParent = ENTRANCE_WALL_IDS.has(w.id) ? root : interiorGroup;
    const mesh = new THREE.Mesh(makeWallBoxGeometry(w.width, h, w.depth, bottomY), wallMat);
    mesh.position.set(w.x, bottomY + h / 2, w.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    targetParent.add(mesh);

    addBaseboard(targetParent, w, darkTrimMat);
  }

  // === FLOORS (UV scaled per room) ===
  const addFloor = (
    x: number,
    z: number,
    w: number,
    d: number,
    mat: THREE.MeshStandardMaterial,
    repeatX: number,
    repeatY: number,
  ) => {
    const geo = new THREE.PlaneGeometry(w, d);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * repeatX, uv.getY(i) * repeatY);
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0, z);
    mesh.receiveShadow = true;
    interiorGroup.add(mesh);
  };

  addFloor(0, -3.2, 6.4, 4.8, floorWoodMat, 3.2, 2.4); // Living room
  addFloor(0, 1.9, 2.2, 5.4, floorWoodMat, 1.2, 2.7); // Corridor
  addFloor(-3.05, 1.9, 3.9, 4.2, floorWoodMat, 2.0, 2.1); // Bedroom
  addFloor(2.6, 1.2, 3.0, 3.2, pantryFloorMat, 2.0, 2.0); // Pantry/Kitchen

  // Faded vintage rug in living room (raised >= 0.008m with strong polygonOffset to eliminate Z-fighting)
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.1, 2.35),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rugMap,
      roughness: 0.95,
      metalness: 0.0,
      dithering: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-0.05, 0.014, -3.05);
  rug.receiveShadow = true;
  interiorGroup.add(rug);

  // === CEILING (full bounding slab) ===
  const ceilGeo = new THREE.PlaneGeometry(10.0, 11.0);
  const cUv = ceilGeo.attributes.uv;
  for (let i = 0; i < cUv.count; i++) {
    cUv.setXY(i, cUv.getX(i) * 4.5, cUv.getY(i) * 5.0);
  }
  const ceil = new THREE.Mesh(ceilGeo, ceilingMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(-0.4, WALL_HEIGHT, -0.5);
  ceil.receiveShadow = true;
  interiorGroup.add(ceil);

  // === DOOR FRAMES & DOORS ===
  addDoorFrame(interiorGroup, 0, -0.8, 1.24, 2.18, 'x', darkTrimMat); // Living room opening
  addDoorFrame(interiorGroup, -1.1, 1.6, 1.1, 2.14, 'z', darkTrimMat); // Bedroom doorway
  addDoorFrame(interiorGroup, 1.1, 0.72, 1.0, 2.12, 'z', darkTrimMat); // Pantry doorway

  // Entrance door behind player spawn (exact same pivot/spec/animation, upgraded 3D detail & PBR wood/dermatin)
  const entranceDoor = buildDetailedEntranceDoor(textures.doorMap.anisotropy || 4);
  root.add(entranceDoor);
  addDetailedEntranceDoorFrame(
    root,
    0,
    ENTRANCE_DOOR_SPEC.pivotZ,
    ENTRANCE_DOOR_SPEC.width,
    ENTRANCE_DOOR_SPEC.height + 0.02,
    darkTrimMat,
    metalMat,
  );

  // Half-open wooden door leading into the pitch-dark bedroom
  const brDoorPivot = new THREE.Group();
  brDoorPivot.position.set(BEDROOM_DOOR_SPEC.pivotX, 0, BEDROOM_DOOR_SPEC.pivotZ);
  brDoorPivot.rotation.y = BEDROOM_DOOR_SPEC.rotationY; // swung inward into bedroom so doorway stays clear!
  const brDoorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(BEDROOM_DOOR_SPEC.thickness, BEDROOM_DOOR_SPEC.height, BEDROOM_DOOR_SPEC.width),
    doorMat,
  );
  brDoorMesh.position.set(0, BEDROOM_DOOR_SPEC.height / 2, BEDROOM_DOOR_SPEC.width / 2);
  brDoorMesh.castShadow = true;
  brDoorMesh.receiveShadow = true;
  brDoorPivot.add(brDoorMesh);
  const brKnob = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), brassMat);
  brKnob.position.set(0.045, 1.0, 0.88);
  brDoorPivot.add(brKnob);
  interiorGroup.add(brDoorPivot);

  // === DEAD HANGING CEILING LAMPS ===
  addHangingDeadLamp(interiorGroup, 0, 1.6, 0.55);
  addHangingDeadLamp(interiorGroup, -0.1, -3.05, 0.62);
  addHangingDeadLamp(interiorGroup, -3.0, 1.9, 0.52);

  // === CORRIDOR PROPS ===
  const consoleTable = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.88), woodMat);
  consoleTable.position.set(-0.92, 0.78, 0.15);
  consoleTable.castShadow = true;
  consoleTable.receiveShadow = true;
  interiorGroup.add(consoleTable);
  for (const lz of [-0.22, 0.52]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.78, 0.04), darkTrimMat);
    leg.position.set(-0.78, 0.39, lz);
    leg.castShadow = true;
    interiorGroup.add(leg);
  }
  // Crooked framed dark oil painting in corridor east wall
  const paintingGroup = new THREE.Group();
  paintingGroup.position.set(1.01, 1.64, 2.65);
  paintingGroup.rotation.y = -Math.PI / 2;
  paintingGroup.rotation.z = 0.065; // slightly askew!
  const pFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.04), darkTrimMat);
  paintingGroup.add(pFrame);
  const pArt = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.4),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.paintingMap,
      roughness: 0.86,
      metalness: 0.0,
      dithering: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  pArt.position.z = 0.029;
  paintingGroup.add(pArt);
  interiorGroup.add(paintingGroup);

  // === LIVING ROOM FURNITURE ===
  const table = buildShabbyTable(woodMat, darkTrimMat);
  table.position.set(-0.1, 0, -3.05);
  interiorGroup.add(table);

  const wardrobe = buildRealisticWardrobe(brassMat, metalMat, maxAnisotropy);
  wardrobe.position.set(-2.72, 0, -4.65);
  interiorGroup.add(wardrobe);

  const armchair = buildArmchair(fabricMat, woodMat);
  armchair.position.set(1.95, 0, -3.85);
  armchair.rotation.y = -2.42;
  interiorGroup.add(armchair);

  const sideboard = buildSideboard(woodMat, darkTrimMat, brassMat);
  sideboard.position.set(2.82, 0, -2.25);
  interiorGroup.add(sideboard);

  const stool = buildStool(woodMat, darkTrimMat);
  stool.position.set(0.45, 0, -2.18);
  stool.rotation.y = 0.42;
  interiorGroup.add(stool);

  // Curtained window on living room north wall
  const lrWindow = buildCurtainedWindow(fabricMat, darkTrimMat);
  lrWindow.position.set(1.15, 1.56, -5.56);
  interiorGroup.add(lrWindow);

  // Painting on living room west wall
  const lrPainting = new THREE.Group();
  lrPainting.position.set(-3.16, 1.66, -2.6);
  lrPainting.rotation.y = Math.PI / 2;
  lrPainting.rotation.z = -0.04;
  lrPainting.add(new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.04), darkTrimMat));
  const lrArt = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.54),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.paintingMap,
      roughness: 0.86,
      metalness: 0.0,
      dithering: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  lrArt.position.z = 0.029;
  lrPainting.add(lrArt);
  interiorGroup.add(lrPainting);

  // === BEDROOM FURNITURE (PITCH DARK — NO CANDLES) ===
  const bed = buildRealisticBed(woodMat, darkTrimMat, maxAnisotropy);
  bed.position.set(-3.72, 0, 2.75);
  interiorGroup.add(bed);

  const nightstand = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.48), woodMat);
  nightstand.position.set(-4.55, 0.28, 1.45);
  nightstand.castShadow = true;
  nightstand.receiveShadow = true;
  interiorGroup.add(nightstand);
  // Small unlit bedside lamp silhouette
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.22, 10), brassMat);
  lampBase.position.set(-4.55, 0.67, 1.45);
  interiorGroup.add(lampBase);
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.18, 12, 1, true), fabricMat);
  lampShade.material.side = THREE.DoubleSide;
  lampShade.position.set(-4.55, 0.84, 1.45);
  interiorGroup.add(lampShade);

  const dresser = buildDresser(woodMat, darkTrimMat, brassMat);
  dresser.position.set(-2.85, 0, 0.22);
  interiorGroup.add(dresser);

  const brWindow = buildCurtainedWindow(fabricMat, darkTrimMat);
  brWindow.position.set(-4.96, 1.56, 2.0);
  brWindow.rotation.y = Math.PI / 2;
  interiorGroup.add(brWindow);

  const mirror = buildFloorMirror(darkTrimMat);
  mirror.position.set(-4.58, 0, 3.68);
  mirror.rotation.y = 2.45;
  interiorGroup.add(mirror);

  // === PANTRY / KITCHEN FURNITURE ===
  const counter = buildKitchenCounter(woodMat, darkTrimMat, metalMat);
  counter.position.set(3.68, 0, 1.05);
  interiorGroup.add(counter);

  const fridge = buildFridge();
  fridge.position.set(3.6, 0, 2.38);
  interiorGroup.add(fridge);

  const shelf = buildPantryShelf(woodMat, metalMat);
  shelf.position.set(2.35, 0, 2.52);
  interiorGroup.add(shelf);

  const crate = buildCrate(woodMat, darkTrimMat);
  crate.position.set(3.62, 0, -0.02);
  interiorGroup.add(crate);

  // === WAX CANDLES (Living room + 1 barely dying candle in pantry corner) ===
  const candles: CandleRig[] = CANDLE_PLACEMENTS.map((spec, idx) => {
    const rig = buildCandle(textures, {
      scale: spec.scale,
      lightIntensity: spec.lightIntensity,
      distance: spec.distance,
      color: spec.color,
      phase: idx * 2.17 + 0.5,
      isDying: spec.id === 'candle_pantry_dim',
    });
    rig.group.position.set(spec.x, spec.y + 0.008, spec.z);
    interiorGroup.add(rig.group);
    return rig;
  });

  // === FLOATING DUST MOTES ===
  const dust = buildDustMotes(textures, 160);
  interiorGroup.add(dust.points);

  // Strict Frustum Culling audit & tight bounding volumes on all static apartment meshes
  const auditedGeos = new Set<THREE.BufferGeometry>();
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh || (obj as THREE.Points).isPoints) {
      obj.frustumCulled = true;
      if (m.geometry && !auditedGeos.has(m.geometry)) {
        auditedGeos.add(m.geometry);
        m.geometry.computeBoundingBox();
        m.geometry.computeBoundingSphere();
      }
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) {
        const inst = m as unknown as THREE.InstancedMesh;
        inst.computeBoundingBox();
        inst.computeBoundingSphere();
      }
    }
  });

  const dispose = () => {
    const bedTextures = bed.userData.bedTextures as THREE.Texture[] | undefined;
    if (bedTextures) {
      bedTextures.forEach((t) => t.dispose());
    }
    const wardrobeTextures = wardrobe.userData.wardrobeTextures as THREE.Texture[] | undefined;
    if (wardrobeTextures) {
      wardrobeTextures.forEach((t) => t.dispose());
    }
    const entranceDoorTextures = entranceDoor.userData.entranceDoorTextures as THREE.Texture[] | undefined;
    if (entranceDoorTextures) {
      entranceDoorTextures.forEach((t) => t.dispose());
    }
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  const glassBottle = table.userData.glassBottle as THREE.Mesh | undefined;
  const ceramicVase = sideboard.userData.ceramicVase as THREE.Mesh | undefined;

  return {
    root,
    interiorGroup,
    candles,
    stool,
    glassBottle,
    ceramicVase,
    entranceDoorPivot: entranceDoor,
    dust,
    dispose,
  };
}
