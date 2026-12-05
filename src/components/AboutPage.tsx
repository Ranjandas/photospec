import React from 'react';
import {
  ArrowLeft,
  Bug,
  Calendar,
  Code2,
  ExternalLink,
  Monitor,
  Moon,
  Scale,
  ShieldCheck,
  Sun,
  Tag,
} from 'lucide-react';
import type { ThemePreference } from '../hooks/useTheme';

interface AboutPageProps {
  hasActivePhoto: boolean;
  theme: ThemePreference;
  onChangeTheme: (theme: ThemePreference) => void;
  onBackToApp: () => void;
}

const THIRD_PARTY_LICENSES = [
  { name: 'React & React DOM', license: 'MIT', purpose: 'UI component runtime' },
  {
    name: 'Google MediaPipe Tasks Vision & Pretrained Models',
    license: 'Apache-2.0',
    purpose: 'On-device Face Landmarker & Selfie Image Segmenter',
  },
  { name: 'Tailwind CSS', license: 'MIT', purpose: 'Styling framework' },
  { name: 'Lucide React', license: 'ISC', purpose: 'Icon set' },
  {
    name: 'Vite & vite-plugin-pwa',
    license: 'MIT',
    purpose: 'Build tooling & offline service worker',
  },
];

const THEME_OPTIONS: { id: ThemePreference; label: string; icon: React.ReactNode }[] = [
  { id: 'system', label: 'System', icon: <Monitor className="h-4 w-4" /> },
  { id: 'light', label: 'Light', icon: <Sun className="h-4 w-4" /> },
  { id: 'dark', label: 'Dark', icon: <Moon className="h-4 w-4" /> },
];

export const AboutPage: React.FC<AboutPageProps> = ({
  hasActivePhoto,
  theme,
  onChangeTheme,
  onBackToApp,
}) => {
  const version = __APP_VERSION__;
  const releaseDate = __RELEASE_DATE__;
  const repoUrl = __REPO_URL__;
  const issuesUrl = `${repoUrl.replace(/\/$/, '')}/issues`;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Header Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs dark:bg-emerald-600">
              <ShieldCheck className="h-6 w-6 text-emerald-400 dark:text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                PhotoSpec
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                100% On-Device Passport Photo Verifier &amp; Print-Sheet PWA
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
            {hasActivePhoto ? 'Back to App' : 'Open App'}
          </button>
        </div>

        {/* Version & Release Metadata */}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase dark:text-slate-400">
              <Tag className="h-3.5 w-3.5" />
              Version
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
              v{version}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              Release Date
            </div>
            <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
              {releaseDate}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/60">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 uppercase dark:text-slate-400">
              <Scale className="h-3.5 w-3.5" />
              License
            </div>
            <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">MIT</div>
          </div>
        </div>

        {/* GitHub Issues & Source Links */}
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href={issuesUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <Bug className="h-4 w-4" />
            Report an Issue / Request a Jurisdiction
            <ExternalLink className="h-3.5 w-3.5 opacity-80" />
          </a>

          <a
            href={repoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Code2 className="h-4 w-4" />
            View Source on GitHub
            <ExternalLink className="h-3.5 w-3.5 opacity-70" />
          </a>
        </div>
      </div>

      {/* Appearance Theme Selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Appearance</h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Choose Light, Dark, or follow your device&apos;s system appearance. Photo exports always
          preserve true colours on white paper.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTheme(opt.id)}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-emerald-600 dark:bg-emerald-600'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Open-Source Attributions */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Open-Source Attributions
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          PhotoSpec is released under the MIT License and uses the following permissive open-source
          libraries and models:
        </p>
        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          {THIRD_PARTY_LICENSES.map((pkg) => (
            <div
              key={pkg.name}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm first:pt-0 last:pb-0"
            >
              <div>
                <div className="font-medium text-slate-900 dark:text-slate-100">{pkg.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{pkg.purpose}</div>
              </div>
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {pkg.license}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Disclaimer */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <strong>Independent Pre-Check Tool:</strong> PhotoSpec is an independent open-source utility
        and is not affiliated with or endorsed by any government passport agency. Final acceptance
        of any passport or visa photo is always determined by the issuing authority.
      </div>
    </div>
  );
};
