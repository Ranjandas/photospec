import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  Globe,
  Share,
  Lock,
  Printer,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { JurisdictionRuleSet } from '../rules/types';
import { useInstallPrompt } from '../hooks/useInstallPrompt';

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
  const { mode: installMode, promptInstall } = useInstallPrompt();
  const [showManualSteps, setShowManualSteps] = useState(false);

  return (
    <div className="mx-auto max-w-5xl space-y-8 py-2 sm:space-y-12 sm:py-4">
      {/* Hero */}
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-12">
        <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
          <Lock className="h-3.5 w-3.5" />
          100% On-Device PWA • Zero Server Uploads
        </div>
        <h1 className="mt-5 max-w-2xl text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-4xl">
          Capture, check &amp; export passport, visa, and ID photos right in your browser.
        </h1>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
          <strong>PhotoSpec</strong> guides your shot with a smart camera or checks an existing
          photo for head size, pose, expression, background, lighting, and 300 DPI sharpness
          locally on your device—then exports digital portal files or 6×4&quot;, 5×7&quot;, 6×8&quot;,
          and A4 print sheets.
        </p>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onLaunchApp}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {hasActivePhoto ? 'Resume Photo Session' : 'Open PhotoSpec App'}
            <ArrowRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenGuide}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <BookOpen className="h-4 w-4" />
            Read User Guide
          </button>
        </div>
      </section>

      {/* Feature Pillars */}
      <section className="grid gap-4 sm:grid-cols-3 sm:gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Strict Biometric Privacy
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            All face-landmark detection, background segmentation, and canvas rendering execute
            locally via WebAssembly. Your photos never touch a server, and EXIF metadata is
            stripped on export.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Honest Pre-Check, Zero Retouching
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            No retouching or fake background swaps—only exact geometric cropping and transparent
            Pass/Warn/Fail compliance checks for official photo specs.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400">
            <Printer className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Print Sheets &amp; Digital Exports
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Export single portal-ready JPEGs or tile up to 8 photos onto a 300 DPI 6×4&quot; print
            sheet with safe outer margins and optional external trim marks.
          </p>
        </div>
      </section>

      {/* Supported Jurisdictions & Offline PWA */}
      <section className="grid gap-4 md:grid-cols-2 md:gap-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Globe className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            Supported Jurisdictions
          </h3>
          <ul className="mt-3 space-y-2.5">
            {jurisdictions.map((j) => (
              <li
                key={j.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-800/60"
              >
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {j.countryName} — {j.documentName}
                  </span>
                  <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                    ({j.versionLabel})
                  </span>
                </div>
                <span className="shrink-0 rounded-lg bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  {j.photoDimensionsMm.defaultTarget.width}×{j.photoDimensionsMm.defaultTarget.height}{' '}
                  mm
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Built on a declarative preset engine—additional countries can be added without changing
            the verification pipeline.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <WifiOff className="h-4 w-4 text-slate-700 dark:text-slate-300" />
            Installable Offline App
          </h3>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            PhotoSpec is a Progressive Web App. Once opened, the app shell, User Guide, and
            on-device vision models are cached by your browser so you can install it to your home
            screen and use it even without an internet connection.
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            {installMode === 'installed' ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Installed on this device
              </span>
            ) : (
              <button
                type="button"
                onClick={() =>
                  installMode === 'prompt'
                    ? void promptInstall()
                    : setShowManualSteps((v) => !v)
                }
                aria-expanded={installMode === 'prompt' ? undefined : showManualSteps}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
              >
                <Download className="h-4 w-4" />
                Install app
              </button>
            )}
            <button
              type="button"
              onClick={onLaunchApp}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
            >
              Start a photo session
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {showManualSteps && installMode !== 'installed' && installMode !== 'prompt' && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              {installMode === 'ios' ? (
                <p>
                  In Safari, tap the <Share className="inline h-4 w-4 align-text-bottom" />{' '}
                  <strong>Share</strong> button, then choose <strong>Add to Home Screen</strong>.
                </p>
              ) : (
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Chrome / Edge / Brave (desktop):</strong> click the install icon at the
                    right end of the address bar, or open the browser menu and choose{' '}
                    <strong>Install PhotoSpec</strong>.
                  </li>
                  <li>
                    <strong>Android:</strong> open the browser menu (⋮) and choose{' '}
                    <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </li>
                  <li>
                    <strong>Safari (macOS Sonoma+):</strong> choose{' '}
                    <strong>File → Add to Dock</strong>.
                  </li>
                  <li>
                    <strong>Firefox (desktop):</strong> installing web apps isn't supported, but
                    PhotoSpec still works offline once loaded.
                  </li>
                </ul>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
