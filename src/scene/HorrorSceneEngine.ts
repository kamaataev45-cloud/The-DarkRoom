import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { buildApartment, BuiltApartment } from './apartmentBuilder';
import { computeMovementDelta, detectApartmentZone, resolvePlayerCollisions } from './collision';
import { HorrorAudioEngine } from './audio';
import { computeNextScareIntervalSeconds, didCrossFootstepTrough } from './audioMath';
import {
  decodeArmCanvasTexture,
  extractGlbBaseColorImage,
  getArmViewmodelTransform,
  getKnifeViewmodelTransform,
  getPistolViewmodelTransform,
  LoadedArmRig,
  setupArmRigFromGltf,
} from './armRig';
import {
  computeCloseWallLightGain,
  measureHandWallProximity,
  PULLBACK_MAX_OFFSET,
  PULLBACK_MAX_ROT_DEG,
} from './wallPullback';
import {
  computeNormalizedModelTransform,
  isGlbMagicHeader,
  stepFlashlightBattery,
  TARGET_FLASHLIGHT_MAX_DIM,
} from './flashlightLogic';
import {
  buildUrgentKnockOffsets,
  canInteractWithEntranceDoor,
  computeEntranceDoorObb,
  computeKnockShakeStrength,
  DOOR_ANIM_DURATION,
  DOOR_OPEN_ANGLE,
  DOOR_UNLOCK_SECONDS,
  easeInOutCubic,
  ENTRANCE_DOOR_SPEC,
} from './entranceDoorLogic';
import { createKeyAssetLibrary, KeyModelParts } from './keyBuilder';
import {
  beginEquipSwap,
  canSelectInventorySlot,
  canShowKnifePickup,
  createInitialEquipSwapState,
  EquipSwapState,
  InventorySlotIndex,
  KNIFE_TABLE_PLACEMENT,
  SLOT_FLASHLIGHT,
  SLOT_KNIFE,
  SLOT_NONE,
  SLOT_PISTOL,
  stepEquipSwap,
} from './inventoryLogic';
import {
  canShowPistolPickup,
  classifyHitSurface,
  createInitialPistolRecoilState,
  filterPistolRootMotionTracks,
  computeMuzzleFlashLightIntensity,
  computeMuzzleFlashVisual,
  MUZZLE_FLASH_DURATION_SEC,
  MUZZLE_LIGHT_COLOR,
  MUZZLE_LIGHT_DECAY,
  MUZZLE_LIGHT_DISTANCE,
  MUZZLE_LIGHT_DURATION_SEC,
  MUZZLE_LIGHT_PEAK_INTENSITY,
  PISTOL_BED_PLACEMENT,
  PISTOL_DAMAGE,
  PISTOL_RAY_MAX_DIST,
  PistolRecoilState,
  stepPistolRecoil,
  triggerPistolRecoil,
} from './pistolLogic';
import {
  BallisticsVfxSystem,
  createBallisticsVfxSystem,
  createMuzzleFlashRig,
  MuzzleFlashRig,
} from './ballistics';
import { createPipeGasVfxSystem, PipeGasVfxSystem } from './pipeGas';
import {
  classifyPressurizedUnitId,
  createPressurizedHitTracker,
  GAS_JET_DURATION_SEC,
  GAS_MAX_SHOTS_PER_UNIT,
  PressurizedHitTracker,
  registerPressurizedHit,
} from './pipeGasLogic';
import {
  beginPeepholeSession,
  canShowPeepholeButton,
  clampPeepholePan,
  createPeepholeEventState,
  endPeepholeSession,
  openKnocksPeepholeWindow,
  PEEPHOLE_FOV_DEG,
  PEEPHOLE_OUTWARD_OFFSET_M,
  PeepholeEventState,
  stepPeepholeEvent,
} from './peepholeLogic';
import { createPeepholeShadowsRig, PeepholeShadowsRig } from './peepholeShadows';
import {
  beginKnifeAttack,
  cancelKnifeAttack,
  createInitialKnifeAttackState,
  KnifeAttackState,
  stepKnifeAttack,
} from './knifeAttack';
import {
  canCollectKey,
  getWallNailTransform,
  isPlayerOnKeyFloor,
  KEY_PLACEMENTS,
  KeyPlacementSpec,
  TOTAL_KEYS,
} from './keyLogic';
import {
  canShowHeadlampPickup,
  HEADLAMP_NAIL_SPEC,
  stepHeadlampBattery,
} from './headlampLogic';
import {
  canShowChargerInteract,
  CHARGER_CHARGE_DURATION_SEC,
  CHARGER_HINT_DURATION_SEC,
  CHARGER_LED_GREEN,
  CHARGER_LED_RED,
  CHARGER_SPEC,
  ChargerState,
  ChargeTarget,
  createInitialChargerState,
  shouldTriggerChargerHint,
  stepChargerState,
} from './chargerLogic';
import { buildColliders, CANDLE_PLACEMENTS, EYE_HEIGHT, PLAYER_RADIUS, PLAYER_SPAWN } from './layout';
import { createProceduralTextures, TextureBundle } from './textures';
import {
  applyBulletImpulse,
  canShowCandleRelight,
  CardboardScrapState,
  createCardboardScrapPool,
  createDynamicPropState,
  DynamicPropState,
  resetDynamicPropToSpawn,
  resolveDynamicPropPairCollision,
  spawnCardboardScrapBurst,
  spawnFragileShardBurst,
  stepCardboardScrapPool,
  stepDynamicProp,
  stepFragileShardPool,
} from './propPhysics';
import { CandleRig } from './props';
import {
  ColliderBox,
  DEFAULT_FLASHLIGHT_CALIBRATION,
  FlashlightCalibration,
  ModelSourceKind,
  SceneHudSnapshot,
  ZONE_LABELS,
} from './types';
import {
  buildStairwell,
  buildStairwellColliders,
  BuiltStairwell,
  sampleStairwellCeilingY,
  sampleStairwellGroundY,
} from '../stairwell';
import { buildWheelchairAndBloodTrail, BuiltWheelchairScene } from './wheelchairBuilder';
import { buildDetailedExitDoor, BuiltExitDoorScene } from './exitDoorBuilder';
import {
  clampCeilingWithOverheadColliders,
  clampPlayerHealth,
  computeEffectiveMoveSpeed,
  computeRunningArmMotion,
  createInitialJumpState,
  createInitialStaminaState,
  FURNITURE_STEP_FORGIVENESS,
  PLAYER_MAX_HEALTH,
  resolveVerticalSupportTransition,
  sampleFurnitureSupportY,
  STAMINA_MAX,
  stepPlayerJump,
  stepPlayerStamina,
  tryStartJump,
} from './playerLogic';

// Pre-allocated scratch math helpers outside the render loop (zero GC)
const _targetWorldPos = new THREE.Vector3();
const _forwardVec = new THREE.Vector3();
const _camQuat = new THREE.Quaternion();
const _swayQuat = new THREE.Quaternion();
const _lensQuat = new THREE.Quaternion();
const _armBaseQuat = new THREE.Quaternion();
const _pullDeltaQuat = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _armBaseEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _pullEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _attackQuat = new THREE.Quaternion();
const _attackEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _handFillOffset = new THREE.Vector3(-0.10, 0.18, -0.14);
const _tmpLightWorldPos = new THREE.Vector3();
const _headlampPos = new THREE.Vector3();
const _headlampUp = new THREE.Vector3();
const _headlampDir = new THREE.Vector3();
const _centerNdc = new THREE.Vector2(0, 0);
const _downDir = new THREE.Vector3(0, -1, 0);
const _hitNormalWorld = new THREE.Vector3();
const _gasJetDir = new THREE.Vector3();
const _peepInnerWorld = new THREE.Vector3();
const _peepOuterWorld = new THREE.Vector3();
const _peepProjVec = new THREE.Vector3();
const _peepCamFwd = new THREE.Vector3();
const _peepDefaultInnerLocal = new THREE.Vector3(-0.52, 1.56, -0.058);
const _peepDefaultOuterLocal = new THREE.Vector3(-0.52, 1.56, 0.055);
const _normalMat3 = new THREE.Matrix3();
const _muzzleWorldPos = new THREE.Vector3();
const _bedRayOrigin = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _tiltQuat = new THREE.Quaternion();
const _handRunOffset = new THREE.Vector3();

const ZERO_VEC3: [number, number, number] = [0, 0, 0];
const DEG_TO_RAD = Math.PI / 180;
const MOVE_SPEED = 2.05; // m/s deliberate tense walking pace
const MAX_PITCH = 1.15; // ~66 deg up/down
const FLASHLIGHT_MAX_INTENSITY = 20;
const FLASHLIGHT_SPILL_INTENSITY = 2.0;
const HEADLAMP_MAX_INTENSITY = 11.5;
const ARM_HELD_FLASHLIGHT_MAX_DIM = 0.188;

const STAIRWELL_FLOOR_Y: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: -6.0,
  2: -3.0,
  3: 0.0,
  4: 3.0,
  5: 6.0,
};

function bucketStairwellColliders(all: ColliderBox[]): Record<1 | 2 | 3 | 4 | 5, ColliderBox[]> {
  const buckets: Record<1 | 2 | 3 | 4 | 5, ColliderBox[]> = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  for (let i = 0; i < all.length; i++) {
    const col = all[i];
    const minY = col.minY ?? -Infinity;
    const maxY = col.maxY ?? Infinity;
    ([1, 2, 3, 4, 5] as const).forEach((f) => {
      const fy = STAIRWELL_FLOOR_Y[f];
      const bandMin = f === 1 ? fy - 2.0 : fy - 1.1;
      const bandMax = fy + 3.1;
      if (minY <= bandMax && maxY >= bandMin) {
        buckets[f].push(col);
      }
    });
  }
  return buckets;
}

function finalizeStaticMeshBounds(root: THREE.Object3D): void {
  root.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.frustumCulled = true;
      if (mesh.geometry) {
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      }
    }
  });
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function detectIsMobile(): boolean {
  try {
    if (typeof navigator !== 'undefined') {
      if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)) return true;
      if (navigator.maxTouchPoints > 1 && /Macintosh/i.test(navigator.userAgent)) return true;
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      if (window.matchMedia('(pointer: coarse)').matches) return true;
    }
  } catch {
    // Fallback desktop
  }
  return false;
}

function collectAndInitAllSceneTextures(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  extraTextures: THREE.Texture[],
): void {
  const seen = new Set<THREE.Texture>();
  const initOne = (tex: THREE.Texture | null | undefined) => {
    if (!tex || seen.has(tex)) return;
    seen.add(tex);
    renderer.initTexture(tex);
  };
  for (let i = 0; i < extraTextures.length; i++) {
    initOne(extraTextures[i]);
  }
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as unknown as Record<string, THREE.Texture | undefined>;
      initOne(m.map);
      initOne(m.bumpMap);
      initOne(m.normalMap);
      initOne(m.roughnessMap);
      initOne(m.metalnessMap);
      initOne(m.emissiveMap);
      initOne(m.alphaMap);
    }
  });
}

const GLB_TEX_SLOTS = [
  'map',
  'bumpMap',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'lightMap',
] as const;

function closeImageBitmapSafe(img: unknown): void {
  if (img && typeof img === 'object' && 'close' in img && typeof (img as ImageBitmap).close === 'function') {
    try {
      (img as ImageBitmap).close();
    } catch {
      // Already closed or unsupported
    }
  }
}

/**
 * Replaces any MeshPhysicalMaterial with transmission > 0 (e.g. AR_Coated_Glass_Lens
 * in flashlight.glb) with a lightweight glossy MeshStandardMaterial so Three.js never
 * allocates a full-screen transmissionRenderTarget or renders the scene twice per frame.
 */
function replaceTransmissiveMaterials(root: THREE.Object3D): number {
  const replaced = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  const toDispose = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const isArr = Array.isArray(mesh.material);
    const mats: THREE.Material[] = isArr ? (mesh.material as THREE.Material[]) : [mesh.material as THREE.Material];
    let changed = false;

    const nextMats = mats.map((m) => {
      const cached = replaced.get(m);
      if (cached) {
        changed = true;
        return cached;
      }
      const phys = m as THREE.MeshPhysicalMaterial;
      if (typeof phys.transmission === 'number' && phys.transmission > 0) {
        const glass = new THREE.MeshStandardMaterial({
          name: m.name,
          color: 0xdbeafe,
          transparent: true,
          opacity: 0.22,
          roughness: 0.08,
          metalness: 0.15,
          depthWrite: false,
          side: m.side,
          envMapIntensity: 0.75,
        });
        replaced.set(m, glass);
        toDispose.add(m);
        changed = true;
        return glass;
      }
      return m;
    });

    if (changed) {
      mesh.material = isArr ? nextMats : nextMats[0];
    }
  });

  toDispose.forEach((m) => m.dispose());
  return toDispose.size;
}

/**
 * Runtime VRAM safeguard: ensures no texture on a parsed GLB exceeds maxAlbedo
 * (for map/emissiveMap) or maxPbr (for normal/roughness/metalness/bump/ao maps).
 * Oversized images are downscaled onto a CanvasTexture and the old GPU texture &
 * ImageBitmap are immediately freed.
 */
function capGlbTextures(root: THREE.Object3D, maxAlbedo: number, maxPbr: number): number {
  if (typeof document === 'undefined') return 0;

  const limitByTex = new Map<THREE.Texture, number>();
  const refsByTex = new Map<THREE.Texture, Array<{ mat: Record<string, unknown>; slot: string }>>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const mat = mats[i] as unknown as Record<string, unknown>;
      for (let s = 0; s < GLB_TEX_SLOTS.length; s++) {
        const slot = GLB_TEX_SLOTS[s];
        const tex = mat[slot] as THREE.Texture | null | undefined;
        if (!tex || !tex.isTexture) continue;
        const limit = slot === 'map' || slot === 'emissiveMap' ? maxAlbedo : maxPbr;
        const prev = limitByTex.get(tex);
        if (prev === undefined || limit > prev) {
          limitByTex.set(tex, limit);
        }
        let refs = refsByTex.get(tex);
        if (!refs) {
          refs = [];
          refsByTex.set(tex, refs);
        }
        refs.push({ mat, slot });
      }
    }
  });

  let downscaledCount = 0;
  limitByTex.forEach((maxDim, oldTex) => {
    const img = oldTex.image as (CanvasImageSource & { width?: number; height?: number }) | null | undefined;
    if (!img) return;
    const srcW = Number(img.width) || 0;
    const srcH = Number(img.height) || 0;
    const longSide = Math.max(srcW, srcH);
    if (longSide <= maxDim || srcW <= 0 || srcH <= 0) return;

    const scale = maxDim / longSide;
    const dstW = Math.max(1, Math.round(srcW * scale));
    const dstH = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = dstW;
    canvas.height = dstH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, dstW, dstH);

    const nextTex = new THREE.CanvasTexture(canvas);
    nextTex.colorSpace = oldTex.colorSpace;
    nextTex.wrapS = oldTex.wrapS;
    nextTex.wrapT = oldTex.wrapT;
    nextTex.flipY = oldTex.flipY;
    nextTex.repeat.copy(oldTex.repeat);
    nextTex.offset.copy(oldTex.offset);
    nextTex.center.copy(oldTex.center);
    nextTex.rotation = oldTex.rotation;
    nextTex.minFilter = oldTex.minFilter;
    nextTex.magFilter = oldTex.magFilter;
    nextTex.anisotropy = oldTex.anisotropy;
    nextTex.generateMipmaps = oldTex.generateMipmaps;
    nextTex.needsUpdate = true;

    const refs = refsByTex.get(oldTex);
    if (refs) {
      for (let i = 0; i < refs.length; i++) {
        refs[i].mat[refs[i].slot] = nextTex;
      }
    }

    oldTex.dispose();
    closeImageBitmapSafe(img);
    downscaledCount++;
  });

  return downscaledCount;
}

export class HorrorSceneEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: SceneHudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: TextureBundle | null = null;
  private apartment: BuiltApartment | null = null;
  private stairwell: BuiltStairwell | null = null;
  private audio = new HorrorAudioEngine();
  private apartmentColliders: ColliderBox[] = buildColliders();
  private stairwellCollidersByFloor: Record<1 | 2 | 3 | 4 | 5, ColliderBox[]> = {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
  };
  private activeColliders: ColliderBox[] = [];
  private lastActiveColliderKey = '';
  private apartmentInteriorVisible = true;
  private stairwellVisible = false;
  private isSoftwareGl: boolean;
  private isMobile: boolean;
  private lastHudSnapshot: SceneHudSnapshot | null = null;

  // Player state
  private playerX = PLAYER_SPAWN.x;
  private playerY = 0;
  private playerZ = PLAYER_SPAWN.z;
  private jumpState = createInitialJumpState();
  private health = PLAYER_MAX_HEALTH;
  private readonly maxHealth = PLAYER_MAX_HEALTH;
  private yaw = PLAYER_SPAWN.yaw;
  private pitch = PLAYER_SPAWN.pitch;
  private moveInputX = 0;
  private moveInputY = 0;
  private sprintInputActive = false;
  private sprintFactor = 0;
  private runStridePhase = 0;
  private staminaState = createInitialStaminaState();
  private isActivelySprinting = false;
  private walkPhase = 0;
  private footstepSide: -1 | 1 = 1;
  private scareTimerSeconds = computeNextScareIntervalSeconds();
  private lookVelYaw = 0;
  private lookVelPitch = 0;
  private keysPressed = new Set<string>();

  // Flashlight & rigged first-person hand (Arm.glb + Flashlight.glb, no procedural placeholder)
  private handAnchor = new THREE.Group();
  private modelPivot = new THREE.Group();
  private armRig: LoadedArmRig | null = null;
  private armLoaded = false;
  private flashlightLoaded = false;
  private flashlightSource: ModelSourceKind = 'loading';
  private flashlightName = 'Поиск flashlight.glb…';
  private customGlbObject: THREE.Group | null = null;
  private activeObjectUrl: string | null = null;
  private spotLight: THREE.SpotLight;
  private spotSpillLight: THREE.SpotLight;
  private spotTarget = new THREE.Object3D();
  private handFillLight: THREE.PointLight;
  private smoothedBeamDir = new THREE.Vector3(0, 0, -1);
  private smoothedBeamPos = new THREE.Vector3();
  private wallPullback = 0;
  private flashlightOn = true;
  private battery = 100;
  private isLowFlickering = false;
  private calibration: FlashlightCalibration = { ...DEFAULT_FLASHLIGHT_CALIBRATION };

  // Model status
  private modelSource: ModelSourceKind = 'loading';
  private modelName = 'Загрузка 3D-моделей…';
  private loadNotice: string | null = null;
  private loadStage = 'Инициализация...';
  private loadProgress = 5;
  private sceneReady = false;
  private gameplayStarted = false;
  private initStarted = false;
  private loopStarted = false;
  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private elapsedSeconds = 0;
  private lastHudPushMs = 0;
  private currentZone = detectApartmentZone(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
  private contextLost = false;

  // Collectible keys state (4 keys placed in current apartment out of TOTAL_KEYS = 10)
  private keyAssets: KeyModelParts | null = null;
  private keyItems: Array<{ spec: KeyPlacementSpec; mesh: THREE.Group; collected: boolean }> = [];
  private wheelchairScene: BuiltWheelchairScene | null = null;
  private exitDoorScene: BuiltExitDoorScene | null = null;
  private prefetchedRawAssets = new Map<string, Promise<ArrayBuffer | null>>();
  private keysCollected = 0;
  private keyToastId = 0;

  // Entrance door 7-minute story sequence & smooth animation state
  private entranceDoorColliderIndex = -1;
  private entranceDoorEventTriggered = false;
  private entranceDoorUnlocked = false;
  private entranceDoorOpen = false;
  private entranceDoorAngle = 0;
  private entranceDoorAnimStartAngle = 0;
  private entranceDoorAnimTargetAngle = 0;
  private entranceDoorAnimElapsed = DOOR_ANIM_DURATION;
  private entranceDoorAnimating = false;
  private pendingKnockTimes: number[] = [];
  private entranceDoorUnlockTime = Infinity;
  private knockShakeImpulse = 0;
  private showDoorInteract = false;

  // Knife prop, pickup, 5-slot inventory & equip-swap arm animation state
  private tableKnifeObject: THREE.Group | null = null;
  private heldKnifeObject: THREE.Group | null = null;
  private hasKnife = false;
  private showKnifePickup = false;
  private equipSwap: EquipSwapState = createInitialEquipSwapState(SLOT_FLASHLIGHT);
  private knifeAttack: KnifeAttackState = createInitialKnifeAttackState();

  // Headlamp (HeadLamp.glb hanging on Floor 5 nail; NO 3D model attached to camera after pickup!)
  private headlampWallObject: THREE.Group | null = null;
  private headlampLoaded = false;
  private hasHeadlamp = false;
  private headlampOn = false;
  private headlampBattery = 100;
  private showHeadlampPickup = false;
  private headlampSpot: THREE.SpotLight;
  private headlampTarget = new THREE.Object3D();

  // Floor 5 wall charging station (Char.glb inside floorGroups[5], zero new PointLights!)
  private dynamicProps: Array<{
    state: DynamicPropState;
    obj: THREE.Object3D;
    candleLight?: THREE.PointLight;
    lightLocalOffset?: THREE.Vector3;
    colliderBucket: 'apartment' | 'floor5';
    candleRig?: CandleRig;
    candleIndex?: number;
    isLit?: boolean;
    isDisplaced?: boolean;
    spawnPos?: THREE.Vector3;
    spawnQuat?: THREE.Quaternion;
    spawnLightPos?: THREE.Vector3;
  }> = [];
  private dynamicPropsById = new Map<string, number>();
  private candleLitFlags: boolean[] = [];
  private showCandleRelight = false;
  private relightTargetIdx = -1;
  private cardboardScrapGroup = new THREE.Group();
  private cardboardScrapMeshes: THREE.Mesh[] = [];
  private cardboardScrapStates: CardboardScrapState[] = createCardboardScrapPool(24);
  private cardboardScrapActive = false;
  private glassShardGroup = new THREE.Group();
  private glassShardMeshes: THREE.Mesh[] = [];
  private glassShardStates: CardboardScrapState[] = createCardboardScrapPool(24);
  private glassShardActive = false;
  private ceramicShardGroup = new THREE.Group();
  private ceramicShardMeshes: THREE.Mesh[] = [];
  private ceramicShardStates: CardboardScrapState[] = createCardboardScrapPool(20);
  private ceramicShardActive = false;
  private chargerObject: THREE.Group | null = null;
  private chargerLedMaterial: THREE.MeshStandardMaterial | null = null;
  private chargerLoaded = false;
  private chargerState: ChargerState = createInitialChargerState();
  private showChargerInteract = false;
  private showChargerHint = false;
  private chargerDisplaySeconds = 0;

  // Glock 17 pistol (world bed pickup + animated held view-model + muzzle flash + ballistics)
  private worldPistolObject: THREE.Group | null = null;
  private heldPistolObject: THREE.Group | null = null;
  private pistolRawRoot: THREE.Group | null = null;
  private pistolMixer: THREE.AnimationMixer | null = null;
  private pistolFireAction: THREE.AnimationAction | null = null;
  private pistolSpentCasingNode: THREE.Object3D | null = null;
  private pistolLoaded = false;
  private hasPistol = false;
  private showPistolPickup = false;
  private pistolRecoil: PistolRecoilState = createInitialPistolRecoilState();
  private muzzleFlashRig: MuzzleFlashRig;
  private muzzleFlashBaseScale = 1;
  private muzzleFlashTimer = 0;
  private muzzleFlashLight: THREE.PointLight;
  private muzzleLightTimer = 0;
  private ballistics: BallisticsVfxSystem;
  private pipeGas: PipeGasVfxSystem;
  private pipeGasTracker: PressurizedHitTracker = createPressurizedHitTracker();
  private peepholeShadows: PeepholeShadowsRig;
  private peepholeEventState: PeepholeEventState = createPeepholeEventState();
  private inPeepholeMode = false;
  private settingsOpen = false;
  private peepholePanYaw = 0;
  private peepholePanPitch = 0;
  private peepholeBreathPhase = 0;
  private peepholeButtonEl: HTMLButtonElement | null = null;
  private peepholeButtonShown = false;
  private savedPeepholeFov = 66;
  private savedPeepholeCamPos = new THREE.Vector3();
  private savedPeepholeArmVisible = true;
  private lastDoorKnocksWindowOpened = false;
  private readonly shootRaycaster = new THREE.Raycaster();
  private readonly shootableMeshes: THREE.Object3D[] = [];
  private bedGroupRef: THREE.Object3D | null = null;
  private pistolClipNames: string[] = [];
  private pistolKeptTrackNames: string[] = [];
  private pistolRemovedTrackNames: string[] = [];

  // Bound event listeners
  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;
  private boundPointerUnlock: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: SceneHudSnapshot) => void,
    initialCalibration: FlashlightCalibration = DEFAULT_FLASHLIGHT_CALIBRATION,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.calibration = { ...initialCalibration };
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobile = detectIsMobile();

    // === RENDERER ===
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      precision: 'highp',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    const maxDpr = this.isMobile ? 1.15 : 1.5;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', 'horror-canvas');
    container.appendChild(canvas);

    // === SCENE & ATMOSPHERE ===
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050507);
    this.scene.fog = new THREE.FogExp2(0x050507, 0.088);

    // Low-intensity studio environment map so metals glint without illuminating dark rooms
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(roomEnv, 0.04).texture;
    if ('environmentIntensity' in this.scene) {
      (this.scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.045;
    }
    roomEnv.dispose();
    pmrem.dispose();

    // Very dim global ambient + cool/warm hemisphere fill (0.015–0.03 range)
    const ambient = new THREE.AmbientLight(0x181e29, 0.016);
    this.scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0x283447, 0x120e09, 0.024);
    this.scene.add(hemi);

    // === CAMERA (high-precision depth buffer for mobile iOS WebGL: 0.05..30m, prevents arm pullback clipping) ===
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(aspect < 0.85 ? 66 : 58, aspect, 0.05, 30);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(this.playerX, EYE_HEIGHT, this.playerZ);
    this.scene.add(this.camera);

    // === FIRST-PERSON HAND & FLASHLIGHT RIG ===
    this.scene.add(this.handAnchor);
    this.handAnchor.add(this.modelPivot);

    // Soft warm raking fill light directly in scene root (synced to handAnchor each frame; never toggles .visible)
    this.handFillLight = new THREE.PointLight(0xdcc6a6, 0.16, 1.05, 2);
    this.handFillLight.castShadow = false;
    this.handFillLight.visible = true;
    this.handFillLight.position.set(this.playerX, EYE_HEIGHT, this.playerZ);
    this.scene.add(this.handFillLight);

    this.applyCalibrationTransform();

    // === FLASHLIGHT SPOTLIGHT (only shadow caster in the entire scene! ALWAYS visible = true) ===
    this.spotLight = new THREE.SpotLight(0xfff1d6, FLASHLIGHT_MAX_INTENSITY, 18, Math.PI / 5.2, 0.48, 2);
    this.spotLight.castShadow = !this.isSoftwareGl;
    this.spotLight.visible = true;
    const shadowRes = this.isMobile ? 512 : 1024;
    this.spotLight.shadow.mapSize.width = shadowRes;
    this.spotLight.shadow.mapSize.height = shadowRes;
    this.spotLight.shadow.camera.near = 0.15;
    this.spotLight.shadow.camera.far = 16;
    this.spotLight.shadow.bias = -0.0005;
    this.spotLight.shadow.normalBias = 0.03;
    this.scene.add(this.spotLight);

    // Wide unshadowed reflector spill light (ALWAYS visible = true)
    this.spotSpillLight = new THREE.SpotLight(0xe6d2b3, FLASHLIGHT_SPILL_INTENSITY, 7.5, Math.PI / 2.7, 0.9, 2);
    this.spotSpillLight.castShadow = false;
    this.spotSpillLight.visible = true;
    this.scene.add(this.spotSpillLight);

    this.scene.add(this.spotTarget);
    this.spotLight.target = this.spotTarget;
    this.spotSpillLight.target = this.spotTarget;

    // Separate headlamp SpotLight (cool-white wide soft LED, NO shadows, ALWAYS visible = true, intensity-only)
    this.headlampSpot = new THREE.SpotLight(0xeef5ff, 0, 14.5, Math.PI / 3.3, 0.78, 2);
    this.headlampSpot.castShadow = false;
    this.headlampSpot.visible = true;
    this.headlampSpot.position.set(this.playerX, EYE_HEIGHT + 0.08, this.playerZ);
    this.scene.add(this.headlampSpot);
    this.scene.add(this.headlampTarget);
    this.headlampSpot.target = this.headlampTarget;

    // Pre-created muzzle flash PointLight directly in scene root (ALWAYS visible = true, intensity-only!)
    this.muzzleFlashLight = new THREE.PointLight(
      MUZZLE_LIGHT_COLOR,
      0,
      MUZZLE_LIGHT_DISTANCE,
      MUZZLE_LIGHT_DECAY,
    );
    this.muzzleFlashLight.castShadow = false;
    this.muzzleFlashLight.visible = true;
    this.muzzleFlashLight.position.set(this.playerX, EYE_HEIGHT, this.playerZ);
    this.scene.add(this.muzzleFlashLight);

    // Reusable bullet-hole decals & spark/dust particle pools
    this.ballistics = createBallisticsVfxSystem();
    this.scene.add(this.ballistics.group);

    // Lightweight stairwell pipe/radiator pressurized gas jet pool (0 cost when idle)
    this.pipeGas = createPipeGasVfxSystem();
    this.scene.add(this.pipeGas.group);

    // Lightweight pre-created peephole shadow planes (hidden until event fires)
    this.peepholeShadows = createPeepholeShadowsRig();
    this.scene.add(this.peepholeShadows.group);

    // Crossed-plane fiery muzzle flash attached at pistol barrel tip once Glock17.glb loads
    this.muzzleFlashRig = createMuzzleFlashRig();

    // Seed smoothed beam transform to match spawn look
    this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.camera.updateMatrixWorld();
    this.smoothedBeamPos.copy(this.camera.position);
    this.smoothedBeamDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();

    // === GLTF + LOCAL OFFLINE DRACO LOADER ===
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('./draco/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    // Bind listeners
    this.boundResize = this.handleResize.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundContextLost = this.handleContextLost.bind(this);
    this.boundContextRestored = this.handleContextRestored.bind(this);
    this.boundPointerUnlock = () => {
      this.audio.unlockAndStartAmbience();
    };

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('touchstart', this.boundPointerUnlock, { passive: true });
    window.addEventListener('pointerdown', this.boundPointerUnlock, { passive: true });
    canvas.addEventListener('webglcontextlost', this.boundContextLost);
    canvas.addEventListener('webglcontextrestored', this.boundContextRestored);

    // Emit initial snapshot immediately so React paints the loading overlay before heavy work begins
    this.pushHudSnapshot(true);
  }

  private yieldFrame(): Promise<void> {
    if (this.isSoftwareGl) {
      return new Promise((resolve) => window.setTimeout(resolve, 16));
    }
    return new Promise((resolve) => window.requestAnimationFrame(() => resolve()));
  }

  private setLoadProgress(stage: string, progress: number): void {
    this.loadStage = stage;
    this.loadProgress = Math.max(0, Math.min(100, Math.round(progress)));
    this.pushHudSnapshot(true);
  }

  /**
   * Staged async initialization:
   *  1) Apartment textures, geometry, candles & collectible brass keys
   *  2) 5-story stairwell textures, geometry, poolLights & colliders
   *  3) All 6 .glb models via Promise.allSettled (zero background loads after loading screen)
   *  4) Single full-scene GPU pre-warm (all floors, armRig, flashlight, heldKnife, HeadLamp, Char)
   *     via initTexture + compileAsync + 2 rAF-separated technical renders
   *  5) Restore spawn visibility, start rAF loop under overlay, wait 5 settle frames, reveal gameplay
   */
  public async init(): Promise<void> {
    if (this.initStarted || this.disposed) return;
    this.initStarted = true;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    // Kick off background fetch for ALL 6 .glb models & 2 .mp3 SFX immediately during loading screen
    this.prefetchAllDefaultAssets();

    // Stage 1: Apartment procedural textures & geometry
    this.setLoadProgress('Генерация квартиры...', 12);
    await this.yieldFrame();
    if (this.disposed) return;

    this.textures = createProceduralTextures(maxAniso);
    const apartment = buildApartment(this.textures, maxAniso);
    this.apartment = apartment;
    this.scene.add(apartment.root);
    apartment.root.updateMatrixWorld(true);
    // Hoist ALL apartment candle PointLights directly into scene root so hiding interiorGroup NEVER toggles lights!
    for (let i = 0; i < apartment.candles.length; i++) {
      const candleLight = apartment.candles[i].light;
      candleLight.getWorldPosition(_tmpLightWorldPos);
      candleLight.parent?.remove(candleLight);
      candleLight.position.copy(_tmpLightWorldPos);
      candleLight.castShadow = false;
      candleLight.visible = true;
      this.scene.add(candleLight);
    }

    // === COLLECTIBLE ANTIQUE BRASS KEYS (6 placed: 4 apartment + 2 stairwell, TOTAL_KEYS = 10) ===
    const keyAssets = createKeyAssetLibrary();
    this.keyAssets = keyAssets;
    const mountKey = (spec: KeyPlacementSpec, parent: THREE.Group) => {
      const keyMesh = keyAssets.createInstance();
      keyMesh.position.set(spec.x, spec.y, spec.z);
      if (spec.orientation === 'flat') {
        keyMesh.rotation.order = 'YXZ';
        keyMesh.rotation.set(-Math.PI / 2, spec.rotationY, 0);
      } else {
        keyMesh.rotation.set(0, spec.rotationY, 0);
        // Small iron nail on the wall holding the key ring (stays on wall after pickup)
        const nail = keyAssets.createWallNail();
        const nailXf = getWallNailTransform(spec);
        nail.position.set(nailXf.x, nailXf.y, nailXf.z);
        nail.rotation.y = nailXf.rotationY;
        finalizeStaticMeshBounds(nail);
        parent.add(nail);
      }
      finalizeStaticMeshBounds(keyMesh);
      parent.add(keyMesh);
      this.keyItems.push({ spec, mesh: keyMesh, collected: false });
    };

    for (const spec of KEY_PLACEMENTS) {
      if (spec.location !== 'stairwell') {
        mountKey(spec, apartment.interiorGroup);
      }
    }
    this.entranceDoorColliderIndex = this.apartmentColliders.findIndex((c) => c.id === ENTRANCE_DOOR_SPEC.id);

    // Stage 2: 5-story stairwell procedural textures, geometry & colliders
    this.setLoadProgress('Построение подъезда...', 32);
    await this.yieldFrame();
    if (this.disposed) return;

    const stairwell = buildStairwell(Math.min(4, maxAniso));
    this.stairwell = stairwell;
    this.scene.add(stairwell.root);
    // Mount stairwell hanging keys after static batching so they toggle with their floorGroup
    for (const spec of KEY_PLACEMENTS) {
      if (spec.location === 'stairwell' && spec.floor) {
        mountKey(spec, stairwell.floorGroups[spec.floor]);
      }
    }
    // Mount detailed abandoned wheelchair & long blood trail inside Floor 1 alcove (after static batching)
    const wheelchairScene = buildWheelchairAndBloodTrail();
    this.wheelchairScene = wheelchairScene;
    stairwell.floorGroups[1].add(wheelchairScene.root);
    // Mount detailed low-poly locked double steel exit doors & Vizit intercom on Floor 1 (after static batching)
    const exitDoorScene = buildDetailedExitDoor();
    this.exitDoorScene = exitDoorScene;
    stairwell.floorGroups[1].add(exitDoorScene.root);
    // Hoist ALL stairwell pool PointLights directly into scene root (never inside stairwellRoot/floorGroups)
    for (let i = 0; i < stairwell.poolLights.length; i++) {
      const pl = stairwell.poolLights[i];
      pl.castShadow = false;
      pl.visible = true;
      this.scene.add(pl);
    }
    this.stairwellCollidersByFloor = bucketStairwellColliders(buildStairwellColliders());
    this.registerDynamicProps(apartment, stairwell);

    // Stage 3: Load and mount ALL 6 .glb models before GPU pre-warm
    this.setLoadProgress('Загрузка 3D-моделей...', 50);
    await this.yieldFrame();
    if (this.disposed) return;

    await this.tryLoadDefaultAssets();
    if (this.disposed) return;

    // Stage 4: Single full-scene GPU pre-warm AFTER all 6 GLBs and material flags are installed
    this.setLoadProgress('Прогрев графики...', 78);
    await this.yieldFrame();
    if (this.disposed) return;

    await this.prewarmAllSceneAssets(stairwell, apartment);
    if (this.disposed) return;

    // Restore initial spawn visibility (only flashlight in hand, stairwell hidden)
    this.syncEquippedItemVisibility();
    if (this.tableKnifeObject) {
      this.tableKnifeObject.visible = !this.hasKnife;
    }
    if (this.worldPistolObject) {
      this.worldPistolObject.visible = !this.hasPistol;
    }
    if (this.headlampWallObject) {
      this.headlampWallObject.visible = !this.hasHeadlamp;
    }
    this.stairwellVisible = false;
    stairwell.root.visible = false;
    stairwell.setActiveState(false, 0);
    this.apartmentInteriorVisible = true;
    apartment.interiorGroup.visible = true;
    this.rebuildActiveColliders(false, 3, true);

    // Stage 5: Start live rAF loop under the loading screen and wait 5 settle frames
    this.setLoadProgress('Подготовка сцены...', 92);
    this.lastTimeMs = performance.now();
    this.update(0.016, this.lastTimeMs);
    this.renderer.render(this.scene, this.camera);
    this.startLoop();

    for (let i = 0; i < 5; i++) {
      if (this.disposed) return;
      await this.yieldFrame();
    }

    this.gameplayStarted = true;
    this.sceneReady = true;
    this.lastTimeMs = performance.now();
    this.setLoadProgress('Готово', 100);
  }

  private async prewarmAllSceneAssets(
    stairwell: BuiltStairwell,
    apartment: BuiltApartment,
  ): Promise<void> {
    const savedVisible = new Map<THREE.Object3D, boolean>();
    const forceShow = (obj: THREE.Object3D | null | undefined) => {
      if (!obj) return;
      if (!savedVisible.has(obj)) {
        savedVisible.set(obj, obj.visible);
      }
      obj.visible = true;
    };

    // Temporarily reveal EVERY floor, flight, interior, and all 6 GLB view-model/world objects
    forceShow(stairwell.root);
    ([1, 2, 3, 4, 5] as const).forEach((f) => forceShow(stairwell.floorGroups[f]));
    ([1, 2, 3, 4] as const).forEach((k) => forceShow(stairwell.flightGroups[k]));
    forceShow(apartment.interiorGroup);
    forceShow(this.handAnchor);
    forceShow(this.modelPivot);
    forceShow(this.armRig?.root);
    forceShow(this.customGlbObject);
    forceShow(this.heldKnifeObject);
    forceShow(this.tableKnifeObject);
    forceShow(this.heldPistolObject);
    forceShow(this.worldPistolObject);
    forceShow(this.muzzleFlashRig.group);
    forceShow(this.ballistics.group);
    for (let i = 0; i < this.ballistics.decalMeshes.length; i++) {
      forceShow(this.ballistics.decalMeshes[i]);
    }
    forceShow(this.ballistics.sparkPoints);
    forceShow(this.ballistics.dustPoints);
    forceShow(this.pipeGas.group);
    forceShow(this.pipeGas.points);
    for (let i = 0; i < this.pipeGas.ribbonGroups.length; i++) {
      forceShow(this.pipeGas.ribbonGroups[i]);
    }
    forceShow(this.peepholeShadows.group);
    forceShow(this.peepholeShadows.coverMesh);
    forceShow(this.peepholeShadows.distantMesh);
    forceShow(this.cardboardScrapGroup);
    for (let i = 0; i < this.cardboardScrapMeshes.length; i++) {
      forceShow(this.cardboardScrapMeshes[i]);
    }
    forceShow(this.glassShardGroup);
    for (let i = 0; i < this.glassShardMeshes.length; i++) {
      forceShow(this.glassShardMeshes[i]);
    }
    forceShow(this.ceramicShardGroup);
    for (let i = 0; i < this.ceramicShardMeshes.length; i++) {
      forceShow(this.ceramicShardMeshes[i]);
    }
    forceShow(this.headlampWallObject);
    forceShow(this.chargerObject);
    forceShow(this.wheelchairScene?.root);
    forceShow(this.exitDoorScene?.root);

    const savedFrustumCulled = new Map<THREE.Object3D, boolean>();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        savedFrustumCulled.set(obj, obj.frustumCulled);
        obj.frustumCulled = false;
      }
    });

    if (!this.isSoftwareGl) {
      collectAndInitAllSceneTextures(this.renderer, this.scene, stairwell.textures);
      const rendererAny = this.renderer as THREE.WebGLRenderer & {
        compileAsync?: (scene: THREE.Scene, camera: THREE.Camera) => Promise<unknown>;
      };
      if (typeof rendererAny.compileAsync === 'function') {
        await rendererAny.compileAsync(this.scene, this.camera);
      } else {
        this.renderer.compile(this.scene, this.camera);
      }
      if (!this.disposed) {
        // Two real technical renders separated by rAF ensure iOS WebGL/Metal uploads buffers & textures
        this.renderer.render(this.scene, this.camera);
        await this.yieldFrame();
      }
      if (!this.disposed) {
        this.renderer.render(this.scene, this.camera);
        await this.yieldFrame();
      }
    }

    savedFrustumCulled.forEach((orig, obj) => {
      obj.frustumCulled = orig;
    });
    savedVisible.forEach((orig, obj) => {
      obj.visible = orig;
    });
  }

  private fetchFirstValidBuffer(
    candidates: readonly string[],
    options: { cache: RequestCache; glb?: boolean; minBytes?: number; rejectHtml?: boolean },
  ): Promise<ArrayBuffer | null> {
    return (async () => {
      for (const url of candidates) {
        if (this.disposed) return null;
        try {
          const res = await fetch(url, { method: 'GET', cache: options.cache });
          if (!res.ok) continue;
          if (options.rejectHtml) {
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('text/html')) continue;
          }
          const buf = await res.arrayBuffer();
          if (this.disposed) return null;
          if (options.minBytes && buf.byteLength < options.minBytes) return null;
          if (options.glb && !isGlbMagicHeader(buf)) continue;
          return buf;
        } catch {
          // Try next candidate URL
        }
      }
      return null;
    })();
  }

  private prefetchAllDefaultAssets(): void {
    if (this.prefetchedRawAssets.size > 0) return;
    const glbCache: RequestCache = import.meta.env.DEV ? 'no-cache' : 'default';
    this.prefetchedRawAssets.set(
      'flashlight.glb',
      this.fetchFirstValidBuffer(['./flashlight.glb', '/flashlight.glb'], { cache: glbCache, glb: true }),
    );
    this.prefetchedRawAssets.set(
      'arm.glb',
      this.fetchFirstValidBuffer(['./arm.glb', '/arm.glb'], { cache: glbCache, glb: true }),
    );
    this.prefetchedRawAssets.set(
      'knife.glb',
      this.fetchFirstValidBuffer(['./knife.glb', '/knife.glb'], { cache: glbCache, glb: true }),
    );
    this.prefetchedRawAssets.set(
      'HeadLamp.glb',
      this.fetchFirstValidBuffer(['./HeadLamp.glb', '/HeadLamp.glb', './headlamp.glb', '/headlamp.glb'], { cache: glbCache, glb: true }),
    );
    this.prefetchedRawAssets.set(
      'Char.glb',
      this.fetchFirstValidBuffer(['./Char.glb', '/Char.glb'], { cache: glbCache, glb: true }),
    );
    this.prefetchedRawAssets.set(
      'Glock17.glb',
      this.fetchFirstValidBuffer(['./Glock17.glb', '/Glock17.glb', './glock17.glb', '/glock17.glb'], { cache: glbCache, glb: true }),
    );
    this.prefetchedRawAssets.set(
      'Panting.mp3',
      this.fetchFirstValidBuffer(['./sfx/Panting.mp3', '/sfx/Panting.mp3'], { cache: 'default', minBytes: 1024 }),
    );
    this.prefetchedRawAssets.set(
      'Glass.mp3',
      this.fetchFirstValidBuffer(['./sfx/Glass.mp3', '/sfx/Glass.mp3'], { cache: 'default', minBytes: 512, rejectHtml: true }),
    );
  }

  private async getPrefetchedBuffer(
    key: string,
    candidates: readonly string[],
    options: { cache: RequestCache; glb?: boolean; minBytes?: number; rejectHtml?: boolean },
  ): Promise<ArrayBuffer | null> {
    const existing = this.prefetchedRawAssets.get(key);
    if (existing) {
      this.prefetchedRawAssets.delete(key);
      const buf = await existing;
      if (buf) return buf;
      if (this.disposed) return null;
    }
    return this.fetchFirstValidBuffer(candidates, options);
  }

  private async tryLoadDefaultAssets(): Promise<void> {
    const results = await Promise.allSettled([
      this.tryLoadDefaultFlashlightGlb(),
      this.tryLoadDefaultArmGlb(),
      this.tryLoadDefaultKnifeGlb(),
      this.tryLoadDefaultHeadlampGlb(),
      this.tryLoadDefaultChargerGlb(),
      this.tryLoadDefaultPistolGlb(),
      this.tryLoadPantingSfx(),
      this.tryLoadGlassSfx(),
    ]);
    if (this.disposed) return;
    const names = [
      'flashlight.glb',
      'arm.glb',
      'knife.glb',
      'HeadLamp.glb',
      'Char.glb',
      'Glock17.glb',
      'Panting.mp3',
      'Glass.mp3',
    ];
    results.forEach((res, i) => {
      if (res.status === 'rejected') {
        console.warn(`[Assets] Failed loading ${names[i]}:`, res.reason);
      }
    });
  }

  private async tryLoadPantingSfx(): Promise<void> {
    const buf = await this.getPrefetchedBuffer(
      'Panting.mp3',
      ['./sfx/Panting.mp3', '/sfx/Panting.mp3'],
      { cache: 'default', minBytes: 1024 },
    );
    if (this.disposed || !buf) return;
    this.audio.setPantingRawBuffer(buf);
  }

  private async tryLoadGlassSfx(): Promise<void> {
    const buf = await this.getPrefetchedBuffer(
      'Glass.mp3',
      ['./sfx/Glass.mp3', '/sfx/Glass.mp3'],
      { cache: 'default', minBytes: 512, rejectHtml: true },
    );
    if (this.disposed || !buf) return;
    this.audio.setGlassShatterRawBuffer(buf);
  }

  private async tryLoadDefaultPistolGlb(): Promise<void> {
    const buf = await this.getPrefetchedBuffer(
      'Glock17.glb',
      ['./Glock17.glb', '/Glock17.glb', './glock17.glb', '/glock17.glb'],
      { cache: import.meta.env.DEV ? 'no-cache' : 'default', glb: true },
    );
    if (this.disposed) return;
    if (buf) {
      const gltf = await this.parseGlbBuffer(buf);
      if (this.disposed) return;
      this.installPistolModel(gltf.scene, gltf.animations ?? []);
      return;
    }
    console.warn('[Glock17] Glock17.glb not found in public/Glock17.glb.');
  }

  private findBedroomBedGroup(): THREE.Object3D | null {
    if (this.bedGroupRef) return this.bedGroupRef;
    if (!this.apartment) return null;
    // Match exact bed world placement (-3.72, 0, 2.75) from apartmentBuilder.ts
    let found: THREE.Object3D | null = null;
    this.apartment.interiorGroup.traverse((obj) => {
      if (found) return;
      if (
        obj.userData &&
        Array.isArray(obj.userData.bedTextures)
      ) {
        found = obj;
      }
    });
    this.bedGroupRef = found;
    return found;
  }

  private installPistolModel(rawPistol: THREE.Group, animations: THREE.AnimationClip[]): void {
    // Clean up previous instances cleanly
    if (this.pistolMixer) {
      this.pistolMixer.stopAllAction();
      this.pistolMixer = null;
      this.pistolFireAction = null;
    }
    if (this.heldPistolObject) {
      this.heldPistolObject.parent?.remove(this.heldPistolObject);
      this.heldPistolObject = null;
    }
    if (this.worldPistolObject) {
      this.worldPistolObject.parent?.remove(this.worldPistolObject);
      this.worldPistolObject = null;
    }
    this.pistolRawRoot = rawPistol;

    replaceTransmissiveMaterials(rawPistol);
    capGlbTextures(rawPistol, 1024, 512);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    rawPistol.traverse((child) => {
      if (child.name === 'SpentCasing') {
        this.pistolSpentCasingNode = child;
      }
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      if (mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if ('envMapIntensity' in std) {
            std.envMapIntensity = 0.72;
          }
          const maps = [std.map, std.normalMap, std.roughnessMap, std.metalnessMap];
          maps.forEach((tex) => {
            if (tex) {
              tex.anisotropy = maxAniso;
            }
          });
        });
      }
    });

    // Ensure SpentCasing is strictly hidden at rest
    if (this.pistolSpentCasingNode) {
      this.pistolSpentCasingNode.scale.setScalar(0.0001);
    }

    // Measure unscaled model bounding box (rest pose)
    rawPistol.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(rawPistol);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const rawCenter = rawBox.getCenter(new THREE.Vector3());
    // Glock 17 length runs along X axis (Barrel at -X, rear/grip at +X)
    const modelLength = Math.max(rawSize.x, rawSize.z, 1e-4);
    const normScale = PISTOL_BED_PLACEMENT.targetLength / modelLength;

    // 1. Static world clone lying flat on its side strictly on the bedroom bed edge
    const worldModel = SkeletonUtils.clone(rawPistol) as THREE.Group;
    worldModel.traverse((child) => {
      if (child.name === 'SpentCasing') {
        child.scale.setScalar(0.0001);
      }
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = true;
        m.frustumCulled = true;
      }
    });
    worldModel.scale.setScalar(normScale);
    worldModel.position.set(
      -rawCenter.x * normScale,
      -rawCenter.y * normScale,
      -rawCenter.z * normScale,
    );

    const flatPivot = new THREE.Group();
    flatPivot.rotation.x = Math.PI / 2; // lay flat on its side on the blanket
    flatPivot.add(worldModel);
    flatPivot.updateMatrixWorld(true);
    const flatBox = new THREE.Box3().setFromObject(flatPivot);

    // Raycast straight downward onto the actual bed mattress/blanket surface
    let bedTopY = PISTOL_BED_PLACEMENT.fallbackTopY;
    const hitNorm = new THREE.Vector3(0, 1, 0);
    const bedGroup = this.findBedroomBedGroup();
    if (bedGroup) {
      bedGroup.updateMatrixWorld(true);
      _bedRayOrigin.set(PISTOL_BED_PLACEMENT.x, 1.5, PISTOL_BED_PLACEMENT.z);
      this.shootRaycaster.set(_bedRayOrigin, _downDir);
      this.shootRaycaster.near = 0.05;
      this.shootRaycaster.far = 2.0;
      const bedHits = this.shootRaycaster.intersectObject(bedGroup, true);
      if (bedHits.length > 0) {
        const hit = bedHits[0];
        bedTopY = hit.point.y;
        if (hit.face) {
          _normalMat3.getNormalMatrix(hit.object.matrixWorld);
          hitNorm.copy(hit.face.normal).applyMatrix3(_normalMat3).normalize();
          if (hitNorm.y < 0) hitNorm.negate();
        }
      }
    }

    const worldContainer = new THREE.Group();
    worldContainer.name = PISTOL_BED_PLACEMENT.id;
    const tiltWrapper = new THREE.Group();
    // Gently match subtle blanket fold slope (clamped to ~10 deg max so gun never tips oddly)
    if (hitNorm.y > 0.94) {
      _tiltQuat.setFromUnitVectors(_upVec, hitNorm);
      tiltWrapper.quaternion.copy(_tiltQuat);
    }
    tiltWrapper.add(flatPivot);
    worldContainer.add(tiltWrapper);
    worldContainer.position.set(
      PISTOL_BED_PLACEMENT.x,
      bedTopY + PISTOL_BED_PLACEMENT.microGap - flatBox.min.y,
      PISTOL_BED_PLACEMENT.z,
    );
    worldContainer.rotation.y = PISTOL_BED_PLACEMENT.rotationY;
    worldContainer.visible = !this.hasPistol;
    finalizeStaticMeshBounds(worldContainer);

    if (this.apartment) {
      this.apartment.interiorGroup.add(worldContainer);
      this.worldPistolObject = worldContainer;
    }

    // 2. Animated held pistol mounted rigidly inside armRig.pistolSocket
    // Rotate -90 deg around Y so local muzzle (-X) points strictly forward (-Z) and right ejection port (-Z) faces +X
    const heldScale = PISTOL_BED_PLACEMENT.targetLength / modelLength;
    rawPistol.scale.setScalar(heldScale);
    rawPistol.position.set(0, 0, 0);
    rawPistol.rotation.set(0, 0, 0);
    rawPistol.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = true;
        m.frustumCulled = false;
      }
    });

    // Align grip backstrap snugly inside palm web (Frame grip X=[0.018..0.105], Y=[-0.107..0.014])
    const gripOffset = new THREE.Vector3(
      -0.080 * heldScale,
      0.044 * heldScale,
      0.000,
    );
    rawPistol.position.copy(gripOffset);

    // Measure muzzle tip in rawPistol local space for exact muzzle flash anchoring
    rawPistol.updateMatrixWorld(true);
    let barrelNode: THREE.Object3D | null = null;
    rawPistol.traverse((child) => {
      if (!barrelNode && child.name === 'Barrel') barrelNode = child;
    });
    const barrelBox = barrelNode
      ? new THREE.Box3().setFromObject(barrelNode)
      : new THREE.Box3().setFromObject(rawPistol);
    const muzzleLocal = new THREE.Vector3(
      barrelBox.min.x,
      (barrelBox.min.y + barrelBox.max.y) * 0.5,
      (barrelBox.min.z + barrelBox.max.z) * 0.5,
    );
    rawPistol.worldToLocal(muzzleLocal);
    // Slightly ahead of muzzle crown (-X in rawPistol local frame)
    this.muzzleFlashRig.group.position.set(
      muzzleLocal.x - 0.018 / Math.max(heldScale, 1e-4),
      muzzleLocal.y,
      muzzleLocal.z,
    );
    // Keep flash world size independent of rawPistol normalization scale
    this.muzzleFlashBaseScale = 1 / Math.max(heldScale, 1e-4);
    this.muzzleFlashRig.group.scale.setScalar(this.muzzleFlashBaseScale);
    rawPistol.add(this.muzzleFlashRig.group);

    const heldPivot = new THREE.Group();
    heldPivot.name = 'Held_Pistol_Pivot';
    heldPivot.rotation.y = -Math.PI / 2;
    heldPivot.add(rawPistol);

    const heldContainer = new THREE.Group();
    heldContainer.name = 'Held_Pistol';
    heldContainer.add(heldPivot);
    heldContainer.visible = false;
    this.heldPistolObject = heldContainer;

    // 3. Wire embedded GLB firing animation with root-motion tracks stripped so gun stays locked in hand
    this.pistolClipNames = animations.map((c) => c.name);
    if (animations.length > 0) {
      const fireClipRaw =
        animations.find((c) => /fire|shoot|shot|recoil/i.test(c.name)) ?? animations[0];
      const rootNames = [rawPistol.name, 'Glock17_Root', 'Scene'].filter(Boolean);
      const { kept, removedNames } = filterPistolRootMotionTracks(fireClipRaw.tracks, rootNames);
      this.pistolKeptTrackNames = kept.map((t) => t.name);
      this.pistolRemovedTrackNames = removedNames;

      const filteredClip = new THREE.AnimationClip(fireClipRaw.name, fireClipRaw.duration, kept);
      const mixer = new THREE.AnimationMixer(rawPistol);
      const action = mixer.clipAction(filteredClip);
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = false;

      mixer.addEventListener('finished', () => {
        action.stop();
        action.reset();
        mixer.setTime(0);
        if (this.pistolSpentCasingNode) {
          this.pistolSpentCasingNode.scale.setScalar(0.0001);
        }
      });

      this.pistolMixer = mixer;
      this.pistolFireAction = action;
      console.info(
        `[Glock17] Clips: [${this.pistolClipNames.join(', ')}] | Duration: ${fireClipRaw.duration.toFixed(3)}s | Kept tracks: [${this.pistolKeptTrackNames.join(', ')}] | Filtered root tracks: [${this.pistolRemovedTrackNames.join(', ')}]`,
      );
    } else {
      console.info('[Glock17] No embedded animation clips found.');
    }

    this.pistolLoaded = true;
    this.mountPistolIntoRig();
  }

  private mountPistolIntoRig(): void {
    if (!this.heldPistolObject) return;
    this.heldPistolObject.parent?.remove(this.heldPistolObject);
    if (this.armRig) {
      this.armRig.pistolSocket.add(this.heldPistolObject);
    }
    this.syncEquippedItemVisibility();
  }

  private async tryLoadDefaultChargerGlb(): Promise<void> {
    const buf = await this.getPrefetchedBuffer(
      'Char.glb',
      ['./Char.glb', '/Char.glb'],
      { cache: import.meta.env.DEV ? 'no-cache' : 'default', glb: true },
    );
    if (this.disposed) return;
    if (buf) {
      const gltf = await this.parseGlbBuffer(buf);
      if (this.disposed) return;
      this.installChargerModel(gltf.scene);
      return;
    }
    console.warn('[Charger] Char.glb not found in public/Char.glb.');
  }

  private installChargerModel(rawCharger: THREE.Group): void {
    if (this.chargerObject) {
      this.chargerObject.parent?.remove(this.chargerObject);
      this.disposeObjectTree(this.chargerObject);
      this.chargerObject = null;
      this.chargerLedMaterial = null;
    }

    replaceTransmissiveMaterials(rawCharger);
    capGlbTextures(rawCharger, 512, 512);

    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    let foundLedMesh: THREE.Mesh | null = null;

    rawCharger.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      mesh.userData.surfaceType = 'metal';
      if (mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
      }
      if (mesh.name === 'LED_Indicator' || mesh.parent?.name === 'LED_Indicator') {
        foundLedMesh = mesh;
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (!foundLedMesh && std.name === 'LED_Indicator_Lens') {
            foundLedMesh = mesh;
          }
          if (std.map) std.map.anisotropy = maxAniso;
          if (std.normalMap) std.normalMap.anisotropy = maxAniso;
          if (std.roughnessMap) std.roughnessMap.anisotropy = maxAniso;
          if (std.metalnessMap) std.metalnessMap.anisotropy = maxAniso;
        });
      }
    });

    // Dedicated emissive LED indicator material (no PointLight created!)
    if (foundLedMesh) {
      const lm = foundLedMesh as THREE.Mesh;
      const origMat = (Array.isArray(lm.material) ? lm.material[0] : lm.material) as THREE.MeshStandardMaterial;
      const ledMat = origMat.clone();
      ledMat.toneMapped = false;
      ledMat.color.setHex(0x0b4220);
      ledMat.emissive.setHex(CHARGER_LED_GREEN);
      ledMat.emissiveIntensity = 0.92;
      lm.material = ledMat;
      this.chargerLedMaterial = ledMat;
    }

    // Scale uniformly to realistic wall-station height (~0.34 m) and seat backplate flush on Floor 5 north wall
    rawCharger.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(rawCharger);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const scale = CHARGER_SPEC.targetHeight / Math.max(rawSize.y, 1e-4);

    const container = new THREE.Group();
    container.name = CHARGER_SPEC.id;
    rawCharger.scale.setScalar(scale);
    container.add(rawCharger);
    container.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(container);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
    container.position.set(
      CHARGER_SPEC.x - scaledCenter.x,
      CHARGER_SPEC.y - scaledCenter.y,
      CHARGER_SPEC.wallZ + CHARGER_SPEC.wallGap - scaledBox.min.z,
    );

    if (!this.stairwell) return;
    this.stairwell.floorGroups[5].add(container);
    this.chargerObject = container;
    this.chargerLoaded = true;
    this.syncChargerLed(this.elapsedSeconds);
  }

  private syncChargerLed(timeSec: number): void {
    const mat = this.chargerLedMaterial;
    if (!mat) return;
    if (this.chargerState.isCharging) {
      mat.color.setHex(0x4a0b0b);
      mat.emissive.setHex(CHARGER_LED_RED);
      mat.emissiveIntensity = 0.78 + Math.sin(timeSec * 5.2) * 0.24;
    } else {
      mat.color.setHex(0x0b4220);
      mat.emissive.setHex(CHARGER_LED_GREEN);
      mat.emissiveIntensity = 0.92;
    }
  }

  private async tryLoadDefaultHeadlampGlb(): Promise<void> {
    const buf = await this.getPrefetchedBuffer(
      'HeadLamp.glb',
      ['./HeadLamp.glb', '/HeadLamp.glb', './headlamp.glb', '/headlamp.glb'],
      { cache: import.meta.env.DEV ? 'no-cache' : 'default', glb: true },
    );
    if (this.disposed) return;
    if (buf) {
      const gltf = await this.parseGlbBuffer(buf);
      if (this.disposed) return;
      this.installHeadlampModel(gltf.scene);
      return;
    }
    console.warn('[HeadLamp] HeadLamp.glb not found yet (upload to public/HeadLamp.glb to mount on Floor 5 nail).');
  }

  private installHeadlampModel(rawHeadlamp: THREE.Group): void {
    if (this.headlampWallObject) {
      this.headlampWallObject.parent?.remove(this.headlampWallObject);
      this.disposeObjectTree(this.headlampWallObject);
      this.headlampWallObject = null;
    }

    replaceTransmissiveMaterials(rawHeadlamp);
    capGlbTextures(rawHeadlamp, 256, 256);

    const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    rawHeadlamp.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      if (mesh.geometry) {
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) std.map.anisotropy = maxAniso;
          if (std.normalMap) std.normalMap.anisotropy = maxAniso;
          if (std.roughnessMap) std.roughnessMap.anisotropy = maxAniso;
          if (std.metalnessMap) std.metalnessMap.anisotropy = maxAniso;
        });
      }
    });

    // Normalize scale to realistic human elastic strap width (~0.195 m) and hang vertically on the Floor 5 nail
    const orientPivot = new THREE.Group();
    orientPivot.rotation.x = Math.PI / 2; // hang strap vertically along wall (heavy lamp unit drops downward)
    orientPivot.add(rawHeadlamp);
    orientPivot.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(orientPivot);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const span = Math.max(rawSize.x, rawSize.y, 1e-4);
    const scale = HEADLAMP_NAIL_SPEC.targetStrapWidth / span;

    const container = new THREE.Group();
    container.name = 'HeadLamp_F5_Hanging';
    orientPivot.scale.setScalar(scale);
    container.add(orientPivot);
    container.updateMatrixWorld(true);

    // Exact alignment measured directly from Elastic_Strap vertices so the top inner edge
    // rests physically on the tilted nail shaft (no floating, no piercing, clean wall gap).
    const scaledBox = new THREE.Box3().setFromObject(container);
    const scaledCenter = scaledBox.getCenter(new THREE.Vector3());

    let strapMesh: THREE.Mesh | null = null;
    rawHeadlamp.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!strapMesh && m.isMesh && m.name.toLowerCase().includes('strap')) {
        strapMesh = m;
      }
    });

    let anchorCenterX = scaledCenter.x;
    let strapInnerTopY = scaledBox.max.y - 0.002;
    let strapMaxZ = scaledBox.max.z;

    if (strapMesh) {
      const sMesh = strapMesh as THREE.Mesh;
      const sBox = new THREE.Box3().setFromObject(sMesh);
      const sCenter = sBox.getCenter(new THREE.Vector3());
      anchorCenterX = sCenter.x;
      strapMaxZ = sBox.max.z;

      const pos = sMesh.geometry.attributes.position;
      const v = new THREE.Vector3();
      let minTopY = Infinity;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(sMesh.matrixWorld);
        if (Math.abs(v.x - sCenter.x) <= 0.006 && v.y >= sBox.max.y - 0.012) {
          if (v.y < minTopY) minTopY = v.y;
        }
      }
      if (Number.isFinite(minTopY)) {
        strapInnerTopY = minTopY;
      }
    }

    // Place back-most geometry (housing or strap) at wallGap from the wall surface
    const posZ = HEADLAMP_NAIL_SPEC.wallZ + HEADLAMP_NAIL_SPEC.wallGap - scaledBox.min.z;
    const worldStrapMaxZ = strapMaxZ + posZ;
    const nailShaftRadius = 0.0032;
    const dzToContact = Math.max(0, worldStrapMaxZ - HEADLAMP_NAIL_SPEC.wallZ);
    // Align strap inner top surface to the highest point of the upward-tilted nail shaft under the strap
    const nailTopYAtStrap =
      HEADLAMP_NAIL_SPEC.y + dzToContact * Math.tan(HEADLAMP_NAIL_SPEC.nailTiltRad) + nailShaftRadius;

    // Slight natural hang offset along X/Y/Z (keep strap centered strictly on nail shaft)
    container.position.set(
      HEADLAMP_NAIL_SPEC.x - anchorCenterX,
      nailTopYAtStrap - strapInnerTopY - 0.0004,
      posZ,
    );

    if (!this.stairwell) return;
    container.visible = !this.hasHeadlamp;
    // Parent directly inside Floor 5 group so it participates in per-floor zone culling
    this.stairwell.floorGroups[5].add(container);
    this.headlampWallObject = container;
    this.headlampLoaded = true;
  }

  private async tryLoadDefaultKnifeGlb(): Promise<void> {
    const buf = await this.getPrefetchedBuffer(
      'knife.glb',
      ['./knife.glb', '/knife.glb'],
      { cache: import.meta.env.DEV ? 'no-cache' : 'default', glb: true },
    );
    if (this.disposed) return;
    if (buf) {
      const gltf = await this.parseGlbBuffer(buf);
      if (this.disposed) return;
      this.installKnifeModel(gltf.scene);
      return;
    }
    console.warn('[Knife] Could not load knife.glb from public path.');
  }

  private installKnifeModel(rawKnife: THREE.Group): void {
    // Clean up any previous knife instance
    if (this.heldKnifeObject) {
      this.heldKnifeObject.parent?.remove(this.heldKnifeObject);
      this.heldKnifeObject = null;
    }
    if (this.tableKnifeObject) {
      this.tableKnifeObject.parent?.remove(this.tableKnifeObject);
      this.disposeObjectTree(this.tableKnifeObject);
      this.tableKnifeObject = null;
    }

    replaceTransmissiveMaterials(rawKnife);
    capGlbTextures(rawKnife, 512, 512);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    rawKnife.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const std = m as THREE.MeshStandardMaterial;
            if ('envMapIntensity' in std) {
              std.envMapIntensity = 0.68;
            }
            const maps = [std.map, std.normalMap, std.roughnessMap, std.metalnessMap];
            maps.forEach((tex) => {
              if (tex) {
                tex.anisotropy = maxAniso;
              }
            });
          });
        }
      }
    });

    rawKnife.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(rawKnife);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const rawCenter = rawBox.getCenter(new THREE.Vector3());
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 1e-4);
    const normScale = KNIFE_TABLE_PLACEMENT.targetLength / maxDim;

    // 1. Table instance: normalized to 0.27m, lying flat with exact 4mm micro-gap above tabletop
    const tableModel = rawKnife;
    tableModel.scale.setScalar(normScale);
    tableModel.position.set(
      -rawCenter.x * normScale,
      -rawCenter.y * normScale,
      -rawCenter.z * normScale,
    );

    const flatPivot = new THREE.Group();
    flatPivot.rotation.x = Math.PI / 2;
    flatPivot.add(tableModel);
    flatPivot.updateMatrixWorld(true);
    const flatBox = new THREE.Box3().setFromObject(flatPivot);

    const tableContainer = new THREE.Group();
    tableContainer.name = KNIFE_TABLE_PLACEMENT.id;
    tableContainer.add(flatPivot);
    tableContainer.position.set(
      KNIFE_TABLE_PLACEMENT.x,
      KNIFE_TABLE_PLACEMENT.tableTopY + KNIFE_TABLE_PLACEMENT.microGap - flatBox.min.y,
      KNIFE_TABLE_PLACEMENT.z,
    );
    tableContainer.rotation.y = KNIFE_TABLE_PLACEMENT.rotationY;
    tableContainer.visible = !this.hasKnife;
    finalizeStaticMeshBounds(tableContainer);
    if (!this.apartment) return;
    this.apartment.interiorGroup.add(tableContainer);
    this.tableKnifeObject = tableContainer;

    // 2. Hand-held instance (shares GPU geometry/textures; realistic 0.305m chef's knife seated inside closed fist)
    // Measure the true walnut handle center directly from Handle_Scale geometry so internal GLB offsets
    // (such as Knife_Parts' baked centering matrix) can never shift the grip onto the bolster or blade.
    const handModel = rawKnife.clone(true);
    const heldScale = 0.305 / maxDim;
    handModel.position.set(0, 0, 0);
    handModel.rotation.set(0, 0, 0);
    handModel.scale.setScalar(1);
    handModel.updateMatrixWorld(true);

    const handlePtsLocal: THREE.Vector3[] = [];
    const tmpV = new THREE.Vector3();
    handModel.traverse((child) => {
      const m = child as THREE.Mesh;
      if (m.isMesh && (m.name.includes('Handle_Scale') || m.name.includes('Full_Tang'))) {
        const pos = m.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 400));
        for (let i = 0; i < pos.count; i += step) {
          tmpV.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
          handModel.worldToLocal(tmpV);
          handlePtsLocal.push(tmpV.clone());
        }
      }
    });

    const gripCenter = new THREE.Vector3(0.1088, 0.0033, 0);
    if (handlePtsLocal.length > 0) {
      let minX = Infinity;
      let maxX = -Infinity;
      for (const p of handlePtsLocal) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
      }
      const midX = (minX + maxX) * 0.5;
      let minY = Infinity;
      let maxY = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      let count = 0;
      for (const p of handlePtsLocal) {
        if (Math.abs(p.x - midX) <= 0.012) {
          if (p.y < minY) minY = p.y;
          if (p.y > maxY) maxY = p.y;
          if (p.z < minZ) minZ = p.z;
          if (p.z > maxZ) maxZ = p.z;
          count++;
        }
      }
      gripCenter.set(
        midX,
        count > 0 ? (minY + maxY) * 0.5 : 0,
        count > 0 ? (minZ + maxZ) * 0.5 : 0,
      );
    }

    handModel.scale.setScalar(heldScale);
    handModel.position.set(
      -gripCenter.x * heldScale,
      -gripCenter.y * heldScale,
      -gripCenter.z * heldScale,
    );

    // Straighten the curved handle slightly (+15 deg around Z) so bolster & blade rise straight upright
    // while the wooden handle follows the palm crease naturally.
    const handleAlign = new THREE.Group();
    handleAlign.name = 'Held_Knife_Align';
    handleAlign.rotation.z = 15 * DEG_TO_RAD;
    handleAlign.add(handModel);

    // Rotate +90 deg around X so inside Hand_Wrist:
    //   blade tip (-X) -> -X (thumb side = UP), cutting edge (-Y) -> -Z (knuckles = FORWARD),
    //   spine (+Y) -> +Z (wrist = BACK), handle scales (+-Z) -> -+Y (against palm & curled fingers).
    const heldPivot = new THREE.Group();
    heldPivot.name = 'Held_Knife_Pivot';
    heldPivot.rotation.x = Math.PI / 2;
    heldPivot.add(handleAlign);

    const heldContainer = new THREE.Group();
    heldContainer.name = 'Held_Knife';
    heldContainer.add(heldPivot);
    heldContainer.visible = false;
    heldContainer.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false;
      }
    });
    this.heldKnifeObject = heldContainer;
    this.mountKnifeIntoRig();
  }

  private mountKnifeIntoRig(): void {
    if (!this.heldKnifeObject) return;
    this.heldKnifeObject.parent?.remove(this.heldKnifeObject);
    if (this.armRig) {
      this.armRig.knifeSocket.add(this.heldKnifeObject);
    }
    this.syncEquippedItemVisibility();
  }

  private isHandheldCharging(): boolean {
    return this.chargerState.isCharging && this.chargerState.target === 'handheld';
  }

  private isHeadlampCharging(): boolean {
    return this.chargerState.isCharging && this.chargerState.target === 'headlamp';
  }

  private syncEquippedItemVisibility(): void {
    const holstered = this.equipSwap.activeSlot === SLOT_NONE;
    const holdingKnife = this.equipSwap.activeSlot === SLOT_KNIFE;
    const holdingPistol = this.equipSwap.activeSlot === SLOT_PISTOL;
    const holdingFlashlight =
      this.equipSwap.activeSlot === SLOT_FLASHLIGHT && !this.isHandheldCharging();
    if (this.armRig) {
      this.armRig.root.visible = !holstered;
      if (!holstered) {
        this.armRig.applyGripPreset(
          holdingPistol ? 'pistol' : holdingKnife ? 'knife' : 'flashlight',
        );
      }
    }
    if (this.customGlbObject) {
      this.customGlbObject.visible = holdingFlashlight;
    }
    if (this.heldKnifeObject) {
      this.heldKnifeObject.visible = holdingKnife;
    }
    if (this.heldPistolObject) {
      this.heldPistolObject.visible = holdingPistol;
    }
    if (!holdingPistol) {
      this.muzzleFlashRig.group.visible = false;
      this.muzzleFlashTimer = 0;
    }
  }

  private async tryLoadDefaultArmGlb(): Promise<void> {
    const errors: string[] = [];
    try {
      const buf = await this.getPrefetchedBuffer(
        'arm.glb',
        ['./arm.glb', '/arm.glb'],
        { cache: import.meta.env.DEV ? 'no-cache' : 'default', glb: true },
      );
      if (this.disposed) return;
      if (buf) {
        const extractedSkin = extractGlbBaseColorImage(buf);
        const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
        const [gltf, skinCanvasTex] = await Promise.all([
          this.parseGlbBuffer(buf),
          extractedSkin ? decodeArmCanvasTexture(extractedSkin, maxAniso, 512) : Promise.resolve(null),
        ]);
        if (this.disposed) {
          skinCanvasTex?.dispose();
          return;
        }
        const ignoredCount = gltf.animations?.length ?? 0;
        if (ignoredCount > 0) {
          console.info(`[ArmRig] Ignoring ${ignoredCount} embedded animation clip(s); using manual bone grip only.`);
        }
        this.installArmRig(gltf.scene, skinCanvasTex);
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
    }

    if (this.disposed) return;
    this.modelSource = 'error';
    this.modelName = 'Не удалось загрузить arm.glb';
    this.loadNotice = `Ошибка загрузки arm.glb: ${errors.join(' | ') || 'файл не найден'}`;
    this.pushHudSnapshot(true);
  }

  private installArmRig(rawArm: THREE.Group, skinCanvasTex: THREE.CanvasTexture | null = null): void {
    if (this.armRig) {
      if (this.customGlbObject && this.customGlbObject.parent === this.armRig.flashlightSocket) {
        this.armRig.flashlightSocket.remove(this.customGlbObject);
      }
      if (this.heldKnifeObject && this.heldKnifeObject.parent === this.armRig.knifeSocket) {
        this.armRig.knifeSocket.remove(this.heldKnifeObject);
      }
      if (this.heldPistolObject && this.heldPistolObject.parent === this.armRig.pistolSocket) {
        this.armRig.pistolSocket.remove(this.heldPistolObject);
      }
      this.handAnchor.remove(this.armRig.root);
      this.armRig.dispose();
      this.armRig = null;
    }

    this.armRig = setupArmRigFromGltf(rawArm, this.renderer.capabilities.getMaxAnisotropy(), skinCanvasTex);
    this.armRig.root.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false;
      }
    });
    this.handAnchor.add(this.armRig.root);
    this.armLoaded = true;
    this.mountFlashlightIntoRig();
    this.mountKnifeIntoRig();
    this.mountPistolIntoRig();
  }

  private mountFlashlightIntoRig(): void {
    if (this.customGlbObject) {
      this.customGlbObject.parent?.remove(this.customGlbObject);
      if (this.armRig) {
        this.armRig.flashlightSocket.add(this.customGlbObject);
        this.armRig.applyGripPreset('flashlight');
      } else {
        this.modelPivot.add(this.customGlbObject);
      }
    }
    this.syncEquippedItemVisibility();

    if (this.armLoaded && this.flashlightLoaded) {
      this.modelSource = this.flashlightSource;
      this.modelName = this.flashlightName;
      this.loadNotice = null;
      this.pushHudSnapshot(true);
    }
  }

  private async tryLoadDefaultFlashlightGlb(): Promise<void> {
    const errors: string[] = [];
    try {
      const buf = await this.getPrefetchedBuffer(
        'flashlight.glb',
        ['./flashlight.glb', '/flashlight.glb'],
        { cache: import.meta.env.DEV ? 'no-cache' : 'default', glb: true },
      );
      if (this.disposed) return;
      if (buf) {
        const gltf = await this.parseGlbBuffer(buf);
        if (this.disposed) return;
        this.installCustomGlbModel(gltf.scene, 'glb-public', 'flashlight.glb');
        return;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(msg);
    }

    if (this.disposed) return;
    this.modelSource = 'error';
    this.modelName = 'Не удалось загрузить flashlight.glb';
    this.loadNotice = `Ошибка загрузки flashlight.glb: ${errors.join(' | ') || 'файл не найден'}`;
    this.pushHudSnapshot(true);
  }

  public async loadLocalGlbFile(file: File): Promise<void> {
    if (this.disposed) return;
    this.loadNotice = 'Загрузка модели…';
    this.pushHudSnapshot(true);

    let objectUrl: string | null = null;
    try {
      objectUrl = URL.createObjectURL(file);
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(objectUrl!, resolve, undefined, reject);
      });
      if (this.disposed) {
        URL.revokeObjectURL(objectUrl);
        return;
      }

      if (this.activeObjectUrl) {
        URL.revokeObjectURL(this.activeObjectUrl);
      }
      this.activeObjectUrl = objectUrl;
      this.installCustomGlbModel(gltf.scene, 'glb-local', file.name);
    } catch (err) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      const msg = err instanceof Error ? err.message : String(err);
      this.loadNotice = `Ошибка загрузки ${file.name}: ${msg}`;
      this.pushHudSnapshot(true);
    }
  }

  private parseGlbBuffer(buffer: ArrayBuffer): Promise<{ scene: THREE.Group; animations?: THREE.AnimationClip[] }> {
    return new Promise((resolve, reject) => {
      this.gltfLoader.parse(buffer, '', resolve, reject);
    });
  }

  private installCustomGlbModel(rawModel: THREE.Group, source: ModelSourceKind, name: string): void {
    // Clean up previous custom model if any
    if (this.customGlbObject) {
      this.customGlbObject.parent?.remove(this.customGlbObject);
      this.disposeObjectTree(this.customGlbObject);
      this.customGlbObject = null;
    }

    // Wrap normalized model inside a centered container sized realistically for a human hand
    const wrapper = new THREE.Group();
    rawModel.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rawModel);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    const targetMaxDim = this.armRig || !this.armLoaded ? ARM_HELD_FLASHLIGHT_MAX_DIM : TARGET_FLASHLIGHT_MAX_DIM;
    const norm = computeNormalizedModelTransform(
      { x: size.x, y: size.y, z: size.z },
      { x: center.x, y: center.y, z: center.z },
      targetMaxDim,
    );

    rawModel.scale.setScalar(norm.scale);
    rawModel.position.set(norm.offsetX, norm.offsetY, norm.offsetZ);

    replaceTransmissiveMaterials(rawModel);
    capGlbTextures(rawModel, 512, 512);

    // Disable castShadow on all meshes of the flashlight so it never occludes its own beam
    rawModel.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const std = m as THREE.MeshStandardMaterial;
            if ('envMapIntensity' in std) {
              std.envMapIntensity = 0.6;
            }
          });
        }
      }
    });

    // Rotate ONLY the loaded GLB mesh +180 deg around Y inside its own centered pivot
    // so the lens faces forward (-Z) away from the player and the side switch stays on top (+Y).
    const orientPivot = new THREE.Group();
    orientPivot.rotation.y = Math.PI;
    orientPivot.add(rawModel);

    wrapper.add(orientPivot);
    this.customGlbObject = wrapper;
    this.flashlightLoaded = true;
    this.flashlightSource = source;
    this.flashlightName = name;
    this.mountFlashlightIntoRig();
  }

  public setCalibration(next: FlashlightCalibration): void {
    this.calibration = { ...next };
    this.applyCalibrationTransform();
  }

  private applyCalibrationTransform(): void {
    // When mounted inside the rigged arm's Item_Socket, do NOT apply legacy floating offsets
    // that would detach the flashlight from the palm.
    if (this.armRig) {
      this.modelPivot.position.set(0, 0, 0);
      this.modelPivot.rotation.set(0, 0, 0);
      this.modelPivot.scale.setScalar(1);
      return;
    }
    const c = this.calibration;
    this.modelPivot.position.set(c.posX, c.posY, c.posZ);
    this.modelPivot.rotation.set(c.rotX * DEG_TO_RAD, c.rotY * DEG_TO_RAD, c.rotZ * DEG_TO_RAD, 'YXZ');
    this.modelPivot.scale.setScalar(c.scale);
  }

  public setMoveInput(x: number, y: number): void {
    this.moveInputX = x;
    this.moveInputY = y;
  }

  public setSprintInput(active: boolean): void {
    this.sprintInputActive = active;
  }

  public setSettingsOpen(open: boolean): void {
    this.settingsOpen = open;
  }

  public setPeepholeButtonRef(el: HTMLButtonElement | null): void {
    this.peepholeButtonEl = el;
    if (!el) {
      this.peepholeButtonShown = false;
    }
  }

  public enterPeephole(): void {
    if (this.inPeepholeMode || !this.apartment || !this.stairwell) return;
    if (this.entranceDoorOpen || this.entranceDoorAnimating || Math.abs(this.entranceDoorAngle) > 0.01) {
      return;
    }
    if (Math.abs(this.playerY) > 0.4 || this.playerZ >= 4.52) return;

    this.audio.unlockAndStartAmbience();
    this.audio.playPeepholeEnter();

    this.savedPeepholeFov = this.camera.fov;
    this.savedPeepholeCamPos.copy(this.camera.position);
    this.savedPeepholeArmVisible = this.armRig ? this.armRig.root.visible : false;

    this.inPeepholeMode = true;
    this.peepholePanYaw = 0;
    this.peepholePanPitch = 0;
    this.peepholeBreathPhase = 0;
    this.moveInputX = 0;
    this.moveInputY = 0;
    this.sprintInputActive = false;
    this.keysPressed.clear();

    // Hide floating peephole button immediately via DOM ref
    if (this.peepholeButtonEl) {
      this.peepholeButtonEl.style.opacity = '0';
      this.peepholeButtonEl.style.pointerEvents = 'none';
      this.peepholeButtonShown = false;
    }

    // Apply natural optical fisheye FOV (zero shaders / render targets)
    this.camera.fov = PEEPHOLE_FOV_DEG;
    this.camera.updateProjectionMatrix();

    // Temporarily reveal Floor 3 stairwell & neighboring flights even while door stays closed
    this.stairwellVisible = true;
    this.stairwell.root.visible = true;
    this.stairwell.setActiveState(true, 0);

    // Roll either the one-time 15s post-7-knocks silhouette or rare subtle random shadow/flicker
    const session = beginPeepholeSession(this.peepholeEventState, this.elapsedSeconds);
    if (session.triggeredKnocksEvent) {
      this.audio.playPeepholePresenceDrone(2.6);
    }

    this.pushHudSnapshot(true);
  }

  public exitPeephole(): void {
    if (!this.inPeepholeMode) return;
    this.audio.playPeepholeExit();

    this.inPeepholeMode = false;
    endPeepholeSession(this.peepholeEventState);
    this.peepholeShadows.coverMesh.visible = false;
    this.peepholeShadows.distantMesh.visible = false;

    if (this.stairwell) {
      this.stairwell.setExternalLampMul(1.0);
      const keepStairwell =
        this.entranceDoorOpen ||
        this.entranceDoorAnimating ||
        this.entranceDoorAngle > 0.0005 ||
        this.playerZ > 4.55 ||
        Math.abs(this.playerY) > 0.4;
      this.stairwellVisible = keepStairwell;
      this.stairwell.root.visible = keepStairwell;
      this.stairwell.setActiveState(keepStairwell, this.playerY);
    }

    // Restore original camera FOV, pose, and arm visibility cleanly
    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.fov = this.savedPeepholeFov || (aspect < 0.85 ? 66 : 58);
    this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.savedPeepholeCamPos);
    this.camera.rotation.set(
      Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch)),
      this.yaw,
      0,
    );
    this.camera.updateMatrixWorld();

    if (this.armRig) {
      this.armRig.root.visible = this.savedPeepholeArmVisible;
    }

    this.pushHudSnapshot(true);
  }

  public applyLookDelta(dxPx: number, dyPx: number): void {
    if (this.inPeepholeMode) {
      const sens = 0.0024;
      const clamped = clampPeepholePan(
        this.peepholePanYaw - dxPx * sens,
        this.peepholePanPitch - dyPx * sens,
      );
      this.peepholePanYaw = clamped.panYaw;
      this.peepholePanPitch = clamped.panPitch;
      return;
    }
    const sens = 0.0046;
    const dYaw = -dxPx * sens;
    const dPitch = -dyPx * sens;
    this.yaw += dYaw;
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch + dPitch));
    // Accumulate inertia for hand sway
    this.lookVelYaw = THREE.MathUtils.clamp(this.lookVelYaw + dYaw * 0.55, -0.14, 0.14);
    this.lookVelPitch = THREE.MathUtils.clamp(this.lookVelPitch + dPitch * 0.55, -0.1, 0.1);
  }

  public unlockAudio(): void {
    this.audio.unlockAndStartAmbience();
  }

  public setSoundEnabled(enabled: boolean): void {
    this.audio.setEnabled(enabled);
  }

  public triggerTestDoorKnock(): void {
    this.audio.triggerTestDoorKnock({
      x: this.playerX,
      z: this.playerZ,
      yaw: this.yaw,
    });
  }

  public triggerTestDoorEvent(): void {
    this.startUrgentDoorEvent(this.elapsedSeconds);
  }

  private startUrgentDoorEvent(t: number): void {
    this.entranceDoorEventTriggered = true;
    const offsets = buildUrgentKnockOffsets();
    this.pendingKnockTimes = offsets.map((off) => t + off);
    if (!this.entranceDoorUnlocked) {
      this.entranceDoorUnlockTime = t + offsets[offsets.length - 1] + 0.35;
    }
    this.audio.unlockAndStartAmbience();
    this.audio.playHeavySevenKnocks(
      { x: this.playerX, z: this.playerZ, yaw: this.yaw },
      offsets,
    );
  }

  public toggleFlashlight(): void {
    if (this.inPeepholeMode) return;
    if (this.isHandheldCharging() || this.equipSwap.activeSlot !== SLOT_FLASHLIGHT) return;
    this.audio.unlockAndStartAmbience();
    if (this.battery <= 0) {
      // Dead battery dry click
      this.audio.playFlashlightClick(false);
      this.flashlightOn = false;
      this.pushHudSnapshot(true);
      return;
    }
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.pushHudSnapshot(true);
  }

  public pickUpKnife(): void {
    if (this.hasKnife) return;
    this.hasKnife = true;
    this.showKnifePickup = false;
    if (this.tableKnifeObject) {
      this.tableKnifeObject.visible = false;
    }
    this.audio.unlockAndStartAmbience();
    this.audio.playKnifePickup();
    const wasHolstered = this.equipSwap.phase === 'holstered';
    this.equipSwap = beginEquipSwap(this.equipSwap, SLOT_KNIFE);
    if (wasHolstered && this.equipSwap.phase === 'raising') {
      this.syncEquippedItemVisibility();
    }
    this.pushHudSnapshot(true);
  }

  public pickUpPistol(): void {
    if (this.hasPistol || !this.pistolLoaded) return;
    this.hasPistol = true;
    this.showPistolPickup = false;
    if (this.worldPistolObject) {
      this.worldPistolObject.visible = false;
    }
    this.audio.unlockAndStartAmbience();
    this.audio.playPistolPickup();
    const wasHolstered = this.equipSwap.phase === 'holstered';
    this.equipSwap = beginEquipSwap(this.equipSwap, SLOT_PISTOL);
    if (wasHolstered && this.equipSwap.phase === 'raising') {
      this.syncEquippedItemVisibility();
    }
    this.pushHudSnapshot(true);
  }

  public selectInventorySlot(slot: number): void {
    if (this.inPeepholeMode) return;
    if (!canSelectInventorySlot(slot, this.hasKnife, !this.isHandheldCharging(), this.hasPistol)) {
      return;
    }
    this.audio.unlockAndStartAmbience();
    if (slot !== SLOT_KNIFE) {
      this.knifeAttack = cancelKnifeAttack(this.knifeAttack);
    }
    const wasHolstered = this.equipSwap.phase === 'holstered';
    this.equipSwap = beginEquipSwap(this.equipSwap, slot as InventorySlotIndex);
    if (wasHolstered && this.equipSwap.phase === 'raising') {
      this.syncEquippedItemVisibility();
    }
    this.pushHudSnapshot(true);
  }

  public firePistol(): void {
    if (this.inPeepholeMode) return;
    if (!this.hasPistol || !this.pistolLoaded) return;
    if (this.equipSwap.activeSlot !== SLOT_PISTOL || this.equipSwap.phase !== 'idle') return;
    if (this.pistolRecoil.cooldownLeft > 0) return;

    const inStairwell =
      this.stairwellVisible && (this.playerZ > 4.55 || Math.abs(this.playerY) > 0.4);
    this.audio.unlockAndStartAmbience();
    this.audio.playPistolShot(inStairwell);

    // 1. Trigger embedded Glock 17 slide + barrel + trigger + spent casing animation
    // Seek past initial trigger-takeup lead-in (0.072s) so slide blowback & shell ejection hit right with the flash
    if (this.pistolFireAction && this.pistolMixer) {
      this.pistolFireAction.stop();
      this.pistolFireAction.reset();
      this.pistolFireAction.time = 0.072;
      this.pistolFireAction.setLoop(THREE.LoopOnce, 1);
      this.pistolFireAction.clampWhenFinished = false;
      this.pistolFireAction.play();
    }

    // 2. Synchronous recoil spring on shared armRig container + transient camera kick (returns cleanly to 0)
    this.pistolRecoil = triggerPistolRecoil(this.pistolRecoil);

    // 3. Bright expanding muzzle flash core + halo (~82 ms) and wide-scattering wall light (~210 ms)
    const initVis = computeMuzzleFlashVisual(MUZZLE_FLASH_DURATION_SEC);
    this.muzzleFlashRig.group.rotation.z = Math.random() * Math.PI * 2;
    this.muzzleFlashRig.group.scale.setScalar(this.muzzleFlashBaseScale * initVis.scale);
    this.muzzleFlashRig.setVisualState(initVis.opacity);
    this.muzzleFlashRig.group.visible = true;
    this.muzzleFlashTimer = MUZZLE_FLASH_DURATION_SEC;

    this.handAnchor.updateMatrixWorld(true);
    this.muzzleFlashRig.group.getWorldPosition(_muzzleWorldPos);
    _forwardVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    // Place the blast light slightly ahead of the barrel so it scatters wide across walls & ceiling
    this.muzzleFlashLight.position.copy(_muzzleWorldPos).addScaledVector(_forwardVec, 0.22);
    this.muzzleFlashLight.intensity = MUZZLE_LIGHT_PEAK_INTENSITY;
    this.muzzleLightTimer = MUZZLE_LIGHT_DURATION_SEC;

    // 4. Real camera-center raycast ballistics (up to 45 m, strictly excluding view-models & hidden groups)
    this.shootableMeshes.length = 0;
    const collectVisibleMeshes = (root: THREE.Object3D | null | undefined) => {
      if (!root || !root.visible) return;
      const m = root as THREE.Mesh;
      if (m.isMesh && !(root as THREE.Points).isPoints && !(root as THREE.Sprite).isSprite) {
        if (
          root !== this.worldPistolObject &&
          root !== this.tableKnifeObject &&
          root !== this.headlampWallObject
        ) {
          this.shootableMeshes.push(root);
        }
      }
      if (
        root === this.worldPistolObject ||
        root === this.tableKnifeObject ||
        root === this.headlampWallObject ||
        root === this.cardboardScrapGroup ||
        root === this.glassShardGroup ||
        root === this.ceramicShardGroup
      ) {
        return;
      }
      const children = root.children;
      for (let i = 0; i < children.length; i++) {
        collectVisibleMeshes(children[i]);
      }
    };
    collectVisibleMeshes(this.apartment?.root);
    collectVisibleMeshes(this.stairwell?.root);

    this.shootRaycaster.setFromCamera(_centerNdc, this.camera);
    this.shootRaycaster.near = 0.08;
    this.shootRaycaster.far = PISTOL_RAY_MAX_DIST;
    const hits = this.shootRaycaster.intersectObjects(this.shootableMeshes, false);
    if (hits.length > 0) {
      this.handleBulletHit(hits[0], PISTOL_DAMAGE);
    }
  }

  private handleBulletHit(hit: THREE.Intersection, damage: number): void {
    // Base damage hook ready for future enemies/destructibles
    void damage;

    if (hit.face) {
      _normalMat3.getNormalMatrix(hit.object.matrixWorld);
      _hitNormalWorld.copy(hit.face.normal).applyMatrix3(_normalMat3).normalize();
      if (_hitNormalWorld.dot(this.shootRaycaster.ray.direction) > 0) {
        _hitNormalWorld.negate();
      }
    } else {
      _hitNormalWorld.copy(this.shootRaycaster.ray.direction).negate().normalize();
    }

    const mesh = hit.object as THREE.Mesh;
    const dynId = mesh.userData?.dynamicPropId as string | undefined;
    if (dynId !== undefined) {
      const idx = this.dynamicPropsById.get(dynId);
      if (idx !== undefined) {
        const entry = this.dynamicProps[idx];
        const rayDir = this.shootRaycaster.ray.direction;
        const res = applyBulletImpulse(entry.state, hit.point, rayDir);
        if (res.applied) {
          if (entry.state.kind === 'box') {
            if (res.destroyedNow) {
              entry.obj.visible = false;
              this.disableStaticCollider(entry.state.id, entry.colliderBucket);
              spawnCardboardScrapBurst(
                this.cardboardScrapStates,
                res.worldCenter,
                rayDir,
                entry.state.floorY,
                22,
                true,
              );
              this.cardboardScrapActive = true;
              this.cardboardScrapGroup.visible = true;
            } else {
              spawnCardboardScrapBurst(
                this.cardboardScrapStates,
                hit.point,
                rayDir,
                entry.state.floorY,
                6,
                false,
              );
              this.cardboardScrapActive = true;
              this.cardboardScrapGroup.visible = true;
            }
          }
          if (entry.state.kind === 'glass_bottle') {
            if (res.destroyedNow) {
              entry.obj.visible = false;
              spawnFragileShardBurst(
                this.glassShardStates,
                res.worldCenter,
                rayDir,
                entry.state.floorY,
                22,
                false,
              );
              this.glassShardActive = true;
              this.glassShardGroup.visible = true;
              this.audio.playGlassShatter();
            }
            return;
          }
          if (entry.state.kind === 'ceramic_vase') {
            if (res.destroyedNow) {
              entry.obj.visible = false;
              spawnFragileShardBurst(
                this.ceramicShardStates,
                res.worldCenter,
                rayDir,
                entry.state.floorY,
                18,
                false,
              );
              this.ceramicShardActive = true;
              this.ceramicShardGroup.visible = true;
              this.audio.playCeramicShatter();
            }
            return;
          }
          if (entry.state.kind === 'candle') {
            const wasLit = entry.isLit !== false;
            entry.isLit = false;
            entry.isDisplaced = true;
            if (entry.candleIndex !== undefined) {
              this.candleLitFlags[entry.candleIndex] = false;
            }
            if (entry.candleRig) {
              entry.candleRig.flameMesh.visible = false;
              entry.candleRig.glowSprite.visible = false;
              entry.candleRig.waxMat.emissiveIntensity = 0;
              entry.candleRig.light.intensity = 0;
            }
            if (wasLit) {
              this.audio.playCandleSnuff();
            }
            this.ballistics.spawnDust(hit.point, _hitNormalWorld);
            return;
          }
          // Avoid leaving a floating bullet-hole decal on a flying/destroyed prop
          this.ballistics.spawnDust(hit.point, _hitNormalWorld);
          this.audio.playImpactConcrete();
          return;
        }
      }
    }

    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const std = mat as THREE.MeshStandardMaterial | undefined;
    const surface = classifyHitSurface({
      objectSurfaceType: mesh.userData?.surfaceType,
      materialSurfaceType: mat?.userData?.surfaceType,
      parentSurfaceType: mesh.parent?.userData?.surfaceType,
      metalness: typeof std?.metalness === 'number' ? std.metalness : undefined,
      objectName: mesh.name,
      materialName: mat?.name,
    });

    let decalAnchor: THREE.Object3D | null = null;
    const doorPivot = this.apartment?.entranceDoorPivot ?? null;
    if (doorPivot) {
      let cur: THREE.Object3D | null = mesh;
      while (cur) {
        if (cur === doorPivot) {
          decalAnchor = doorPivot;
          break;
        }
        cur = cur.parent;
      }
    }

    this.ballistics.spawnDecal(hit.point, _hitNormalWorld, surface, decalAnchor);
    if (surface === 'metal') {
      this.ballistics.spawnSparks(hit.point, _hitNormalWorld);
      this.audio.playImpactMetal();
      const isPressurized = Boolean(
        mesh.userData?.pressurized ||
          mat?.userData?.pressurized ||
          mesh.parent?.userData?.pressurized,
      );
      if (isPressurized) {
        const unitId = classifyPressurizedUnitId(hit.point);
        const gasHit = registerPressurizedHit(
          this.pipeGasTracker,
          unitId,
          GAS_MAX_SHOTS_PER_UNIT,
        );
        if (gasHit.allowed) {
          // Blend surface normal with opposite ray direction so inner radiator fins vent outward
          _gasJetDir
            .copy(_hitNormalWorld)
            .multiplyScalar(0.52)
            .addScaledVector(this.shootRaycaster.ray.direction, -0.48)
            .normalize();
          this.pipeGas.spawnJet(hit.point, _gasJetDir, gasHit.pressure);
          this.audio.playGasLeakHiss(GAS_JET_DURATION_SEC, gasHit.pressure);
        }
      }
    } else if (surface === 'glass') {
      spawnFragileShardBurst(
        this.glassShardStates,
        hit.point,
        this.shootRaycaster.ray.direction,
        this.playerY,
        6,
        true,
      );
      this.glassShardActive = true;
      this.glassShardGroup.visible = true;
      this.audio.playImpactGlass();
    } else {
      this.ballistics.spawnDust(hit.point, _hitNormalWorld);
      this.audio.playImpactConcrete();
    }
  }

  private tagDynamicPropMeshes(root: THREE.Object3D, propId: string): void {
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.dynamicPropId = propId;
      }
    });
  }

  private disableStaticCollider(colliderId: string, bucket: 'apartment' | 'floor5'): void {
    const list = bucket === 'apartment' ? this.apartmentColliders : this.stairwellCollidersByFloor[5];
    const idx = list.findIndex((c) => c.id === colliderId);
    if (idx >= 0) {
      list.splice(idx, 1);
      this.lastActiveColliderKey = '';
      this.rebuildActiveColliders(
        this.stairwellVisible,
        this.stairwell?.getActiveFloor() ?? 3,
        this.apartmentInteriorVisible,
      );
    }
  }

  private registerDynamicProps(apartment: BuiltApartment, stairwell: BuiltStairwell): void {
    this.dynamicProps.length = 0;
    this.dynamicPropsById.clear();
    this.candleLitFlags = new Array(apartment.candles.length).fill(true);
    this.showCandleRelight = false;
    this.relightTargetIdx = -1;

    apartment.root.updateMatrixWorld(true);

    const pushEntry = (
      state: DynamicPropState,
      obj: THREE.Object3D,
      colliderBucket: 'apartment' | 'floor5',
      candleLight?: THREE.PointLight,
      lightLocalOffset?: THREE.Vector3,
      extras?: {
        candleRig?: CandleRig;
        candleIndex?: number;
        isLit?: boolean;
        isDisplaced?: boolean;
        spawnPos?: THREE.Vector3;
        spawnQuat?: THREE.Quaternion;
        spawnLightPos?: THREE.Vector3;
      },
    ) => {
      this.tagDynamicPropMeshes(obj, state.id);
      this.dynamicPropsById.set(state.id, this.dynamicProps.length);
      this.dynamicProps.push({
        state,
        obj,
        candleLight,
        lightLocalOffset,
        colliderBucket,
        ...extras,
      });
    };

    // 1. Apartment wax candles (hoisted PointLights track candle flame world position)
    const tableSupport = { minX: -0.88, maxX: 0.68, minZ: -3.48, maxZ: -2.62, topY: 0.76 };
    const sideboardSupport = { minX: 2.53, maxX: 3.11, minZ: -2.96, maxZ: -1.54, topY: 0.88 };
    const crateSupport = { minX: 3.39, maxX: 3.85, minZ: -0.25, maxZ: 0.21, topY: 0.56 };

    for (let i = 0; i < apartment.candles.length && i < CANDLE_PLACEMENTS.length; i++) {
      const rig = apartment.candles[i];
      const spec = CANDLE_PLACEMENTS[i];
      const isPantry = spec.id === 'candle_pantry_dim';
      const isSide = spec.id === 'candle_lr_side';
      const support = isPantry ? crateSupport : isSide ? sideboardSupport : tableSupport;
      const bounds = isPantry
        ? { minX: 1.22, maxX: 3.98, minZ: -0.28, maxZ: 2.68 }
        : { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 };
      const lightOffset = new THREE.Vector3(0, 0.254 * spec.scale, 0);
      const state = createDynamicPropState({
        id: spec.id,
        kind: 'candle',
        x: rig.group.position.x,
        y: rig.group.position.y,
        z: rig.group.position.z,
        yaw: rig.group.rotation.y,
        centerOffsetY: 0.11 * spec.scale,
        halfExtents: { x: 0.062 * spec.scale, y: 0.115 * spec.scale, z: 0.062 * spec.scale },
        floorY: 0,
        supportSurface: support,
        bounds,
        maxHits: Infinity,
      });
      pushEntry(state, rig.group, 'apartment', rig.light, lightOffset, {
        candleRig: rig,
        candleIndex: i,
        isLit: true,
        isDisplaced: false,
        spawnPos: rig.group.position.clone(),
        spawnQuat: rig.group.quaternion.clone(),
        spawnLightPos: rig.light.position.clone(),
      });
    }

    // 1b. Living room table glass bottle (1-hit shatter)
    if (apartment.glassBottle) {
      const bWorld = new THREE.Vector3();
      apartment.glassBottle.getWorldPosition(bWorld);
      const bottleState = createDynamicPropState({
        id: 'lr_glass_bottle',
        kind: 'glass_bottle',
        x: bWorld.x,
        y: bWorld.y,
        z: bWorld.z,
        centerOffsetY: 0.13,
        halfExtents: { x: 0.04, y: 0.135, z: 0.04 },
        floorY: 0,
        bounds: { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 },
        maxHits: 1,
      });
      pushEntry(bottleState, apartment.glassBottle, 'apartment');
    }

    // 1c. Living room sideboard ceramic vase (1-hit shatter)
    if (apartment.ceramicVase) {
      const vWorld = new THREE.Vector3();
      apartment.ceramicVase.getWorldPosition(vWorld);
      const vaseState = createDynamicPropState({
        id: 'lr_ceramic_vase',
        kind: 'ceramic_vase',
        x: vWorld.x,
        y: vWorld.y,
        z: vWorld.z,
        centerOffsetY: 0.13,
        halfExtents: { x: 0.08, y: 0.13, z: 0.08 },
        floorY: 0,
        bounds: { minX: -3.05, maxX: 3.05, minZ: -5.45, maxZ: -0.95 },
        maxHits: 1,
      });
      pushEntry(vaseState, apartment.ceramicVase, 'apartment');
    }

    // 2. Apartment living room wooden stool
    if (apartment.stool) {
      const st = apartment.stool;
      const state = createDynamicPropState({
        id: 'lr_stool',
        kind: 'stool',
        x: st.position.x,
        y: st.position.y,
        z: st.position.z,
        yaw: st.rotation.y,
        centerOffsetY: 0.25,
        halfExtents: { x: 0.19, y: 0.25, z: 0.19 },
        floorY: 0,
        bounds: { minX: -3.0, maxX: 3.0, minZ: -5.4, maxZ: -0.98 },
        maxHits: Infinity,
      });
      pushEntry(state, st, 'apartment');
    }

    // 3. Floor 5 corrugated cardboard box (hops/bounces twice, tears apart & disappears on 3rd shot)
    const swProps = stairwell.dynamicProps;
    if (swProps) {
      const box = swProps.boxF5;
      const f5Bounds = {
        minX: swProps.boxF5Bounds.minX,
        maxX: swProps.boxF5Bounds.maxX,
        minZ: swProps.boxF5Bounds.minZ,
        maxZ: swProps.boxF5Bounds.maxZ,
      };
      const boxState = createDynamicPropState({
        id: 'sw_f5_box',
        kind: 'box',
        x: box.position.x,
        y: box.position.y,
        z: box.position.z,
        yaw: box.rotation.y,
        centerOffsetY: 0,
        halfExtents: { x: 0.27, y: 0.21, z: 0.23 },
        floorY: swProps.boxF5FloorY,
        bounds: f5Bounds,
        maxHits: 3,
      });
      pushEntry(boxState, box, 'floor5');

      // 4. Floor 5 Soviet splayed wooden stool
      const stool = swProps.stoolF5;
      const stoolState = createDynamicPropState({
        id: 'sw_f5_stool',
        kind: 'stool',
        x: stool.position.x,
        y: stool.position.y,
        z: stool.position.z,
        yaw: stool.rotation.y,
        centerOffsetY: 0.24,
        halfExtents: { x: 0.19, y: 0.24, z: 0.19 },
        floorY: swProps.stoolF5FloorY,
        bounds: f5Bounds,
        maxHits: Infinity,
      });
      pushEntry(stoolState, stool, 'floor5');

      // Pre-create reusable torn kraft cardboard shard meshes inside floorGroups[5] (zero-stall tearing)
      this.cardboardScrapMeshes.length = 0;
      const kraftShades = [0x9f7e55, 0x8a6b44, 0xb19066];
      const scrapMats = kraftShades.map(
        (hex) => new THREE.MeshLambertMaterial({ color: hex, side: THREE.DoubleSide }),
      );
      const baseShardGeo = new THREE.BoxGeometry(0.11, 0.008, 0.075);
      for (let i = 0; i < this.cardboardScrapStates.length; i++) {
        const shard = new THREE.Mesh(baseShardGeo, scrapMats[i % scrapMats.length]);
        shard.visible = false;
        shard.castShadow = false;
        shard.receiveShadow = true;
        this.cardboardScrapGroup.add(shard);
        this.cardboardScrapMeshes.push(shard);
      }
      this.cardboardScrapGroup.visible = false;
      stairwell.floorGroups[5].add(this.cardboardScrapGroup);
    }

    // Reusable glass shard pool mounted in scene root (visible across apartment & stairwell windows)
    this.glassShardMeshes.length = 0;
    const glassShardGeo = new THREE.ConeGeometry(0.032, 0.068, 3);
    glassShardGeo.scale(1.0, 1.0, 0.18);
    const glassShardMat = new THREE.MeshStandardMaterial({
      color: 0x9fc2b2,
      transparent: true,
      opacity: 0.72,
      roughness: 0.15,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < this.glassShardStates.length; i++) {
      const shard = new THREE.Mesh(glassShardGeo, glassShardMat);
      shard.visible = false;
      shard.castShadow = false;
      shard.receiveShadow = false;
      this.glassShardGroup.add(shard);
      this.glassShardMeshes.push(shard);
    }
    this.glassShardGroup.visible = false;
    this.scene.add(this.glassShardGroup);

    // Reusable ceramic shard pool mounted in scene root
    this.ceramicShardMeshes.length = 0;
    const ceramicShardGeo = new THREE.DodecahedronGeometry(0.03, 0);
    ceramicShardGeo.scale(1.2, 0.35, 0.95);
    const ceramicShardMat = new THREE.MeshStandardMaterial({
      color: 0x524d44,
      roughness: 0.8,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < this.ceramicShardStates.length; i++) {
      const shard = new THREE.Mesh(ceramicShardGeo, ceramicShardMat);
      shard.visible = false;
      shard.castShadow = false;
      shard.receiveShadow = true;
      this.ceramicShardGroup.add(shard);
      this.ceramicShardMeshes.push(shard);
    }
    this.ceramicShardGroup.visible = false;
    this.scene.add(this.ceramicShardGroup);
  }

  private updateDynamicProps(dt: number): void {
    for (let i = 0; i < this.dynamicProps.length; i++) {
      const entry = this.dynamicProps[i];
      if (entry.state.sleeping || entry.state.destroyed) continue;
      const res = stepDynamicProp(entry.state, dt);
      if (res.moved) {
        entry.obj.position.set(entry.state.pos.x, entry.state.pos.y, entry.state.pos.z);
        entry.obj.quaternion.set(
          entry.state.quat.x,
          entry.state.quat.y,
          entry.state.quat.z,
          entry.state.quat.w,
        );
        if (entry.candleLight && entry.lightLocalOffset) {
          _tmpLightWorldPos
            .copy(entry.lightLocalOffset)
            .applyQuaternion(entry.obj.quaternion)
            .add(entry.obj.position);
          if (_tmpLightWorldPos.y < entry.state.floorY + 0.09) {
            _tmpLightWorldPos.y = entry.state.floorY + 0.09;
          }
          entry.candleLight.position.copy(_tmpLightWorldPos);
        }
        if (res.disabledColliderNow) {
          this.disableStaticCollider(entry.state.id, entry.colliderBucket);
        }
      }
    }

    // Lightweight prop-to-prop separation so knocked stools/boxes bump instead of overlapping
    for (let i = 0; i < this.dynamicProps.length; i++) {
      const ea = this.dynamicProps[i];
      if (ea.state.destroyed) continue;
      for (let j = i + 1; j < this.dynamicProps.length; j++) {
        const eb = this.dynamicProps[j];
        if (eb.state.destroyed) continue;
        if (resolveDynamicPropPairCollision(ea.state, eb.state)) {
          ea.obj.position.set(ea.state.pos.x, ea.state.pos.y, ea.state.pos.z);
          eb.obj.position.set(eb.state.pos.x, eb.state.pos.y, eb.state.pos.z);
        }
      }
    }

    if (this.cardboardScrapActive) {
      const anyActive = stepCardboardScrapPool(this.cardboardScrapStates, dt);
      for (let i = 0; i < this.cardboardScrapStates.length; i++) {
        const s = this.cardboardScrapStates[i];
        const m = this.cardboardScrapMeshes[i];
        if (!m) continue;
        if (!s.active || s.scaleFactor <= 0.01) {
          m.visible = false;
          continue;
        }
        m.visible = true;
        m.position.set(s.pos.x, s.pos.y, s.pos.z);
        m.rotation.set(s.rot.x, s.rot.y, s.rot.z);
        m.scale.set(
          s.scaleFactor * (0.75 + (i % 3) * 0.25),
          1,
          s.scaleFactor * (0.7 + ((i + 1) % 3) * 0.28),
        );
      }
      if (!anyActive) {
        this.cardboardScrapActive = false;
        this.cardboardScrapGroup.visible = false;
      }
    }

    if (this.glassShardActive) {
      const anyActive = stepFragileShardPool(this.glassShardStates, dt);
      for (let i = 0; i < this.glassShardStates.length; i++) {
        const s = this.glassShardStates[i];
        const m = this.glassShardMeshes[i];
        if (!m) continue;
        if (!s.active || s.scaleFactor <= 0.01) {
          m.visible = false;
          continue;
        }
        m.visible = true;
        m.position.set(s.pos.x, s.pos.y, s.pos.z);
        m.rotation.set(s.rot.x, s.rot.y, s.rot.z);
        const sx = s.scaleFactor * (0.72 + (i % 3) * 0.28);
        const sy = s.scaleFactor * (0.78 + ((i + 1) % 3) * 0.32);
        m.scale.set(sx, sy, sx);
      }
      if (!anyActive) {
        this.glassShardActive = false;
        this.glassShardGroup.visible = false;
      }
    }

    if (this.ceramicShardActive) {
      const anyActive = stepFragileShardPool(this.ceramicShardStates, dt);
      for (let i = 0; i < this.ceramicShardStates.length; i++) {
        const s = this.ceramicShardStates[i];
        const m = this.ceramicShardMeshes[i];
        if (!m) continue;
        if (!s.active || s.scaleFactor <= 0.01) {
          m.visible = false;
          continue;
        }
        m.visible = true;
        m.position.set(s.pos.x, s.pos.y, s.pos.z);
        m.rotation.set(s.rot.x, s.rot.y, s.rot.z);
        const k = s.scaleFactor * (0.7 + (i % 3) * 0.28);
        m.scale.set(k, k, k);
      }
      if (!anyActive) {
        this.ceramicShardActive = false;
        this.ceramicShardGroup.visible = false;
      }
    }
  }

  public relightNearestCandle(): void {
    const idx = this.relightTargetIdx;
    if (idx < 0 || idx >= this.dynamicProps.length) return;
    const entry = this.dynamicProps[idx];
    if (entry.state.kind !== 'candle' || !entry.candleRig || !entry.spawnPos || !entry.spawnQuat) {
      return;
    }

    resetDynamicPropToSpawn(entry.state);
    entry.obj.position.copy(entry.spawnPos);
    entry.obj.quaternion.copy(entry.spawnQuat);
    if (entry.candleLight && entry.spawnLightPos) {
      entry.candleLight.position.copy(entry.spawnLightPos);
    }

    entry.isLit = true;
    entry.isDisplaced = false;
    if (entry.candleIndex !== undefined) {
      this.candleLitFlags[entry.candleIndex] = true;
    }

    const rig = entry.candleRig;
    rig.flameMesh.visible = true;
    rig.glowSprite.visible = true;
    rig.waxMat.emissiveIntensity = 0.08;
    rig.light.intensity = rig.baseIntensity;

    this.relightTargetIdx = -1;
    this.showCandleRelight = false;
    this.audio.unlockAndStartAmbience();
    this.audio.playCandleRelight();
    this.pushHudSnapshot(true);
  }

  public attackWithKnife(): void {
    if (!this.hasKnife) return;
    if (this.equipSwap.activeSlot !== SLOT_KNIFE || this.equipSwap.phase !== 'idle') return;
    this.audio.unlockAndStartAmbience();
    const { state, didStart } = beginKnifeAttack(this.knifeAttack);
    if (!didStart) return;
    this.knifeAttack = state;
    if (state.type === 'slash') {
      this.audio.playKnifeSlash();
    } else {
      this.audio.playKnifeThrust();
    }
  }

  public pickUpHeadlamp(): void {
    if (this.hasHeadlamp || !this.headlampLoaded) return;
    this.hasHeadlamp = true;
    this.showHeadlampPickup = false;
    this.headlampBattery = 100;
    this.headlampOn = false;
    // Completely hide, remove & free GPU geometries/materials/textures from Floor 5 nail
    if (this.headlampWallObject) {
      this.headlampWallObject.visible = false;
      this.headlampWallObject.parent?.remove(this.headlampWallObject);
      this.disposeObjectTree(this.headlampWallObject, true);
      this.headlampWallObject = null;
    }
    this.audio.unlockAndStartAmbience();
    this.audio.playHeadlampPickup();
    this.pushHudSnapshot(true);
  }

  public toggleHeadlamp(): void {
    if (this.inPeepholeMode) return;
    if (!this.hasHeadlamp || this.isHeadlampCharging()) return;
    this.audio.unlockAndStartAmbience();
    if (this.headlampBattery <= 0) {
      this.headlampOn = false;
      this.headlampSpot.intensity = 0;
      this.pushHudSnapshot(true);
      return;
    }
    this.headlampOn = !this.headlampOn;
    this.audio.playHeadlampClick(this.headlampOn);
    this.pushHudSnapshot(true);
  }

  public dismissChargerHint(): void {
    if (this.chargerState.hintRemainingSec <= 0) return;
    this.chargerState = { ...this.chargerState, hintRemainingSec: 0 };
    this.showChargerHint = false;
    this.pushHudSnapshot(true);
  }

  public jump(): void {
    if (this.inPeepholeMode) return;
    if (!this.gameplayStarted) return;
    this.audio.unlockAndStartAmbience();
    const res = tryStartJump(this.jumpState);
    if (res.jumped) {
      this.jumpState = res.state;
    }
  }

  public damagePlayer(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const prevInt = Math.round(this.health);
    this.health = clampPlayerHealth(this.health - amount, this.maxHealth);
    if (Math.round(this.health) !== prevInt) {
      this.pushHudSnapshot(true);
    }
  }

  public healPlayer(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const prevInt = Math.round(this.health);
    this.health = clampPlayerHealth(this.health + amount, this.maxHealth);
    if (Math.round(this.health) !== prevInt) {
      this.pushHudSnapshot(true);
    }
  }

  public startCharger(target: ChargeTarget): boolean {
    if (!this.chargerLoaded || this.chargerState.isCharging) return false;
    if (target === 'headlamp' && !this.hasHeadlamp) return false;
    const currentPct = target === 'handheld' ? Math.round(this.battery) : Math.round(this.headlampBattery);
    if (currentPct >= 100) return false;

    this.audio.unlockAndStartAmbience();
    this.chargerState = {
      ...this.chargerState,
      isCharging: true,
      target,
      chargeRemainingSec: CHARGER_CHARGE_DURATION_SEC,
    };
    this.chargerDisplaySeconds = Math.ceil(CHARGER_CHARGE_DURATION_SEC);
    this.showChargerInteract = false;

    if (target === 'handheld') {
      // Strictly intensity = 0 (never toggle light.visible!)
      this.flashlightOn = false;
      this.isLowFlickering = false;
      this.spotLight.intensity = 0;
      this.spotSpillLight.intensity = 0;
      // Lower flashlight smoothly and keep arm hidden off-screen while charging.
      // Leave knife calmly in hand if player already holds/switches to slot 2.
      if (this.equipSwap.pendingSlot === SLOT_FLASHLIGHT) {
        this.equipSwap = beginEquipSwap(this.equipSwap, SLOT_NONE);
      }
    } else if (target === 'headlamp') {
      // Strictly intensity = 0 (never toggle light.visible!)
      this.headlampOn = false;
      this.headlampSpot.intensity = 0;
    }

    this.syncChargerLed(this.elapsedSeconds);
    this.audio.playChargerStart();
    this.pushHudSnapshot(true);
    return true;
  }

  public toggleEntranceDoor(): void {
    if (this.inPeepholeMode) return;
    if (!this.entranceDoorUnlocked) return;
    this.audio.unlockAndStartAmbience();
    this.entranceDoorOpen = !this.entranceDoorOpen;
    this.entranceDoorAnimStartAngle = this.entranceDoorAngle;
    this.entranceDoorAnimTargetAngle = this.entranceDoorOpen ? DOOR_OPEN_ANGLE : 0;
    this.entranceDoorAnimElapsed = 0;
    this.entranceDoorAnimating = true;
    if (this.entranceDoorOpen && this.stairwell) {
      // Immediately reveal stairwell before the first frame of opening animation
      this.stairwellVisible = true;
      this.stairwell.root.visible = true;
      this.stairwell.setActiveState(true, this.playerY);
      this.rebuildActiveColliders(true, this.stairwell.getActiveFloor(), true);
      this.audio.playDoorOpenCreak();
    } else {
      this.audio.playDoorCloseThud();
    }
    this.pushHudSnapshot(true);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = this.inPeepholeMode ? PEEPHOLE_FOV_DEG : aspect < 0.85 ? 66 : 58;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.apartment && this.stairwell) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' ||
        code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
      this.keysPressed.add(code);
      this.audio.unlockAndStartAmbience();
    } else if (code === 'KeyF' && !e.repeat) {
      this.toggleFlashlight();
    } else if (code === 'Digit1' && !e.repeat) {
      this.selectInventorySlot(SLOT_FLASHLIGHT);
    } else if (code === 'Digit2' && !e.repeat) {
      this.selectInventorySlot(SLOT_KNIFE);
    } else if (code === 'Digit3' && !e.repeat) {
      this.selectInventorySlot(SLOT_PISTOL);
    } else if (code === 'Space' && !e.repeat) {
      e.preventDefault();
      this.jump();
    } else if (code === 'Escape' && !e.repeat && this.inPeepholeMode) {
      e.preventDefault();
      this.exitPeephole();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keysPressed.delete(e.code);
  }

  private handleContextLost(e: Event): void {
    e.preventDefault();
    this.contextLost = true;
  }

  private handleContextRestored(): void {
    this.contextLost = false;
    this.lastTimeMs = performance.now();
    if (this.loopStarted && this.apartment && this.stairwell) {
      this.startLoop();
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    this.loopStarted = true;
    const tick = () => {
      if (this.disposed || this.contextLost) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimeMs) / 1000));
      this.lastTimeMs = now;
      if (this.gameplayStarted) {
        this.elapsedSeconds += dt;
      }

      this.update(dt, now);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = window.requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = window.requestAnimationFrame(tick);
    }
  }

  private update(dt: number, nowMs: number): void {
    if (!this.apartment || !this.stairwell) return;
    const t = this.elapsedSeconds;

    // 1. Combine touch joystick + keyboard WASD/arrows (frozen until loading overlay finishes settling)
    let kx = 0;
    let ky = 0;
    if (this.gameplayStarted) {
      if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) ky += 1;
      if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) ky -= 1;
      if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) kx += 1;
      if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) kx -= 1;
    }

    const ix =
      this.gameplayStarted && !this.inPeepholeMode
        ? this.moveInputX !== 0 || this.moveInputY !== 0
          ? this.moveInputX
          : kx
        : 0;
    const iy =
      this.gameplayStarted && !this.inPeepholeMode
        ? this.moveInputX !== 0 || this.moveInputY !== 0
          ? this.moveInputY
          : ky
        : 0;

    // Sprint activates strictly from dragging joystick above its outer boundary + available stamina
    const hasForwardInput = iy > 0.25 && Math.hypot(ix, iy) > 0.25;
    const wantsSprint = this.gameplayStarted && this.sprintInputActive && hasForwardInput;
    const staminaStep = stepPlayerStamina(this.staminaState, dt, wantsSprint);
    this.staminaState = staminaStep.state;
    this.isActivelySprinting = staminaStep.isSprinting;
    if (this.gameplayStarted) {
      this.audio.updateFatigueBreathing(
        dt,
        this.staminaState.value,
        STAMINA_MAX,
        staminaStep.isSprinting,
        this.settingsOpen || this.inPeepholeMode,
      );
    }

    this.sprintFactor = THREE.MathUtils.damp(this.sprintFactor, staminaStep.isSprinting ? 1 : 0, 7.5, dt);
    if (this.sprintFactor < 0.004) this.sprintFactor = 0;
    const effectiveMoveSpeed = computeEffectiveMoveSpeed(MOVE_SPEED, this.sprintFactor);

    const moveDelta = computeMovementDelta(ix, iy, this.yaw, effectiveMoveSpeed, dt);
    const speedMag = Math.hypot(moveDelta.x, moveDelta.z) / Math.max(dt, 1e-4);

    const prevX = this.playerX;
    const prevZ = this.playerZ;
    const preMoveFeetY = this.playerY + this.jumpState.offsetY;
    const stepForgiveness = this.jumpState.isGrounded ? 0 : FURNITURE_STEP_FORGIVENESS;
    if (speedMag > 0.01) {
      const next = resolvePlayerCollisions(
        { x: this.playerX + moveDelta.x, z: this.playerZ + moveDelta.z },
        PLAYER_RADIUS,
        this.activeColliders,
        4,
        preMoveFeetY,
        stepForgiveness,
      );
      this.playerX = next.x;
      this.playerZ = next.z;
    }

    const baseFloorY = sampleStairwellGroundY(this.playerX, this.playerZ, this.playerY);
    const supportY = sampleFurnitureSupportY(
      this.playerX,
      this.playerZ,
      PLAYER_RADIUS,
      baseFloorY,
      preMoveFeetY,
      this.activeColliders,
    );
    const supportTransition = resolveVerticalSupportTransition(this.playerY, this.jumpState, supportY);
    this.playerY = supportTransition.groundY;
    this.jumpState = supportTransition.jumpState;
    if (supportTransition.shouldDampGround) {
      this.playerY = THREE.MathUtils.damp(this.playerY, supportY, 22, dt);
      if (Math.abs(this.playerY - supportY) < 0.002) {
        this.playerY = supportY;
      }
    }

    const actualMoved = Math.hypot(this.playerX - prevX, this.playerZ - prevZ);
    const actualSpeed = actualMoved / Math.max(dt, 1e-4);

    // 2. Head bobbing, footsteps synced to real displacement, and gentle idle breathing
    const isMoving = actualMoved > 0.002;
    const prevWalkPhase = this.walkPhase;
    if (isMoving) {
      this.walkPhase += dt * (6.8 + actualSpeed * 1.15);
      if (this.jumpState.isGrounded && didCrossFootstepTrough(prevWalkPhase, this.walkPhase)) {
        this.audio.playFootstep(this.footstepSide);
        this.footstepSide = this.footstepSide === 1 ? -1 : 1;
      }
    } else {
      this.walkPhase += dt * 1.25;
    }

    // Rare spatialized scare events every 2–3 minutes
    let doorStateChanged = false;
    if (this.gameplayStarted) {
      this.scareTimerSeconds -= dt;
      if (this.scareTimerSeconds <= 0) {
        this.audio.playRandomScareEvent({
          x: this.playerX,
          z: this.playerZ,
          yaw: this.yaw,
        });
        this.scareTimerSeconds = computeNextScareIntervalSeconds();
      }

      // 4-minute (240s) story event: 7 heavy fast knocks -> permanent entrance door unlock
      if (!this.entranceDoorEventTriggered && t >= DOOR_UNLOCK_SECONDS) {
        this.startUrgentDoorEvent(t);
      }
    }

    while (this.pendingKnockTimes.length > 0 && t >= this.pendingKnockTimes[0]) {
      this.pendingKnockTimes.shift();
      const strength = computeKnockShakeStrength(this.playerX, this.playerZ, this.currentZone);
      if (strength > 0) {
        this.knockShakeImpulse = Math.max(this.knockShakeImpulse, strength);
      }
      // Open the one-time 15-second peephole window immediately after the 7th heavy knock
      if (
        this.entranceDoorEventTriggered &&
        this.pendingKnockTimes.length === 0 &&
        !this.lastDoorKnocksWindowOpened
      ) {
        this.lastDoorKnocksWindowOpened = true;
        openKnocksPeepholeWindow(this.peepholeEventState, t);
      }
    }

    if (this.entranceDoorEventTriggered && !this.entranceDoorUnlocked && t >= this.entranceDoorUnlockTime) {
      this.entranceDoorUnlocked = true;
      doorStateChanged = true;
      if (!this.lastDoorKnocksWindowOpened) {
        this.lastDoorKnocksWindowOpened = true;
        openKnocksPeepholeWindow(this.peepholeEventState, t);
      }
    }

    // Smooth easeInOut entrance door hinge animation + live OBB collision update
    if (this.entranceDoorAnimating) {
      this.entranceDoorAnimElapsed += dt;
      const progress = Math.min(1, this.entranceDoorAnimElapsed / DOOR_ANIM_DURATION);
      const eased = easeInOutCubic(progress);
      this.entranceDoorAngle = THREE.MathUtils.lerp(
        this.entranceDoorAnimStartAngle,
        this.entranceDoorAnimTargetAngle,
        eased,
      );
      this.apartment.entranceDoorPivot.rotation.y = this.entranceDoorAngle;
      this.syncEntranceDoorCollider(this.entranceDoorAngle);
      if (progress >= 1) {
        this.entranceDoorAnimating = false;
        this.entranceDoorAngle = this.entranceDoorAnimTargetAngle;
        // Ensure final resting state matches closing thud cleanly
      }
    }

    // Decay subtle knock micro-shake impulse
    this.knockShakeImpulse *= Math.exp(-14 * dt);
    if (this.knockShakeImpulse < 0.004) this.knockShakeImpulse = 0;
    const shakeX = this.knockShakeImpulse > 0 ? Math.sin(t * 78) * 0.011 * this.knockShakeImpulse : 0;
    const shakeY = this.knockShakeImpulse > 0 ? Math.cos(t * 92) * 0.013 * this.knockShakeImpulse : 0;
    const shakePitch = this.knockShakeImpulse > 0 ? Math.sin(t * 84) * 0.006 * this.knockShakeImpulse : 0;

    const activeSprintBob =
      isMoving && this.jumpState.isGrounded
        ? this.sprintFactor * Math.min(1, actualSpeed / (MOVE_SPEED * 1.12))
        : 0;
    if (activeSprintBob > 0.01) {
      // Smooth single-stride human running rhythm (~1.2 full cycles/sec)
      this.runStridePhase += dt * (6.6 + activeSprintBob * 1.4);
    }

    const airborneBobScale = this.jumpState.isGrounded ? 1 : 0.2;
    const bobAmpY = (isMoving ? 0.042 + 0.014 * activeSprintBob : 0.008) * airborneBobScale;
    const bobAmpX = (isMoving ? 0.022 + 0.007 * activeSprintBob : 0.004) * airborneBobScale;
    const bobY = Math.sin(this.walkPhase * (isMoving ? 2 : 1)) * bobAmpY;
    const bobX = Math.cos(this.walkPhase) * bobAmpX;

    // Advance jump relative to groundY while enforcing apartment/stairwell ceiling & door header clearance
    const baseCeilingY = sampleStairwellCeilingY(this.playerX, this.playerZ, this.playerY);
    const ceilingY = clampCeilingWithOverheadColliders(
      this.playerX,
      this.playerZ,
      PLAYER_RADIUS,
      this.playerY,
      baseCeilingY,
      this.activeColliders,
    );
    const jumpStep = stepPlayerJump(this.jumpState, dt, this.playerY, EYE_HEIGHT, ceilingY);
    this.jumpState = jumpStep.state;
    if (jumpStep.justLanded) {
      this.audio.playLandingThud(jumpStep.landingStrength);
    }

    // Advance pistol recoil spring before updating camera so camera & arm kick stay in sync and return to this.pitch
    this.pistolRecoil = stepPistolRecoil(this.pistolRecoil, dt);
    const recoilPitch = this.equipSwap.activeSlot === SLOT_PISTOL ? this.pistolRecoil.camPitchOffsetRad : 0;

    this.camera.position.set(
      this.playerX + shakeX,
      this.playerY + this.jumpState.offsetY + EYE_HEIGHT + bobY + shakeY + jumpStep.cameraDipY,
      this.playerZ,
    );
    this.camera.rotation.set(
      Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch + shakePitch + recoilPitch)),
      this.yaw,
      0,
    );
    this.camera.updateMatrixWorld();

    // 3. Smooth hand sway & natural single-stride running arm raise/lower posture
    this.lookVelYaw = THREE.MathUtils.damp(this.lookVelYaw, 0, 8.5, dt);
    this.lookVelPitch = THREE.MathUtils.damp(this.lookVelPitch, 0, 8.5, dt);

    const runArm = computeRunningArmMotion(this.runStridePhase, activeSprintBob);
    const walkRotScale = 1 - activeSprintBob * 0.65;
    _camQuat.copy(this.camera.quaternion);
    _euler.set(
      this.lookVelPitch * 0.65 + bobY * 0.35 * walkRotScale + runArm.rotX,
      this.lookVelYaw * 0.65 + bobX * 0.45 * walkRotScale + runArm.rotY,
      -this.lookVelYaw * 0.5 + runArm.rotZ,
    );
    _swayQuat.setFromEuler(_euler);

    this.handAnchor.position.copy(this.camera.position);
    this.handAnchor.position.y += jumpStep.handDipY;
    if (activeSprintBob > 0.001) {
      _handRunOffset.set(runArm.offsetX, runArm.offsetY, runArm.offsetZ);
      _handRunOffset.applyQuaternion(this.camera.quaternion);
      this.handAnchor.position.add(_handRunOffset);
    }
    const swayFollowRate = THREE.MathUtils.lerp(18, 10.5, activeSprintBob);
    this.handAnchor.quaternion.slerp(_camQuat.multiply(_swayQuat), 1 - Math.exp(-swayFollowRate * dt));

    // 3b. Portal culling: stairwell ↔ apartment interior + per-floor zone activation
    const knockNearUnlock =
      this.entranceDoorEventTriggered &&
      !this.entranceDoorUnlocked &&
      t >= this.entranceDoorUnlockTime - 0.25;
    const shouldShowStairwell =
      this.inPeepholeMode ||
      this.entranceDoorOpen ||
      this.entranceDoorAnimating ||
      this.entranceDoorAngle > 0.0005 ||
      this.playerZ > 4.55 ||
      Math.abs(this.playerY) > 0.4 ||
      knockNearUnlock;
    if (shouldShowStairwell !== this.stairwellVisible) {
      this.stairwellVisible = shouldShowStairwell;
      this.stairwell.root.visible = shouldShowStairwell;
    }
    this.stairwell.setActiveState(shouldShowStairwell, this.inPeepholeMode ? 0 : this.playerY);

    const aptLimit = this.apartmentInteriorVisible ? 1.95 : 1.72;
    const shouldShowAptInterior = !shouldShowStairwell || Math.abs(this.playerY) <= aptLimit;
    if (shouldShowAptInterior !== this.apartmentInteriorVisible) {
      this.apartmentInteriorVisible = shouldShowAptInterior;
      this.apartment.interiorGroup.visible = shouldShowAptInterior;
      if (!shouldShowAptInterior) {
        for (let i = 0; i < this.apartment.candles.length; i++) {
          this.apartment.candles[i].light.intensity = 0;
        }
      }
    }
    this.rebuildActiveColliders(
      shouldShowStairwell,
      this.stairwell.getActiveFloor(),
      shouldShowAptInterior || Math.abs(this.playerY) <= 2.3,
    );

    // 3c. Smooth anti-wall-clipping pullback & lowering of arm + item-swap animation
    const wallProx = measureHandWallProximity(this.playerX, this.playerZ, this.yaw, this.activeColliders, this.playerY);
    this.wallPullback = THREE.MathUtils.lerp(this.wallPullback, wallProx.pullback, 1 - Math.exp(-10.5 * dt));
    if (this.wallPullback < 0.001 && wallProx.pullback === 0) this.wallPullback = 0;

    const swapStep = stepEquipSwap(this.equipSwap, dt);
    this.equipSwap = swapStep.state;
    const swapChanged = swapStep.didSwapItem;
    if (swapChanged) {
      if (this.equipSwap.activeSlot !== SLOT_KNIFE) {
        this.knifeAttack = cancelKnifeAttack(this.knifeAttack);
      }
      this.syncEquippedItemVisibility();
    }

    const attackStep = stepKnifeAttack(this.knifeAttack, dt);
    this.knifeAttack = attackStep.state;

    // Step embedded AnimationMixer, muzzle flash/light decay & ballistics VFX (pistolRecoil already stepped above)
    if (this.pistolMixer) {
      this.pistolMixer.update(dt);
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleFlashRig.group.visible = false;
        this.muzzleFlashRig.setVisualState(0);
      } else {
        const vis = computeMuzzleFlashVisual(this.muzzleFlashTimer);
        this.muzzleFlashRig.group.scale.setScalar(this.muzzleFlashBaseScale * vis.scale);
        this.muzzleFlashRig.setVisualState(vis.opacity);
      }
    }
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer = Math.max(0, this.muzzleLightTimer - dt);
      this.muzzleFlashLight.intensity = computeMuzzleFlashLightIntensity(this.muzzleLightTimer);
    } else if (this.muzzleFlashLight.intensity !== 0) {
      this.muzzleFlashLight.intensity = 0;
    }
    this.ballistics.update(dt);
    this.pipeGas.update(
      dt,
      this.container.clientHeight || window.innerHeight || 800,
      this.camera.fov,
    );
    this.updateDynamicProps(dt);

    const isHolstered =
      this.equipSwap.phase === 'holstered' || this.equipSwap.activeSlot === SLOT_NONE;

    if (this.armRig) {
      if (isHolstered) {
        // Keep arm completely hidden off-screen and prevent wallPullback from lifting it back into view
        const base = getArmViewmodelTransform(this.camera.aspect);
        this.armRig.root.visible = false;
        this.armRig.root.position.set(base.posX, base.posY + swapStep.swapDropY, base.posZ);
        this.armRig.setAttackBoneOffsets(ZERO_VEC3, 0);
        this.armRig.root.scale.setScalar(base.scale);
      } else {
        const base =
          this.equipSwap.activeSlot === SLOT_PISTOL
            ? getPistolViewmodelTransform(this.camera.aspect)
            : this.equipSwap.activeSlot === SLOT_KNIFE
              ? getKnifeViewmodelTransform(this.camera.aspect)
              : getArmViewmodelTransform(this.camera.aspect);
        const p = this.wallPullback;
        const extraPullZ = Math.max(0, -base.posZ - 0.33) * 0.85;
        const attackScale = 1 - p * 0.55;
        const rec = this.equipSwap.activeSlot === SLOT_PISTOL ? this.pistolRecoil : null;

        const baseX = base.posX + PULLBACK_MAX_OFFSET.x * p;
        const baseY = base.posY + PULLBACK_MAX_OFFSET.y * p + swapStep.swapDropY + (rec ? rec.kickY : 0);
        const baseZ = base.posZ + (PULLBACK_MAX_OFFSET.z + extraPullZ) * p + (rec ? rec.kickZ : 0);

        _armBaseEuler.set(base.rotXDeg * DEG_TO_RAD, base.rotYDeg * DEG_TO_RAD, base.rotZDeg * DEG_TO_RAD, 'YXZ');
        _armBaseQuat.setFromEuler(_armBaseEuler);
        _pullEuler.set(
          PULLBACK_MAX_ROT_DEG.pitch * p * DEG_TO_RAD + swapStep.swapPitchRad + (rec ? rec.pitchRad : 0),
          PULLBACK_MAX_ROT_DEG.yaw * p * DEG_TO_RAD,
          PULLBACK_MAX_ROT_DEG.roll * p * DEG_TO_RAD + (rec ? rec.rollRad : 0),
          'YXZ',
        );
        _pullDeltaQuat.setFromEuler(_pullEuler);
        _pullDeltaQuat.multiply(_armBaseQuat);

        if (attackStep.state.active) {
          // Keep the forearm root grounded in the lower-right corner while wrist & forearm twist drive the blade
          // cleanly across/forward toward the crosshair (prevents elbow from flying into midair).
          _attackEuler.set(
            attackStep.rotOffsetDeg[0] * DEG_TO_RAD,
            attackStep.rotOffsetDeg[1] * DEG_TO_RAD,
            attackStep.rotOffsetDeg[2] * DEG_TO_RAD,
            'YXZ',
          );
          _attackQuat.setFromEuler(_attackEuler);

          const attackPosScaleX = attackScale * (this.camera.aspect < 1 ? 0.68 : 1);
          const attackPosScaleY = attackScale * (this.camera.aspect < 1 ? 0.8 : 1);
          const attackPosScaleZ = attackScale * (this.camera.aspect < 1 ? 0.82 : 1);

          this.armRig.root.position.set(
            baseX + attackStep.posOffset[0] * attackPosScaleX,
            baseY + attackStep.posOffset[1] * attackPosScaleY,
            baseZ + attackStep.posOffset[2] * attackPosScaleZ,
          );
          this.armRig.root.quaternion.copy(_attackQuat).multiply(_pullDeltaQuat);
          this.armRig.setAttackBoneOffsets(attackStep.wristDeltaDeg, attackStep.twistDeltaDeg);
        } else {
          this.armRig.root.position.set(baseX, baseY, baseZ);
          this.armRig.root.quaternion.copy(_pullDeltaQuat);
          this.armRig.setAttackBoneOffsets(ZERO_VEC3, 0);
        }
        this.armRig.root.scale.setScalar(base.scale);
      }
    }

    // Apply subtle tactile camera punch on knife strike apex
    if (attackStep.hitPulse > 0) {
      const kickSign = attackStep.state.type === 'slash' ? -1 : 1;
      this.camera.rotation.x += kickSign * 0.011 * attackStep.hitPulse;
      if (attackStep.state.type === 'slash') {
        this.camera.rotation.y += 0.012 * attackStep.hitPulse;
      }
      this.camera.updateMatrixWorld();
    }

    // 4. Flashlight battery drain & low-battery flicker (paused while knife is equipped or charging)
    const prevOn = this.flashlightOn;
    const prevFlicker = this.isLowFlickering;
    const holdingFlashlight =
      this.equipSwap.activeSlot === SLOT_FLASHLIGHT && !this.isHandheldCharging();
    const fl = holdingFlashlight
      ? stepFlashlightBattery(this.battery, this.flashlightOn, this.gameplayStarted ? dt : 0, t)
      : { battery: this.battery, isOn: this.flashlightOn, isLowFlickering: this.isLowFlickering, beamFactor: 0 };
    if (holdingFlashlight) {
      this.battery = fl.battery;
      this.flashlightOn = fl.isOn;
      this.isLowFlickering = fl.isLowFlickering;
    }

    // 5. Sync SpotLight & spill directly to real Flashlight.glb lens world position & direction
    if (this.armRig) {
      this.handAnchor.updateMatrixWorld(true);
      this.armRig.flashlightSocket.getWorldQuaternion(_lensQuat);
      _forwardVec.set(0, 0, -1).applyQuaternion(_lensQuat).normalize();
      this.armRig.flashlightSocket.getWorldPosition(_targetWorldPos);
      // Place emitter clearly ahead of lens in open air (prevents thumb washout), pulling softly back near walls
      const emitterAhead = wallProx.hitDist !== null
        ? THREE.MathUtils.clamp(wallProx.hitDist - 0.54, -0.02, 0.115)
        : 0.115;
      _targetWorldPos.addScaledVector(_forwardVec, emitterAhead);
    } else {
      _forwardVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
      _targetWorldPos.set(0.06, -0.14, -0.60).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    }
    const dirAlpha = 1 - Math.exp(-(this.armRig ? 22 : 12.5) * dt);
    const posAlpha = 1 - Math.exp(-(this.armRig ? 24 : 18) * dt);
    this.smoothedBeamDir.lerp(_forwardVec, dirAlpha).normalize();
    this.smoothedBeamPos.lerp(_targetWorldPos, posAlpha);

    // Smoothly attenuate close-wall radiance to avoid harsh #FFFFFF blowout while keeping soft realistic bounce
    const wallGain = computeCloseWallLightGain(wallProx.hitDist);
    const spillGain = 0.52 + 0.48 * wallGain;
    const beamActive = holdingFlashlight && fl.beamFactor > 0.005;
    // Keep SpotLights ALWAYS visible = true (only intensity = 0 when off — zero shader recompilation!)
    this.spotLight.position.copy(this.smoothedBeamPos);
    this.spotSpillLight.position.copy(this.smoothedBeamPos);
    this.spotTarget.position.copy(this.smoothedBeamPos).addScaledVector(this.smoothedBeamDir, 5.0);
    this.spotLight.distance = THREE.MathUtils.lerp(18, 7.5, this.wallPullback);
    this.spotLight.intensity = beamActive ? FLASHLIGHT_MAX_INTENSITY * fl.beamFactor * wallGain : 0;
    this.spotSpillLight.angle = THREE.MathUtils.lerp(Math.PI / 2.7, Math.PI / 1.85, this.wallPullback);
    this.spotSpillLight.distance = THREE.MathUtils.lerp(7.5, 4.2, this.wallPullback);
    this.spotSpillLight.intensity = beamActive ? FLASHLIGHT_SPILL_INTENSITY * fl.beamFactor * spillGain : 0;
    // Sync scene-root handFillLight world position to handAnchor (zero GC allocations)
    _tmpLightWorldPos.copy(_handFillOffset).applyQuaternion(this.handAnchor.quaternion).add(this.handAnchor.position);
    this.handFillLight.position.copy(_tmpLightWorldPos);
    this.handFillLight.intensity = isHolstered
      ? 0
      : holdingFlashlight
        ? THREE.MathUtils.lerp(0.16, 0.42, this.wallPullback * fl.beamFactor)
        : 0.24;
    this.handFillLight.distance = holdingFlashlight
      ? THREE.MathUtils.lerp(1.05, 1.45, this.wallPullback)
      : 1.25;

    // 5b. Independent headlamp battery drain & camera-attached cool-white SpotLight (NEVER toggles .visible!)
    const prevHeadlampOn = this.headlampOn;
    const prevHeadlampBatInt = Math.round(this.headlampBattery);
    const headlampCharging = this.isHeadlampCharging();
    const hl =
      this.hasHeadlamp && !headlampCharging
        ? stepHeadlampBattery(this.headlampBattery, this.headlampOn, this.gameplayStarted ? dt : 0)
        : { battery: this.headlampBattery, isOn: false, beamFactor: 0 };
    if (this.hasHeadlamp) {
      if (headlampCharging) {
        this.headlampOn = false;
      } else {
        this.headlampBattery = hl.battery;
        this.headlampOn = hl.isOn;
      }
    }
    const headlampActive = this.hasHeadlamp && !headlampCharging && hl.isOn && hl.beamFactor > 0.005;
    _headlampUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
    _headlampDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    _headlampPos.copy(this.camera.position).addScaledVector(_headlampUp, 0.08);
    this.headlampSpot.position.copy(_headlampPos);
    this.headlampTarget.position.copy(_headlampPos).addScaledVector(_headlampDir, 5.0);
    this.headlampSpot.intensity = headlampActive ? HEADLAMP_MAX_INTENSITY * hl.beamFactor : 0;

    // 5c. Wall charging station: one-time hint trigger, 10s non-blocking countdown & emissive LED state
    const prevShowChargerHint = this.showChargerHint;
    const prevChargerCharging = this.chargerState.isCharging;
    const prevChargerTarget = this.chargerState.target;
    const prevChargerDisplaySec = this.chargerDisplaySeconds;
    if (shouldTriggerChargerHint(this.playerX, this.playerY, this.playerZ, this.chargerState, this.chargerLoaded)) {
      this.chargerState = {
        ...this.chargerState,
        hasSeenHint: true,
        hintRemainingSec: CHARGER_HINT_DURATION_SEC,
      };
    }
    const chStep = stepChargerState(this.chargerState, dt);
    this.chargerState = chStep.state;
    this.showChargerHint = chStep.hintVisible;
    this.chargerDisplaySeconds = chStep.displaySeconds;
    if (chStep.completedTarget) {
      if (chStep.completedTarget === 'handheld') {
        this.battery = 100;
        this.isLowFlickering = false;
        // Restore flashlight to hand smoothly unless player switched to the knife
        if (
          this.equipSwap.phase === 'holstered' ||
          (this.equipSwap.phase === 'lowering' && this.equipSwap.pendingSlot === SLOT_NONE)
        ) {
          const wasHolstered = this.equipSwap.phase === 'holstered';
          this.equipSwap = beginEquipSwap(this.equipSwap, SLOT_FLASHLIGHT);
          if (wasHolstered && this.equipSwap.phase === 'raising') {
            this.syncEquippedItemVisibility();
          }
        }
      } else if (chStep.completedTarget === 'headlamp') {
        this.headlampBattery = 100;
      }
      this.audio.playChargerComplete();
    }
    if (this.chargerState.isCharging || prevChargerCharging !== this.chargerState.isCharging) {
      this.syncChargerLed(t);
    }
    const chargerEventChanged =
      prevShowChargerHint !== this.showChargerHint ||
      prevChargerCharging !== this.chargerState.isCharging ||
      prevChargerTarget !== this.chargerState.target ||
      prevChargerDisplaySec !== this.chargerDisplaySeconds ||
      chStep.completedTarget !== null;

    // 6. Animate wax candles with natural chaotic flicker (skipped when apartment interior is occluded)
    if (this.apartmentInteriorVisible) {
      for (let i = 0; i < this.apartment.candles.length; i++) {
        const c = this.apartment.candles[i];
        if (this.candleLitFlags[i] === false) {
          c.light.intensity = 0;
          continue;
        }
        const p = c.phase;
        const n1 = Math.sin(t * 7.3 + p);
        const n2 = Math.sin(t * 16.9 + p * 1.7);
        const n3 = Math.sin(t * 3.1 + p * 0.4);
        let flicker = 0.86 + n1 * 0.09 + n2 * 0.06 + n3 * 0.08;
        if (c.isDying) {
          flicker = 0.62 + n1 * 0.22 + n2 * 0.16;
          if (Math.sin(t * 4.7 + p) < -0.78) flicker *= 0.32;
        }
        flicker = Math.max(0.22, Math.min(1.22, flicker));

        c.light.intensity = c.baseIntensity * flicker;
        c.flameMesh.scale.set(
          0.92 + flicker * 0.12,
          0.78 + flicker * 0.34,
          0.92 + flicker * 0.12,
        );
        c.flameMesh.rotation.z = Math.sin(t * 8.4 + p) * 0.12;
        c.flameMesh.rotation.x = Math.cos(t * 6.1 + p) * 0.09;

        const s = (c.isDying ? 0.18 : 0.33) * (0.85 + flicker * 0.24);
        c.glowSprite.scale.set(s, s * 1.18, 1);
        (c.glowSprite.material as THREE.SpriteMaterial).opacity = (c.isDying ? 0.46 : 0.72) * flicker;
      }

      // 7. Gentle floating dust motes drift
      const posAttr = this.apartment.dust.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = this.apartment.dust.basePositions;
      const phases = this.apartment.dust.phases;
      for (let i = 0; i < phases.length; i++) {
        const ph = phases[i];
        const idx = i * 3;
        arr[idx] = base[idx] + Math.sin(t * 0.24 + ph) * 0.14;
        arr[idx + 1] = base[idx + 1] + Math.sin(t * 0.18 + ph * 1.3) * 0.09;
        arr[idx + 2] = base[idx + 2] + Math.cos(t * 0.21 + ph * 0.8) * 0.14;
      }
      posAttr.needsUpdate = true;
    }

    // 6b. Peephole camera override, interior light suppression, shadow events & floating button DOM projection
    const doorPivot = this.apartment.entranceDoorPivot;
    doorPivot.updateMatrixWorld();
    const innerLocal =
      (doorPivot.userData.peepholeInnerLocalPos as THREE.Vector3 | undefined) ??
      _peepDefaultInnerLocal;
    const outerLocal =
      (doorPivot.userData.peepholeOuterLocalPos as THREE.Vector3 | undefined) ??
      _peepDefaultOuterLocal;
    _peepInnerWorld.copy(innerLocal).applyMatrix4(doorPivot.matrixWorld);
    _peepOuterWorld.copy(outerLocal).applyMatrix4(doorPivot.matrixWorld);

    if (this.inPeepholeMode) {
      // Suppress interior player lights so flashlight/headlamp NEVER bleed through the closed door
      this.spotLight.intensity = 0;
      this.spotSpillLight.intensity = 0;
      this.handFillLight.intensity = 0;
      this.headlampSpot.intensity = 0;
      if (this.armRig) {
        this.armRig.root.visible = false;
      }

      // Camera sits strictly outside the exterior lens looking out into the real stairwell landing
      this.peepholeBreathPhase += dt;
      const breathX = Math.sin(this.peepholeBreathPhase * 0.9) * 0.003;
      const breathY = Math.sin(this.peepholeBreathPhase * 1.4) * 0.004;
      const camX = _peepOuterWorld.x + breathX;
      const camY = _peepOuterWorld.y + breathY;
      const camZ = _peepOuterWorld.z + PEEPHOLE_OUTWARD_OFFSET_M;

      this.camera.position.set(camX, camY, camZ);
      this.camera.rotation.set(
        -0.04 + this.peepholePanPitch + breathY * 0.3,
        Math.PI + this.peepholePanYaw + breathX * 0.3,
        0,
      );
      this.camera.updateMatrixWorld();

      // Advance one-time 15s post-knocks silhouette or rare subtle random shadow/flicker
      const vis = stepPeepholeEvent(this.peepholeEventState, dt);
      if (vis.justStartedRetreat) {
        this.audio.playPeepholeRetreatShuffle();
      }
      if (vis.justTriggeredFlickerSound) {
        this.audio.playPeepholeDistantCreak();
      }

      const coverMesh = this.peepholeShadows.coverMesh;
      coverMesh.visible = vis.coverVisible;
      if (vis.coverVisible) {
        coverMesh.position.set(
          _peepOuterWorld.x + vis.coverOffsetX,
          _peepOuterWorld.y,
          camZ + vis.coverOffsetZ,
        );
        coverMesh.rotation.set(0, Math.PI, 0);
        this.peepholeShadows.coverMat.opacity = vis.coverOpacity;
      }

      const distantMesh = this.peepholeShadows.distantMesh;
      distantMesh.visible = vis.distantVisible;
      if (vis.distantVisible) {
        distantMesh.position.set(vis.distantX, 1.08, 6.95);
        distantMesh.rotation.set(0, Math.PI, 0);
        this.peepholeShadows.distantMat.opacity = vis.distantOpacity;
      }

      this.stairwell.setExternalLampMul(vis.lampFlickerMul);
    } else {
      this.peepholeShadows.coverMesh.visible = false;
      this.peepholeShadows.distantMesh.visible = false;
      this.stairwell.setExternalLampMul(1.0);

      // Zero-setState floating «Посмотреть» button tracking (strictly inside apartment + closed door)
      if (this.peepholeButtonEl) {
        _peepCamFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
        const check = canShowPeepholeButton({
          playerX: this.playerX,
          playerY: this.playerY,
          playerZ: this.playerZ,
          camFwdX: _peepCamFwd.x,
          camFwdY: _peepCamFwd.y,
          camFwdZ: _peepCamFwd.z,
          peepholeWorldX: _peepInnerWorld.x,
          peepholeWorldY: _peepInnerWorld.y,
          peepholeWorldZ: _peepInnerWorld.z,
          doorOpen: this.entranceDoorOpen,
          doorAnimating: this.entranceDoorAnimating,
          doorAngle: this.entranceDoorAngle,
          inPeepholeMode: this.inPeepholeMode,
        });

        if (check.visible) {
          _peepProjVec.copy(_peepInnerWorld).project(this.camera);
          const inFront = _peepProjVec.z >= -1 && _peepProjVec.z <= 1;
          if (inFront) {
            const vw = this.container.clientWidth || window.innerWidth || 390;
            const vh = this.container.clientHeight || window.innerHeight || 844;
            // Shift right & up (+56px, -34px) so neither the 3D brass peephole nor center door button is covered
            const sx = (_peepProjVec.x * 0.5 + 0.5) * vw + 56;
            const sy = (-_peepProjVec.y * 0.5 + 0.5) * vh - 34;
            this.peepholeButtonEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%)`;
            this.peepholeButtonEl.style.opacity = check.opacity.toFixed(3);
            this.peepholeButtonEl.style.pointerEvents = 'auto';
            this.peepholeButtonShown = true;
          } else if (this.peepholeButtonShown) {
            this.peepholeButtonEl.style.opacity = '0';
            this.peepholeButtonEl.style.pointerEvents = 'none';
            this.peepholeButtonShown = false;
          }
        } else if (this.peepholeButtonShown) {
          this.peepholeButtonEl.style.opacity = '0';
          this.peepholeButtonEl.style.pointerEvents = 'none';
          this.peepholeButtonShown = false;
        }
      }
    }

    this.stairwell.update(t);

    // 8. Check strict proximity + line-of-sight key collection (gated by each key's floor)
    const onApartmentFloor = Math.abs(this.playerY) < 1.0;
    let collectedAnyKey = false;
    for (let i = 0; i < this.keyItems.length; i++) {
      const item = this.keyItems[i];
      if (item.collected) continue;
      if (!isPlayerOnKeyFloor(this.playerY, item.spec)) continue;
      const isStairwellKey = item.spec.location === 'stairwell' && item.spec.floor !== undefined;
      const keyColliders = isStairwellKey
        ? this.stairwellCollidersByFloor[item.spec.floor!]
        : this.apartmentColliders;
      if (
        canCollectKey(
          this.playerX,
          this.playerZ,
          item.spec,
          keyColliders,
          undefined,
          isStairwellKey ? [] : undefined,
        )
      ) {
        item.collected = true;
        item.mesh.visible = false;
        this.keysCollected += 1;
        this.keyToastId += 1;
        collectedAnyKey = true;
        this.audio.unlockAndStartAmbience();
        this.audio.playKeyPickup();
      }
    }

    // 9. Zone tracking, door interact gating & throttled HUD updates (<= 6Hz + instant discrete events)
    const zone = detectApartmentZone(this.playerX, this.playerZ, this.playerY);
    const zoneChanged = zone !== this.currentZone;
    this.currentZone = zone;

    const prevShowDoor = this.showDoorInteract;
    this.showDoorInteract = onApartmentFloor && canInteractWithEntranceDoor(
      this.playerX,
      this.playerZ,
      this.yaw,
      this.entranceDoorUnlocked,
    );
    const interactChanged = prevShowDoor !== this.showDoorInteract;

    const prevShowKnife = this.showKnifePickup;
    this.showKnifePickup = onApartmentFloor && canShowKnifePickup(
      this.playerX,
      this.playerZ,
      this.yaw,
      this.hasKnife,
      this.apartmentColliders,
    );
    const knifeInteractChanged = prevShowKnife !== this.showKnifePickup;

    const prevShowPistol = this.showPistolPickup;
    this.showPistolPickup =
      onApartmentFloor &&
      this.pistolLoaded &&
      canShowPistolPickup(
        this.playerX,
        this.playerZ,
        this.yaw,
        this.hasPistol,
        this.apartmentColliders,
      );
    const pistolInteractChanged = prevShowPistol !== this.showPistolPickup;

    const prevShowHeadlamp = this.showHeadlampPickup;
    this.showHeadlampPickup = canShowHeadlampPickup(
      this.playerX,
      this.playerY,
      this.playerZ,
      this.yaw,
      this.hasHeadlamp,
      this.headlampLoaded,
    );
    const headlampInteractChanged = prevShowHeadlamp !== this.showHeadlampPickup;
    const headlampStateChanged =
      prevHeadlampOn !== this.headlampOn || prevHeadlampBatInt !== Math.round(this.headlampBattery);

    const prevShowChargerInteract = this.showChargerInteract;
    this.showChargerInteract = canShowChargerInteract(
      this.playerX,
      this.playerY,
      this.playerZ,
      this.yaw,
      this.chargerState.isCharging,
      this.chargerLoaded,
    );
    const chargerInteractChanged = prevShowChargerInteract !== this.showChargerInteract;

    const prevShowCandleRelight = this.showCandleRelight;
    let bestCandleIdx = -1;
    if (onApartmentFloor) {
      let bestDistSq = Infinity;
      for (let i = 0; i < this.dynamicProps.length; i++) {
        const entry = this.dynamicProps[i];
        if (entry.state.kind !== 'candle') continue;
        if (
          canShowCandleRelight(
            this.playerX,
            this.playerZ,
            this.yaw,
            entry.state.pos,
            entry.isLit !== false,
            entry.isDisplaced === true,
            this.apartmentColliders,
          )
        ) {
          const dx = entry.state.pos.x - this.playerX;
          const dz = entry.state.pos.z - this.playerZ;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestCandleIdx = i;
          }
        }
      }
    }
    this.relightTargetIdx = bestCandleIdx;
    this.showCandleRelight = bestCandleIdx >= 0;
    const candleRelightChanged = prevShowCandleRelight !== this.showCandleRelight;

    if (
      collectedAnyKey ||
      doorStateChanged ||
      interactChanged ||
      knifeInteractChanged ||
      pistolInteractChanged ||
      headlampInteractChanged ||
      headlampStateChanged ||
      chargerInteractChanged ||
      chargerEventChanged ||
      candleRelightChanged ||
      swapChanged ||
      zoneChanged ||
      prevOn !== this.flashlightOn ||
      prevFlicker !== this.isLowFlickering ||
      nowMs - this.lastHudPushMs >= 165
    ) {
      this.pushHudSnapshot(
        collectedAnyKey ||
          doorStateChanged ||
          interactChanged ||
          knifeInteractChanged ||
          pistolInteractChanged ||
          headlampInteractChanged ||
          headlampStateChanged ||
          chargerInteractChanged ||
          chargerEventChanged ||
          candleRelightChanged ||
          swapChanged,
        nowMs,
      );
    }
  }

  private rebuildActiveColliders(
    includeStairwell: boolean,
    activeFloor: 1 | 2 | 3 | 4 | 5,
    includeApartment: boolean,
  ): void {
    const key = `${includeStairwell ? 1 : 0}:${activeFloor}:${includeApartment ? 1 : 0}`;
    if (key === this.lastActiveColliderKey) return;
    this.lastActiveColliderKey = key;

    this.activeColliders.length = 0;
    if (includeApartment) {
      for (let i = 0; i < this.apartmentColliders.length; i++) {
        this.activeColliders.push(this.apartmentColliders[i]);
      }
    }
    if (includeStairwell) {
      const seen = new Set<string>();
      const minF = Math.max(1, activeFloor - 1) as 1 | 2 | 3 | 4 | 5;
      const maxF = Math.min(5, activeFloor + 1) as 1 | 2 | 3 | 4 | 5;
      for (let f = minF; f <= maxF; f++) {
        const list = this.stairwellCollidersByFloor[f as 1 | 2 | 3 | 4 | 5];
        for (let i = 0; i < list.length; i++) {
          const col = list[i];
          if (!seen.has(col.id)) {
            seen.add(col.id);
            this.activeColliders.push(col);
          }
        }
      }
    }
  }

  private syncEntranceDoorCollider(angleRad: number): void {
    if (this.entranceDoorColliderIndex < 0) return;
    const obb = computeEntranceDoorObb(angleRad);
    const cos = Math.abs(Math.cos(obb.rotationY));
    const sin = Math.abs(Math.sin(obb.rotationY));
    const extX = cos * obb.halfWidth + sin * obb.halfDepth;
    const extZ = sin * obb.halfWidth + cos * obb.halfDepth;
    const updated: ColliderBox = {
      id: ENTRANCE_DOOR_SPEC.id,
      minX: obb.centerX - extX,
      maxX: obb.centerX + extX,
      minZ: obb.centerZ - extZ,
      maxZ: obb.centerZ + extZ,
      kind: 'door',
      obb,
    };
    this.apartmentColliders[this.entranceDoorColliderIndex] = updated;
    // Mirror update into activeColliders without rebuilding the whole array
    for (let i = 0; i < this.activeColliders.length; i++) {
      if (this.activeColliders[i].id === ENTRANCE_DOOR_SPEC.id) {
        this.activeColliders[i] = updated;
        break;
      }
    }
  }

  private pushHudSnapshot(force: boolean, nowMs = performance.now()): void {
    if (!force && nowMs - this.lastHudPushMs < 120) return;
    const batteryInt = Math.round(this.battery);
    const healthInt = Math.round(this.health);
    const staminaInt = Math.round(this.staminaState.value);
    const zoneLabel = ZONE_LABELS[this.currentZone];
    const prev = this.lastHudSnapshot;
    if (
      prev &&
      prev.flashlightOn === this.flashlightOn &&
      prev.battery === batteryInt &&
      prev.isLowBatteryFlickering === this.isLowFlickering &&
      prev.zone === this.currentZone &&
      prev.zoneLabel === zoneLabel &&
      prev.modelSource === this.modelSource &&
      prev.modelName === this.modelName &&
      prev.loadNotice === this.loadNotice &&
      prev.loadStage === this.loadStage &&
      prev.loadProgress === this.loadProgress &&
      prev.sceneReady === this.sceneReady &&
      prev.keysCollected === this.keysCollected &&
      prev.totalKeys === TOTAL_KEYS &&
      prev.keyToastId === this.keyToastId &&
      prev.showDoorInteract === this.showDoorInteract &&
      prev.entranceDoorOpen === this.entranceDoorOpen &&
      prev.hasKnife === this.hasKnife &&
      prev.hasPistol === this.hasPistol &&
      prev.activeSlot === this.equipSwap.activeSlot &&
      prev.showKnifePickup === this.showKnifePickup &&
      prev.showPistolPickup === this.showPistolPickup &&
      prev.hasHeadlamp === this.hasHeadlamp &&
      prev.headlampOn === this.headlampOn &&
      prev.headlampBattery === Math.round(this.headlampBattery) &&
      prev.showHeadlampPickup === this.showHeadlampPickup &&
      prev.showChargerInteract === this.showChargerInteract &&
      prev.showCandleRelight === this.showCandleRelight &&
      prev.showChargerHint === this.showChargerHint &&
      prev.chargerIsCharging === this.chargerState.isCharging &&
      prev.chargerTarget === this.chargerState.target &&
      prev.chargerSecondsLeft === this.chargerDisplaySeconds &&
      prev.health === healthInt &&
      prev.maxHealth === this.maxHealth &&
      prev.stamina === staminaInt &&
      prev.maxStamina === STAMINA_MAX &&
      prev.isSprinting === this.isActivelySprinting &&
      prev.isExhausted === this.staminaState.exhausted &&
      prev.inPeepholeMode === this.inPeepholeMode
    ) {
      return;
    }
    this.lastHudPushMs = nowMs;
    const next: SceneHudSnapshot = {
      flashlightOn: this.flashlightOn,
      battery: batteryInt,
      isLowBatteryFlickering: this.isLowFlickering,
      zone: this.currentZone,
      zoneLabel,
      modelSource: this.modelSource,
      modelName: this.modelName,
      loadNotice: this.loadNotice,
      loadStage: this.loadStage,
      loadProgress: this.loadProgress,
      sceneReady: this.sceneReady,
      keysCollected: this.keysCollected,
      totalKeys: TOTAL_KEYS,
      keyToastId: this.keyToastId,
      showDoorInteract: this.showDoorInteract,
      entranceDoorOpen: this.entranceDoorOpen,
      hasKnife: this.hasKnife,
      hasPistol: this.hasPistol,
      activeSlot: this.equipSwap.activeSlot,
      showKnifePickup: this.showKnifePickup,
      showPistolPickup: this.showPistolPickup,
      hasHeadlamp: this.hasHeadlamp,
      headlampOn: this.headlampOn,
      headlampBattery: Math.round(this.headlampBattery),
      showHeadlampPickup: this.showHeadlampPickup,
      showChargerInteract: this.showChargerInteract,
      showCandleRelight: this.showCandleRelight,
      showChargerHint: this.showChargerHint,
      chargerIsCharging: this.chargerState.isCharging,
      chargerTarget: this.chargerState.target,
      chargerSecondsLeft: this.chargerDisplaySeconds,
      health: healthInt,
      maxHealth: this.maxHealth,
      stamina: staminaInt,
      maxStamina: STAMINA_MAX,
      isSprinting: this.isActivelySprinting,
      isExhausted: this.staminaState.exhausted,
      inPeepholeMode: this.inPeepholeMode,
    };
    this.lastHudSnapshot = next;
    this.onHudUpdate(next);
  }

  private disposeObjectTree(obj: THREE.Object3D, disposeTextures = false): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    const disposedTexs = new Set<THREE.Texture>();
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (disposedMats.has(m)) return;
          disposedMats.add(m);
          if (disposeTextures) {
            const rec = m as unknown as Record<string, unknown>;
            for (let s = 0; s < GLB_TEX_SLOTS.length; s++) {
              const tex = rec[GLB_TEX_SLOTS[s]] as THREE.Texture | null | undefined;
              if (tex && tex.isTexture && !disposedTexs.has(tex)) {
                disposedTexs.add(tex);
                const img = tex.image;
                tex.dispose();
                closeImageBitmapSafe(img);
              }
            }
          }
          m.dispose();
        });
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('touchstart', this.boundPointerUnlock);
    window.removeEventListener('pointerdown', this.boundPointerUnlock);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.boundContextRestored);

    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }

    this.dracoLoader.dispose();
    if (this.apartment) {
      for (let i = 0; i < this.apartment.candles.length; i++) {
        this.scene.remove(this.apartment.candles[i].light);
        this.apartment.candles[i].light.dispose();
      }
      this.apartment.dispose();
      this.apartment = null;
    }
    if (this.stairwell) {
      for (let i = 0; i < this.stairwell.poolLights.length; i++) {
        this.scene.remove(this.stairwell.poolLights[i]);
        this.stairwell.poolLights[i].dispose();
      }
      this.stairwell.dispose();
      this.stairwell = null;
    }
    this.scene.remove(this.handFillLight);
    this.handFillLight.dispose();
    this.scene.remove(this.headlampSpot);
    this.scene.remove(this.headlampTarget);
    this.headlampSpot.dispose();
    this.scene.remove(this.muzzleFlashLight);
    this.muzzleFlashLight.dispose();
    this.scene.remove(this.ballistics.group);
    this.ballistics.dispose();
    this.scene.remove(this.pipeGas.group);
    this.pipeGas.dispose();
    this.scene.remove(this.peepholeShadows.group);
    this.peepholeShadows.dispose();
    if (this.cardboardScrapMeshes.length > 0) {
      this.cardboardScrapMeshes[0].geometry.dispose();
      const disposedMats = new Set<THREE.Material>();
      for (let i = 0; i < this.cardboardScrapMeshes.length; i++) {
        const m = this.cardboardScrapMeshes[i].material as THREE.Material;
        if (!disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
      this.cardboardScrapMeshes.length = 0;
    }
    this.cardboardScrapGroup.parent?.remove(this.cardboardScrapGroup);
    if (this.glassShardMeshes.length > 0) {
      this.glassShardMeshes[0].geometry.dispose();
      const mat = this.glassShardMeshes[0].material as THREE.Material;
      mat.dispose();
      this.glassShardMeshes.length = 0;
    }
    this.glassShardGroup.parent?.remove(this.glassShardGroup);
    if (this.ceramicShardMeshes.length > 0) {
      this.ceramicShardMeshes[0].geometry.dispose();
      const mat = this.ceramicShardMeshes[0].material as THREE.Material;
      mat.dispose();
      this.ceramicShardMeshes.length = 0;
    }
    this.ceramicShardGroup.parent?.remove(this.ceramicShardGroup);
    this.muzzleFlashRig.group.parent?.remove(this.muzzleFlashRig.group);
    this.muzzleFlashRig.dispose();
    if (this.pistolMixer) {
      this.pistolMixer.stopAllAction();
      this.pistolMixer = null;
      this.pistolFireAction = null;
    }
    if (this.heldPistolObject) {
      this.heldPistolObject.parent?.remove(this.heldPistolObject);
      this.heldPistolObject = null;
    }
    if (this.worldPistolObject) {
      this.worldPistolObject.parent?.remove(this.worldPistolObject);
      this.worldPistolObject = null;
    }
    if (this.pistolRawRoot) {
      this.disposeObjectTree(this.pistolRawRoot);
      this.pistolRawRoot = null;
    }
    if (this.keyAssets) {
      this.keyAssets.dispose();
      this.keyAssets = null;
    }
    if (this.wheelchairScene) {
      this.wheelchairScene.root.parent?.remove(this.wheelchairScene.root);
      this.wheelchairScene.dispose();
      this.wheelchairScene = null;
    }
    if (this.exitDoorScene) {
      this.exitDoorScene.root.parent?.remove(this.exitDoorScene.root);
      this.exitDoorScene.dispose();
      this.exitDoorScene = null;
    }
    this.prefetchedRawAssets.clear();
    if (this.headlampWallObject) {
      this.disposeObjectTree(this.headlampWallObject);
      this.headlampWallObject = null;
    }
    if (this.chargerObject) {
      this.disposeObjectTree(this.chargerObject);
      this.chargerObject = null;
      this.chargerLedMaterial = null;
    }
    if (this.armRig) {
      this.armRig.dispose();
      this.armRig = null;
    }
    if (this.heldKnifeObject) {
      this.heldKnifeObject.parent?.remove(this.heldKnifeObject);
      this.heldKnifeObject = null;
    }
    if (this.tableKnifeObject) {
      this.disposeObjectTree(this.tableKnifeObject);
      this.tableKnifeObject = null;
    }
    if (this.customGlbObject) this.disposeObjectTree(this.customGlbObject);
    if (this.textures) {
      this.textures.dispose();
      this.textures = null;
    }
    this.audio.dispose();

    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
