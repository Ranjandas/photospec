import React from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Globe,
  Lock,
  Printer,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { JurisdictionRuleSet } from '../rules/types';

interface HomePageProps {
  jurisdictions: JurisdictionRuleSet[];
  hasActivePhoto: boolean;
  onLaunchApp: () => void;
  onOpenGuide: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  jurisdictions,
  hasActivePhoto,
  onLaunchApp,
  onOpenGuide,
}) => {
  return (
    <div className="mx-auto max-w-5xl space-y-12 py-4">
      {/* Hero */}
      <section className="rounded-3xl border border-slate-200 bg-white p-8 shadow-xs sm:p-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
          <Lock className="h-3.5 w-3.5" />
          100% On-Device PWA • Zero Server Uploads
        </div>
        <h1 className="mt-5 max-w-2xl text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Verify passport photos &amp; build print-ready sheets right in your browser.
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
          <strong>PhotoSpec</strong> checks head size, pose, expression, background uniformity,
          lighting, and 300 DPI sharpness locally on your device—then arranges your verified photo
          onto 6×4&quot;, 5×7&quot;, 6×8&quot;, or A4 sheets ready for local print kiosks.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onLaunchApp}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
          >
            {hasActivePhoto ? 'Resume Photo Session' : 'Open PhotoSpec App'}
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            <BookOpen className="h-4 w-4" />
            Read User Guide
          </button>
        </div>
      </section>

      {/* Feature Pillars */}
      <section className="grid gap-5 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Strict Biometric Privacy
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            All face-landmark detection, background segmentation, and canvas rendering execute
            locally via WebAssembly. Your photos never touch a server, and EXIF metadata is
            stripped on export.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Non-Destructive Verification
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            No retouching or fake background swaps—only exact geometric cropping and honest
            Pass/Warn/Fail checks for Adult and Child (&lt;3) profiles.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
            <Printer className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Kiosk-Ready 300 DPI Sheets
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Tile up to 8 photos onto a 6×4&quot; print with built-in safe outer margins against
            kiosk overscan cropping and optional corner crop marks.
          </p>
        </div>
      </section>

      {/* Supported Jurisdictions & Offline PWA */}
      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Globe className="h-4 w-4 text-slate-700" />
            Supported Jurisdictions
          </h3>
          <ul className="mt-3 space-y-2.5">
            {jurisdictions.map((j) => (
              <li
                key={j.id}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm"
              >
                <div>
                  <span className="font-medium text-slate-900">
                    {j.countryName} — {j.documentName}
                  </span>
                  <span className="ml-2 text-xs text-slate-500">({j.versionLabel})</span>
                </div>
                <span className="rounded-lg bg-white px-2 py-0.5 text-xs font-semibold text-slate-700">
                  {j.photoDimensionsMm.defaultTarget.width}×{j.photoDimensionsMm.defaultTarget.height}{' '}
                  mm
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500">
            Built on a declarative preset engine—additional countries can be added without changing
            the verification pipeline.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <WifiOff className="h-4 w-4 text-slate-700" />
            Installable Offline App
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            PhotoSpec is a Progressive Web App. Once opened, the app shell, User Guide, and
            on-device vision models are cached by your browser so you can install it to your home
            screen and use it even without an internet connection.
          </p>
          <button
            type="button"
            onClick={onLaunchApp}
            className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
          >
            Start verifying a photo
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
