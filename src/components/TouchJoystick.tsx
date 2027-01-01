import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  getJoystickSprintPullProgress,
  isPastJoystickSprintZone,
  JOYSTICK_OUTER_RADIUS,
  SPRINT_PAST_RIM_PX,
} from '../scene/playerLogic';

interface TouchJoystickProps {
  onMove: (x: number, y: number) => void;
  onSprintChange?: (active: boolean) => void;
  onInteract?: () => void;
}

const OUTER_RADIUS = JOYSTICK_OUTER_RADIUS;
const KNOB_MAX_OFFSET = 34;

export function TouchJoystick({ onMove, onSprintChange, onInteract }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const centerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastSprintRef = useRef(false);
  const [knob, setKnob] = useState<{
    x: number;
    y: number;
    active: boolean;
    sprinting: boolean;
    pullProgress: number;
  }>({
    x: 0,
    y: 0,
    active: false,
    sprinting: false,
    pullProgress: 0,
  });

  const emitSprint = (next: boolean) => {
    if (lastSprintRef.current === next) return;
    lastSprintRef.current = next;
    onSprintChange?.(next);
  };

  const updateFromClient = (clientX: number, clientY: number) => {
    const dx = clientX - centerRef.current.x;
    const dy = clientY - centerRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(KNOB_MAX_OFFSET, dist);
    const angle = Math.atan2(dy, dx);
    const ox = dist > 0.001 ? Math.cos(angle) * clamped : 0;
    const oy = dist > 0.001 ? Math.sin(angle) * clamped : 0;
    const normX = ox / KNOB_MAX_OFFSET;
    // Invert Y so pushing thumb up outputs +1 (forward)
    const normY = -oy / KNOB_MAX_OFFSET;
    // Sprint triggers STRICTLY when thumb drags above the outer joystick boundary
    const pullProgress = getJoystickSprintPullProgress(dx, dy, OUTER_RADIUS);
    const sprinting = isPastJoystickSprintZone(dx, dy, OUTER_RADIUS);

    setKnob({ x: ox, y: oy, active: true, sprinting, pullProgress });
    emitSprint(sprinting);
    onMove(normX, normY);
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    centerRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    pointerIdRef.current = e.pointerId;
    el.setPointerCapture(e.pointerId);
    onInteract?.();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const endTouch = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    pointerIdRef.current = null;
    if (baseRef.current?.hasPointerCapture(e.pointerId)) {
      baseRef.current.releasePointerCapture(e.pointerId);
    }
    setKnob({ x: 0, y: 0, active: false, sprinting: false, pullProgress: 0 });
    emitSprint(false);
    onMove(0, 0);
  };

  const showSprintTrack = knob.active && (knob.pullProgress > 0 || knob.sprinting);

  return (
    <div
      ref={baseRef}
      data-testid="virtual-joystick"
      data-sprinting={knob.sprinting ? 'true' : 'false'}
      aria-label="Виртуальный джойстик движения"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endTouch}
      onPointerCancel={endTouch}
      style={{
        width: OUTER_RADIUS * 2,
        height: OUTER_RADIUS * 2,
        backgroundColor: knob.sprinting
          ? 'rgba(28, 20, 12, 0.62)'
          : knob.active
            ? 'rgba(18, 17, 15, 0.56)'
            : 'rgba(12, 12, 14, 0.36)',
        borderColor: knob.sprinting
          ? 'rgba(249, 115, 22, 0.85)'
          : knob.active
            ? 'rgba(232, 185, 108, 0.48)'
            : 'rgba(230, 226, 218, 0.2)',
      }}
      className="relative flex items-center justify-center rounded-full border touch-none select-none transition-colors duration-150"
    >
      {/* Subtle vertical pull-above-rim sprint guide (appears only while pulling up past ring edge) */}
      <div
        aria-hidden="true"
        style={{
          height: SPRINT_PAST_RIM_PX + 10,
          bottom: '100%',
          opacity: showSprintTrack ? 1 : 0,
        }}
        className="pointer-events-none absolute left-1/2 flex w-6 -translate-x-1/2 flex-col items-center justify-start pb-1 transition-opacity duration-150"
      >
        {/* Top sprint lock marker chevron */}
        <svg
          width="14"
          height="9"
          viewBox="0 0 14 9"
          fill="none"
          stroke={knob.sprinting ? '#fb923c' : 'rgba(255, 224, 178, 0.55)'}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M2.5 7.2L7 2.4l4.5 4.8" />
        </svg>
        {/* Vertical fill stem */}
        <div
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.14)' }}
          className="relative mt-0.5 w-[2px] flex-1 overflow-hidden rounded-full"
        >
          <div
            style={{
              height: `${Math.round(knob.pullProgress * 100)}%`,
              backgroundColor: knob.sprinting ? '#f97316' : 'rgba(246, 186, 98, 0.72)',
            }}
            className="absolute inset-x-0 bottom-0 rounded-full"
          />
        </div>
      </div>

      {/* Subtle cardinal crosshair marks */}
      <span className="pointer-events-none absolute top-2.5 h-2 w-px bg-white/25" />
      <span className="pointer-events-none absolute bottom-2.5 h-2 w-px bg-white/20" />
      <span className="pointer-events-none absolute left-2.5 h-px w-2 bg-white/20" />
      <span className="pointer-events-none absolute right-2.5 h-px w-2 bg-white/20" />

      {/* Thumb puck */}
      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          backgroundColor: knob.sprinting
            ? 'rgba(249, 115, 22, 0.86)'
            : knob.active
              ? 'rgba(232, 185, 108, 0.72)'
              : 'rgba(230, 226, 218, 0.34)',
          borderColor: knob.sprinting
            ? 'rgba(255, 237, 213, 0.96)'
            : knob.active
              ? 'rgba(255, 240, 200, 0.8)'
              : 'rgba(255, 255, 255, 0.28)',
          boxShadow: knob.sprinting
            ? '0 0 12px rgba(249, 115, 22, 0.5)'
            : '0 4px 10px rgba(0, 0, 0, 0.38)',
        }}
        className="pointer-events-none h-11 w-11 rounded-full border transition-shadow duration-150"
      />
    </div>
  );
}
