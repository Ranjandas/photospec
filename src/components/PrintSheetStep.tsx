import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  Grid2x2,
  Info,
  Printer,
  Scissors,
  SlidersHorizontal,
} from 'lucide-react';
import type { ComplianceReport, JurisdictionRuleSet } from '../rules/types';
import {
  computeSheetGridLayout,
  mmToPx,
  PRINT_SHEET_PRESETS,
  type CutGuideStyle,
  type PrintSheetId,
} from '../print/layouts';
import {
  downloadCanvas,
  downscaleCanvasProgressive,
  renderPrintSheetCanvas,
} from '../print/renderSheet';
import { BottomSheet } from './BottomSheet';

interface PrintSheetStepProps {
  passportCanvas: HTMLCanvasElement;
  rules: JurisdictionRuleSet;
  report: ComplianceReport | null;
  onBack: () => void;
  onStartOver: () => void;
}

interface MobileChipOption {
  key: string;
  sheetId: PrintSheetId;
  maxCols?: 4 | 3;
  shortLabel: string;
}

export const PrintSheetStep: React.FC<PrintSheetStepProps> = ({
  passportCanvas,
  rules,
  report,
  onBack,
  onStartOver,
}) => {
  const photoW = rules.photoDimensionsMm.defaultTarget.width;
  const photoH = rules.photoDimensionsMm.defaultTarget.height;
  const supports600Dpi = passportCanvas.width >= mmToPx(photoW, 450);

  const [sheetId, setSheetId] = useState<PrintSheetId>('6x4');
  const [cutGuides, setCutGuides] = useState<CutGuideStyle>('trim_marks');
  const [gapMm, setGapMm] = useState<number>(1.0);
  const [sixByFourCols, setSixByFourCols] = useState<4 | 3>(4);
  const [dpi, setDpi] = useState<300 | 600>(() => (supports600Dpi ? 600 : 300));
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [downloading, setDownloading] = useState(false);
  const [tipsSheetOpen, setTipsSheetOpen] = useState(false);

  const previewRef = useRef<HTMLCanvasElement>(null);

  const naturalSixByFourCols = useMemo(
    () => computeSheetGridLayout('6x4', photoW, photoH, { gapMm: 1.0 }).cols,
    [photoW, photoH]
  );
  const canChoose6x4Density = naturalSixByFourCols >= 4;

  const mobileChips = useMemo<MobileChipOption[]>(() => {
    const chips: MobileChipOption[] = [];
    for (const preset of PRINT_SHEET_PRESETS) {
      if (preset.id === '6x4' && canChoose6x4Density) {
        chips.push({ key: '6x4-4', sheetId: '6x4', maxCols: 4, shortLabel: '6×4" (8×)' });
        chips.push({ key: '6x4-3', sheetId: '6x4', maxCols: 3, shortLabel: '6×4" (6×)' });
      } else {
        const l = computeSheetGridLayout(preset.id, photoW, photoH, { gapMm });
        const shortName =
          preset.id === 'single'
            ? 'Single'
            : preset.id === 'a4'
              ? 'A4'
              : `${preset.id.replace('x', '×')}"`;
        chips.push({
          key: preset.id,
          sheetId: preset.id,
          shortLabel: `${shortName} (${l.totalPhotos}×)`,
        });
      }
    }
    return chips;
  }, [canChoose6x4Density, photoW, photoH, gapMm]);

  const selectCutGuide = (next: CutGuideStyle) => {
    setCutGuides(next);
    if (next === 'tinted_edge' && gapMm < 1.0) {
      setGapMm(1.0);
    }
  };

  const cutGuideHint =
    cutGuides === 'trim_marks'
      ? 'Marks stay strictly outside the photos—ideal for Officeworks guillotines, trimmers, rulers, or passport punches.'
      : cutGuides === 'tinted_edge'
        ? 'Light-grey gutter around the photos makes white edges clearly visible when cutting by hand with scissors.'
        : `Clean white sheet with zero marks—best for calibrated ${photoW}×${photoH} mm passport punches.`;

  const baseLayout = useMemo(
    () =>
      computeSheetGridLayout(sheetId, photoW, photoH, {
        dpi,
        gapMm,
        maxCols: sheetId === '6x4' && canChoose6x4Density ? sixByFourCols : undefined,
      }),
    [sheetId, photoW, photoH, dpi, gapMm, sixByFourCols, canChoose6x4Density]
  );

  const layout = useMemo(() => {
    if (sheetId === 'single' && rules.digitalUploadSpec) {
      return {
        ...baseLayout,
        canvasWidthPx: rules.digitalUploadSpec.targetPx.width,
        canvasHeightPx: rules.digitalUploadSpec.targetPx.height,
        photoWidthPx: rules.digitalUploadSpec.targetPx.width,
        photoHeightPx: rules.digitalUploadSpec.targetPx.height,
      };
    }
    return baseLayout;
  }, [baseLayout, sheetId, rules.digitalUploadSpec]);

  const renderedSheet = useMemo(
    () => renderPrintSheetCanvas(passportCanvas, layout, { cutGuides }),
    [passportCanvas, layout, cutGuides]
  );

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxDisplayW = Math.round(560 * dpr);
    const scale = Math.min(1, maxDisplayW / renderedSheet.width);
    const targetW = Math.max(1, Math.round(renderedSheet.width * scale));
    const targetH = Math.max(1, Math.round(renderedSheet.height * scale));
    preview.width = targetW;
    preview.height = targetH;

    const scaledPreview = downscaleCanvasProgressive(renderedSheet, targetW, targetH);
    const ctx = preview.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scaledPreview, 0, 0);
  }, [renderedSheet]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const ext = format === 'image/jpeg' ? 'jpg' : 'png';
      const isPortalSingle = Boolean(sheetId === 'single' && rules.digitalUploadSpec);
      const maxKb = isPortalSingle ? rules.digitalUploadSpec?.maxFileSizeKb : undefined;
      const filename = isPortalSingle
        ? `photospec-${rules.countryCode.toLowerCase()}-portal-${layout.canvasWidthPx}x${layout.canvasHeightPx}.${ext}`
        : `photospec-${rules.countryCode.toLowerCase()}-${sheetId}-${layout.totalPhotos}up-${layout.dpi}dpi.${ext}`;
      await downloadCanvas(renderedSheet, filename, format, {
        maxFileSizeKb: maxKb,
        dpi: isPortalSingle ? undefined : layout.dpi,
      });
    } finally {
      setDownloading(false);
    }
  };

  const activeChipKey =
    sheetId === '6x4' && canChoose6x4Density ? `6x4-${sixByFourCols}` : sheetId;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden md:mx-auto md:block md:h-auto md:max-w-5xl md:space-y-6 md:overflow-visible">
      {/* Focused 48px Mobile Editor Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900 md:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Check
        </button>
        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
          Export (4/4)
        </span>
        <button
          type="button"
          onClick={() => setTipsSheetOpen(true)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400"
        >
          <Info className="h-3.5 w-3.5" />
          Kiosk Tips
        </button>
      </div>

      {/* Warning Banner */}
      {report && report.failCount > 0 && (
        <div className="flex shrink-0 items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200 md:rounded-2xl md:border md:p-4 md:text-sm">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 md:h-5 md:w-5" />
          <div>
            <strong>Heads up:</strong> {report.failCount} automated check
            {report.failCount > 1 ? 's' : ''} failed. You can still export or go back to review.
          </div>
        </div>
      )}

      {/* Main Split: Pinned Preview + Bottom Dock on Mobile | 12-Col Grid on Desktop */}
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-12 md:gap-6">
        {/* Preview Stage */}
        <div className="flex min-h-0 flex-1 flex-col md:col-span-7 md:block md:space-y-4">
          <div className="flex min-h-0 flex-1 flex-col justify-center bg-slate-100 px-4 py-2 dark:bg-slate-950/60 md:block md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-5 md:shadow-xs dark:md:border-slate-800 dark:md:bg-slate-900">
            <div className="hidden flex-wrap items-center justify-between gap-2 md:flex">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {layout.preset.label} Preview
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {layout.totalPhotos} photo{layout.totalPhotos > 1 ? 's' : ''} ({layout.cols}×
                  {layout.rows}) • {layout.preset.widthMm.toFixed(1)}×
                  {layout.preset.heightMm.toFixed(1)} mm @ {layout.dpi} DPI ({layout.canvasWidthPx}×
                  {layout.canvasHeightPx} px)
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {photoW}×{photoH} mm each
              </span>
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center md:mt-5 md:rounded-2xl md:bg-slate-100 md:p-6 dark:md:bg-slate-950/60">
              <canvas
                ref={previewRef}
                className="max-h-[34dvh] max-w-full rounded-sm border border-slate-300 bg-white shadow-md dark:border-slate-700 md:max-h-[420px]"
              />
            </div>

            <div className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400 md:mt-4 md:flex md:items-center md:justify-between md:text-left">
              {!layout.preset.isSinglePhoto ? (
                <>
                  <span>
                    Safe margin: <strong>{layout.outerMarginXMm.toFixed(1)} mm</strong> L/R •{' '}
                    <strong>{layout.outerMarginYMm.toFixed(1)} mm</strong> T/B
                  </span>
                  <span className="hidden md:inline">EXIF metadata stripped on export</span>
                </>
              ) : rules.digitalUploadSpec ? (
                <span>{rules.digitalUploadSpec.portalNote} • EXIF stripped</span>
              ) : (
                <span>
                  Exact {photoW}×{photoH} mm ({layout.canvasWidthPx}×{layout.canvasHeightPx} px) •
                  EXIF stripped
                </span>
              )}
            </div>
          </div>

          {/* Desktop Printing Tips */}
          <div className="hidden rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-sky-950 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-200 md:block">
            <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
              <Info className="h-4 w-4 text-sky-700 dark:text-sky-400" />
              {rules.printTips.title}
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-sky-900/90 dark:text-sky-200/85">
              {rules.printTips.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Mobile Bottom Control Dock (< md) */}
        <div className="shrink-0 space-y-2.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900 md:hidden">
          {/* Horizontally Swipeable Size Chips */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            {mobileChips.map((chip) => {
              const active = activeChipKey === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => {
                    setSheetId(chip.sheetId);
                    if (chip.maxCols) setSixByFourCols(chip.maxCols);
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                      : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {chip.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Single Row: Cut Guides + Format + Spacing Sheet */}
          <div className="flex items-center gap-2">
            {!layout.preset.isSinglePhoto && (
              <div className="grid flex-1 grid-cols-3 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
                {(
                  [
                    { id: 'trim_marks', label: 'Trim' },
                    { id: 'tinted_edge', label: 'Tinted' },
                    { id: 'none', label: 'None' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectCutGuide(opt.id)}
                    className={`rounded-lg py-1 text-xs font-semibold ${
                      cutGuides === opt.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {!(sheetId === 'single' && rules.digitalUploadSpec) && (
              <button
                type="button"
                onClick={() => setDpi((d) => (d === 600 ? 300 : 600))}
                className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {dpi}dpi
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setFormat((f) => (f === 'image/jpeg' ? 'image/png' : 'image/jpeg'))
              }
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {format === 'image/jpeg' ? 'JPG' : 'PNG'}
            </button>

            {!layout.preset.isSinglePhoto && (
              <button
                type="button"
                onClick={() => setTipsSheetOpen(true)}
                aria-label="Spacing and kiosk options"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {gapMm.toFixed(1)}mm
              </button>
            )}
          </div>

          {/* Sticky Download CTA */}
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownload}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {downloading
              ? `Preparing ${layout.dpi} DPI File…`
              : `Download ${layout.preset.label} (${format === 'image/jpeg' ? 'JPG' : 'PNG'})`}
          </button>
        </div>

        {/* Desktop Sheet Controls */}
        <div className="hidden space-y-5 md:col-span-5 md:block">
          <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                <Printer className="h-3.5 w-3.5" />
                Print Canvas Size
              </label>
              <div className="mt-2.5 space-y-2">
                {PRINT_SHEET_PRESETS.map((preset) => {
                  const previewLayout = computeSheetGridLayout(preset.id, photoW, photoH, {
                    gapMm,
                    maxCols:
                      preset.id === '6x4' && canChoose6x4Density ? sixByFourCols : undefined,
                  });
                  const active = sheetId === preset.id;
                  const presetSubtitle =
                    preset.id === 'single' && rules.digitalUploadSpec
                      ? rules.digitalUploadSpec.portalNote
                      : preset.subtitle;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSheetId(preset.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-emerald-600 dark:bg-emerald-600'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium">{preset.label}</div>
                        <div
                          className={`text-xs ${
                            active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {presetSubtitle}
                        </div>
                      </div>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          active
                            ? 'bg-white/15 text-white'
                            : 'bg-white text-slate-700 dark:bg-slate-900 dark:text-slate-200'
                        }`}
                      >
                        {previewLayout.totalPhotos}×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {sheetId === '6x4' && canChoose6x4Density && (
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  <Grid2x2 className="h-3.5 w-3.5" />
                  6×4&quot; Layout Density
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSixByFourCols(4);
                      if (gapMm > 1.0) setGapMm(1.0);
                    }}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      layout.cols === 4
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    8 Photos (4×2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSixByFourCols(3)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      layout.cols === 3
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    6 Photos (3×2, wider margin)
                  </button>
                </div>
              </div>
            )}

            {!layout.preset.isSinglePhoto && (
              <div className="space-y-4">
                <div>
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                    <Scissors className="h-3.5 w-3.5" />
                    Cut Guides
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'trim_marks', label: 'Trim Marks' },
                        { id: 'tinted_edge', label: 'Tinted Edge' },
                        { id: 'none', label: 'None' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => selectCutGuide(opt.id)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-medium ${
                          cutGuides === opt.id
                            ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {cutGuideHint}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span>Spacing between photos</span>
                    <span>{gapMm.toFixed(1)} mm</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2.5}
                    step={0.5}
                    value={gapMm}
                    onChange={(e) => setGapMm(parseFloat(e.target.value))}
                    className="mt-2 w-full accent-slate-900 dark:accent-emerald-500"
                  />
                </div>
              </div>
            )}

            {!(sheetId === 'single' && rules.digitalUploadSpec) && (
              <div>
                <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                  Print Resolution
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDpi(600)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      dpi === 600
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    600 DPI (Crisp / High-Res)
                  </button>
                  <button
                    type="button"
                    onClick={() => setDpi(300)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      dpi === 300
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    300 DPI (Standard Kiosk)
                  </button>
                </div>
              </div>
            )}

            <div>
              <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                File Format
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('image/jpeg')}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    format === 'image/jpeg'
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  JPEG (Best for Kiosks)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('image/png')}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    format === 'image/png'
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-emerald-600 dark:bg-emerald-600'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  PNG (Lossless)
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {downloading
                ? `Preparing ${layout.dpi} DPI File…`
                : `Download ${layout.preset.label} (${format === 'image/jpeg' ? 'JPG' : 'PNG'})`}
            </button>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Verification
              </button>
              <button
                type="button"
                onClick={onStartOver}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                New Photo
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Kiosk Tips & Spacing Bottom Sheet */}
      <BottomSheet
        open={tipsSheetOpen}
        onClose={() => setTipsSheetOpen(false)}
        title={rules.printTips.title}
      >
        <div className="space-y-4">
          {!layout.preset.isSinglePhoto && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200">
                <span>Spacing between photos</span>
                <span className="font-mono">{gapMm.toFixed(1)} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={2.5}
                step={0.5}
                value={gapMm}
                onChange={(e) => setGapMm(parseFloat(e.target.value))}
                className="mt-2 w-full accent-emerald-600"
              />
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {cutGuideHint}
              </p>
            </div>
          )}

          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {rules.printTips.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>

          <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTipsSheetOpen(false);
                onStartOver();
              }}
              className="w-full rounded-xl border border-slate-300 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Start Over with New Photo
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
