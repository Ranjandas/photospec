import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  Grid2x2,
  Info,
  Printer,
  Scissors,
} from 'lucide-react';
import type { ComplianceReport, JurisdictionRuleSet } from '../rules/types';
import {
  computeSheetGridLayout,
  PRINT_SHEET_PRESETS,
  type CutGuideStyle,
  type PrintSheetId,
} from '../print/layouts';
import { downloadCanvas, renderPrintSheetCanvas } from '../print/renderSheet';

interface PrintSheetStepProps {
  passportCanvas: HTMLCanvasElement;
  rules: JurisdictionRuleSet;
  report: ComplianceReport | null;
  onBack: () => void;
  onStartOver: () => void;
}

export const PrintSheetStep: React.FC<PrintSheetStepProps> = ({
  passportCanvas,
  rules,
  report,
  onBack,
  onStartOver,
}) => {
  const [sheetId, setSheetId] = useState<PrintSheetId>('6x4');
  const [cutGuides, setCutGuides] = useState<CutGuideStyle>('crop_marks');
  const [gapMm, setGapMm] = useState<number>(1.0);
  const [sixByFourCols, setSixByFourCols] = useState<4 | 3>(4);
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [downloading, setDownloading] = useState(false);

  const previewRef = useRef<HTMLCanvasElement>(null);

  const photoW = rules.photoDimensionsMm.defaultTarget.width;
  const photoH = rules.photoDimensionsMm.defaultTarget.height;

  const layout = useMemo(
    () =>
      computeSheetGridLayout(sheetId, photoW, photoH, {
        dpi: 300,
        gapMm,
        maxCols: sheetId === '6x4' ? sixByFourCols : undefined,
      }),
    [sheetId, photoW, photoH, gapMm, sixByFourCols]
  );

  const renderedSheet = useMemo(
    () => renderPrintSheetCanvas(passportCanvas, layout, { cutGuides }),
    [passportCanvas, layout, cutGuides]
  );

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const maxDisplayW = 560;
    const scale = Math.min(1, maxDisplayW / renderedSheet.width);
    preview.width = Math.round(renderedSheet.width * scale);
    preview.height = Math.round(renderedSheet.height * scale);

    const ctx = preview.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(renderedSheet, 0, 0, preview.width, preview.height);
  }, [renderedSheet]);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const ext = format === 'image/jpeg' ? 'jpg' : 'png';
      const filename = `passport-${rules.countryCode.toLowerCase()}-${sheetId}-${layout.totalPhotos}up-300dpi.${ext}`;
      await downloadCanvas(renderedSheet, filename, format);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {report && report.failCount > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="text-xs leading-relaxed sm:text-sm">
            <strong>Heads up:</strong> {report.failCount} automated compliance check
            {report.failCount > 1 ? 's' : ''} failed on this photo. You can still download the print
            sheet below, or go back to review the compliance report before printing.
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Live Sheet Preview */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  {layout.preset.label} Preview
                </h2>
                <p className="text-xs text-slate-500">
                  {layout.totalPhotos} photo{layout.totalPhotos > 1 ? 's' : ''} ({layout.cols}×
                  {layout.rows}) • {layout.preset.widthMm.toFixed(1)}×
                  {layout.preset.heightMm.toFixed(1)} mm @ {layout.dpi} DPI ({layout.canvasWidthPx}×
                  {layout.canvasHeightPx} px)
                </p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                {photoW}×{photoH} mm each
              </span>
            </div>

            <div className="mt-5 flex items-center justify-center rounded-2xl bg-slate-100 p-4 sm:p-6">
              <canvas
                ref={previewRef}
                className="max-h-[420px] max-w-full rounded-sm border border-slate-300 bg-white shadow-md"
              />
            </div>

            {!layout.preset.isSinglePhoto && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Safe outer kiosk margin: <strong>{layout.outerMarginXMm.toFixed(1)} mm</strong>{' '}
                  L/R • <strong>{layout.outerMarginYMm.toFixed(1)} mm</strong> T/B
                </span>
                <span>EXIF metadata stripped on export</span>
              </div>
            )}
          </div>

          {/* Jurisdiction-aware Printing Tips */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 text-sky-950">
            <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
              <Info className="h-4 w-4 text-sky-700" />
              {rules.printTips.title}
            </h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-sky-900/90">
              {rules.printTips.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Right: Sheet Controls + Download */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
            {/* Canvas Size */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <Printer className="h-3.5 w-3.5" />
                Print Canvas Size
              </label>
              <div className="mt-2.5 space-y-2">
                {PRINT_SHEET_PRESETS.map((preset) => {
                  const previewLayout = computeSheetGridLayout(preset.id, photoW, photoH, {
                    gapMm,
                    maxCols: preset.id === '6x4' ? sixByFourCols : undefined,
                  });
                  const active = sheetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSheetId(preset.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium">{preset.label}</div>
                        <div
                          className={`text-[11px] ${active ? 'text-slate-300' : 'text-slate-500'}`}
                        >
                          {preset.subtitle}
                        </div>
                      </div>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          active ? 'bg-white/15 text-white' : 'bg-white text-slate-700'
                        }`}
                      >
                        {previewLayout.totalPhotos}×
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 6x4 Density Option */}
            {sheetId === '6x4' && (
              <div>
                <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <Grid2x2 className="h-3.5 w-3.5" />
                  6×4&quot; Layout Density
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSixByFourCols(4)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      sixByFourCols === 4
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    8 Photos (4×2)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSixByFourCols(3)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      sixByFourCols === 3
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    6 Photos (3×2, wider margin)
                  </button>
                </div>
              </div>
            )}

            {/* Cut Guides & Spacing */}
            {!layout.preset.isSinglePhoto && (
              <div className="space-y-4">
                <div>
                  <span className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    <Scissors className="h-3.5 w-3.5" />
                    Cut Guides
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'crop_marks', label: 'Crop Marks' },
                        { id: 'hairline', label: 'Hairline' },
                        { id: 'none', label: 'None' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCutGuides(opt.id)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-medium ${
                          cutGuides === opt.id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700">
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
                    className="mt-2 w-full accent-slate-900"
                  />
                </div>
              </div>
            )}

            {/* File Format */}
            <div>
              <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase">
                File Format
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat('image/jpeg')}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    format === 'image/jpeg'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  JPEG (Best for Kiosks)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('image/png')}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    format === 'image/png'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  PNG (Lossless)
                </button>
              </div>
            </div>

            {/* Download CTA */}
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              {downloading
                ? 'Preparing 300 DPI File…'
                : `Download ${layout.preset.label} (${format === 'image/jpeg' ? 'JPG' : 'PNG'})`}
            </button>

            <div className="flex items-center justify-between border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Verification
              </button>
              <button
                type="button"
                onClick={onStartOver}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                New Photo
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
