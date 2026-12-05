import React, { useEffect, useMemo, useRef, useState } from 'react';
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

const STATUS_ORDER: Record<CheckStatus, number> = {
  fail: 0,
  warn: 1,
  pass: 2,
  skipped: 3,
};

const STATUS_META: Record<
  CheckStatus,
  { icon: React.ReactNode; badgeClass: string; label: string }
> = {
  pass: {
    icon: <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />,
    badgeClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
    label: 'Pass',
  },
  warn: {
    icon: <AlertTriangle className="h-5 w-5 text-amber-500 dark:text-amber-400" />,
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
    label: 'Check',
  },
  fail: {
    icon: <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400" />,
    badgeClass:
      'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60',
    label: 'Fail',
  },
  skipped: {
    icon: <MinusCircle className="h-5 w-5 text-slate-400 dark:text-slate-500" />,
    badgeClass:
      'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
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
  const [mobileTab, setMobileTab] = useState<'checks' | 'manual'>('checks');

  const headRange = getEffectiveHeadHeightRange(rules, report.profile);
  const targetH = rules.photoDimensionsMm.defaultTarget.height;

  const sortedChecks = useMemo(
    () =>
      report.checks
        .slice()
        .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]),
    [report.checks]
  );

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

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(59, 130, 246, 0.85)';
      ctx.beginPath();
      ctx.moveTo(faceCenterX * w, crownY * h);
      ctx.lineTo(faceCenterX * w, chinY * h);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.12, crownY * h);
      ctx.lineTo(w * 0.88, crownY * h);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(w * 0.12, chinY * h);
      ctx.lineTo(w * 0.88, chinY * h);
      ctx.stroke();

      const bx = w * 0.9;
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bx, crownY * h);
      ctx.lineTo(bx, chinY * h);
      ctx.stroke();

      const midY = ((crownY + chinY) / 2) * h;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(w * 0.5, midY - 11, 122, 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.fillText(
        `${report.overlay.headHeightMm.toFixed(1)} mm (${headRange.min}–${headRange.max})`,
        w * 0.5 + 6,
        midY + 4
      );
      ctx.restore();
    }
  }, [passportCanvas, report, showOverlay, headRange]);

  const bannerStyles =
    report.overallStatus === 'pass'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
      : report.overallStatus === 'warn'
        ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
        : 'border-rose-200 bg-rose-50 text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200';

  const mobileStatusColor =
    report.overallStatus === 'pass'
      ? 'text-emerald-700 dark:text-emerald-400'
      : report.overallStatus === 'warn'
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-rose-700 dark:text-rose-400';

  const manualDoneCount = rules.manualChecklist.filter((item) => manualChecks[item.id]).length;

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
          {canAdjustCrop ? 'Crop' : 'Upload'}
        </button>
        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
          Compliance (3/4)
        </span>
        <button
          type="button"
          onClick={() => setShowOverlay((s) => !s)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
        >
          {showOverlay ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showOverlay ? 'Hide' : 'Guides'}
        </button>
      </div>

      {/* Desktop Overall Summary Banner */}
      <div className={`hidden rounded-2xl border p-5 md:block ${bannerStyles}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {report.overallStatus === 'pass' ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : report.overallStatus === 'warn' ? (
              <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <XCircle className="mt-0.5 h-6 w-6 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <div>
              <h2 className="text-base font-semibold">
                {report.overallStatus === 'pass'
                  ? 'All Automated Checks Passed'
                  : report.overallStatus === 'warn'
                    ? 'Passed with Warnings — Please Double-Check'
                    : `${report.failCount} Automated Check${report.failCount > 1 ? 's' : ''} Failed`}
              </h2>
              <p className="mt-0.5 text-sm opacity-85">
                {report.passCount} passed • {report.warnCount} warnings • {report.failCount} failed
                {' • '}
                {rules.documentName} ({report.profile === 'child_under_3' ? 'Child <3' : 'Adult'})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onProceedToPrint}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            Arrange Print Sheet
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Main Responsive Layout: Pinned Photo Header + Tabbed List on Mobile | 12-Col Grid on Desktop */}
      <div className="flex min-h-0 flex-1 flex-col md:grid md:grid-cols-12 md:items-start md:gap-6">
        {/* Photo + Crown Fine-Tune Card (Pinned compact header on Mobile, Left column on Desktop) */}
        <div className="shrink-0 border-b border-slate-200 bg-slate-100/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/80 md:col-span-5 md:space-y-4 md:border-0 md:bg-transparent md:p-0 dark:md:bg-transparent">
          <div className="flex items-center gap-3.5 md:block md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-5 md:shadow-xs dark:md:border-slate-800 dark:md:bg-slate-900">
            <div className="hidden items-center justify-between md:flex">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Evaluated Photo
              </h3>
              <button
                type="button"
                onClick={() => setShowOverlay((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                {showOverlay ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showOverlay ? 'Hide Guides' : 'Show Guides'}
              </button>
            </div>

            {/* Single Shared Canvas */}
            <div className="shrink-0 md:mt-4 md:flex md:justify-center">
              <canvas
                ref={previewRef}
                className="w-[74px] rounded-lg border border-slate-300 bg-white shadow-sm dark:border-slate-700 md:w-full md:max-w-[315px] md:rounded-xl"
              />
            </div>

            {/* Mobile Score Summary + Crown Slider / Desktop Crown Slider */}
            <div className="min-w-0 flex-1 space-y-1.5 md:mt-4">
              <div className="flex items-center justify-between gap-2 md:hidden">
                <span className={`truncate text-xs font-bold ${mobileStatusColor}`}>
                  {report.passCount} Pass • {report.warnCount} Check
                  {report.failCount > 0 ? ` • ${report.failCount} Fail` : ''}
                </span>
                {report.overlay && (
                  <span className="shrink-0 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {report.overlay.headHeightMm.toFixed(1)} mm
                  </span>
                )}
              </div>

              {report.overlay && (
                <div className="rounded-xl md:bg-slate-50 md:p-3 dark:md:bg-slate-800/60">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
                    <span>Fine-tune crown line</span>
                    <span className="hidden font-mono md:inline">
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
                    aria-label="Fine-tune crown line"
                    className="mt-1.5 w-full accent-emerald-600"
                  />
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="hidden md:inline">
                      Adjust if hair volume shifts the auto-detected crown
                    </span>
                    {crownYOverride !== undefined && (
                      <button
                        type="button"
                        onClick={() => onChangeCrownYOverride(undefined)}
                        className="font-medium text-slate-700 underline dark:text-slate-200"
                      >
                        Reset Auto
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="hidden items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800 md:flex">
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {canAdjustCrop ? 'Adjust Crop' : 'Upload Another Photo'}
                </button>
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  {passportCanvas.width}×{passportCanvas.height} px
                </span>
              </div>
            </div>
          </div>

          <p className="hidden rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 md:block">
            <strong>Disclaimer:</strong> Automated checks are a local pre-screening aid based on
            official guidelines. Final acceptance is always determined by the issuing authority.
          </p>
        </div>

        {/* Checks + Manual Checklist Column */}
        <div className="flex min-h-0 flex-1 flex-col md:col-span-7 md:block md:space-y-6">
          {/* Mobile Segmented Tab Bar */}
          <div className="shrink-0 px-4 pt-2.5 pb-2 md:hidden">
            <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setMobileTab('checks')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  mobileTab === 'checks'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Checks ({sortedChecks.length})
              </button>
              <button
                type="button"
                onClick={() => setMobileTab('manual')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  mobileTab === 'manual'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Self-Check ({manualDoneCount}/{rules.manualChecklist.length})
              </button>
            </div>
          </div>

          {/* Scrollable Tab Container on Mobile, Stacked Cards on Desktop */}
          <div className="no-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-4 pb-3 md:overflow-visible md:p-0">
            {/* Automated Scorecard */}
            <div
              className={`${
                mobileTab === 'checks' ? 'block' : 'hidden md:block'
              } space-y-2 md:space-y-0 md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-5 md:shadow-xs dark:md:border-slate-800 dark:md:bg-slate-900`}
            >
              <h3 className="hidden text-sm font-semibold text-slate-900 dark:text-slate-100 md:block">
                Automated On-Device Checks
              </h3>
              <div className="space-y-2 md:mt-4 md:space-y-0 md:divide-y md:divide-slate-100 dark:md:divide-slate-800">
                {sortedChecks.map((check) => {
                  const meta = STATUS_META[check.status];
                  return (
                    <div
                      key={check.id}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900 md:rounded-none md:border-0 md:bg-transparent md:px-0 md:py-3 md:first:pt-0 md:last:pb-0 dark:md:bg-transparent"
                    >
                      <div className="mt-0.5 shrink-0">{meta.icon}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 md:text-sm md:font-medium">
                            {check.title}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          {check.summary}
                        </p>
                        {(check.measuredValue || check.expectedRange) && (
                          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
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
            <div
              className={`${
                mobileTab === 'manual' ? 'block' : 'hidden md:block'
              } md:rounded-3xl md:border md:border-slate-200 md:bg-white md:p-5 md:shadow-xs dark:md:border-slate-800 dark:md:bg-slate-900`}
            >
              <div className="hidden items-center justify-between md:flex">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Quick Manual Self-Check
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {manualDoneCount === rules.manualChecklist.length
                    ? 'All confirmed'
                    : 'Verify before printing'}
                </span>
              </div>
              <p className="mb-2 text-xs text-slate-500 dark:text-slate-400 md:mt-1 md:mb-0">
                Rules that software cannot verify on its own:
              </p>
              <div className="space-y-2 md:mt-3 md:space-y-2.5">
                {rules.manualChecklist.map((item) => (
                  <label
                    key={item.id}
                    className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/70 md:rounded-xl md:border-slate-100 md:bg-slate-50/70 dark:md:bg-slate-800/40"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(manualChecks[item.id])}
                      onChange={() => onToggleManualCheck(item.id)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-slate-600 dark:accent-emerald-500"
                    />
                    <div>
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 sm:text-sm">
                        {item.label}
                      </span>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.helpText}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Mobile Sticky Thumb-Zone CTA */}
          <div className="shrink-0 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-900 md:hidden">
            <button
              type="button"
              onClick={onProceedToPrint}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              Arrange Print Sheet
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
