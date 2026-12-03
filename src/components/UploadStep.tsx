import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  Lock,
  ShieldCheck,
  User,
  Baby,
} from 'lucide-react';
import type { ApplicantProfile, JurisdictionRuleSet } from '../rules/types';

interface UploadStepProps {
  rules: JurisdictionRuleSet;
  jurisdictions: JurisdictionRuleSet[];
  onSelectJurisdiction: (id: string) => void;
  profile: ApplicantProfile;
  onChangeProfile: (profile: ApplicantProfile) => void;
  alreadyCropped: boolean;
  onChangeAlreadyCropped: (val: boolean) => void;
  onFileSelected: (file: File) => void;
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
  isLoading,
  error,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) return;
    onFileSelected(file);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Privacy & Standards Banner */}
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-600 p-2 text-white shadow-sm">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-emerald-950">
              100% Private — Runs Entirely on Your Device
            </h2>
            <p className="text-xs leading-relaxed text-emerald-900/80 sm:text-sm">
              Your photos never leave your browser. Face landmark verification,
              background checks, and 300 DPI print-sheet generation all run locally
              with zero server uploads.
            </p>
          </div>
        </div>
      </div>

      {/* Configuration Row */}
      <div className="grid gap-4 sm:grid-cols-2">
        {/* Jurisdiction Selector */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <label
            htmlFor="jurisdiction-select"
            className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
          >
            Passport Standard
          </label>
          <select
            id="jurisdiction-select"
            value={rules.id}
            onChange={(e) => onSelectJurisdiction(e.target.value)}
            className="mt-2 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
          >
            {jurisdictions.map((j) => (
              <option key={j.id} value={j.id}>
                {j.countryName} — {j.documentName} ({j.photoDimensionsMm.defaultTarget.width}×
                {j.photoDimensionsMm.defaultTarget.height} mm)
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500">
            {rules.versionLabel} • Extensible preset engine
          </p>
        </div>

        {/* Applicant Profile */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Applicant Profile
          </span>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChangeProfile('adult')}
              className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                profile === 'adult'
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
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
                  ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Baby className="h-4 w-4" />
              Child (&lt;3 yrs)
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            {profile === 'child_under_3'
              ? 'Relaxes closed-mouth and neutral expression checks.'
              : 'Strict APO expression, gaze, and 32–36 mm head-size checks.'}
          </p>
        </div>
      </div>

      {/* Dropzone */}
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
        className={`group cursor-pointer rounded-3xl border-2 border-dashed p-8 text-center transition sm:p-12 ${
          dragging
            ? 'border-slate-900 bg-slate-100'
            : 'border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50/70'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm transition group-hover:scale-105">
          <ImagePlus className="h-7 w-7" />
        </div>
        <h3 className="mt-4 text-lg font-semibold text-slate-900">
          {isLoading ? 'Loading photo & on-device vision models…' : 'Upload a Portrait or Passport Photo'}
        </h3>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
          Drag and drop a photo here, or click to select from your device gallery
          (JPEG, PNG, or WebP).
        </p>

        <div className="mt-6 flex justify-center">
          <span className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white shadow-xs group-hover:bg-slate-800">
            <Camera className="h-4 w-4" />
            Choose Photo
          </span>
        </div>
      </div>

      {/* Already Cropped Toggle */}
      <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <input
          type="checkbox"
          checked={alreadyCropped}
          onChange={(e) => onChangeAlreadyCropped(e.target.checked)}
          className="mt-1 h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900"
        />
        <div>
          <span className="text-sm font-medium text-slate-900">
            My photo is already cropped to passport size ({rules.photoDimensionsMm.defaultTarget.width}×
            {rules.photoDimensionsMm.defaultTarget.height} mm)
          </span>
          <p className="text-xs text-slate-500">
            Skip the interactive crop step and run compliance verification directly on the uploaded image.
          </p>
        </div>
      </label>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Photo Tips & Official References */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Best Results Tip
          </h4>
          <p className="mt-2 text-xs leading-relaxed text-slate-600">
            {rules.captureTip}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <h4 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-700 uppercase">
            <ShieldCheck className="h-4 w-4 text-slate-700" />
            Official Guidelines
          </h4>
          <ul className="mt-2 space-y-1.5">
            {rules.referenceUrls.map((ref) => (
              <li key={ref.url}>
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
                >
                  {ref.label}
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
