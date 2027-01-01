import * as THREE from 'three';

/**
 * Shared optimized antique brass key geometry + material bundle.
 * Total key length ≈ 0.155m (palm-sized), lightweight for mobile WebGL (iPhone).
 */
export interface KeyModelParts {
  createInstance: () => THREE.Group;
  createWallNail: () => THREE.Group;
  dispose: () => void;
}

export function createKeyAssetLibrary(): KeyModelParts {
  // Aged brass/bronze with subtle micro-glint so keys read softly in candlelight and dark corners
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc89d4e,
    metalness: 0.82,
    roughness: 0.37,
    emissive: 0x3b280a,
    emissiveIntensity: 0.24,
    dithering: true,
    side: THREE.FrontSide,
  });

  const nailMat = new THREE.MeshStandardMaterial({
    color: 0x3c3d40,
    metalness: 0.78,
    roughness: 0.56,
    dithering: true,
    side: THREE.FrontSide,
  });

  // Ring head (bow) — moderate segments for clean silhouette & low poly count
  const bowGeo = new THREE.TorusGeometry(0.021, 0.0048, 8, 16);
  // Decorative outer bead rim accent on top of bow
  const bowRimGeo = new THREE.TorusGeometry(0.0245, 0.0018, 6, 16);
  // Delicate interior crossbar/trefoil bridge inside the bow ring
  const barGeo = new THREE.CylinderGeometry(0.0024, 0.0024, 0.036, 6);
  barGeo.rotateZ(Math.PI / 2);
  const centerJewelGeo = new THREE.SphereGeometry(0.0046, 8, 6);

  // Decorative collar ring between bow & shaft
  const collarGeo = new THREE.CylinderGeometry(0.0082, 0.0074, 0.011, 10);
  const collarLipGeo = new THREE.TorusGeometry(0.0076, 0.0021, 6, 10);
  collarLipGeo.rotateX(Math.PI / 2);

  // Slender cylindrical shaft (total key length along Y: ~ -0.075 to +0.078 => ~0.153m)
  const shaftGeo = new THREE.CylinderGeometry(0.0042, 0.0038, 0.102, 10);
  const tipGeo = new THREE.SphereGeometry(0.0044, 8, 6);

  // Ornate notched bit (бородка с 3 зубцами) extruded cleanly with subtle bevel
  const bitShape = new THREE.Shape();
  bitShape.moveTo(0.0, 0.0);
  bitShape.lineTo(0.026, 0.0);
  bitShape.lineTo(0.026, -0.008);
  bitShape.lineTo(0.017, -0.008);
  bitShape.lineTo(0.017, -0.014);
  bitShape.lineTo(0.027, -0.014);
  bitShape.lineTo(0.027, -0.022);
  bitShape.lineTo(0.015, -0.022);
  bitShape.lineTo(0.015, -0.028);
  bitShape.lineTo(0.025, -0.028);
  bitShape.lineTo(0.025, -0.035);
  bitShape.lineTo(0.0, -0.035);
  bitShape.closePath();

  const bitGeo = new THREE.ExtrudeGeometry(bitShape, {
    depth: 0.0042,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.0008,
    bevelSegments: 1,
  });
  bitGeo.translate(0, 0, -0.0021); // center thickness on Z = 0

  // Tiny wall nail/peg for the hanging bedroom key
  const nailShaftGeo = new THREE.CylinderGeometry(0.0028, 0.0028, 0.028, 8);
  nailShaftGeo.rotateZ(Math.PI / 2); // protrudes along X
  const nailHeadGeo = new THREE.CylinderGeometry(0.0062, 0.0056, 0.004, 8);
  nailHeadGeo.rotateZ(Math.PI / 2);

  const allGeos = [
    bowGeo,
    bowRimGeo,
    barGeo,
    centerJewelGeo,
    collarGeo,
    collarLipGeo,
    shaftGeo,
    tipGeo,
    bitGeo,
    nailShaftGeo,
    nailHeadGeo,
  ];

  /**
   * Builds a key oriented vertically with bow at top (+Y ≈ +0.052) and bit at bottom (-Y ≈ -0.068).
   * Caller lays it flat (rotation.x = -Math.PI / 2) for table/shelf/floor or keeps upright on a wall hook.
   */
  const createInstance = (): THREE.Group => {
    const g = new THREE.Group();

    const bow = new THREE.Mesh(bowGeo, brassMat);
    bow.position.set(0, 0.052, 0);
    bow.castShadow = true;
    bow.receiveShadow = true;
    g.add(bow);

    const bowRim = new THREE.Mesh(bowRimGeo, brassMat);
    bowRim.position.set(0, 0.052, 0);
    g.add(bowRim);

    const bar = new THREE.Mesh(barGeo, brassMat);
    bar.position.set(0, 0.052, 0);
    g.add(bar);

    const jewel = new THREE.Mesh(centerJewelGeo, brassMat);
    jewel.position.set(0, 0.052, 0);
    g.add(jewel);

    const collar = new THREE.Mesh(collarGeo, brassMat);
    collar.position.set(0, 0.026, 0);
    collar.castShadow = true;
    g.add(collar);

    const lipTop = new THREE.Mesh(collarLipGeo, brassMat);
    lipTop.position.set(0, 0.031, 0);
    g.add(lipTop);

    const lipBot = new THREE.Mesh(collarLipGeo, brassMat);
    lipBot.position.set(0, 0.021, 0);
    g.add(lipBot);

    const shaft = new THREE.Mesh(shaftGeo, brassMat);
    shaft.position.set(0, -0.024, 0);
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    g.add(shaft);

    const tip = new THREE.Mesh(tipGeo, brassMat);
    tip.position.set(0, -0.075, 0);
    g.add(tip);

    const bit = new THREE.Mesh(bitGeo, brassMat);
    bit.position.set(0.002, -0.034, 0);
    bit.castShadow = true;
    bit.receiveShadow = true;
    g.add(bit);

    return g;
  };

  /** Small dark iron nail protruding along -X from wall face at x = 0. */
  const createWallNail = (): THREE.Group => {
    const g = new THREE.Group();
    const shaft = new THREE.Mesh(nailShaftGeo, nailMat);
    shaft.position.set(-0.014, 0, 0);
    g.add(shaft);
    const head = new THREE.Mesh(nailHeadGeo, nailMat);
    head.position.set(-0.029, 0, 0);
    g.add(head);
    return g;
  };

  const dispose = () => {
    allGeos.forEach((geo) => geo.dispose());
    brassMat.dispose();
    nailMat.dispose();
  };

  return { createInstance, createWallNail, dispose };
}
