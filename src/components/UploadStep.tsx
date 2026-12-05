import React, { useRef, useState } from 'react';
import {
  Baby,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  ImagePlus,
  Info,
  Lock,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { ApplicantProfile, JurisdictionRuleSet } from '../rules/types';
import { BottomSheet } from './BottomSheet';

interface UploadStepProps {
  rules: JurisdictionRuleSet;
  jurisdictions: JurisdictionRuleSet[];
  onSelectJurisdiction: (id: string) => void;
  profile: ApplicantProfile;
  onChangeProfile: (profile: ApplicantProfile) => void;
  alreadyCropped: boolean;
  onChangeAlreadyCropped: (val: boolean) => void;
  onFileSelected: (file: File) => void;
  onOpenCamera: () => void;
  isLoading: boolean;
  error: string | null;
}

export const UploadStep: React.FC<UploadStepProps> = ({
  rules,
  jurisdictions,
  onSelectJurisdiction,
  profile,
  onChangeProfile,
  alreadyCropped,
  onChangeAlreadyCropped,
  onFileSelected,
  onOpenCamera,
  isLoading,
  error,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [jurisdictionSheetOpen, setJurisdictionSheetOpen] = useState(false);
  const [tipsSheetOpen, setTipsSheetOpen] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    onFileSelected(file);
  };

  const targetW = rules.photoDimensionsMm.defaultTarget.width;
  const targetH = rules.photoDimensionsMm.defaultTarget.height;

  return (
    <div className="flex h-full min-h-0 flex-col justify-between gap-2.5 px-4 py-3 md:mx-auto md:block md:h-auto md:max-w-3xl md:space-y-6 md:p-0">
      {/* Desktop Privacy Banner */}
      <div className="hidden rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/60 dark:bg-emerald-950/40 md:block">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-600 p-2 text-white shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-emerald-950 dark:text-emerald-200">
              100% Private — Runs Entirely on Your Device
            </h2>
            <p className="text-sm leading-relaxed text-emerald-900/80 dark:text-emerald-300/80">
              Your photos never leave your browser. Face landmark verification,
              background checks, and 300 DPI print-sheet generation all run locally
              with zero server uploads.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Compact Config Header (< md) */}
      <div className="shrink-0 space-y-2 md:hidden">
        <button
          type="button"
          onClick={() => setJurisdictionSheetOpen(true)}
          className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-left shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
              {rules.countryName} • {rules.documentName} ({targetW}×{targetH} mm)
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {rules.versionLabel}
            </div>
          </div>
          <span className="ml-2 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            Change
            <ChevronDown className="h-3.5 w-3.5" />
          </span>
        </button>

        {/* Mobile Adult / Child Segmented Toggle */}
        <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => onChangeProfile('adult')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              profile === 'adult'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <User className="h-3.5 w-3.5" />
            Adult / 3+ yrs
          </button>
          <button
            type="button"
            onClick={() => onChangeProfile('child_under_3')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
              profile === 'child_under_3'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Baby className="h-3.5 w-3.5" />
            Child (&lt;3 yrs)
          </button>
        </div>
      </div>

      {/* Desktop Config Row */}
      <div className="hidden gap-4 md:grid md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <label
            htmlFor="jurisdiction-select"
            className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400"
          >
            Passport Standard
          </label>
          <select
            id="jurisdiction-select"
            value={rules.id}
            onChange={(e) => onSelectJurisdiction(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-emerald-500 dark:focus:bg-slate-800"
          >
            {jurisdictions.map((j) => (
              <option key={j.id} value={j.id}>
                {j.countryName} — {j.documentName} ({j.photoDimensionsMm.defaultTarget.width}×
                {j.photoDimensionsMm.defaultTarget.height} mm)
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {rules.versionLabel} • Extensible preset engine
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            Applicant Profile
          </span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeProfile('adult')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                profile === 'adult'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-emerald-600 dark:bg-emerald-600'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <User className="h-4 w-4" />
              Adult / 3+
            </button>
            <button
              type="button"
              onClick={() => onChangeProfile('child_under_3')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                profile === 'child_under_3'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-emerald-600 dark:bg-emerald-600'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Baby className="h-4 w-4" />
              Child (&lt;3 yrs)
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {profile === 'child_under_3'
              ? 'Relaxes closed-mouth and neutral expression checks.'
              : 'Strict expression, gaze, and head-size checks.'}
          </p>
        </div>
      </div>

      {/* Shared Dropzone (Flex-1 hero on mobile, standard card on desktop) */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => !isLoading && inputRef.current?.click()}
        className={`group flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed p-5 text-center transition md:flex-none md:p-12 ${
          dragging
            ? 'border-slate-900 bg-slate-100 dark:border-emerald-400 dark:bg-slate-900'
            : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/70 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-slate-600 dark:hover:bg-slate-900/80'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm transition group-hover:scale-105 dark:bg-emerald-600 md:h-14 md:w-14">
          <Camera className="h-5 w-5 md:h-7 md:w-7" />
        </div>
        <h3 className="mt-2.5 text-base font-semibold text-slate-900 dark:text-slate-100 md:mt-4 md:text-lg">
          {isLoading
            ? 'Loading photo & vision models…'
            : 'Take or Upload a Portrait Photo'}
        </h3>
        <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400 md:mt-1.5 md:text-sm">
          Use the Smart Guided Camera for live framing, or upload from Gallery (JPEG, PNG, WebP).
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5 md:mt-6">
          <button
            type="button"
            disabled={isLoading}
            onClick={(e) => {
              e.stopPropagation();
              onOpenCamera();
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 md:px-5 md:text-sm"
          >
            <Camera className="h-4 w-4" />
            Open Smart Camera
          </button>
          <button
            type="button"
            disabled={isLoading}
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 md:px-5 md:text-sm"
          >
            <ImagePlus className="h-4 w-4" />
            Upload Photo
          </button>
        </div>
      </div>

      {/* Bottom Options (Compact on Mobile, Rich on Desktop) */}
      <div className="shrink-0 space-y-2 md:space-y-4">
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-xs dark:border-slate-800 dark:bg-slate-900 md:items-start md:justify-start md:p-4">
          <input
            type="checkbox"
            checked={alreadyCropped}
            onChange={(e) => onChangeAlreadyCropped(e.target.checked)}
            className="order-2 h-4 w-4 shrink-0 rounded border-slate-300 text-slate-900 focus:ring-slate-900 dark:border-slate-600 dark:accent-emerald-500 md:order-1 md:mt-1"
          />
          <div className="order-1 md:order-2">
            <span className="text-xs font-medium text-slate-900 dark:text-slate-100 md:text-sm">
              Already cropped to {targetW}×{targetH} mm
            </span>
            <p className="hidden text-xs text-slate-500 dark:text-slate-400 md:block">
              Skip the interactive crop step and run compliance verification directly on the uploaded image.
            </p>
          </div>
        </label>

        {/* Mobile Tips Bottom-Sheet Trigger */}
        <button
          type="button"
          onClick={() => setTipsSheetOpen(true)}
          className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-xs dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 md:hidden"
        >
          <span className="inline-flex items-center gap-2">
            <Info className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Best Photo Tips &amp; Official Guidelines
          </span>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </button>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200 md:text-sm">
            {error}
          </div>
        )}
      </div>

      {/* Desktop Photo Tips & Official References */}
      <div className="hidden gap-4 md:grid md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            Best Results Tip
          </h4>
          <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {rules.captureTip}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
            <ShieldCheck className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            Official Guidelines
          </h4>
          <ul className="mt-2 space-y-1.5">
            {rules.referenceUrls.map((ref) => (
              <li key={ref.url}>
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-950 dark:text-slate-300 dark:decoration-slate-600 dark:hover:text-white"
                >
                  {ref.label}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Jurisdiction Picker Bottom Sheet (Mobile) */}
      <BottomSheet
        open={jurisdictionSheetOpen}
        onClose={() => setJurisdictionSheetOpen(false)}
        title="Select Passport Standard"
      >
        <div className="space-y-2.5">
          {jurisdictions.map((j) => {
            const active = j.id === rules.id;
            return (
              <button
                key={j.id}
                type="button"
                onClick={() => {
                  onSelectJurisdiction(j.id);
                  setJurisdictionSheetOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-950/40'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60'
                }`}
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {j.countryName} — {j.documentName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {j.photoDimensionsMm.defaultTarget.width}×
                    {j.photoDimensionsMm.defaultTarget.height} mm • {j.versionLabel}
                  </div>
                </div>
                {active && (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
              </button>
            );
          })}
          <p className="pt-1 text-xs text-slate-500 dark:text-slate-400">
            Built on a declarative preset engine — additional jurisdictions can be added easily.
          </p>
        </div>
      </BottomSheet>

      {/* Tips & Official Guidelines Bottom Sheet (Mobile) */}
      <BottomSheet
        open={tipsSheetOpen}
        onClose={() => setTipsSheetOpen(false)}
        title="Photo Tips & Official Guidelines"
      >
        <div className="space-y-4">
          <div>
            <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Best Results Tip ({rules.countryName})
            </h4>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {rules.captureTip}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-800/60">
            <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase dark:text-slate-200">
              <ShieldCheck className="h-4 w-4" />
              Official Reference Links
            </h4>
            <ul className="mt-2 space-y-2">
              {rules.referenceUrls.map((ref) => (
                <li key={ref.url}>
                  <a
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 underline underline-offset-2 dark:text-emerald-400"
                  >
                    {ref.label}
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
