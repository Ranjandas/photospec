import React from 'react';
import {
  ArrowLeft,
  Camera,
  CheckSquare,
  Crop,
  ExternalLink,
  Printer,
  Smartphone,
} from 'lucide-react';
import type { JurisdictionRuleSet } from '../rules/types';

interface UserGuidePageProps {
  rules: JurisdictionRuleSet;
  hasActivePhoto: boolean;
  onBackToApp: () => void;
}

export const UserGuidePage: React.FC<UserGuidePageProps> = ({
  rules,
  hasActivePhoto,
  onBackToApp,
}) => {
  const targetW = rules.photoDimensionsMm.defaultTarget.width;
  const targetH = rules.photoDimensionsMm.defaultTarget.height;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div>
          <h1 className="text-xl font-bold text-slate-900">PhotoSpec User Guide</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Step-by-step instructions for {rules.countryName} ({rules.documentName})
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {hasActivePhoto ? 'Back to Your Photo' : 'Open App'}
        </button>
      </div>

      {/* Step 1 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Camera className="h-5 w-5 text-emerald-600" />
          1. Taking a Compliant Source Photo
        </h2>
        <p className="text-sm leading-relaxed text-slate-600">{rules.captureTip}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          <li>
            <strong>Distance matters:</strong> Stand ~1.5 m from the camera so wide-angle phone
            lenses don&apos;t distort facial proportions.
          </li>
          <li>
            <strong>Lighting:</strong> Stand facing a window or diffuse light source so both sides
            of your face are evenly lit with no shadows behind your head.
          </li>
          <li>
            <strong>No editing:</strong> Turn off beauty mode, portrait blur, and colour filters.
          </li>
        </ul>
      </section>

      {/* Step 2 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Crop className="h-5 w-5 text-emerald-600" />
          2. Cropping &amp; Crown Alignment ({targetW}×{targetH} mm)
        </h2>
        <p className="text-sm leading-relaxed text-slate-600">
          When you upload a raw portrait, PhotoSpec automatically detects your face landmarks and
          suggests a compliant crop. You can drag and zoom to fine-tune:
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          <li>
            Align the <strong>top of your skull (crown)</strong>—not the top of voluminous hair—with
            the upper green line.
          </li>
          <li>
            Keep your <strong>chin</strong> inside the green tolerance band (
            {rules.headHeightMm.adult.min}–{rules.headHeightMm.adult.max} mm for adults).
          </li>
          <li>
            Already have a pre-cropped passport photo? Tick{' '}
            <strong>&quot;My photo is already cropped&quot;</strong> on the Upload screen to jump
            straight to compliance verification.
          </li>
        </ul>
      </section>

      {/* Step 3 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <CheckSquare className="h-5 w-5 text-emerald-600" />
          3. Understanding Compliance Checks
        </h2>
        <p className="text-sm leading-relaxed text-slate-600">
          PhotoSpec evaluates 11 on-device checks and categorizes each as{' '}
          <strong className="text-emerald-700">Pass</strong>,{' '}
          <strong className="text-amber-700">Check (Warning)</strong>, or{' '}
          <strong className="text-rose-700">Fail</strong>:
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          <li>
            <strong>Crown slider:</strong> If thick or curly hair shifts the auto-detected crown
            line, use the fine-tune slider on the Verify page to place the green line on your true
            skull top.
          </li>
          <li>
            <strong>Child (&lt;3 yrs) profile:</strong> Toggle Child (&lt;3) on the Upload screen to
            apply relaxed expression and gaze rules for infants and toddlers.
          </li>
          <li>
            <strong>Manual Self-Check:</strong> Confirm items software cannot know (photo age under
            6 months, no retouching, medical exemption for glasses, dye-sublimation print paper).
          </li>
        </ul>
      </section>

      {/* Step 4 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Printer className="h-5 w-5 text-emerald-600" />
          4. Printing at a Local Photo Kiosk
        </h2>
        <p className="text-sm font-medium text-slate-800">{rules.printTips.title}</p>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          {rules.printTips.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">
          Tip: If a kiosk trims edges aggressively, switch the 6×4&quot; density from 8 photos
          (4×2) to <strong>6 photos (3×2)</strong> for extra-wide outer safety margins.
        </p>
      </section>

      {/* Step 5 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-3">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Smartphone className="h-5 w-5 text-emerald-600" />
          5. Installing PhotoSpec Offline (PWA)
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-600">
          <li>
            <strong>iOS (Safari):</strong> Tap the <strong>Share</strong> icon, then{' '}
            <strong>Add to Home Screen</strong>.
          </li>
          <li>
            <strong>Android (Chrome):</strong> Tap the browser menu (⋮) and choose{' '}
            <strong>Install app</strong>.
          </li>
          <li>
            <strong>Desktop (Chrome / Edge):</strong> Click the install icon in the address bar.
          </li>
        </ul>
      </section>

      {/* Official References */}
      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
        <h3 className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
          Official Reference Links ({rules.countryName})
        </h3>
        <ul className="space-y-1.5">
          {rules.referenceUrls.map((ref) => (
            <li key={ref.url}>
              <a
                href={ref.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
              >
                {ref.label}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Bottom CTA */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-xs hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {hasActivePhoto ? 'Return to Your Photo' : 'Start Verifying a Photo'}
        </button>
      </div>
    </div>
  );
};
