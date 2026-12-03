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

  const targetW = rules.photoDimensionsMm.defaultTarget.width;
  const targetH = rules.photoDimensionsMm.defaultTarget.height;
  const targetAspect = targetW / targetH;
  const headRange = getEffectiveHeadHeightRange(rules, profile);

  // Max crop size that fits inside sourceImage with targetAspect
  const maxCropHeight = Math.min(
    sourceImage.naturalHeight,
    sourceImage.naturalWidth / targetAspect
  );
  const minCropHeight = Math.max(120, maxCropHeight * 0.2);

  // Zoom percentage: 100% = full maxCropHeight, higher = zoomed in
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
    const centerX = crop.x + crop.width / 2;
    const centerY = crop.y + crop.height / 2;
    setCrop(
      clampCrop({
        x: centerX - nextWidth / 2,
        y: centerY - nextHeight / 2,
        width: nextWidth,
        height: nextHeight,
      })
    );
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

    // Draw passport framing overlay guides
    // Standard AU layout: crown ~10-12% from top, chin at crown + 32..36mm
    const crownTopPct = 0.11;
    const minChinPct = crownTopPct + headRange.min / targetH;
    const maxChinPct = crownTopPct + headRange.max / targetH;

    // Vertical center line
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(previewW / 2, 0);
    ctx.lineTo(previewW / 2, previewH);
    ctx.stroke();

    // Crown line
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.9)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(previewW * 0.15, previewH * crownTopPct);
    ctx.lineTo(previewW * 0.85, previewH * crownTopPct);
    ctx.stroke();

    // Chin tolerance band (32–36 mm)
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

    // Guide labels
    ctx.font = '600 11px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(6, 78, 59, 0.95)';
    ctx.fillRect(previewW * 0.15, previewH * crownTopPct - 18, 128, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('Crown (top of head)', previewW * 0.15 + 6, previewH * crownTopPct - 6);

    ctx.fillStyle = 'rgba(6, 78, 59, 0.95)';
    ctx.fillRect(previewW * 0.15, previewH * maxChinPct + 4, 165, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(
      `Chin zone (${headRange.min}–${headRange.max} mm)`,
      previewW * 0.15 + 6,
      previewH * maxChinPct + 16
    );
    ctx.restore();
  }, [sourceImage, crop, targetAspect, headRange, targetH]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      startX: e.clientX,
      startY: e.clientY,
      origCrop: crop,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragState || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const scaleX = crop.width / rect.width;
    const scaleY = crop.height / rect.height;
    const dx = (e.clientX - dragState.startX) * scaleX;
    const dy = (e.clientY - dragState.startY) * scaleY;

    // Dragging image right moves crop window left
    setCrop(
      clampCrop({
        ...dragState.origCrop,
        x: dragState.origCrop.x - dx,
        y: dragState.origCrop.y - dy,
      })
    );
  };

  const handlePointerUp = () => {
    setDragState(null);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Align &amp; Crop to {targetW}×{targetH} mm
            </h2>
            <p className="text-sm text-slate-500">
              Drag the photo to align the top of your head (crown) with the top green line and your chin inside the green zone.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCrop(suggestedCrop)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            Auto-Fit Face
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center gap-6 md:flex-row md:items-start">
          {/* Interactive Canvas */}
          <div className="flex flex-col items-center">
            <div className="relative overflow-hidden rounded-2xl border-2 border-slate-900 bg-slate-100 shadow-md">
              <canvas
                ref={previewCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block w-[280px] cursor-grab touch-none active:cursor-grabbing sm:w-[320px]"
              />
            </div>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Move className="h-3.5 w-3.5" />
              Drag to reposition • Resolution: {crop.width}×{crop.height} px
            </p>
          </div>

          {/* Controls */}
          <div className="flex-1 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Zoom</span>
                <span>{Math.round(zoomRatio * 100)}%</span>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => applyZoom(zoomRatio - 0.1)}
                  className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100"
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
                  className="flex-1 accent-slate-900"
                />
                <button
                  type="button"
                  onClick={() => applyZoom(zoomRatio + 0.1)}
                  className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-100"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600">
              <p className="font-semibold text-slate-900">No digital retouching applied</p>
              <p className="mt-1">
                Per Australian Passport Office guidelines, only geometric cropping is performed—colors,
                lighting, skin features, and background remain completely unaltered.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setCrop(initialCrop)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset crop
            </button>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Change Photo
          </button>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={() => onConfirmCrop(crop)}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-slate-800 disabled:opacity-60"
          >
            {isAnalyzing ? 'Verifying Compliance…' : 'Verify Compliance'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
