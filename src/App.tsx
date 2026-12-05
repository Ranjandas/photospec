import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Home,
  Info,
  Lock,
  Monitor,
  Moon,
  ShieldCheck,
  Sliders,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_JURISDICTION_ID,
  getJurisdiction,
  listJurisdictions,
} from './rules/registry';
import type { ApplicantProfile, ComplianceReport } from './rules/types';
import {
  computeCenteredAspectCrop,
  computeSuggestedCrop,
  findHeadTopYFromMask,
  LANDMARK_FOREHEAD,
  LANDMARK_LEFT_CHEEK,
  LANDMARK_RIGHT_CHEEK,
  renderCroppedCanvas,
  type CropRect,
} from './vision/autoCrop';
import { getFaceLandmarker, getImageSegmenter } from './vision/mediapipe';
import { analyzePassportCanvas } from './vision/evaluate';
import { useTheme } from './hooks/useTheme';
import { UploadStep } from './components/UploadStep';
import { SmartCameraStep } from './components/SmartCameraStep';
import { CropAdjustStep } from './components/CropAdjustStep';
import { CompliancePanel } from './components/CompliancePanel';
import { PrintSheetStep } from './components/PrintSheetStep';
import { HomePage } from './components/HomePage';
import { UserGuidePage } from './components/UserGuidePage';
import { AboutPage } from './components/AboutPage';

type Page = 'home' | 'app' | 'guide' | 'about';
type Step = 'upload' | 'camera' | 'crop' | 'verify' | 'print';

const STEPS: { id: Step; label: string }[] = [
  { id: 'upload', label: '1. Capture / Upload' },
  { id: 'crop', label: '2. Crop' },
  { id: 'verify', label: '3. Verify' },
  { id: 'print', label: '4. Print Sheet' },
];

const NAV_ITEMS: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home className="h-4 w-4" /> },
  { id: 'app', label: 'App', icon: <Sliders className="h-4 w-4" /> },
  { id: 'guide', label: 'Guide', icon: <BookOpen className="h-4 w-4" /> },
  { id: 'about', label: 'About', icon: <Info className="h-4 w-4" /> },
];

function parseHashPage(): Page {
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'app' || hash === 'guide' || hash === 'about' || hash === 'home') {
    return hash;
  }
  return 'home';
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode this image file. Please try a JPEG or PNG photo.'));
    };
    img.src = url;
  });
}

export const App: React.FC = () => {
  const { theme, resolvedTheme, setTheme, cycleTheme } = useTheme();
  const [page, setPage] = useState<Page>(() => parseHashPage());
  const [step, setStep] = useState<Step>('upload');
  const [jurisdictionId, setJurisdictionId] = useState(DEFAULT_JURISDICTION_ID);
  const [profile, setProfile] = useState<ApplicantProfile>('adult');
  const [alreadyCropped, setAlreadyCropped] = useState(false);

  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [suggestedCrop, setSuggestedCrop] = useState<CropRect | null>(null);
  const [activeCrop, setActiveCrop] = useState<CropRect | null>(null);
  const [passportCanvas, setPassportCanvas] = useState<HTMLCanvasElement | null>(null);
  const [report, setReport] = useState<ComplianceReport | null>(null);
  const [crownYOverride, setCrownYOverride] = useState<number | undefined>(undefined);
  const [manualChecks, setManualChecks] = useState<Record<string, boolean>>({});

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules = getJurisdiction(jurisdictionId);
  const jurisdictions = listJurisdictions();
  const hasActivePhoto = Boolean(sourceImage || passportCanvas);
  const isLockedAppShell = page === 'app';
  const isFocusedMobileEditor = page === 'app' && step !== 'upload';

  const navigate = useCallback((next: Page) => {
    setPage(next);
    const targetHash = `#${next}`;
    if (window.location.hash !== targetHash) {
      window.history.pushState(null, '', targetHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHashChange = () => setPage(parseHashPage());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const runVerification = useCallback(
    async (canvas: HTMLCanvasElement, crownOverride?: number) => {
      setIsLoading(true);
      setError(null);
      try {
        const nextReport = await analyzePassportCanvas(
          canvas,
          rules,
          profile,
          crownOverride
        );
        setReport(nextReport);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to run on-device verification. Please try again.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    [rules, profile]
  );

  useEffect(() => {
    if (page === 'app' && step === 'verify' && passportCanvas && crownYOverride !== undefined) {
      const timer = setTimeout(() => {
        void runVerification(passportCanvas, crownYOverride);
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [page, step, passportCanvas, crownYOverride, runVerification]);

  const detectSuggestedCropForImage = useCallback(
    async (img: HTMLImageElement): Promise<CropRect> => {
      let landmarks = null;
      let headTopYNorm: number | null = null;
      try {
        const [landmarker, segmenter] = await Promise.all([
          getFaceLandmarker(),
          getImageSegmenter().catch(() => null),
        ]);
        const detection = landmarker.detect(img);
        landmarks = detection.faceLandmarks[0] ?? null;

        if (landmarks && segmenter) {
          try {
            const seg = segmenter.segment(img);
            if (seg.categoryMask) {
              const mask = new Uint8Array(seg.categoryMask.getAsUint8Array());
              const maskW = seg.categoryMask.width || img.naturalWidth;
              const maskH = seg.categoryMask.height || img.naturalHeight;
              const leftX = landmarks[LANDMARK_LEFT_CHEEK]?.x ?? 0.35;
              const rightX = landmarks[LANDMARK_RIGHT_CHEEK]?.x ?? 0.65;
              const centerX = (leftX + rightX) * 0.5;
              const halfW = Math.max(0.1, Math.abs(rightX - leftX) * 0.6);
              const foreheadY = landmarks[LANDMARK_FOREHEAD]?.y ?? 0.25;
              headTopYNorm = findHeadTopYFromMask(
                mask,
                maskW,
                maskH,
                centerX,
                halfW,
                foreheadY
              );
            }
            seg.close();
          } catch {
            headTopYNorm = null;
          }
        }
      } catch {
        // Fallback to centered aspect crop if model load fails
      }

      const targetAspect =
        rules.photoDimensionsMm.defaultTarget.width /
        rules.photoDimensionsMm.defaultTarget.height;
      return landmarks
        ? computeSuggestedCrop(
            img.naturalWidth,
            img.naturalHeight,
            landmarks,
            rules,
            profile,
            headTopYNorm
          )
        : computeCenteredAspectCrop(img.naturalWidth, img.naturalHeight, targetAspect);
    },
    [rules, profile]
  );

  const handleFileSelected = async (file: File) => {
    setIsLoading(true);
    setError(null);
    setCrownYOverride(undefined);
    setManualChecks({});

    try {
      const img = await loadImageFromFile(file);
      setSourceImage(img);

      if (alreadyCropped) {
        const fullCanvas = renderCroppedCanvas(img, {
          x: 0,
          y: 0,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
        setPassportCanvas(fullCanvas);
        const nextReport = await analyzePassportCanvas(fullCanvas, rules, profile);
        setReport(nextReport);
        setStep('verify');
        return;
      }

      const autoCrop = await detectSuggestedCropForImage(img);
      setSuggestedCrop(autoCrop);
      setActiveCrop(autoCrop);
      setStep('crop');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load image.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCameraCaptured = async (img: HTMLImageElement) => {
    setIsLoading(true);
    setError(null);
    setAlreadyCropped(false);
    setCrownYOverride(undefined);
    setManualChecks({});
    setSourceImage(img);

    try {
      const autoCrop = await detectSuggestedCropForImage(img);
      setSuggestedCrop(autoCrop);
      setActiveCrop(autoCrop);
      const cropped = renderCroppedCanvas(img, autoCrop);
      setPassportCanvas(cropped);
      setStep('verify');
      await runVerification(cropped, undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process captured photo.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirmCrop = async (crop: CropRect) => {
    if (!sourceImage) return;
    setActiveCrop(crop);
    setCrownYOverride(undefined);
    const cropped = renderCroppedCanvas(sourceImage, crop);
    setPassportCanvas(cropped);
    await runVerification(cropped, undefined);
    setStep('verify');
  };

  const handleStartOver = () => {
    setSourceImage(null);
    setSuggestedCrop(null);
    setActiveCrop(null);
    setPassportCanvas(null);
    setReport(null);
    setCrownYOverride(undefined);
    setManualChecks({});
    setError(null);
    setStep('upload');
  };

  const activeStepIndex = step === 'camera' ? 0 : STEPS.findIndex((s) => s.id === step);
  const issuesUrl = `${__REPO_URL__.replace(/\/$/, '')}/issues`;

  const themeIcon =
    theme === 'system' ? (
      <Monitor className="h-4 w-4" />
    ) : resolvedTheme === 'dark' ? (
      <Moon className="h-4 w-4" />
    ) : (
      <Sun className="h-4 w-4" />
    );

  const themeLabel =
    theme === 'system' ? 'Theme: System' : theme === 'dark' ? 'Theme: Dark' : 'Theme: Light';

  return (
    <div
      className={
        isLockedAppShell
          ? 'flex h-[100dvh] flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:h-auto md:min-h-screen md:overflow-visible'
          : 'flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100'
      }
    >
      {/* Compact 48px Mobile Header (hidden during focused Crop/Verify/Print steps) */}
      {!isFocusedMobileEditor && (
        <header className="sticky top-0 z-20 shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden">
          <div className="flex h-12 items-center justify-between px-4">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2 text-left"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-emerald-600">
                <ShieldCheck className="h-4 w-4 text-emerald-400 dark:text-white" />
              </div>
              <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
                PhotoSpec
              </span>
            </button>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Lock className="h-3 w-3" />
                On-Device
              </span>
              <button
                type="button"
                onClick={cycleTheme}
                aria-label={themeLabel}
                title={themeLabel}
                className="rounded-xl border border-slate-200 bg-slate-50 p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {themeIcon}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Desktop Header */}
      <header className="sticky top-0 z-20 hidden border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 md:block">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-3">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs dark:bg-emerald-600">
              <ShieldCheck className="h-5 w-5 text-emerald-400 dark:text-white" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                PhotoSpec
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Passport Verifier &amp; Print Sheet
              </div>
            </div>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Main navigation" className="flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.id === 'guide' ? 'User Guide' : item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              On-Device • Zero Uploads
            </div>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={themeLabel}
              title={themeLabel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {themeIcon}
              <span className="capitalize">{theme}</span>
            </button>
          </div>
        </div>

        {/* Desktop Workflow Stepper */}
        {page === 'app' && (
          <div className="border-t border-slate-100 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/60">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-6 py-2">
              <div className="flex items-center gap-2">
                {STEPS.map((s, idx) => {
                  const isCurrent = s.id === step;
                  const isDone = idx < activeStepIndex;
                  const skippedCrop = s.id === 'crop' && alreadyCropped;
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium ${
                        isCurrent
                          ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                          : isDone
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'text-slate-400 dark:text-slate-500'
                      } ${skippedCrop ? 'line-through opacity-50' : ''}`}
                    >
                      {s.label}
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => navigate('guide')}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Need help?
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main
        className={
          isLockedAppShell
            ? 'flex min-h-0 flex-1 flex-col overflow-hidden md:mx-auto md:block md:w-full md:max-w-5xl md:overflow-visible md:px-6 md:py-8'
            : 'mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-24 sm:px-6 md:py-8'
        }
      >
        {page === 'home' && (
          <HomePage
            jurisdictions={jurisdictions}
            hasActivePhoto={hasActivePhoto}
            onLaunchApp={() => navigate('app')}
            onOpenGuide={() => navigate('guide')}
          />
        )}

        {page === 'guide' && (
          <UserGuidePage
            rules={rules}
            hasActivePhoto={hasActivePhoto}
            onBackToApp={() => navigate('app')}
          />
        )}

        {page === 'about' && (
          <AboutPage
            hasActivePhoto={hasActivePhoto}
            theme={theme}
            onChangeTheme={setTheme}
            onBackToApp={() => navigate('app')}
          />
        )}

        {page === 'app' && (
          <>
            {step === 'upload' && (
              <UploadStep
                rules={rules}
                jurisdictions={jurisdictions}
                onSelectJurisdiction={setJurisdictionId}
                profile={profile}
                onChangeProfile={setProfile}
                alreadyCropped={alreadyCropped}
                onChangeAlreadyCropped={setAlreadyCropped}
                onFileSelected={handleFileSelected}
                onOpenCamera={() => {
                  setError(null);
                  setStep('camera');
                }}
                isLoading={isLoading}
                error={error}
              />
            )}

            {step === 'camera' && (
              <SmartCameraStep
                rules={rules}
                profile={profile}
                onCancel={() => setStep('upload')}
                onFallbackToUpload={() => setStep('upload')}
                onPhotoCaptured={handleCameraCaptured}
              />
            )}

            {step === 'crop' && sourceImage && activeCrop && suggestedCrop && (
              <CropAdjustStep
                sourceImage={sourceImage}
                initialCrop={activeCrop}
                suggestedCrop={suggestedCrop}
                rules={rules}
                profile={profile}
                onBack={handleStartOver}
                onConfirmCrop={handleConfirmCrop}
                isAnalyzing={isLoading}
              />
            )}

            {step === 'verify' && passportCanvas && !report && (
              <div className="mx-auto my-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900">
                {error ? (
                  <div className="space-y-4">
                    <p className="text-sm font-medium text-rose-700 dark:text-rose-400">
                      {error}
                    </p>
                    <div className="flex justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void runVerification(passportCanvas, crownYOverride)}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                      >
                        Retry Verification
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep('print')}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        Skip to Print Sheet
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Running on-device compliance checks…
                  </p>
                )}
              </div>
            )}

            {step === 'verify' && passportCanvas && report && (
              <CompliancePanel
                passportCanvas={passportCanvas}
                report={report}
                rules={rules}
                manualChecks={manualChecks}
                onToggleManualCheck={(id) =>
                  setManualChecks((prev) => ({ ...prev, [id]: !prev[id] }))
                }
                crownYOverride={crownYOverride}
                onChangeCrownYOverride={(val) => {
                  setCrownYOverride(val);
                  if (val === undefined && passportCanvas) {
                    void runVerification(passportCanvas, undefined);
                  }
                }}
                onBack={() => (alreadyCropped ? handleStartOver() : setStep('crop'))}
                onProceedToPrint={() => setStep('print')}
                canAdjustCrop={!alreadyCropped}
              />
            )}

            {step === 'print' && passportCanvas && (
              <PrintSheetStep
                passportCanvas={passportCanvas}
                rules={rules}
                report={report}
                onBack={() => setStep('verify')}
                onStartOver={handleStartOver}
              />
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Tab Bar (visible on Home, Guide, About, and Upload step) */}
      {!isFocusedMobileEditor && (
        <nav
          aria-label="Mobile bottom navigation"
          className={`${
            isLockedAppShell ? 'shrink-0' : 'fixed inset-x-0 bottom-0 z-30'
          } grid grid-cols-4 border-t border-slate-200 bg-white/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 md:hidden`}
        >
          {NAV_ITEMS.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-xs font-semibold transition ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Desktop Footer */}
      <footer className="hidden border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 md:block">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-6 py-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <strong className="text-slate-700 dark:text-slate-200">PhotoSpec</strong> v
            {__APP_VERSION__} • Released {__RELEASE_DATE__} • MIT License
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('guide')}
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              User Guide
            </button>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              About
            </button>
            <a
              href={issuesUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900 dark:hover:text-slate-100"
            >
              Report Issue
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
