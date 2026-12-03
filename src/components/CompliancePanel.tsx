import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  MinusCircle,
  XCircle,
} from 'lucide-react';
import type {
  CheckStatus,
  ComplianceReport,
  JurisdictionRuleSet,
} from '../rules/types';
import { getEffectiveHeadHeightRange } from '../rules/registry';

interface CompliancePanelProps {
  passportCanvas: HTMLCanvasElement;
  report: ComplianceReport;
  rules: JurisdictionRuleSet;
  manualChecks: Record<string, boolean>;
  onToggleManualCheck: (id: string) => void;
  crownYOverride: number | undefined;
  onChangeCrownYOverride: (val: number | undefined) => void;
  onBack: () => void;
  onProceedToPrint: () => void;
  canAdjustCrop: boolean;
}

const STATUS_META: Record<
  CheckStatus,
  { icon: React.ReactNode; badgeClass: string; label: string }
> = {
  pass: {
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    label: 'Pass',
  },
  warn: {
    icon: <AlertTriangle className="h-5 w-5 text-amber-500" />,
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    label: 'Check',
  },
  fail: {
    icon: <XCircle className="h-5 w-5 text-rose-600" />,
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    label: 'Fail',
  },
  skipped: {
    icon: <MinusCircle className="h-5 w-5 text-slate-400" />,
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    label: 'Relaxed',
  },
};

export const CompliancePanel: React.FC<CompliancePanelProps> = ({
  passportCanvas,
  report,
  rules,
  manualChecks,
  onToggleManualCheck,
  crownYOverride,
  onChangeCrownYOverride,
  onBack,
  onProceedToPrint,
  canAdjustCrop,
}) => {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [showOverlay, setShowOverlay] = useState(true);

  const headRange = getEffectiveHeadHeightRange(rules, report.profile);
  const targetH = rules.photoDimensionsMm.defaultTarget.height;

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 315;
    const h = Math.round((w * passportCanvas.height) / passportCanvas.width);
    canvas.width = w;
    canvas.height = h;

    ctx.drawImage(passportCanvas, 0, 0, w, h);

    if (showOverlay && report.overlay) {
      const { chinY, crownY, faceCenterX } = report.overlay;
      ctx.save();

      // Center axis
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      // Detected face center
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.85)';
      ctx.beginPath();
      ctx.moveTo(faceCenterX * w, crownY * h);
      ctx.lineTo(faceCenterX * w, chinY * h);
      ctx.stroke();

      ctx.setLineDash([]);
      // Crown line
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, crownY * h);
      ctx.lineTo(w * 0.88, crownY * h);
      ctx.stroke();

      // Chin line
      ctx.beginPath();
      ctx.moveTo(w * 0.12, chinY * h);
      ctx.lineTo(w * 0.88, chinY * h);
      ctx.stroke();

      // Measurement bracket on right
      const bx = w * 0.9;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bx, crownY * h);
      ctx.lineTo(bx, chinY * h);
      ctx.stroke();

      const midY = ((crownY + chinY) / 2) * h;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(w * 0.54, midY - 11, 108, 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 11px Inter, system-ui, sans-serif';
      ctx.fillText(
        `${report.overlay.headHeightMm.toFixed(1)} mm (${headRange.min}–${headRange.max})`,
        w * 0.54 + 6,
        midY + 4
      );
      ctx.restore();
    }
  }, [passportCanvas, report, showOverlay, headRange]);

  const bannerStyles =
    report.overallStatus === 'pass'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
      : report.overallStatus === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-950'
        : 'border-rose-200 bg-rose-50 text-rose-950';

  const allManualChecked = rules.manualChecklist.every((item) => manualChecks[item.id]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Overall Summary Banner */}
      <div className={`rounded-2xl border p-4 sm:p-5 ${bannerStyles}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {report.overallStatus === 'pass' ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
            ) : report.overallStatus === 'warn' ? (
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600" />
            ) : (
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600" />
            )}
            <div>
              <h2 className="text-base font-semibold">
                {report.overallStatus === 'pass'
                  ? 'All Automated Checks Passed'
                  : report.overallStatus === 'warn'
                    ? 'Passed with Warnings — Please Double-Check'
                    : `${report.failCount} Automated Check${report.failCount > 1 ? 's' : ''} Failed`}
              </h2>
              <p className="mt-0.5 text-xs opacity-85 sm:text-sm">
                {report.passCount} passed • {report.warnCount} warnings • {report.failCount} failed
                {' • '}
                {rules.documentName} ({report.profile === 'child_under_3' ? 'Child <3' : 'Adult'})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onProceedToPrint}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-slate-800"
          >
            Arrange Print Sheet
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Two-Column Review */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Photo + Biometric Overlay + Crown Calibration */}
        <div className="space-y-4 lg:col-span-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Evaluated Photo</h3>
              <button
                type="button"
                onClick={() => setShowOverlay((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                {showOverlay ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showOverlay ? 'Hide Guides' : 'Show Guides'}
              </button>
            </div>

            <div className="mt-4 flex justify-center">
              <canvas
                ref={previewRef}
                className="rounded-xl border border-slate-300 shadow-sm"
              />
            </div>

            {/* Crown Line Fine-Tune (helpful for thick hair) */}
            {report.overlay && (
              <div className="mt-4 rounded-xl bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span>Fine-tune crown line (skull top)</span>
                  <span className="font-mono">
                    {report.overlay.headHeightMm.toFixed(1)} / {targetH} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={0.02}
                  max={Math.max(0.05, report.overlay.chinY - 0.35)}
                  step={0.005}
                  value={crownYOverride ?? report.overlay.crownY}
                  onChange={(e) => onChangeCrownYOverride(parseFloat(e.target.value))}
                  className="mt-2 w-full accent-emerald-600"
                />
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                  <span>Adjust if hair volume shifts the auto-detected crown</span>
                  {crownYOverride !== undefined && (
                    <button
                      type="button"
                      onClick={() => onChangeCrownYOverride(undefined)}
                      className="font-medium text-slate-700 underline"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {canAdjustCrop ? 'Adjust Crop' : 'Upload Another Photo'}
              </button>
              <span className="text-xs text-slate-400">
                {passportCanvas.width}×{passportCanvas.height} px
              </span>
            </div>
          </div>

          {/* Disclaimer */}
          <p className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-500">
            <strong>Disclaimer:</strong> Automated checks are a local pre-screening aid based on
            Australian Passport Office guidelines. Final acceptance is always determined by the
            Australia Post / Passport Office officer reviewing your printed application.
          </p>
        </div>

        {/* Right: Automated Checks + Manual Checklist */}
        <div className="space-y-6 lg:col-span-7">
          {/* Automated Scorecard */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-semibold text-slate-900">
              Automated On-Device Checks
            </h3>
            <div className="mt-4 divide-y divide-slate-100">
              {report.checks.map((check) => {
                const meta = STATUS_META[check.status];
                return (
                  <div key={check.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="mt-0.5 shrink-0">{meta.icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-medium text-slate-900">{check.title}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">{check.summary}</p>
                      {(check.measuredValue || check.expectedRange) && (
                        <p className="mt-1 text-[11px] text-slate-400">
                          {check.measuredValue && <span>Measured: {check.measuredValue}</span>}
                          {check.measuredValue && check.expectedRange && ' • '}
                          {check.expectedRange && <span>Target: {check.expectedRange}</span>}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Manual Self-Check List */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Quick Manual Self-Check
              </h3>
              <span className="text-xs text-slate-500">
                {allManualChecked ? 'All confirmed' : 'Verify before printing'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Rules that software cannot verify on its own:
            </p>
            <div className="mt-3 space-y-2.5">
              {rules.manualChecklist.map((item) => (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(manualChecks[item.id])}
                    onChange={() => onToggleManualCheck(item.id)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                  />
                  <div>
                    <span className="text-xs font-medium text-slate-900 sm:text-sm">
                      {item.label}
                    </span>
                    <p className="mt-0.5 text-xs text-slate-500">{item.helpText}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
