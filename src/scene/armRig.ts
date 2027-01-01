import * as THREE from 'three';

export type ArmGripPreset = 'flashlight' | 'knife' | 'pistol';

export interface FingerGripAngles {
  /** Local Euler angles in degrees [x, y, z] for phalanges 01, 02, 03 */
  j1: [number, number, number];
  j2: [number, number, number];
  j3: [number, number, number];
}

export interface GripPoseSpec {
  /** Optional Arm_Forearm local Euler angles in degrees [x, y, z] (positive X bends elbow naturally upward) */
  forearm?: [number, number, number];
  /** Optional Arm_Forearm_Twist local Euler angles in degrees [x, y, z] (Z twists/pronates forearm) */
  forearmTwist?: [number, number, number];
  wrist: [number, number, number]; // degrees
  thumb: FingerGripAngles;
  index: FingerGripAngles;
  middle: FingerGripAngles;
  ring: FingerGripAngles;
  pinky: FingerGripAngles;
  /** Flashlight socket local offset/rotation inside Item_Socket */
  socketPos: [number, number, number];
  socketRotDeg: [number, number, number];
  socketScale: number;
}

const DEG = Math.PI / 180;

export interface ArmViewmodelTransform {
  posX: number;
  posY: number;
  posZ: number;
  rotXDeg: number;
  rotYDeg: number;
  rotZDeg: number;
  scale: number;
}

/**
 * First-person arm placement relative to camera (handAnchor) for landscape viewports.
 * Forearm rises steeply from the lower-right edge keeping the center viewport completely open.
 */
export const ARM_VIEWMODEL_TRANSFORM: ArmViewmodelTransform = {
  posX: 0.274,
  posY: -0.340,
  posZ: -0.328,
  rotXDeg: 25.2,
  rotYDeg: 86.2,
  rotZDeg: 8.8,
  scale: 1.0,
};

/**
 * First-person arm placement tuned for narrow vertical/portrait viewports (e.g. iPhone 390x844).
 * Pulls the arm slightly farther out and scales modestly so the entire fist, flashlight head,
 * fingers/nails, and lower forearm stay cleanly visible on the right side without blocking the center.
 */
export const PORTRAIT_ARM_VIEWMODEL_TRANSFORM: ArmViewmodelTransform = {
  posX: 0.186,
  posY: -0.308,
  posZ: -0.443,
  rotXDeg: 25.2,
  rotYDeg: 86.2,
  rotZDeg: 8.8,
  scale: 0.76,
};

export function getArmViewmodelTransform(aspect: number): ArmViewmodelTransform {
  if (aspect >= 1.15) return ARM_VIEWMODEL_TRANSFORM;
  if (aspect <= 0.65) return PORTRAIT_ARM_VIEWMODEL_TRANSFORM;
  const t = (aspect - 0.65) / (1.15 - 0.65);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    posX: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.posX, ARM_VIEWMODEL_TRANSFORM.posX),
    posY: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.posY, ARM_VIEWMODEL_TRANSFORM.posY),
    posZ: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.posZ, ARM_VIEWMODEL_TRANSFORM.posZ),
    rotXDeg: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.rotXDeg, ARM_VIEWMODEL_TRANSFORM.rotXDeg),
    rotYDeg: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.rotYDeg, ARM_VIEWMODEL_TRANSFORM.rotYDeg),
    rotZDeg: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.rotZDeg, ARM_VIEWMODEL_TRANSFORM.rotZDeg),
    scale: lerp(PORTRAIT_ARM_VIEWMODEL_TRANSFORM.scale, ARM_VIEWMODEL_TRANSFORM.scale),
  };
}

/**
 * First-person arm placement strictly for the upright knife grip (does NOT affect flashlight!).
 * Pulls the shoulder origin slightly closer/higher so the forearm enters naturally from the
 * lower-right corner while the closed fist and upright steel blade sit clearly in the right quadrant.
 */
export const KNIFE_VIEWMODEL_TRANSFORM: ArmViewmodelTransform = {
  posX: 0.255,
  posY: -0.245,
  posZ: -0.155,
  rotXDeg: 25.2,
  rotYDeg: 86.2,
  rotZDeg: 8.8,
  scale: 1.0,
};

export const PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM: ArmViewmodelTransform = {
  posX: 0.132,
  posY: -0.258,
  posZ: -0.295,
  rotXDeg: 25.2,
  rotYDeg: 86.2,
  rotZDeg: 8.8,
  scale: 0.78,
};

export function getKnifeViewmodelTransform(aspect: number): ArmViewmodelTransform {
  if (aspect >= 1.15) return KNIFE_VIEWMODEL_TRANSFORM;
  if (aspect <= 0.65) return PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM;
  const t = (aspect - 0.65) / (1.15 - 0.65);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    posX: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.posX, KNIFE_VIEWMODEL_TRANSFORM.posX),
    posY: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.posY, KNIFE_VIEWMODEL_TRANSFORM.posY),
    posZ: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.posZ, KNIFE_VIEWMODEL_TRANSFORM.posZ),
    rotXDeg: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.rotXDeg, KNIFE_VIEWMODEL_TRANSFORM.rotXDeg),
    rotYDeg: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.rotYDeg, KNIFE_VIEWMODEL_TRANSFORM.rotYDeg),
    rotZDeg: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.rotZDeg, KNIFE_VIEWMODEL_TRANSFORM.rotZDeg),
    scale: lerp(PORTRAIT_KNIFE_VIEWMODEL_TRANSFORM.scale, KNIFE_VIEWMODEL_TRANSFORM.scale),
  };
}

/**
 * First-person arm placement strictly for holding the Glock 17 pistol rigidly
 * (barrel pointing straight forward toward crosshair; does NOT touch flashlight or knife!).
 */
export const PISTOL_VIEWMODEL_TRANSFORM: ArmViewmodelTransform = {
  posX: 0.242,
  posY: -0.228,
  posZ: -0.235,
  rotXDeg: 25.2,
  rotYDeg: 86.2,
  rotZDeg: 8.8,
  scale: 1.0,
};

export const PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM: ArmViewmodelTransform = {
  posX: 0.132,
  posY: -0.218,
  posZ: -0.320,
  rotXDeg: 25.2,
  rotYDeg: 86.2,
  rotZDeg: 8.8,
  scale: 0.80,
};

export function getPistolViewmodelTransform(aspect: number): ArmViewmodelTransform {
  if (aspect >= 1.15) return PISTOL_VIEWMODEL_TRANSFORM;
  if (aspect <= 0.65) return PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM;
  const t = (aspect - 0.65) / (1.15 - 0.65);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return {
    posX: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.posX, PISTOL_VIEWMODEL_TRANSFORM.posX),
    posY: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.posY, PISTOL_VIEWMODEL_TRANSFORM.posY),
    posZ: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.posZ, PISTOL_VIEWMODEL_TRANSFORM.posZ),
    rotXDeg: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.rotXDeg, PISTOL_VIEWMODEL_TRANSFORM.rotXDeg),
    rotYDeg: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.rotYDeg, PISTOL_VIEWMODEL_TRANSFORM.rotYDeg),
    rotZDeg: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.rotZDeg, PISTOL_VIEWMODEL_TRANSFORM.rotZDeg),
    scale: lerp(PORTRAIT_PISTOL_VIEWMODEL_TRANSFORM.scale, PISTOL_VIEWMODEL_TRANSFORM.scale),
  };
}

/**
 * Tunable grip presets keyed by item type (extensible for future items like knife/pistol).
 * Bone axes in Arm.glb: forearm extends along -Z, palm faces -Y, thumb is on -X, pinky on +X.
 * Negative X rotation on finger bones curls tips DOWNWARD/INWARD toward the palm (-Z -> -Y).
 * Flashlight straight barrel (Knurled_Battery_Tube + Tailcap, r=18.1..19.1mm) lies across Hand_Wrist local X
 * at [y=-30mm, z=-72mm], clear of the wide cooling fins (z_fl <= +20mm).
 */
export const GRIP_PRESETS: Record<ArmGripPreset, GripPoseSpec> = {
  flashlight: {
    // Natural elbow bend and mild forearm pronation so the wrist stays nearly straight
    forearm: [40, 0, 0],
    forearmTwist: [0, 0, -10],
    wrist: [2, -4, 0],
    // Thumb wrapped cleanly outside the barrel locking over the curled Index/Middle fingers (zero tailcap clipping)
    thumb: {
      j1: [-15, 5, 15],
      j2: [-45, 0, 0],
      j3: [-45, 0, 0],
    },
    // Individually fitted curls with subtle natural splay so each finger & nail reads separately
    index: {
      j1: [-74, -3.0, 0],
      j2: [-57, 0, 0],
      j3: [-50, 0, 0],
    },
    middle: {
      j1: [-84, -0.5, 0],
      j2: [-57, 0, 0],
      j3: [-58, 0, 0],
    },
    ring: {
      j1: [-76, 1.8, 0],
      j2: [-59, 0, 0],
      j3: [-52, 0, 0],
    },
    pinky: {
      j1: [-60, 4.2, 0],
      j2: [-61, 0, 0],
      j3: [-24, 0, 0],
    },
    // Straight barrel seated squarely in the palm crease; lens exits +X pinky side dead straight (0, 0, -1)
    socketPos: [0.0704, 0.0012, -0.0137],
    socketRotDeg: [0.0, -87.14, 4.58],
    socketScale: 1.0,
  },
  knife: {
    // Forearm extends forward from lower-right edge; twist places thumb (-X) UP and palm facing inward (left)
    forearm: [-8, -72, 0],
    forearmTwist: [0, 0, -78],
    wrist: [0, 0, 0],
    // Thumb wraps cleanly across the outside of the curled index finger (clear of bolster & zero finger clipping)
    thumb: {
      j1: [-10, -15, 20],
      j2: [-38, 0, 0],
      j3: [-14, 0, 0],
    },
    // Firm hammer-grip curl hugging the walnut handle snugly on all sides with zero air gap
    index: {
      j1: [-82, -2.0, 0],
      j2: [-96, 0, 0],
      j3: [-78, 0, 0],
    },
    middle: {
      j1: [-88, 0.0, 0],
      j2: [-102, 0, 0],
      j3: [-82, 0, 0],
    },
    ring: {
      j1: [-86, 1.5, 0],
      j2: [-100, 0, 0],
      j3: [-78, 0, 0],
    },
    pinky: {
      j1: [-80, 3.0, 0],
      j2: [-94, 0, 0],
      j3: [-72, 0, 0],
    },
    // Seat handle center squarely inside the measured skinned palm-to-finger cavity (clear bolster above index finger)
    socketPos: [0.0, -0.024, -0.073],
    socketRotDeg: [0.0, 0.0, 0.0],
    socketScale: 1.0,
  },
  pistol: {
    // Independent right-hand Glock 17 grip pose (does NOT affect flashlight or knife!)
    // Matches Glock ~22 deg grip rake so knuckles sit parallel to frame and backstrap seats snugly in palm web
    forearm: [-8, -72, 0],
    forearmTwist: [0, 0, -78],
    wrist: [0, -14, 0],
    // Thumb sweeps across backstrap web onto LEFT side (+Z ~ +0.022) strictly BELOW moving slide (Y <= -0.019 < -0.0086)
    thumb: {
      j1: [-42, -16, -14],
      j2: [16, -18, 4],
      j3: [30, -8, 0],
    },
    // Index finger extends forward along right side of trigger guard, tip resting cleanly inside on the trigger face
    index: {
      j1: [14, -10, 0],
      j2: [-66, 0, 0],
      j3: [-92, 0, 0],
    },
    // Middle, ring, and pinky wrap tightly around frontstrap onto the left grip panel
    middle: {
      j1: [-11, -5, 0],
      j2: [-103, 0, 0],
      j3: [-55, 0, 0],
    },
    ring: {
      j1: [-12, -3, 0],
      j2: [-101, 0, 0],
      j3: [-56, 0, 0],
    },
    pinky: {
      j1: [-17, -6, 0],
      j2: [-87, 0, 0],
      j3: [-64, 0, 0],
    },
    // Palm cavity center under Hand_Wrist; orientation aligned exactly to camera (-Z fwd, +Y up, +X right)
    socketPos: [0.0, -0.022, -0.068],
    socketRotDeg: [0.0, 0.0, 0.0],
    socketScale: 1.0,
  },
};

export interface ArmBoneMap {
  [name: string]: THREE.Object3D;
}

export interface LoadedArmRig {
  root: THREE.Group;
  model: THREE.Group;
  bones: ArmBoneMap;
  boneList: string[];
  handWrist: THREE.Object3D | null;
  itemSocket: THREE.Object3D;
  flashlightSocket: THREE.Group;
  knifeSocket: THREE.Group;
  pistolSocket: THREE.Group;
  applyGripPreset: (preset: ArmGripPreset) => void;
  /** Additive wrist & forearm-twist Euler offsets (degrees) applied on top of active grip preset; zero resets cleanly. */
  setAttackBoneOffsets: (wristDeltaDeg: [number, number, number], twistDeltaDeg: number) => void;
  dispose: () => void;
}

function setEulerDeg(
  obj: THREE.Object3D | undefined,
  baseQuat: THREE.Quaternion | undefined,
  deg: [number, number, number],
): void {
  if (!obj) return;
  const delta = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(deg[0] * DEG, deg[1] * DEG, deg[2] * DEG, 'XYZ'),
  );
  if (baseQuat) {
    obj.quaternion.copy(baseQuat).multiply(delta);
  } else {
    obj.quaternion.copy(delta);
  }
}

/**
 * Precomputes vertex tangents for normal-mapped skinned meshes so fragment shaders use
 * hardware-interpolated USE_TANGENT instead of dFdx/dFdy getTangentFrame (which glitches
 * on iOS Safari Metal when UV triangles are degenerate). Any zero or non-finite tangent
 * is replaced with a clean unit vector orthogonal to the vertex normal.
 */
export function ensureSafeVertexTangents(geometry: THREE.BufferGeometry): boolean {
  const posAttr = geometry.getAttribute('position');
  const normAttr = geometry.getAttribute('normal');
  const uvAttr = geometry.getAttribute('uv');
  if (!posAttr || !normAttr || !uvAttr || !geometry.index) {
    return false;
  }

  let tangentAttr = geometry.getAttribute('tangent') as THREE.BufferAttribute | undefined;
  if (!tangentAttr) {
    geometry.computeTangents();
    tangentAttr = geometry.getAttribute('tangent') as THREE.BufferAttribute | undefined;
  }
  if (!tangentAttr) {
    return false;
  }

  const count = posAttr.count;
  const fallback = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const ref = new THREE.Vector3();
  let fixedCount = 0;

  for (let i = 0; i < count; i++) {
    const tx = tangentAttr.getX(i);
    const ty = tangentAttr.getY(i);
    const tz = tangentAttr.getZ(i);
    const tw = tangentAttr.getW(i);
    const len = Math.hypot(tx, ty, tz);
    if (!Number.isFinite(len) || len < 1e-4 || !Number.isFinite(tw) || tw === 0) {
      nVec.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      if (!Number.isFinite(nVec.lengthSq()) || nVec.lengthSq() < 1e-6) {
        nVec.set(0, 1, 0);
      } else {
        nVec.normalize();
      }
      if (Math.abs(nVec.y) < 0.9) {
        ref.set(0, 1, 0);
      } else {
        ref.set(1, 0, 0);
      }
      fallback.crossVectors(ref, nVec).normalize();
      tangentAttr.setXYZW(i, fallback.x, fallback.y, fallback.z, 1.0);
      fixedCount++;
    }
  }

  if (fixedCount > 0) {
    tangentAttr.needsUpdate = true;
  }
  return true;
}

export interface ExtractedGlbImage {
  bytes: Uint8Array;
  mimeType: string;
}

/**
 * Extracts the raw baseColorTexture image bytes directly from a GLB binary chunk so the arm
 * skin texture can be decoded through a standard HTMLImageElement + 2D CanvasTexture instead of
 * GLTFLoader's ImageBitmapLoader (which iOS Safari WebKit drops as solid #000000 black under GPU
 * memory pressure when opening doors or equipping heavy weapon models).
 */
export function extractGlbBaseColorImage(buffer: ArrayBuffer): ExtractedGlbImage | null {
  if (!buffer || buffer.byteLength < 28) return null;
  const view = new DataView(buffer);
  // Check 'glTF' magic (0x46546C67)
  if (view.getUint32(0, true) !== 0x46546c67) return null;

  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4e4f534a || 20 + jsonLen + 8 > buffer.byteLength) return null;

  const jsonBytes = new Uint8Array(buffer, 20, jsonLen);
  let gltf: {
    materials?: Array<{ pbrMetallicRoughness?: { baseColorTexture?: { index?: number } } }>;
    textures?: Array<{ source?: number }>;
    images?: Array<{ bufferView?: number; mimeType?: string }>;
    bufferViews?: Array<{ byteOffset?: number; byteLength?: number }>;
  };
  try {
    gltf = JSON.parse(new TextDecoder('utf-8').decode(jsonBytes));
  } catch {
    return null;
  }

  const texIdx = gltf.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture?.index;
  if (typeof texIdx !== 'number') return null;
  const imgIdx = gltf.textures?.[texIdx]?.source;
  if (typeof imgIdx !== 'number') return null;
  const img = gltf.images?.[imgIdx];
  if (!img || typeof img.bufferView !== 'number') return null;
  const bv = gltf.bufferViews?.[img.bufferView];
  if (!bv || typeof bv.byteLength !== 'number' || bv.byteLength <= 0) return null;

  const binHeaderOff = 20 + jsonLen;
  const binLen = view.getUint32(binHeaderOff, true);
  const binType = view.getUint32(binHeaderOff + 4, true);
  if (binType !== 0x004e4942) return null;

  const binStart = binHeaderOff + 8;
  const byteOffset = bv.byteOffset ?? 0;
  if (byteOffset < 0 || byteOffset + bv.byteLength > binLen || binStart + byteOffset + bv.byteLength > buffer.byteLength) {
    return null;
  }

  return {
    bytes: new Uint8Array(buffer.slice(binStart + byteOffset, binStart + byteOffset + bv.byteLength)),
    mimeType: img.mimeType || 'image/png',
  };
}

/**
 * Decodes raw PNG/JPEG bytes via HTMLImageElement onto a 512×512 CPU-backed CanvasTexture
 * (identical texture pipeline to stairwell.ts, which never turns black on iOS Safari WebGL2)
 * while reducing arm skin VRAM by 4x compared to the source 1024×1024 ImageBitmap.
 */
export async function decodeArmCanvasTexture(
  extracted: ExtractedGlbImage,
  maxAnisotropy = 4,
  targetSize = 512,
): Promise<THREE.CanvasTexture | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  const safeAniso = Math.max(1, Math.min(4, Math.floor(maxAnisotropy) || 1));
  const safeSize = Math.max(64, Math.min(1024, Math.floor(targetSize) || 512));
  const blobCopy = new Uint8Array(extracted.bytes.byteLength);
  blobCopy.set(extracted.bytes);
  const blob = new Blob([blobCopy.buffer], { type: extracted.mimeType });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.decoding = 'sync';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode arm skin image'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = safeSize;
    canvas.height = safeSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Solid opaque warm skin fallback behind image so no texel can ever read black alpha
    ctx.fillStyle = '#c88e6e';
    ctx.fillRect(0, 0, safeSize, safeSize);
    ctx.drawImage(img, 0, 0, safeSize, safeSize);

    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false; // glTF UV convention
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = safeAniso;
    tex.needsUpdate = true;
    return tex;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function configureArmTexture(tex: THREE.Texture, safeAniso: number): void {
  let texChanged = false;
  if (tex.colorSpace !== THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
    texChanged = true;
  }
  if (tex.wrapS !== THREE.RepeatWrapping) {
    tex.wrapS = THREE.RepeatWrapping;
    texChanged = true;
  }
  if (tex.wrapT !== THREE.ClampToEdgeWrapping) {
    tex.wrapT = THREE.ClampToEdgeWrapping;
    texChanged = true;
  }
  if (tex.magFilter !== THREE.LinearFilter) {
    tex.magFilter = THREE.LinearFilter;
    texChanged = true;
  }
  if (tex.minFilter !== THREE.LinearMipmapLinearFilter) {
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    texChanged = true;
  }
  if (tex.anisotropy !== safeAniso) {
    tex.anisotropy = safeAniso;
    texChanged = true;
  }
  if (texChanged) {
    tex.needsUpdate = true;
  }
}

function releaseTextureAndBitmap(tex: THREE.Texture | null | undefined): void {
  if (!tex) return;
  const img = tex.image as { close?: () => void } | undefined;
  if (img && typeof img.close === 'function') {
    try {
      img.close();
    } catch {
      // Ignore already-closed ImageBitmap
    }
  }
  tex.dispose();
}

/**
 * Builds a rock-solid matte non-PBR skin material (MeshLambertMaterial) from an arm GLB material,
 * preserving the authored skin albedo texture (pores, veins, fingernails) while completely removing
 * normalMap, USE_TANGENT, BRDF_GGX specular, Fresnel rim, and PMREM IBL sampling paths that trigger
 * intermittent black-arm glitches on iOS Safari WebKit/Metal.
 */
export function createSafeArmSkinMaterial(
  source: THREE.Material,
  maxAnisotropy = 4,
  overrideMap: THREE.Texture | null = null,
): THREE.MeshLambertMaterial {
  const safeAniso = Math.max(1, Math.min(4, Math.floor(maxAnisotropy) || 1));
  const std = source as THREE.MeshStandardMaterial;
  const skinMap = overrideMap ?? std.map ?? null;

  if (skinMap) {
    configureArmTexture(skinMap, safeAniso);
  }

  const mat = new THREE.MeshLambertMaterial({
    name: source.name ? `${source.name}_Matte` : 'Human_Skin_Matte',
    color: 0xffffff,
    map: skinMap,
    emissive: 0x0b0705,
    emissiveIntensity: 1.0,
    reflectivity: 0,
    envMap: null,
    flatShading: false,
    dithering: false,
    side: THREE.FrontSide,
    transparent: false,
    opacity: 1,
    depthWrite: true,
    depthTest: true,
    fog: true,
  });

  // In Three.js 0.188+, MeshLambertMaterial still reads scene.environment (PMREM) inside
  // lights_fragment_maps even when envMap === null. Strip that IBL lookup strictly on the arm
  // skin shader so SkinnedMesh lighting depends only on direct scene lights + ambient/hemi.
  mat.customProgramCacheKey = () => 'arm-matte-no-ibl-v1';
  mat.onBeforeCompile = (shader) => {
    const chunk = THREE.ShaderChunk.lights_fragment_maps;
    if (chunk && shader.fragmentShader.includes('#include <lights_fragment_maps>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_maps>',
        chunk.replace('irradiance += getIBLIrradiance( geometryNormal );', '/* arm-no-ibl */'),
      );
    }
  };

  return mat;
}

/**
 * Inspects Arm.glb hierarchy, disables castShadow/receiveShadow on arm meshes, prevents skinned
 * frustum popping, converts skin PBR material to matte MeshLambertMaterial backed by a CPU
 * CanvasTexture (eliminating iOS Safari ImageBitmap/PMREM black-arm bugs), saves rest-pose
 * quaternions, and creates sockets parented inside Item_Socket / Hand_Wrist.
 */
export function setupArmRigFromGltf(
  rawArm: THREE.Group,
  maxAnisotropy = 4,
  overrideSkinMap: THREE.Texture | null = null,
): LoadedArmRig {
  const safeAniso = Math.max(1, Math.min(4, Math.floor(maxAnisotropy) || 1));

  const root = new THREE.Group();
  root.position.set(ARM_VIEWMODEL_TRANSFORM.posX, ARM_VIEWMODEL_TRANSFORM.posY, ARM_VIEWMODEL_TRANSFORM.posZ);
  root.rotation.set(
    ARM_VIEWMODEL_TRANSFORM.rotXDeg * DEG,
    ARM_VIEWMODEL_TRANSFORM.rotYDeg * DEG,
    ARM_VIEWMODEL_TRANSFORM.rotZDeg * DEG,
    'YXZ',
  );
  root.scale.setScalar(ARM_VIEWMODEL_TRANSFORM.scale);
  root.add(rawArm);

  // Strictly ignore any embedded GLB animations (never create an AnimationMixer)
  // and explicitly reset every skeleton to its neutral bind/rest pose before reading rest quaternions.
  rawArm.traverse((child) => {
    const skinned = child as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh && skinned.skeleton) {
      skinned.skeleton.pose();
    }
  });
  rawArm.updateMatrixWorld(true);

  const bones: ArmBoneMap = {};
  const restQuats: Record<string, THREE.Quaternion> = {};
  const boneList: string[] = [];

  rawArm.traverse((child) => {
    if (child.name) {
      bones[child.name] = child;
      restQuats[child.name] = child.quaternion.clone();
      boneList.push(child.name);
    }

    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = false; // never block the flashlight's own beam!
      // Disable shadow-map receiving on first-person SkinnedMesh to prevent iOS Metal blackout/acne
      mesh.receiveShadow = false;
      // Avoid accidental clipping/culling when forearm bends near viewport edges
      mesh.frustumCulled = false;

      if (mesh.material) {
        const convertMat = (m: THREE.Material): THREE.Material => {
          const std = m as THREE.MeshStandardMaterial;
          const next = createSafeArmSkinMaterial(m, safeAniso, overrideSkinMap);
          if (m !== next) {
            const unusedMaps = [
              overrideSkinMap ? std.map : null,
              std.normalMap,
              std.roughnessMap,
              std.metalnessMap,
              std.aoMap,
              std.emissiveMap,
            ];
            for (const tex of unusedMaps) {
              if (tex && tex !== next.map) {
                releaseTextureAndBitmap(tex);
              }
            }
            m.dispose();
          }
          return next;
        };

        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(convertMat)
          : convertMat(mesh.material);
      }

      // Drop any tangent attribute so shaders never enable USE_TANGENT on the skinned arm
      if (mesh.geometry && mesh.geometry.getAttribute('tangent')) {
        mesh.geometry.deleteAttribute('tangent');
      }
    }
  });

  // Log complete hierarchy once for clear skeleton inspection
  console.info('[ArmRig] Loaded skeleton nodes:', boneList);

  const handWrist = bones['Hand_Wrist'] ?? bones['RightHand'] ?? bones['Hand'] ?? null;
  let itemSocket = bones['Item_Socket'] ?? null;
  if (!itemSocket) {
    itemSocket = new THREE.Group();
    itemSocket.name = 'Item_Socket_Fallback';
    if (handWrist) {
      itemSocket.position.set(-0.003, -0.032, -0.062);
      handWrist.add(itemSocket);
    } else {
      rawArm.add(itemSocket);
    }
  }

  const flashlightSocket = new THREE.Group();
  flashlightSocket.name = 'Flashlight_Socket';
  itemSocket.add(flashlightSocket);

  // Separate knife socket directly under Hand_Wrist so flashlightSocket remains 100% untouched
  const knifeSocket = new THREE.Group();
  knifeSocket.name = 'Knife_Socket';
  if (handWrist) {
    handWrist.add(knifeSocket);
  } else {
    itemSocket.add(knifeSocket);
  }

  // Separate pistol socket directly under Hand_Wrist (never affects flashlightSocket or knifeSocket)
  const pistolSocket = new THREE.Group();
  pistolSocket.name = 'Pistol_Socket';
  if (handWrist) {
    handWrist.add(pistolSocket);
  } else {
    itemSocket.add(pistolSocket);
  }

  const wristBaseQuat = new THREE.Quaternion();
  const twistBaseQuat = new THREE.Quaternion();

  const applyGripPreset = (preset: ArmGripPreset): void => {
    const pose = GRIP_PRESETS[preset];

    const forearmBone = bones['Arm_Forearm'];
    const forearmTwistBone = bones['Arm_Forearm_Twist'];
    setEulerDeg(forearmBone, forearmBone ? restQuats[forearmBone.name] : undefined, pose.forearm ?? [0, 0, 0]);
    setEulerDeg(
      forearmTwistBone,
      forearmTwistBone ? restQuats[forearmTwistBone.name] : undefined,
      pose.forearmTwist ?? [0, 0, 0],
    );
    setEulerDeg(handWrist ?? undefined, handWrist ? restQuats[handWrist.name] : undefined, pose.wrist);
    if (handWrist) wristBaseQuat.copy(handWrist.quaternion);
    if (forearmTwistBone) twistBaseQuat.copy(forearmTwistBone.quaternion);

    const applyFinger = (prefix: string, angles: FingerGripAngles) => {
      setEulerDeg(bones[`${prefix}_01`], restQuats[`${prefix}_01`], angles.j1);
      setEulerDeg(bones[`${prefix}_02`], restQuats[`${prefix}_02`], angles.j2);
      setEulerDeg(bones[`${prefix}_03`], restQuats[`${prefix}_03`], angles.j3);
    };

    applyFinger('Thumb', pose.thumb);
    applyFinger('Index', pose.index);
    applyFinger('Middle', pose.middle);
    applyFinger('Ring', pose.ring);
    applyFinger('Pinky', pose.pinky);

    if (preset === 'flashlight') {
      flashlightSocket.position.set(pose.socketPos[0], pose.socketPos[1], pose.socketPos[2]);
      flashlightSocket.rotation.set(
        pose.socketRotDeg[0] * DEG,
        pose.socketRotDeg[1] * DEG,
        pose.socketRotDeg[2] * DEG,
        'YXZ',
      );
      flashlightSocket.scale.setScalar(pose.socketScale);
    } else if (preset === 'knife') {
      knifeSocket.position.set(pose.socketPos[0], pose.socketPos[1], pose.socketPos[2]);
      knifeSocket.rotation.set(
        pose.socketRotDeg[0] * DEG,
        pose.socketRotDeg[1] * DEG,
        pose.socketRotDeg[2] * DEG,
        'YXZ',
      );
      knifeSocket.scale.setScalar(pose.socketScale);
    } else {
      // Position inside palm cavity, then align pistolSocket axes EXACTLY to camera/handAnchor frame
      // (+X right, +Y up, -Z forward toward crosshair) so mounted Glock17 never twists sideways or backward!
      pistolSocket.position.set(pose.socketPos[0], pose.socketPos[1], pose.socketPos[2]);
      pistolSocket.scale.setScalar(pose.socketScale);
      const savedRootPos = root.position.clone();
      const savedRootQuat = root.quaternion.clone();
      const savedRootScale = root.scale.clone();
      root.position.set(
        PISTOL_VIEWMODEL_TRANSFORM.posX,
        PISTOL_VIEWMODEL_TRANSFORM.posY,
        PISTOL_VIEWMODEL_TRANSFORM.posZ,
      );
      root.rotation.set(
        PISTOL_VIEWMODEL_TRANSFORM.rotXDeg * DEG,
        PISTOL_VIEWMODEL_TRANSFORM.rotYDeg * DEG,
        PISTOL_VIEWMODEL_TRANSFORM.rotZDeg * DEG,
        'YXZ',
      );
      root.scale.setScalar(PISTOL_VIEWMODEL_TRANSFORM.scale);
      root.updateMatrixWorld(true);
      const parentObj = pistolSocket.parent;
      const anchorObj = root.parent;
      if (parentObj && anchorObj) {
        const parentWorldQ = new THREE.Quaternion();
        const anchorWorldQ = new THREE.Quaternion();
        parentObj.getWorldQuaternion(parentWorldQ);
        anchorObj.getWorldQuaternion(anchorWorldQ);
        pistolSocket.quaternion.copy(parentWorldQ).invert().multiply(anchorWorldQ);
      } else {
        pistolSocket.rotation.set(0, 0, 0);
      }
      root.position.copy(savedRootPos);
      root.quaternion.copy(savedRootQuat);
      root.scale.copy(savedRootScale);
      root.updateMatrixWorld(true);
    }
  };

  const setAttackBoneOffsets = (wristDeltaDeg: [number, number, number], twistDeltaDeg: number): void => {
    const forearmTwistBone = bones['Arm_Forearm_Twist'];
    if (handWrist) {
      if (wristDeltaDeg[0] === 0 && wristDeltaDeg[1] === 0 && wristDeltaDeg[2] === 0) {
        handWrist.quaternion.copy(wristBaseQuat);
      } else {
        setEulerDeg(handWrist, wristBaseQuat, wristDeltaDeg);
      }
    }
    if (forearmTwistBone) {
      if (twistDeltaDeg === 0) {
        forearmTwistBone.quaternion.copy(twistBaseQuat);
      } else {
        setEulerDeg(forearmTwistBone, twistBaseQuat, [0, 0, twistDeltaDeg]);
      }
    }
  };

  applyGripPreset('flashlight');

  const dispose = () => {
    rawArm.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return {
    root,
    model: rawArm,
    bones,
    boneList,
    handWrist,
    itemSocket,
    flashlightSocket,
    knifeSocket,
    pistolSocket,
    applyGripPreset,
    setAttackBoneOffsets,
    dispose,
  };
}
