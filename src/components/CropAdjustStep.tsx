import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Move,
  RotateCcw,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { ApplicantProfile, JurisdictionRuleSet } from '../rules/types';
import { getEffectiveHeadHeightRange } from '../rules/registry';
import type { CropRect } from '../vision/autoCrop';

interface CropAdjustStepProps {
  sourceImage: HTMLImageElement;
  initialCrop: CropRect;
  suggestedCrop: CropRect;
  rules: JurisdictionRuleSet;
  profile: ApplicantProfile;
  onBack: () => void;
  onConfirmCrop: (crop: CropRect) => void;
  isAnalyzing: boolean;
}

function pointerDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export const CropAdjustStep: React.FC<CropAdjustStepProps> = ({
  sourceImage,
  initialCrop,
  suggestedCrop,
  rules,
  profile,
  onBack,
  onConfirmCrop,
  isAnalyzing,
}) => {
  const [crop, setCrop] = useState<CropRect>(initialCrop);
  const [dragState, setDragState] = useState<{
    startX: number;
    startY: number;
    origCrop: CropRect;
  } | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const targetW = rules.photoDimensionsMm.defaultTarget.width;
  const targetH = rules.photoDimensionsMm.defaultTarget.height;
  const targetAspect = targetW / targetH;
  const headRange = getEffectiveHeadHeightRange(rules, profile);

  const maxCropHeight = Math.min(
    sourceImage.naturalHeight,
    sourceImage.naturalWidth / targetAspect
  );
  const minCropHeight = Math.max(120, maxCropHeight * 0.2);

  const zoomRatio = maxCropHeight / Math.max(1, crop.height);

  const clampCrop = (next: CropRect): CropRect => {
    const height = Math.max(minCropHeight, Math.min(maxCropHeight, next.height));
    const width = height * targetAspect;
    const x = Math.max(0, Math.min(sourceImage.naturalWidth - width, next.x));
    const y = Math.max(0, Math.min(sourceImage.naturalHeight - height, next.y));
    return {
      x: Math.round(x),
      y: Math.round(y),
      width: Math.round(width),
      height: Math.round(height),
    };
  };

  const applyZoom = (newZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(maxCropHeight / minCropHeight, newZoom));
    const nextHeight = maxCropHeight / clampedZoom;
    const nextWidth = nextHeight * targetAspect;
    setCrop((prev) => {
      const centerX = prev.x + prev.width / 2;
      const centerY = prev.y + prev.height / 2;
      return clampCrop({
        x: centerX - nextWidth / 2,
        y: centerY - nextHeight / 2,
        width: nextWidth,
        height: nextHeight,
      });
    });
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewW = 350;
    const previewH = Math.round(previewW / targetAspect);
    canvas.width = previewW;
    canvas.height = previewH;

    ctx.clearRect(0, 0, previewW, previewH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      sourceImage,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      previewW,
      previewH
    );

    const crownTopPct = 0.11;
    const minChinPct = crownTopPct + headRange.min / targetH;
    const maxChinPct = crownTopPct + headRange.max / targetH;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(previewW / 2, 0);
    ctx.lineTo(previewW / 2, previewH);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(previewW * 0.15, previewH * crownTopPct);
    ctx.lineTo(previewW * 0.85, previewH * crownTopPct);
    ctx.stroke();

    ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
    ctx.fillRect(
      previewW * 0.15,
      previewH * minChinPct,
      previewW * 0.7,
      previewH * (maxChinPct - minChinPct)
    );
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      previewW * 0.15,
      previewH * minChinPct,
      previewW * 0.7,
      previewH * (maxChinPct - minChinPct)
    );

    ctx.font = '600 12px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(6, 78, 59, 0.95)';
    ctx.fillRect(previewW * 0.15, previewH * crownTopPct - 20, 140, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Crown (top of head)', previewW * 0.15 + 6, previewH * crownTopPct - 6);

    ctx.fillStyle = 'rgba(6, 78, 59, 0.95)';
    ctx.fillRect(previewW * 0.15, previewH * maxChinPct + 4, 178, 18);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      `Chin zone (${headRange.min}–${headRange.max} mm)`,
      previewW * 0.15 + 6,
      previewH * maxChinPct + 17
    );
    ctx.restore();
  }, [sourceImage, crop, targetAspect, headRange, targetH]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 1) {
      pinchStartRef.current = null;
      setDragState({
        startX: e.clientX,
        startY: e.clientY,
        origCrop: crop,
      });
    } else if (pointersRef.current.size === 2) {
      setDragState(null);
      const pts = Array.from(pointersRef.current.values());
      pinchStartRef.current = {
        dist: Math.max(10, pointerDistance(pts[0], pts[1])),
        zoom: zoomRatio,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = pointerDistance(pts[0], pts[1]);
      applyZoom(pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist));
      return;
    }

    if (pointersRef.current.size === 1 && dragState && previewCanvasRef.current) {
      const rect = previewCanvasRef.current.getBoundingClientRect();
      const scaleX = crop.width / rect.width;
      const scaleY = crop.height / rect.height;
      const dx = (e.clientX - dragState.startX) * scaleX;
      const dy = (e.clientY - dragState.startY) * scaleY;

      setCrop(
        clampCrop({
          ...dragState.origCrop,
          x: dragState.origCrop.x - dx,
          y: dragState.origCrop.y - dy,
        })
      );
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setDragState(null);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden md:mx-auto md:block md:h-auto md:max-w-3xl md:overflow-visible">
      {/* Focused 48px Mobile Editor Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 md:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
          Align &amp; Crop (2/4)
        </span>
        <button
          type="button"
          onClick={() => setCrop(suggestedCrop)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400"
        >
          <Sparkles className="h-3.5 w-3.5" />
          Auto-Fit
        </button>
      </div>

      {/* Main Responsive Card */}
      <div className="flex min-h-0 flex-1 flex-col md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-6 md:shadow-xs dark:md:border-slate-800 dark:md:bg-slate-900">
        {/* Desktop Header */}
        <div className="hidden flex-wrap items-center justify-between gap-3 md:flex">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Align &amp; Crop to {targetW}×{targetH} mm
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Drag the photo to align the top of your head (crown) with the top green line and your chin inside the green zone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCrop(suggestedCrop)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Auto-Fit Face
          </button>
        </div>

        {/* Stage + Controls */}
        <div className="flex min-h-0 flex-1 flex-col md:mt-6 md:flex-row md:items-start md:gap-6">
          {/* Interactive Canvas Stage (Full-bleed on Mobile) */}
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center bg-slate-100 px-4 py-3 dark:bg-slate-950/60 md:flex-none md:bg-transparent md:p-0 dark:md:bg-transparent">
            <div className="relative overflow-hidden rounded-2xl border-2 border-slate-900 bg-slate-100 shadow-md dark:border-emerald-500/80 dark:bg-slate-900">
              <canvas
                ref={previewCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUpOrCancel}
                onPointerCancel={handlePointerUpOrCancel}
                style={{ aspectRatio: `${targetW} / ${targetH}` }}
                className="block max-h-[48dvh] w-auto max-w-full cursor-grab touch-none active:cursor-grabbing md:max-h-none md:w-[320px]"
              />
            </div>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Move className="h-3.5 w-3.5" />
              Drag or pinch • {crop.width}×{crop.height} px
            </p>
          </div>

          {/* Sticky Mobile Dock / Desktop Side Controls */}
          <div className="shrink-0 space-y-3 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900 md:flex-1 md:space-y-5 md:border-0 md:bg-transparent md:p-0 dark:md:bg-transparent">
            <div className="md:rounded-2xl md:border md:border-slate-200 md:bg-slate-50 md:p-4 dark:md:border-slate-800 dark:md:bg-slate-800/60">
              <div className="hidden items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 md:flex">
                <span>Zoom</span>
                <span className="font-mono">{Math.round(zoomRatio * 100)}%</span>
              </div>
              <div className="flex items-center gap-3 md:mt-3">
                <button
                  type="button"
                  onClick={() => applyZoom(zoomRatio - 0.1)}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 md:bg-white"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={Math.max(2, maxCropHeight / minCropHeight)}
                  step={0.02}
                  value={zoomRatio}
                  onChange={(e) => applyZoom(parseFloat(e.target.value))}
                  aria-label="Zoom"
                  className="flex-1 accent-slate-900 dark:accent-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => applyZoom(zoomRatio + 0.1)}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 md:bg-white"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <span className="w-11 text-right font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 md:hidden">
                  {Math.round(zoomRatio * 100)}%
                </span>
              </div>
            </div>

            <div className="hidden rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 md:block">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                No digital retouching applied
              </p>
              <p className="mt-1">
                Only geometric cropping is performed—colors, lighting, skin features, and
                background remain completely unaltered.
              </p>
            </div>

            <div className="hidden items-center gap-3 md:flex">
              <button
                type="button"
                onClick={() => setCrop(initialCrop)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset crop
              </button>
            </div>

            {/* Mobile Sticky Thumb-Zone CTA */}
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => onConfirmCrop(crop)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 md:hidden"
            >
              {isAnalyzing ? 'Verifying Compliance…' : 'Verify Compliance'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop Footer Actions */}
        <div className="mt-8 hidden items-center justify-between border-t border-slate-100 pt-5 dark:border-slate-800 md:flex">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
            Change Photo
          </button>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => onConfirmCrop(crop)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {isAnalyzing ? 'Verifying Compliance…' : 'Verify Compliance'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
