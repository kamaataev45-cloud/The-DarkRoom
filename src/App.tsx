import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  Flashlight,
  FlashlightOff,
  Settings,
  X,
} from 'lucide-react';
import { CalibrationDrawer } from './components/CalibrationDrawer';
import { TouchJoystick } from './components/TouchJoystick';
import { HorrorSceneEngine } from './scene/HorrorSceneEngine';
import {
  clearSavedCalibration,
  loadSavedCalibration,
  saveCalibration,
} from './scene/flashlightLogic';
import { getBatteryTierColor } from './scene/headlampLogic';
import {
  INVENTORY_SLOT_COUNT,
  SLOT_FLASHLIGHT,
  SLOT_KNIFE,
  SLOT_PISTOL,
} from './scene/inventoryLogic';
import { TOTAL_KEYS } from './scene/keyLogic';
import { ChargeTarget } from './scene/chargerLogic';
import { getHealthTier } from './scene/playerLogic';
import {
  DEFAULT_FLASHLIGHT_CALIBRATION,
  FlashlightCalibration,
  SceneHudSnapshot,
} from './scene/types';

function HeadlampIcon({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      style={style}
    >
      <path d="M3 13.5c0-3 2.5-5.5 5.5-5.5h5c3 0 5.5 2.5 5.5 5.5" />
      <rect x="7" y="9" width="8.5" height="6" rx="1.6" />
      <path d="M15.5 10.5l5.5-1.8v6.6l-5.5-1.8" />
    </svg>
  );
}

function ChargerFlashlightIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M16 4h-5L9 8v11a1.5 1.5 0 0 0 1.5 1.5h6A1.5 1.5 0 0 0 18 19V8l-2-4z" />
      <path d="M9 8h9" />
      <path d="M13.8 11.2l-2.3 3.4h2.1l-.7 3.1 2.4-3.6h-2.1l.6-2.9z" fill="currentColor" stroke="none" />
      <path d="M4.5 10.5v5" />
    </svg>
  );
}

function PistolIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 7h17v3.6h-6.2l-1 2.9H9.5l-1.8 6.5H4.2l1.6-6.9L4.2 11H3V7z" />
      <path d="M12.2 10.6v2.2h-2" />
      <path d="M18.5 7V5.6" />
    </svg>
  );
}

function CandleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 3.2c1.6 2 2.4 3.4 2.4 4.6a2.4 2.4 0 1 1-4.8 0c0-1.2.8-2.6 2.4-4.6z" />
      <path d="M12 10.2v1.6" />
      <rect x="8.5" y="11.8" width="7" height="8.6" rx="1.2" />
      <path d="M6.8 20.4h10.4" />
    </svg>
  );
}

const INITIAL_HUD: SceneHudSnapshot = {
  flashlightOn: true,
  battery: 100,
  isLowBatteryFlickering: false,
  zone: 'corridor',
  zoneLabel: 'Коридор',
  modelSource: 'loading',
  modelName: 'Загрузка 3D-моделей…',
  loadNotice: null,
  loadStage: 'Инициализация...',
  loadProgress: 5,
  sceneReady: false,
  keysCollected: 0,
  totalKeys: TOTAL_KEYS,
  keyToastId: 0,
  showDoorInteract: false,
  entranceDoorOpen: false,
  hasKnife: false,
  hasPistol: false,
  activeSlot: SLOT_FLASHLIGHT,
  showKnifePickup: false,
  showPistolPickup: false,
  hasHeadlamp: false,
  headlampOn: false,
  headlampBattery: 100,
  showHeadlampPickup: false,
  showChargerInteract: false,
  showCandleRelight: false,
  showChargerHint: false,
  chargerIsCharging: false,
  chargerTarget: null,
  chargerSecondsLeft: 0,
  health: 100,
  maxHealth: 100,
  stamina: 100,
  maxStamina: 100,
  isSprinting: false,
  isExhausted: false,
  inPeepholeMode: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorSceneEngine | null>(null);
  const peepholeBtnRef = useRef<HTMLButtonElement | null>(null);
  const lookPointerIdRef = useRef<number | null>(null);
  const lastLookPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const peepholeFadeTimerRef = useRef<number | null>(null);

  const [hud, setHud] = useState<SceneHudSnapshot>(INITIAL_HUD);
  const [peepholeBlink, setPeepholeBlink] = useState(false);
  const [showLoadingOverlay, setShowLoadingOverlay] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chargerPickerOpen, setChargerPickerOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showKeyToast, setShowKeyToast] = useState(false);
  const [calibration, setCalibration] = useState<FlashlightCalibration>(() =>
    loadSavedCalibration(DEFAULT_FLASHLIGHT_CALIBRATION),
  );
  const initialCalibrationRef = useRef<FlashlightCalibration>(calibration);

  useEffect(() => {
    if (!hud.sceneReady) return;
    const timer = window.setTimeout(() => {
      setShowLoadingOverlay(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hud.sceneReady]);

  useEffect(() => {
    if (hud.keyToastId === 0) return;
    setShowKeyToast(true);
    const timer = window.setTimeout(() => {
      setShowKeyToast(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [hud.keyToastId]);

  // Auto-close charger picker if player walks away or charging starts
  useEffect(() => {
    if (chargerPickerOpen && (!hud.showChargerInteract || hud.chargerIsCharging)) {
      setChargerPickerOpen(false);
    }
  }, [chargerPickerOpen, hud.showChargerInteract, hud.chargerIsCharging]);

  useEffect(() => {
    engineRef.current?.setSettingsOpen(settingsOpen);
  }, [settingsOpen]);

  // Mount Three.js scene exactly once (HUD updates never recreate WebGL context)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let engine: HorrorSceneEngine;
    try {
      engine = new HorrorSceneEngine(
        container,
        (snapshot) => {
          setHud(snapshot);
        },
        initialCalibrationRef.current,
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось создать WebGL-сцену';
      setInitError(msg);
      return;
    }

    let cancelled = false;
    engineRef.current = engine;
    engine.setPeepholeButtonRef(peepholeBtnRef.current);
    engine.init().catch((err: unknown) => {
      if (cancelled) return;
      const msg = err instanceof Error ? err.message : 'Ошибка инициализации 3D-сцены';
      setInitError(msg);
    });

    return () => {
      cancelled = true;
      if (peepholeFadeTimerRef.current !== null) {
        window.clearTimeout(peepholeFadeTimerRef.current);
        peepholeFadeTimerRef.current = null;
      }
      engine.setPeepholeButtonRef(null);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Multi-touch camera look handlers on free screen area
  const handleLookPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== null) return;
    lookPointerIdRef.current = e.pointerId;
    lastLookPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    engineRef.current?.unlockAudio();
  };

  const handleLookPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPosRef.current.x;
    const dy = e.clientY - lastLookPosRef.current.y;
    lastLookPosRef.current = { x: e.clientX, y: e.clientY };
    engineRef.current?.applyLookDelta(dx, dy);
  };

  const handleLookPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointerIdRef.current !== e.pointerId) return;
    lookPointerIdRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleJoystickMove = useCallback((x: number, y: number) => {
    engineRef.current?.setMoveInput(x, y);
  }, []);

  const handleSprintChange = useCallback((active: boolean) => {
    engineRef.current?.setSprintInput(active);
  }, []);

  const handleUnlockAudio = useCallback(() => {
    engineRef.current?.unlockAudio();
  }, []);

  const handleToggleFlashlight = () => {
    engineRef.current?.toggleFlashlight();
  };

  const handleToggleEntranceDoor = () => {
    engineRef.current?.toggleEntranceDoor();
  };

  const handlePickUpKnife = () => {
    engineRef.current?.pickUpKnife();
  };

  const handlePickUpPistol = () => {
    engineRef.current?.pickUpPistol();
  };

  const handleSelectSlot = (slot: number) => {
    engineRef.current?.selectInventorySlot(slot);
  };

  const handleKnifeAttack = () => {
    engineRef.current?.attackWithKnife();
  };

  const handleFirePistol = () => {
    engineRef.current?.firePistol();
  };

  const handlePickUpHeadlamp = () => {
    engineRef.current?.pickUpHeadlamp();
  };

  const handleToggleHeadlamp = () => {
    engineRef.current?.toggleHeadlamp();
  };

  const handleJump = () => {
    engineRef.current?.jump();
  };

  const handleRelightCandle = () => {
    engineRef.current?.relightNearestCandle();
  };

  const runPeepholeTransition = (action: () => void) => {
    setPeepholeBlink(true);
    if (peepholeFadeTimerRef.current !== null) {
      window.clearTimeout(peepholeFadeTimerRef.current);
    }
    peepholeFadeTimerRef.current = window.setTimeout(() => {
      action();
      peepholeFadeTimerRef.current = window.setTimeout(() => {
        setPeepholeBlink(false);
        peepholeFadeTimerRef.current = null;
      }, 95);
    }, 95);
  };

  const handleEnterPeephole = () => {
    if (!engineRef.current || hud.inPeepholeMode) return;
    runPeepholeTransition(() => {
      engineRef.current?.enterPeephole();
    });
  };

  const handleExitPeephole = () => {
    if (!engineRef.current || !hud.inPeepholeMode) return;
    runPeepholeTransition(() => {
      engineRef.current?.exitPeephole();
    });
  };

  // Fires action buttons immediately on pointerdown so multi-touch works while dragging joystick/look surface
  const handleActionPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    action: () => void,
  ) => {
    if (e.currentTarget.disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    action();
  };

  const handleOpenChargerPicker = () => {
    engineRef.current?.unlockAudio();
    setChargerPickerOpen(true);
  };

  const handleStartCharge = (target: ChargeTarget) => {
    const started = engineRef.current?.startCharger(target);
    if (started) {
      setChargerPickerOpen(false);
    }
  };

  const handleDismissChargerHint = () => {
    engineRef.current?.dismissChargerHint();
  };

  const handleCalibrationChange = (next: FlashlightCalibration) => {
    setCalibration(next);
    saveCalibration(next);
    engineRef.current?.setCalibration(next);
  };

  const handleResetCalibration = () => {
    clearSavedCalibration();
    const fresh = { ...DEFAULT_FLASHLIGHT_CALIBRATION };
    setCalibration(fresh);
    engineRef.current?.setCalibration(fresh);
  };

  const handleUploadGlb = (file: File) => {
    void engineRef.current?.loadLocalGlbFile(file);
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      engineRef.current?.setSoundEnabled(next);
      return next;
    });
  };

  const handleTestDoorKnock = () => {
    engineRef.current?.triggerTestDoorKnock();
  };

  const handleTestDoorEvent = () => {
    engineRef.current?.triggerTestDoorEvent();
  };

  const isEmpty = hud.battery <= 0;
  const isHeadlampEmpty = hud.headlampBattery <= 0;
  const isHandheldCharging = hud.chargerIsCharging && hud.chargerTarget === 'handheld';
  const isHeadlampCharging = hud.chargerIsCharging && hud.chargerTarget === 'headlamp';
  const isHeadlampDisabled = isHeadlampEmpty || isHeadlampCharging;
  const handheldColor = getBatteryTierColor(hud.battery);
  const headlampColor = hud.hasHeadlamp ? getBatteryTierColor(hud.headlampBattery) : '#6f6b64';
  const healthInt = Math.max(0, Math.min(hud.maxHealth, Math.round(hud.health)));
  const healthPct = hud.maxHealth > 0 ? Math.max(0, Math.min(100, (healthInt / hud.maxHealth) * 100)) : 0;
  const healthTier = getHealthTier(healthInt, hud.maxHealth);
  const hpBorderColor =
    healthTier === 'critical' || healthTier === 'dead'
      ? 'rgba(220, 56, 56, 0.72)'
      : healthTier === 'wounded'
        ? 'rgba(186, 48, 48, 0.56)'
        : 'rgba(148, 52, 52, 0.36)';
  const hpIconColor =
    healthTier === 'critical' || healthTier === 'dead'
      ? '#f87171'
      : healthTier === 'wounded'
        ? '#ef4444'
        : '#c94a4a';
  const hpBarGradient =
    healthTier === 'critical' || healthTier === 'dead'
      ? 'linear-gradient(90deg, #7a1111 0%, #c81e1e 65%, #e12d2d 100%)'
      : healthTier === 'wounded'
        ? 'linear-gradient(90deg, #861616 0%, #c41d1d 100%)'
        : 'linear-gradient(90deg, #6e1515 0%, #991b1b 60%, #b91c1c 100%)';

  return (
    <main
      data-zone={hud.zone}
      data-battery={hud.battery}
      data-flashlight={hud.flashlightOn ? 'on' : 'off'}
      data-has-headlamp={hud.hasHeadlamp ? 'true' : 'false'}
      data-headlamp={hud.headlampOn ? 'on' : 'off'}
      data-headlamp-battery={hud.headlampBattery}
      data-model-source={hud.modelSource}
      data-sound={soundEnabled ? 'on' : 'off'}
      data-keys={`${hud.keysCollected}/${hud.totalKeys}`}
      data-has-knife={hud.hasKnife ? 'true' : 'false'}
      data-has-pistol={hud.hasPistol ? 'true' : 'false'}
      data-active-slot={hud.activeSlot}
      data-health={healthInt}
      data-stamina={hud.stamina}
      data-sprinting={hud.isSprinting ? 'true' : 'false'}
      data-peephole={hud.inPeepholeMode ? 'on' : 'off'}
      className="relative h-[100dvh] w-screen overflow-hidden bg-[#050507] text-[#e6e2da] select-none touch-none"
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div
        ref={mountRef}
        className="absolute inset-0 h-full w-full"
      />

      {/* Atmospheric edge vignette (non-interactive) */}
      <div className="vignette-overlay pointer-events-none absolute inset-0 z-10" />

      {/* Critical low-HP crimson edge vignette (non-interactive, hidden at healthy/wounded HP) */}
      <div
        aria-hidden="true"
        data-testid="low-health-vignette"
        style={{ opacity: !hud.inPeepholeMode && healthTier === 'critical' ? undefined : 0 }}
        className={`low-health-vignette pointer-events-none fixed inset-0 z-10 transition-opacity duration-300 ${
          !hud.inPeepholeMode && healthTier === 'critical' ? 'low-health-vignette-pulse' : ''
        }`}
      />

      {/* Full-viewport swipe-to-look touch surface (behind HUD buttons & joystick) */}
      <div
        data-testid="look-surface"
        aria-label="Область обзора камеры"
        onPointerDown={handleLookPointerDown}
        onPointerMove={handleLookPointerMove}
        onPointerUp={handleLookPointerEnd}
        onPointerCancel={handleLookPointerEnd}
        className="absolute inset-0 z-20 cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Floating 3D-tracked peephole button (positioned directly via ref transform — zero setState/frame, zero backdrop-filter) */}
      <button
        ref={peepholeBtnRef}
        type="button"
        data-testid="peephole-look-btn"
        aria-label="Посмотреть в глазок"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          handleEnterPeephole();
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.detail === 0) handleEnterPeephole();
        }}
        style={{
          left: 0,
          top: 0,
          opacity: 0,
          pointerEvents: 'none',
          touchAction: 'none',
          willChange: 'transform, opacity',
          backgroundColor: 'rgba(10, 11, 14, 0.78)',
          borderColor: 'rgba(217, 182, 114, 0.48)',
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.62)',
        }}
        className="fixed z-30 flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium tracking-wide text-[#f0e4cd] transition-opacity duration-100 active:scale-95"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12z" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
        <span>Посмотреть</span>
      </button>

      {/* Pure CSS/SVG circular fisheye peephole lens overlay (zero backdrop-filter, zero GPU post-pass) */}
      {hud.inPeepholeMode && (
        <div
          aria-hidden="true"
          data-testid="peephole-overlay"
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
        >
          <div
            style={{
              width: '78vmin',
              height: '78vmin',
              borderRadius: '50%',
              boxShadow:
                '0 0 0 150vmax #000000, inset 0 0 42px 24px #000000, inset 0 0 96px 26px rgba(0, 0, 0, 0.90), inset 0 0 0 4px rgba(34, 30, 24, 0.92), inset 0 0 0 6px rgba(102, 84, 54, 0.42)',
              background:
                'radial-gradient(circle at 32% 28%, rgba(168, 200, 224, 0.085) 0%, rgba(168, 200, 224, 0.0) 26%), radial-gradient(circle at 50% 50%, rgba(0, 0, 0, 0) 56%, rgba(0, 0, 0, 0.56) 80%, rgba(0, 0, 0, 0.96) 100%)',
            }}
            className="relative"
          >
            {/* Subtle cold curved glass glint & static micro-dust/scratches */}
            <svg
              viewBox="0 0 200 200"
              className="absolute inset-0 h-full w-full opacity-40"
              fill="none"
            >
              <path
                d="M46 66 C58 44, 82 32, 108 32"
                stroke="rgba(210, 228, 242, 0.11)"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <path
                d="M142 152 L152 146"
                stroke="rgba(210, 215, 220, 0.16)"
                strokeWidth="0.7"
                strokeLinecap="round"
              />
              <path
                d="M64 134 L71 140"
                stroke="rgba(210, 215, 220, 0.14)"
                strokeWidth="0.6"
                strokeLinecap="round"
              />
              <circle cx="78" cy="64" r="0.8" fill="rgba(220, 224, 228, 0.25)" />
              <circle cx="131" cy="82" r="0.6" fill="rgba(220, 224, 228, 0.22)" />
              <circle cx="118" cy="148" r="0.9" fill="rgba(220, 224, 228, 0.18)" />
              <circle cx="52" cy="112" r="0.65" fill="rgba(220, 224, 228, 0.2)" />
              <circle cx="146" cy="118" r="0.75" fill="rgba(220, 224, 228, 0.16)" />
            </svg>
          </div>
        </div>
      )}

      {/* Minimalist peephole exit button */}
      {hud.inPeepholeMode && (
        <div
          style={{
            bottom: 'max(26px, env(safe-area-inset-bottom, 26px))',
          }}
          className="pointer-events-auto fixed left-1/2 z-50 -translate-x-1/2"
        >
          <button
            type="button"
            data-testid="peephole-exit-btn"
            onPointerDown={(e) => {
              if (e.pointerType === 'mouse' && e.button !== 0) return;
              e.preventDefault();
              e.stopPropagation();
              handleExitPeephole();
            }}
            onClick={(e) => {
              e.stopPropagation();
              if (e.detail === 0) handleExitPeephole();
            }}
            style={{
              touchAction: 'none',
              backgroundColor: 'rgba(12, 12, 15, 0.86)',
              borderColor: 'rgba(217, 182, 114, 0.45)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.72)',
            }}
            className="rounded-full border px-5 py-2 text-[13px] font-medium tracking-wide text-[#efe2c9] active:scale-95"
          >
            Отойти
          </button>
        </div>
      )}

      {/* Short atmospheric dark blink on peephole enter/exit (~180ms) */}
      <div
        aria-hidden="true"
        style={{
          opacity: peepholeBlink ? 1 : 0,
          transition: 'opacity 100ms ease-out',
        }}
        className="pointer-events-none fixed inset-0 z-[60] bg-[#000000]"
      />

      {/* Minimal atmospheric top bar (single-line compact layout for narrow mobile screens) */}
      <header
        style={{
          paddingTop: 'max(12px, env(safe-area-inset-top, 12px))',
        }}
        className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 transition-opacity duration-150 ${
          hud.inPeepholeMode ? 'opacity-0 invisible' : 'opacity-100'
        }`}
      >
        {/* Left: dual compact icon+% battery indicators + location + key count */}
        <div
          style={{
            backgroundColor: 'rgba(10, 10, 13, 0.72)',
            borderColor: 'rgba(230, 226, 218, 0.14)',
          }}
          className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-lg border px-2 py-1.5"
        >
          {/* Handheld flashlight compact indicator */}
          <div
            className="flex shrink-0 items-center gap-1"
            aria-label={`Заряд ручного фонарика: ${hud.battery}%`}
          >
            <Flashlight
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: handheldColor }}
            />
            <span
              data-testid="battery-percent"
              style={{ color: handheldColor }}
              className="font-mono text-[11px] sm:text-[12px] font-semibold tabular-nums whitespace-nowrap"
            >
              {hud.battery}%
            </span>
          </div>

          {/* Headlamp compact indicator strictly beside handheld */}
          <div
            className={`flex shrink-0 items-center gap-1 ${hud.hasHeadlamp ? 'opacity-100' : 'opacity-45'}`}
            aria-label={
              hud.hasHeadlamp
                ? `Заряд налобного фонарика: ${hud.headlampBattery}%`
                : 'Налобный фонарик не найден'
            }
          >
            <HeadlampIcon
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: headlampColor }}
            />
            <span
              data-testid="headlamp-battery-percent"
              style={{ color: headlampColor }}
              className="font-mono text-[11px] sm:text-[12px] font-semibold tabular-nums whitespace-nowrap"
            >
              {hud.hasHeadlamp ? `${hud.headlampBattery}%` : '—'}
            </span>
          </div>

          <span aria-hidden="true" className="shrink-0 text-white/25">
            ·
          </span>
          <span className="truncate text-[11px] sm:text-[12px] text-[#bdb6a9] whitespace-nowrap">
            {hud.zoneLabel}
          </span>
          <span aria-hidden="true" className="shrink-0 text-white/25">
            ·
          </span>
          <div className="flex shrink-0 items-center gap-1" aria-label={`Ключи: ${hud.keysCollected} из ${hud.totalKeys}`}>
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#d9b672"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="shrink-0"
            >
              <circle cx="8" cy="12" r="4.5" />
              <path d="M12.5 12H21" />
              <path d="M18 12v3.5" />
              <path d="M21 12v2.5" />
            </svg>
            <span
              data-testid="keys-counter"
              className="font-mono text-[11px] sm:text-[12px] font-medium tabular-nums text-[#ede8de] whitespace-nowrap"
            >
              {hud.keysCollected}/{hud.totalKeys}
            </span>
          </div>
        </div>

        {/* Right: discreet settings gear */}
        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-label="Настройки и калибровка фонарика"
            aria-expanded={settingsOpen}
            style={{
              backgroundColor: settingsOpen
                ? 'rgba(232, 185, 108, 0.22)'
                : 'rgba(10, 10, 13, 0.72)',
              borderColor: settingsOpen
                ? 'rgba(232, 185, 108, 0.55)'
                : 'rgba(230, 226, 218, 0.14)',
            }}
            className="flex h-11 w-11 items-center justify-center rounded-lg border text-[#ded8cc] hover:text-white active:scale-95"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Compact horror health indicator directly beneath the top-left HUD bar (zero backdrop-filter) */}
      <div
        data-testid="health-bar"
        role="meter"
        aria-label="Уровень здоровья"
        aria-valuemin={0}
        aria-valuemax={hud.maxHealth}
        aria-valuenow={healthInt}
        style={{
          top: 'calc(max(12px, env(safe-area-inset-top, 12px)) + 48px)',
          backgroundColor: 'rgba(10, 11, 14, 0.8)',
          borderColor: hpBorderColor,
        }}
        className={`pointer-events-none fixed left-3 z-30 flex w-[126px] items-center gap-1.5 rounded-[7px] border px-2 py-1 transition-opacity duration-150 ${
          hud.inPeepholeMode ? 'opacity-0 invisible' : 'opacity-100'
        }`}
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="none"
          stroke={hpIconColor}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 ${
            healthTier === 'critical'
              ? 'hp-icon-pulse-crit'
              : healthTier === 'wounded'
                ? 'hp-icon-pulse-warn'
                : ''
          }`}
        >
          <path d="M2 12h4l2.2-5.5L12 18l2.8-8.5L17 12h5" />
        </svg>

        <div
          style={{
            backgroundColor: 'rgba(26, 8, 8, 0.78)',
            borderColor: 'rgba(185, 28, 28, 0.28)',
          }}
          className="relative h-[7px] flex-1 overflow-hidden rounded-[2px] border"
        >
          <div
            style={{
              width: `${healthPct}%`,
              backgroundImage: hpBarGradient,
            }}
            className="relative h-full transition-[width] duration-200 ease-out"
          >
            {healthPct > 0 && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 right-0 w-[1.5px]"
                style={{ backgroundColor: 'rgba(255, 204, 204, 0.75)' }}
              />
            )}
          </div>
        </div>

        <span
          data-testid="health-value"
          className="w-[22px] shrink-0 text-right font-mono text-[10px] font-semibold leading-none tabular-nums text-[#e6d6d6]"
        >
          {healthInt}
        </span>
      </div>

      {/* Compact orange stamina bar directly under health (fades in during sprint/recovery, zero backdrop-filter) */}
      <div
        data-testid="stamina-bar"
        role="meter"
        aria-label="Уровень выносливости"
        aria-valuemin={0}
        aria-valuemax={hud.maxStamina}
        aria-valuenow={hud.stamina}
        style={{
          top: 'calc(max(12px, env(safe-area-inset-top, 12px)) + 78px)',
          backgroundColor: 'rgba(10, 11, 14, 0.8)',
          borderColor: hud.isExhausted
            ? 'rgba(234, 88, 12, 0.65)'
            : 'rgba(217, 119, 6, 0.42)',
        }}
        className={`pointer-events-none fixed left-3 z-30 flex w-[126px] items-center gap-1.5 rounded-[7px] border px-2 py-1 transition-opacity duration-300 ${
          !hud.inPeepholeMode && (hud.isSprinting || hud.stamina < hud.maxStamina) ? 'opacity-100' : 'opacity-0 invisible'
        }`}
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke={hud.isExhausted ? '#ea580c' : '#fb923c'}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={`shrink-0 ${hud.isExhausted ? 'hp-icon-pulse-warn' : ''}`}
        >
          <path d="M13 2L4.5 13H11l-1 9 8.5-11H12l1-9z" />
        </svg>

        <div
          style={{
            backgroundColor: 'rgba(28, 14, 6, 0.8)',
            borderColor: 'rgba(249, 115, 22, 0.28)',
          }}
          className="relative h-[6px] flex-1 overflow-hidden rounded-[2px] border"
        >
          <div
            style={{
              width: `${hud.maxStamina > 0 ? Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100)) : 0}%`,
              backgroundImage: hud.isExhausted
                ? 'linear-gradient(90deg, #9a3412 0%, #c2410c 100%)'
                : 'linear-gradient(90deg, #c2410c 0%, #f97316 65%, #fb923c 100%)',
            }}
            className="relative h-full transition-[width] duration-100 ease-linear"
          >
            {hud.stamina > 0 && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 right-0 w-[1.5px]"
                style={{ backgroundColor: 'rgba(255, 237, 213, 0.82)' }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Dark loading overlay shown until all 6 GLBs load, GPU pre-warm completes, and settle frames finish */}
      {(showLoadingOverlay || initError) && (
        <div
          data-testid="glb-loading-screen"
          aria-live="polite"
          className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050507] px-6 text-[#e6e2da] transition-opacity duration-300 ${
            hud.sceneReady && !initError ? 'pointer-events-none opacity-0' : 'opacity-100'
          }`}
        >
          {initError ? (
            <div className="max-w-sm rounded-xl border border-red-400/35 bg-[#1b0c0c]/90 px-5 py-4 text-center shadow-2xl">
              <p className="text-[14px] font-semibold text-red-200">
                Не удалось запустить 3D-сцену
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-red-100/80">
                {initError}
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="mt-4 rounded-lg border border-white/20 bg-white/10 px-4 py-1.5 text-[12px] font-medium text-[#e6e2da] transition hover:bg-white/20"
              >
                Перезагрузить
              </button>
            </div>
          ) : (
            <>
              <div className="mb-3 h-7 w-7 animate-spin rounded-full border-2 border-white/15 border-t-[#e8b96c]" />
              <span className="text-[14px] font-medium tracking-wide text-[#dcd6ca]">
                Загрузка
              </span>
              <div className="mt-3 h-1 w-48 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#e8b96c] transition-[width] duration-300 ease-out"
                  style={{ width: `${hud.loadProgress}%` }}
                />
              </div>
              <span className="mt-1.5 text-[11px] tabular-nums tracking-wider text-[#9c968b]">
                {hud.loadProgress}%
              </span>
            </>
          )}
        </div>
      )}

      {/* Visible on-screen error notice when GLB loading fails */}
      {hud.loadNotice && hud.modelSource === 'error' && (
        <div
          role="alert"
          data-testid="glb-error-banner"
          style={{
            top: 'calc(max(12px, env(safe-area-inset-top, 12px)) + 52px)',
            backgroundColor: 'rgba(84, 24, 20, 0.9)',
            borderColor: 'rgba(239, 130, 118, 0.5)',
          }}
          className="pointer-events-auto fixed inset-x-3.5 z-40 rounded-lg border px-3 py-2 text-[12px] leading-snug text-[#fce3df] shadow-lg"
        >
          {hud.loadNotice}
        </div>
      )}

      {/* Subtle non-intrusive toast shown for 1.8s when a key is collected */}
      <div
        role="status"
        aria-live="polite"
        data-testid="key-found-toast"
        style={{
          top: 'calc(max(12px, env(safe-area-inset-top, 12px)) + 56px)',
          backgroundColor: 'rgba(14, 12, 10, 0.82)',
          borderColor: 'rgba(217, 182, 114, 0.42)',
        }}
        className={`pointer-events-none fixed left-1/2 z-30 -translate-x-1/2 rounded-lg border px-3.5 py-1.5 text-[13px] font-medium tracking-wide text-[#f0dec0] transition-opacity duration-300 whitespace-nowrap ${
          showKeyToast ? 'opacity-100' : 'opacity-0'
        }`}
      >
        Ключ найден
      </div>

      {/* Collapsible calibration drawer */}
      <CalibrationDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        calibration={calibration}
        onCalibrationChange={handleCalibrationChange}
        modelSource={hud.modelSource}
        modelName={hud.modelName}
        loadNotice={hud.loadNotice}
        onUploadGlb={handleUploadGlb}
        onResetCalibration={handleResetCalibration}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onTestDoorKnock={handleTestDoorKnock}
        onTestDoorEvent={handleTestDoorEvent}
      />

      {/* Minimalist translucent door interact icon button (visible strictly when unlocked, near door, and looking at it) */}
      {hud.showDoorInteract && !hud.inPeepholeMode && (
        <div
          style={{
            bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 92px)',
          }}
          className="pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2"
        >
          <button
            type="button"
            data-testid="entrance-door-toggle"
            onClick={handleToggleEntranceDoor}
            aria-label={hud.entranceDoorOpen ? 'Закрыть входную дверь' : 'Открыть входную дверь'}
            style={{
              backgroundColor: 'rgba(12, 12, 15, 0.72)',
              borderColor: 'rgba(217, 182, 114, 0.45)',
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border text-[#eedbbc] shadow-md transition-transform duration-100 active:scale-95"
          >
            {hud.entranceDoorOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 20V5a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v15" />
                <path d="M3 20h18" />
                <path d="M6 4l7 2.2v13.8" />
                <circle cx="10.5" cy="12.5" r="0.9" fill="currentColor" stroke="none" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 20V5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v15" />
                <path d="M3 20h18" />
                <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
              </svg>
            )}
          </button>
        </div>
      )}

      {/* Minimalist translucent knife pickup button (shown strictly when near table & looking at knife) */}
      {hud.showKnifePickup && !hud.showDoorInteract && (
        <div
          style={{
            bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 96px)',
          }}
          className="pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2"
        >
          <button
            type="button"
            data-testid="knife-pickup-btn"
            onClick={handlePickUpKnife}
            aria-label="Подобрать нож"
            style={{
              backgroundColor: 'rgba(12, 12, 15, 0.72)',
              borderColor: 'rgba(217, 182, 114, 0.45)',
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border text-[#eedbbc] shadow-md transition-transform duration-100 active:scale-95"
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19.5 3.5L9.2 13.8c1.6 1.5 3.4 2.1 4.9 1.6l5.4-11.9z" />
              <path d="M9.2 13.8l-1.4 1.4" />
              <path d="M7.8 15.2l-3.6 3.6a1.3 1.3 0 0 0 1.8 1.8l3.6-3.6" />
              <circle cx="5.9" cy="18.1" r="0.6" fill="currentColor" stroke="none" />
            </svg>
          </button>
        </div>
      )}

      {/* Minimalist centered crosshair shown STRICTLY when pistol is equipped */}
      {hud.activeSlot === SLOT_PISTOL && hud.hasPistol && (
        <div
          aria-hidden="true"
          data-testid="pistol-crosshair"
          className="pointer-events-none fixed left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
        >
          <span className="absolute left-1/2 top-1/2 h-[1.5px] w-[6px] -translate-x-[10px] -translate-y-1/2 bg-[#f5efe4]/75" />
          <span className="absolute left-1/2 top-1/2 h-[1.5px] w-[6px] translate-x-[4px] -translate-y-1/2 bg-[#f5efe4]/75" />
          <span className="absolute left-1/2 top-1/2 h-[6px] w-[1.5px] -translate-x-1/2 -translate-y-[10px] bg-[#f5efe4]/75" />
          <span className="absolute left-1/2 top-1/2 h-[6px] w-[1.5px] -translate-x-1/2 translate-y-[4px] bg-[#f5efe4]/75" />
          <span className="block h-[2px] w-[2px] rounded-full bg-[#f5efe4]/80" />
        </div>
      )}

      {/* Minimalist translucent pistol pickup button (shown strictly near bed edge & looking at Glock 17) */}
      {hud.showPistolPickup && !hud.showDoorInteract && !hud.showKnifePickup && (
        <div
          style={{
            bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 96px)',
          }}
          className="pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2"
        >
          <button
            type="button"
            data-testid="pistol-pickup-btn"
            onClick={handlePickUpPistol}
            aria-label="Подобрать пистолет"
            style={{
              backgroundColor: 'rgba(12, 12, 15, 0.72)',
              borderColor: 'rgba(217, 182, 114, 0.45)',
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border text-[#eedbbc] shadow-md transition-transform duration-100 active:scale-95"
          >
            <PistolIcon className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Minimalist translucent headlamp pickup button (shown strictly on Floor 5 near nail & looking at headlamp) */}
      {hud.showHeadlampPickup && !hud.showDoorInteract && !hud.showKnifePickup && !hud.showPistolPickup && (
        <div
          style={{
            bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 96px)',
          }}
          className="pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2"
        >
          <button
            type="button"
            data-testid="headlamp-pickup-btn"
            onClick={handlePickUpHeadlamp}
            aria-label="Подобрать налобный фонарик"
            style={{
              backgroundColor: 'rgba(12, 12, 15, 0.72)',
              borderColor: 'rgba(190, 224, 255, 0.5)',
            }}
            className="flex h-12 w-12 items-center justify-center rounded-full border text-[#dff0ff] shadow-md transition-transform duration-100 active:scale-95"
          >
            <HeadlampIcon className="h-6 w-6" />
          </button>
        </div>
      )}

      {/* Minimalist translucent wall charger interact button (shown strictly on Floor 5 near station, facing it, when idle) */}
      {hud.showChargerInteract &&
        !hud.chargerIsCharging &&
        !hud.showDoorInteract &&
        !hud.showKnifePickup &&
        !hud.showHeadlampPickup && (
          <div
            style={{
              bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 96px)',
            }}
            className="pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2"
          >
            <button
              type="button"
              data-testid="charger-interact-btn"
              onClick={handleOpenChargerPicker}
              aria-label="Зарядить фонарик"
              style={{
                backgroundColor: 'rgba(12, 14, 13, 0.74)',
                borderColor: 'rgba(74, 222, 128, 0.55)',
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full border text-[#bdf5cf] shadow-md transition-transform duration-100 active:scale-95"
            >
              <ChargerFlashlightIcon className="h-6 w-6" />
            </button>
          </div>
        )}

      {/* Minimalist translucent candle relight/restore icon button (zero backdrop-filter) */}
      {hud.showCandleRelight &&
        !hud.showDoorInteract &&
        !hud.showKnifePickup &&
        !hud.showPistolPickup &&
        !hud.showHeadlampPickup &&
        !hud.showChargerInteract && (
          <div
            style={{
              bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 96px)',
            }}
            className="pointer-events-auto fixed left-1/2 z-30 -translate-x-1/2"
          >
            <button
              type="button"
              data-testid="candle-relight-btn"
              onClick={handleRelightCandle}
              aria-label="Зажечь и поставить свечу на место"
              style={{
                backgroundColor: 'rgba(12, 12, 15, 0.72)',
                borderColor: 'rgba(245, 182, 92, 0.55)',
              }}
              className="flex h-12 w-12 items-center justify-center rounded-full border text-[#f7dca8] shadow-md transition-transform duration-100 active:scale-95"
            >
              <CandleIcon className="h-6 w-6" />
            </button>
          </div>
        )}

      {/* Non-blocking 10-second wall charging countdown in center screen */}
      {hud.chargerIsCharging && (
        <div
          role="status"
          aria-live="polite"
          data-testid="charger-countdown"
          style={{
            backgroundColor: 'rgba(12, 10, 10, 0.58)',
            borderColor: 'rgba(239, 68, 68, 0.38)',
          }}
          className="pointer-events-none fixed left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-lg border px-3.5 py-1.5 font-mono text-[13px] font-medium tabular-nums text-[#f7d8d8] whitespace-nowrap"
        >
          Зарядка: {hud.chargerSecondsLeft}с
        </div>
      )}

      {/* Compact charger picker modal (checks inventory: headlamp shown STRICTLY if picked up) */}
      {chargerPickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Выберите фонарик для зарядки"
          data-testid="charger-picker-modal"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerMove={(e) => e.stopPropagation()}
          style={{
            backgroundColor: 'rgba(10, 12, 16, 0.9)',
            borderColor: 'rgba(230, 226, 218, 0.18)',
          }}
          className="pointer-events-auto fixed left-1/2 top-1/2 z-40 w-[min(290px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-xl border p-3.5 text-[#ece7dd] shadow-lg"
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-white/10 pb-2">
            <span className="text-[13px] font-semibold tracking-wide text-[#f4efe6]">
              Выберите фонарик для зарядки
            </span>
            <button
              type="button"
              onClick={() => setChargerPickerOpen(false)}
              aria-label="Закрыть окно зарядки"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#b8b1a4] hover:bg-white/10 hover:text-white active:scale-95"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            <button
              type="button"
              data-testid="charge-handheld-btn"
              disabled={hud.battery >= 100}
              onClick={() => handleStartCharge('handheld')}
              style={{
                backgroundColor:
                  hud.battery >= 100 ? 'rgba(255, 255, 255, 0.04)' : 'rgba(34, 197, 94, 0.12)',
                borderColor:
                  hud.battery >= 100 ? 'rgba(255, 255, 255, 0.1)' : 'rgba(74, 222, 128, 0.42)',
              }}
              className={`flex h-11 w-full items-center justify-between rounded-lg border px-3 text-[12px] font-medium transition-colors ${
                hud.battery >= 100
                  ? 'cursor-not-allowed text-[#8c877e]'
                  : 'cursor-pointer text-[#f3eee5] hover:bg-[#22c55e]/20 active:scale-[0.98]'
              }`}
            >
              <span className="flex items-center gap-2">
                <Flashlight className="h-4 w-4 shrink-0" style={{ color: handheldColor }} />
                <span>Ручной фонарик</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">
                {hud.battery >= 100 ? 'Заряжен' : `${hud.battery}%`}
              </span>
            </button>

            {hud.hasHeadlamp && (
              <button
                type="button"
                data-testid="charge-headlamp-btn"
                disabled={hud.headlampBattery >= 100}
                onClick={() => handleStartCharge('headlamp')}
                style={{
                  backgroundColor:
                    hud.headlampBattery >= 100 ? 'rgba(255, 255, 255, 0.04)' : 'rgba(34, 197, 94, 0.12)',
                  borderColor:
                    hud.headlampBattery >= 100 ? 'rgba(255, 255, 255, 0.1)' : 'rgba(74, 222, 128, 0.42)',
                }}
                className={`flex h-11 w-full items-center justify-between rounded-lg border px-3 text-[12px] font-medium transition-colors ${
                  hud.headlampBattery >= 100
                    ? 'cursor-not-allowed text-[#8c877e]'
                    : 'cursor-pointer text-[#f3eee5] hover:bg-[#22c55e]/20 active:scale-[0.98]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <HeadlampIcon className="h-4 w-4 shrink-0" style={{ color: headlampColor }} />
                  <span>Налобный фонарик</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums">
                  {hud.headlampBattery >= 100 ? 'Заряжен' : `${hud.headlampBattery}%`}
                </span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setChargerPickerOpen(false)}
            className="mt-2.5 flex h-9 w-full items-center justify-center rounded-lg border border-white/12 bg-white/5 text-[12px] font-medium text-[#c9c2b5] hover:bg-white/10 active:scale-[0.98]"
          >
            Отмена
          </button>
        </div>
      )}

      {/* One-time atmospheric bottom dialogue hint (above 5-slot bar, strictly clear of joystick & right buttons) */}
      <div
        role="status"
        aria-live="polite"
        data-testid="charger-hint-banner"
        onClick={handleDismissChargerHint}
        style={{
          backgroundColor: 'rgba(11, 12, 14, 0.86)',
          borderColor: 'rgba(230, 226, 218, 0.24)',
        }}
        className={`fixed left-1/2 z-30 bottom-[168px] sm:bottom-[76px] w-[min(332px,calc(100vw-32px))] -translate-x-1/2 rounded-lg border px-3.5 py-2 text-center text-[12px] leading-snug text-[#ece6db] shadow-lg transition-opacity duration-300 ${
          hud.showChargerHint
            ? 'pointer-events-auto cursor-pointer opacity-100'
            : 'pointer-events-none opacity-0'
        }`}
      >
        В этих настенных станциях можно зарядить фонарики.
      </div>

      {/* Compact 5-slot quick-access inventory bar along bottom center (strictly clears joystick & flashlight button on 360px, 390px, and 1280px+) */}
      <div
        style={{
          bottom: 'max(18px, env(safe-area-inset-bottom, 18px))',
        }}
        className={`pointer-events-none fixed left-[130px] right-[90px] sm:inset-x-0 z-30 flex justify-center mb-1.5 sm:mb-0 transition-opacity duration-150 ${
          hud.inPeepholeMode ? 'opacity-0 invisible' : 'opacity-100'
        }`}
      >
        <nav
          aria-label="Инвентарь"
          data-testid="inventory-bar"
          style={{
            backgroundColor: 'rgba(10, 10, 13, 0.58)',
            borderColor: 'rgba(230, 226, 218, 0.14)',
          }}
          className="pointer-events-auto flex items-center gap-[2px] min-[390px]:gap-[3px] sm:gap-1.5 rounded-lg border p-[2px] min-[390px]:p-[3px] sm:p-1.5"
        >
          {Array.from({ length: INVENTORY_SLOT_COUNT }, (_, slot) => {
            const isFlashlightSlot = slot === SLOT_FLASHLIGHT && !isHandheldCharging;
            const isKnifeSlot = slot === SLOT_KNIFE && hud.hasKnife;
            const isPistolSlot = slot === SLOT_PISTOL && hud.hasPistol;
            const populated = isFlashlightSlot || isKnifeSlot || isPistolSlot;
            const active = hud.activeSlot === slot && populated;

            return (
              <button
                key={slot}
                type="button"
                data-testid={`inventory-slot-${slot + 1}`}
                disabled={!populated}
                onClick={() => handleSelectSlot(slot)}
                aria-label={
                  isFlashlightSlot
                    ? 'Слот 1: Фонарик'
                    : isKnifeSlot
                      ? 'Слот 2: Нож'
                      : isPistolSlot
                        ? 'Слот 3: Пистолет'
                        : `Слот ${slot + 1}: Пусто`
                }
                aria-pressed={active}
                style={{
                  backgroundColor: active
                    ? 'rgba(232, 185, 108, 0.16)'
                    : populated
                      ? 'rgba(20, 20, 24, 0.52)'
                      : 'rgba(14, 14, 17, 0.28)',
                  borderColor: active
                    ? 'rgba(232, 185, 108, 0.78)'
                    : populated
                      ? 'rgba(230, 226, 218, 0.18)'
                      : 'rgba(230, 226, 218, 0.08)',
                }}
                className={`flex h-6 w-6 min-[390px]:h-[26px] min-[390px]:w-[26px] sm:h-9 sm:w-9 items-center justify-center rounded-[5px] sm:rounded-md border transition-colors duration-150 ${
                  populated ? 'cursor-pointer active:scale-95' : 'cursor-default opacity-45'
                }`}
              >
                {isFlashlightSlot && (
                  <Flashlight
                    className={`h-3.5 w-3.5 min-[390px]:h-4 min-[390px]:w-4 sm:h-[18px] sm:w-[18px] ${active ? 'text-[#f2d08f]' : 'text-[#c2bbb0]'}`}
                  />
                )}
                {isKnifeSlot && (
                  <svg
                    className={`h-3.5 w-3.5 min-[390px]:h-4 min-[390px]:w-4 sm:h-[18px] sm:w-[18px] ${active ? 'text-[#f2d08f]' : 'text-[#c2bbb0]'}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M19.5 3.5L9.2 13.8c1.6 1.5 3.4 2.1 4.9 1.6l5.4-11.9z" />
                    <path d="M9.2 13.8l-1.4 1.4" />
                    <path d="M7.8 15.2l-3.6 3.6a1.3 1.3 0 0 0 1.8 1.8l3.6-3.6" />
                    <circle cx="5.9" cy="18.1" r="0.6" fill="currentColor" stroke="none" />
                  </svg>
                )}
                {isPistolSlot && (
                  <PistolIcon
                    className={`h-3.5 w-3.5 min-[390px]:h-4 min-[390px]:w-4 sm:h-[18px] sm:w-[18px] ${active ? 'text-[#f2d08f]' : 'text-[#c2bbb0]'}`}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom mobile thumb controls */}
      <div
        style={{
          paddingBottom: 'max(18px, env(safe-area-inset-bottom, 18px))',
        }}
        className={`pointer-events-none absolute inset-x-0 bottom-0 z-30 items-end justify-between px-4 ${
          hud.inPeepholeMode ? 'hidden' : 'flex'
        }`}
      >
        {/* Bottom-left: virtual joystick */}
        <div className={hud.inPeepholeMode ? 'pointer-events-none' : 'pointer-events-auto'}>
          <TouchJoystick
            onMove={handleJoystickMove}
            onSprintChange={handleSprintChange}
            onInteract={handleUnlockAudio}
          />
        </div>

        {/* Compact round jump button tucked ergonomically into the right-thumb arc */}
        <button
          type="button"
          data-testid="jump-btn"
          onPointerDown={(e) => handleActionPointerDown(e, handleJump)}
          onClick={(e) => {
            if (e.detail === 0) handleJump();
          }}
          aria-label="Прыжок"
          style={{
            bottom: 'calc(max(18px, env(safe-area-inset-bottom, 18px)) + 84px)',
            backgroundColor: 'rgba(12, 12, 15, 0.72)',
            borderColor: 'rgba(230, 226, 218, 0.28)',
            boxShadow: '0 3px 10px rgba(0, 0, 0, 0.42)',
          }}
          className="pointer-events-auto fixed right-[94px] sm:right-[104px] z-30 flex h-12 w-12 touch-none select-none items-center justify-center rounded-full border-2 text-[#e6e1d7] transition-transform duration-100 active:scale-90"
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 15V4" />
            <path d="M7.5 8.5L12 4l4.5 4.5" />
            <path d="M5 19.5c3.5-1.2 10.5-1.2 14 0" opacity="0.6" />
          </svg>
        </button>

        {/* Bottom-right: permanent compact headlamp toggle neatly above shared 68x68 flashlight/knife slot */}
        <div className="pointer-events-auto mb-2 flex flex-col items-center gap-2.5">
          {hud.hasHeadlamp && (
            <button
              type="button"
              data-testid="headlamp-toggle"
              disabled={isHeadlampDisabled}
              onPointerDown={(e) => handleActionPointerDown(e, handleToggleHeadlamp)}
              onClick={(e) => {
                if (e.detail === 0) handleToggleHeadlamp();
              }}
              aria-label={
                isHeadlampCharging
                  ? 'Налобный фонарик заряжается'
                  : isHeadlampEmpty
                    ? 'Налобный фонарик разряжен'
                    : hud.headlampOn
                      ? 'Выключить налобный фонарик'
                      : 'Включить налобный фонарик'
              }
              aria-pressed={hud.headlampOn && !isHeadlampCharging}
              style={{
                backgroundColor: isHeadlampDisabled
                  ? 'rgba(20, 20, 24, 0.52)'
                  : hud.headlampOn
                    ? 'rgba(140, 198, 255, 0.24)'
                    : 'rgba(12, 12, 14, 0.68)',
                borderColor: isHeadlampDisabled
                  ? 'rgba(140, 140, 148, 0.35)'
                  : hud.headlampOn
                    ? 'rgba(190, 224, 255, 0.8)'
                    : 'rgba(230, 226, 218, 0.22)',
                boxShadow:
                  hud.headlampOn && !isHeadlampDisabled
                    ? '0 0 14px rgba(170, 214, 255, 0.28)'
                    : '0 3px 10px rgba(0, 0, 0, 0.4)',
              }}
              className={`flex h-12 w-12 touch-none select-none items-center justify-center rounded-full border-2 transition-all duration-150 ${
                isHeadlampDisabled
                  ? 'cursor-not-allowed opacity-45 text-[#7d7d84]'
                  : hud.headlampOn
                    ? 'cursor-pointer text-[#e3f2ff] active:scale-95'
                    : 'cursor-pointer text-[#9c968b] active:scale-95'
              }`}
            >
              <HeadlampIcon className="h-5 w-5" />
            </button>
          )}
          <div className="relative h-[68px] w-[68px]">
          <button
            type="button"
            data-testid="flashlight-toggle"
            disabled={isHandheldCharging || hud.activeSlot !== SLOT_FLASHLIGHT}
            onPointerDown={(e) => handleActionPointerDown(e, handleToggleFlashlight)}
            onClick={(e) => {
              if (e.detail === 0) handleToggleFlashlight();
            }}
            aria-label={hud.flashlightOn ? 'Выключить фонарик' : 'Включить фонарик'}
            aria-pressed={hud.flashlightOn}
            style={{
              backgroundColor: hud.flashlightOn
                ? 'rgba(232, 185, 108, 0.24)'
                : 'rgba(12, 12, 14, 0.68)',
              borderColor: isEmpty
                ? 'rgba(166, 62, 54, 0.55)'
                : hud.flashlightOn
                  ? 'rgba(242, 200, 125, 0.72)'
                  : 'rgba(230, 226, 218, 0.22)',
              boxShadow: hud.flashlightOn
                ? '0 0 18px rgba(232, 185, 108, 0.2)'
                : '0 4px 12px rgba(0, 0, 0, 0.45)',
            }}
            className={`absolute inset-0 flex h-[68px] w-[68px] touch-none select-none flex-col items-center justify-center rounded-full border-2 text-[#f0eae0] transition-all duration-150 ${
              !isHandheldCharging && hud.activeSlot === SLOT_FLASHLIGHT
                ? 'opacity-100 active:scale-95'
                : 'pointer-events-none opacity-0 scale-90'
            }`}
          >
            {hud.flashlightOn ? (
              <Flashlight className="h-6 w-6 text-[#f5d292]" />
            ) : (
              <FlashlightOff className="h-6 w-6 text-[#9c968b]" />
            )}
            <span className="mt-0.5 text-[10px] font-medium leading-none tracking-wide">
              {hud.flashlightOn ? 'ВКЛ' : 'ВЫКЛ'}
            </span>
          </button>

          <button
            type="button"
            data-testid="knife-attack-btn"
            disabled={hud.activeSlot !== SLOT_KNIFE || !hud.hasKnife}
            onPointerDown={(e) => handleActionPointerDown(e, handleKnifeAttack)}
            onClick={(e) => {
              if (e.detail === 0) handleKnifeAttack();
            }}
            aria-label="Удар ножом"
            style={{
              backgroundColor: 'rgba(136, 40, 34, 0.34)',
              borderColor: 'rgba(226, 124, 112, 0.72)',
              boxShadow: '0 0 18px rgba(180, 56, 48, 0.24), 0 4px 12px rgba(0, 0, 0, 0.45)',
            }}
            className={`absolute inset-0 flex h-[68px] w-[68px] touch-none select-none flex-col items-center justify-center rounded-full border-2 text-[#f5dad6] transition-all duration-150 ${
              hud.activeSlot === SLOT_KNIFE && hud.hasKnife
                ? 'opacity-100 active:scale-90'
                : 'pointer-events-none opacity-0 scale-90'
            }`}
          >
            <svg
              className="h-6 w-6 text-[#f6c4be]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.85"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M19.5 3.5L9.2 13.8c1.6 1.5 3.4 2.1 4.9 1.6l5.4-11.9z" />
              <path d="M9.2 13.8l-1.4 1.4" />
              <path d="M7.8 15.2l-3.6 3.6a1.3 1.3 0 0 0 1.8 1.8l3.6-3.6" />
              <path d="M5.5 7.5c2.2-2.2 5.2-3.4 8-3.4" opacity="0.55" />
            </svg>
            <span className="mt-0.5 text-[10px] font-medium leading-none tracking-wide">
              УДАР
            </span>
          </button>

          <button
            type="button"
            data-testid="pistol-fire-btn"
            disabled={hud.activeSlot !== SLOT_PISTOL || !hud.hasPistol}
            onPointerDown={(e) => handleActionPointerDown(e, handleFirePistol)}
            onClick={(e) => {
              if (e.detail === 0) handleFirePistol();
            }}
            aria-label="Выстрел из пистолета"
            style={{
              backgroundColor: 'rgba(176, 98, 28, 0.34)',
              borderColor: 'rgba(245, 186, 98, 0.78)',
              boxShadow: '0 0 18px rgba(232, 146, 52, 0.25), 0 4px 12px rgba(0, 0, 0, 0.45)',
            }}
            className={`absolute inset-0 flex h-[68px] w-[68px] touch-none select-none flex-col items-center justify-center rounded-full border-2 text-[#fae7c8] transition-all duration-150 ${
              hud.activeSlot === SLOT_PISTOL && hud.hasPistol
                ? 'opacity-100 active:scale-90'
                : 'pointer-events-none opacity-0 scale-90'
            }`}
          >
            <svg
              className="h-6 w-6 text-[#fcd28d]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="6" />
              <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
              <path d="M12 3v3" />
              <path d="M12 18v3" />
              <path d="M3 12h3" />
              <path d="M18 12h3" />
            </svg>
            <span className="mt-0.5 text-[10px] font-medium leading-none tracking-wide">
              ОГОНЬ
            </span>
          </button>
          </div>
        </div>
      </div>
    </main>
  );
}
