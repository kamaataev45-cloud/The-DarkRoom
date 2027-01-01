import { useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Check, Copy, DoorClosed, DoorOpen, RotateCcw, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { formatCalibrationSnippet } from '../scene/flashlightLogic';
import {
  FlashlightCalibration,
  ModelSourceKind,
} from '../scene/types';

interface CalibrationDrawerProps {
  open: boolean;
  onClose: () => void;
  calibration: FlashlightCalibration;
  onCalibrationChange: (next: FlashlightCalibration) => void;
  modelSource: ModelSourceKind;
  modelName: string;
  loadNotice: string | null;
  onUploadGlb: (file: File) => void;
  onResetCalibration: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onTestDoorKnock: () => void;
  onTestDoorEvent: () => void;
}

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  onChange: (value: number) => void;
}

function SliderRow({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  decimals = 2,
  onChange,
}: SliderRowProps) {
  return (
    <label htmlFor={id} className="block">
      <div className="flex items-center justify-between text-[11px] leading-tight text-[#d8d3c8]">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-[#e8b96c]">
          {value.toFixed(decimals)}
          {unit}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="calib-slider"
      />
    </label>
  );
}

export function CalibrationDrawer({
  open,
  onClose,
  calibration,
  onCalibrationChange,
  modelSource,
  modelName,
  loadNotice,
  onUploadGlb,
  onResetCalibration,
  soundEnabled,
  onToggleSound,
  onTestDoorKnock,
  onTestDoorEvent,
}: CalibrationDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const updateField = <K extends keyof FlashlightCalibration>(
    key: K,
    val: FlashlightCalibration[K],
  ) => {
    onCalibrationChange({ ...calibration, [key]: val });
  };

  const handleCopy = async () => {
    const snippet = formatCalibrationSnippet(calibration);
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = snippet;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try {
        document.execCommand('copy');
        setCopied(true);
      } catch {
        setCopied(false);
      }
      document.body.removeChild(ta);
    }
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadGlb(file);
    }
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-label="Калибровка фонарика и настройки теста"
      data-testid="calibration-drawer"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      style={{
        backgroundColor: 'rgba(10, 12, 16, 0.9)',
        borderColor: 'rgba(230, 226, 218, 0.16)',
        top: 'calc(env(safe-area-inset-top, 0px) + 56px)',
        maxHeight: 'calc(100dvh - 132px)',
      }}
      className="fixed right-3 z-40 w-[min(316px,calc(100vw-24px))] overflow-y-auto rounded-xl border p-3 text-[#e6e2da] shadow-lg touch-pan-y"
    >
      {/* Header */}
      <div className="mb-2 flex items-center justify-between border-b border-white/10 pb-1.5">
        <span className="text-[13px] font-semibold tracking-wide text-[#f1ece2]">
          Калибровка фонарика
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть панель калибровки"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#b9b3a7] hover:bg-white/10 hover:text-white active:scale-95"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Sound controls */}
      <div className="mb-2 space-y-1.5 border-b border-white/10 pb-2">
        <div className="text-[11px] font-medium text-[#9f998d]">Звук</div>
        <div className="flex gap-2">
          <button
            type="button"
            data-testid="sound-toggle"
            aria-pressed={soundEnabled}
            onClick={onToggleSound}
            style={{
              backgroundColor: soundEnabled
                ? 'rgba(232, 185, 108, 0.16)'
                : 'rgba(255, 255, 255, 0.06)',
              borderColor: soundEnabled
                ? 'rgba(232, 185, 108, 0.45)'
                : 'rgba(255, 255, 255, 0.14)',
            }}
            className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border px-3 text-[12px] font-medium text-[#f1ece2] whitespace-nowrap active:scale-[0.98]"
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#f1d49b]" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#9f998d]" />
            )}
            <span>{soundEnabled ? 'Звук ВКЛ' : 'Звук ВЫКЛ'}</span>
          </button>
          <button
            type="button"
            data-testid="test-door-knock"
            onClick={onTestDoorKnock}
            className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[12px] font-medium text-[#f1ece2] whitespace-nowrap hover:bg-white/14 active:scale-[0.98]"
          >
            <DoorClosed className="h-3.5 w-3.5 shrink-0 text-[#d8d3c8]" />
            <span>Тест стука в дверь</span>
          </button>
        </div>
        <button
          type="button"
          data-testid="test-door-event"
          onClick={onTestDoorEvent}
          aria-label="Сразу вызвать 7 сильных стуков и разблокировать входную дверь"
          style={{
            backgroundColor: 'rgba(232, 185, 108, 0.14)',
            borderColor: 'rgba(232, 185, 108, 0.42)',
          }}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium text-[#f1d49b] whitespace-nowrap hover:bg-[#e8b96c]/22 active:scale-[0.98]"
        >
          <DoorOpen className="h-3.5 w-3.5 shrink-0 text-[#f1d49b]" />
          <span>Тест: 7 стуков и дверь</span>
        </button>
      </div>

      {/* Model info & GLB upload */}
      <div className="mb-2 space-y-1.5 border-b border-white/10 pb-2">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#afa99c]">
          <span className="truncate">{modelName}</span>
          {modelSource === 'glb-local' && (
            <span className="shrink-0 text-[10px] text-[#e8b96c]">локальный</span>
          )}
        </div>
        {loadNotice && (
          <p className="text-[11px] leading-snug text-[#c9b489]">{loadNotice}</p>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.gltf"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Выбрать файл GLB"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 text-[12px] font-medium text-[#f1ece2] whitespace-nowrap hover:bg-white/14 active:scale-[0.98]"
        >
          <Upload className="h-3.5 w-3.5 shrink-0" />
          <span>Загрузить .glb</span>
        </button>
      </div>

      {/* Position sliders */}
      <div className="mb-2.5 space-y-1">
        <div className="mb-1 text-[11px] font-medium text-[#9f998d]">Позиция (м)</div>
        <SliderRow
          id="calib-pos-x"
          label="Позиция X"
          value={calibration.posX}
          min={-0.6}
          max={0.6}
          step={0.01}
          onChange={(v) => updateField('posX', v)}
        />
        <SliderRow
          id="calib-pos-y"
          label="Позиция Y"
          value={calibration.posY}
          min={-0.6}
          max={0.4}
          step={0.01}
          onChange={(v) => updateField('posY', v)}
        />
        <SliderRow
          id="calib-pos-z"
          label="Позиция Z"
          value={calibration.posZ}
          min={-1.0}
          max={-0.1}
          step={0.01}
          onChange={(v) => updateField('posZ', v)}
        />
      </div>

      {/* Rotation sliders */}
      <div className="mb-2.5 space-y-1 border-t border-white/10 pt-2.5">
        <div className="mb-1 text-[11px] font-medium text-[#9f998d]">Поворот (град.)</div>
        <SliderRow
          id="calib-rot-x"
          label="Rot X"
          value={calibration.rotX}
          min={-180}
          max={180}
          step={1}
          unit="°"
          decimals={0}
          onChange={(v) => updateField('rotX', v)}
        />
        <SliderRow
          id="calib-rot-y"
          label="Rot Y"
          value={calibration.rotY}
          min={-180}
          max={180}
          step={1}
          unit="°"
          decimals={0}
          onChange={(v) => updateField('rotY', v)}
        />
        <SliderRow
          id="calib-rot-z"
          label="Rot Z"
          value={calibration.rotZ}
          min={-180}
          max={180}
          step={1}
          unit="°"
          decimals={0}
          onChange={(v) => updateField('rotZ', v)}
        />
      </div>

      {/* Scale slider */}
      <div className="mb-3 border-t border-white/10 pt-2.5">
        <SliderRow
          id="calib-scale"
          label="Масштаб (Scale)"
          value={calibration.scale}
          min={0.3}
          max={2.2}
          step={0.02}
          decimals={2}
          onChange={(v) => updateField('scale', v)}
        />
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={handleCopy}
          className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#e8b96c] px-3 text-[12px] font-semibold text-[#12100d] whitespace-nowrap hover:bg-[#efc882] active:scale-[0.98]"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 shrink-0" />
              <span>Готово</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 shrink-0" />
              <span>Копировать</span>
            </>
          )}
        </button>
        <button
          type="button"
          data-testid="reset-calibration"
          onClick={onResetCalibration}
          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-2.5 text-[12px] font-medium text-[#d8d3c8] whitespace-nowrap hover:bg-white/14 active:scale-[0.98]"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span>Сбросить калибровку</span>
        </button>
      </div>
    </div>
  );
}
