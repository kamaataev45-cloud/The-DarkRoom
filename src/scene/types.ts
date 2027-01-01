export interface Vec2 {
  x: number;
  z: number;
}

export interface OrientedBox2D {
  centerX: number;
  centerZ: number;
  halfWidth: number;
  halfDepth: number;
  rotationY: number;
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Optional vertical band (meters). Undefined defaults to Floor 3 apartment level [0, 2.2]. */
  minY?: number;
  maxY?: number;
  kind: 'wall' | 'furniture' | 'door';
  obb?: OrientedBox2D;
}

export interface FlashlightCalibration {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number; // degrees [-180, 180]
  rotY: number; // degrees [-180, 180]
  rotZ: number; // degrees [-180, 180]
  scale: number;
}

export type ApartmentZone =
  | 'corridor'
  | 'living'
  | 'bedroom'
  | 'pantry'
  | 'stairwell_1'
  | 'stairwell_2'
  | 'stairwell_3'
  | 'stairwell_4'
  | 'stairwell_5';

export type ModelSourceKind = 'loading' | 'glb-public' | 'glb-local' | 'error';

export interface SceneHudSnapshot {
  flashlightOn: boolean;
  battery: number; // 0..100
  isLowBatteryFlickering: boolean;
  zone: ApartmentZone;
  zoneLabel: string;
  modelSource: ModelSourceKind;
  modelName: string;
  loadNotice: string | null;
  loadStage: string;
  loadProgress: number; // 0..100
  sceneReady: boolean;
  keysCollected: number;
  totalKeys: number;
  keyToastId: number;
  showDoorInteract: boolean;
  entranceDoorOpen: boolean;
  hasKnife: boolean;
  hasPistol: boolean;
  activeSlot: number;
  showKnifePickup: boolean;
  showPistolPickup: boolean;
  hasHeadlamp: boolean;
  headlampOn: boolean;
  headlampBattery: number; // 0..100
  showHeadlampPickup: boolean;
  showChargerInteract: boolean;
  showChargerHint: boolean;
  chargerIsCharging: boolean;
  chargerTarget: 'handheld' | 'headlamp' | null;
  chargerSecondsLeft: number;
  health: number; // 0..maxHealth integer
  maxHealth: number;
  stamina: number; // 0..maxStamina integer
  maxStamina: number;
  isSprinting: boolean;
  isExhausted: boolean;
  showCandleRelight: boolean;
  inPeepholeMode: boolean;
}

export const DEFAULT_FLASHLIGHT_CALIBRATION: FlashlightCalibration = {
  posX: 0.09,
  posY: -0.22,
  posZ: -0.45,
  rotX: 5,
  rotY: 9,
  rotZ: -5,
  scale: 0.88,
};

export const ZONE_LABELS: Record<ApartmentZone, string> = {
  corridor: 'Коридор',
  living: 'Гостиная',
  bedroom: 'Спальня',
  pantry: 'Кухня',
  stairwell_1: 'Подъезд • 1 этаж',
  stairwell_2: 'Подъезд • 2 этаж',
  stairwell_3: 'Подъезд • 3 этаж',
  stairwell_4: 'Подъезд • 4 этаж',
  stairwell_5: 'Подъезд • 5 этаж',
};
