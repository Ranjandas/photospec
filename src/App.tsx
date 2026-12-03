import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Home, Info, Lock, ShieldCheck, Sliders } from 'lucide-react';
import {
  DEFAULT_JURISDICTION_ID,
  getJurisdiction,
  listJurisdictions,
} from './rules/registry';
import type { ApplicantProfile, ComplianceReport } from './rules/types';
import {
  computeCenteredAspectCrop,
  computeSuggestedCrop,
  renderCroppedCanvas,
  type CropRect,
} from './vision/autoCrop';
import { getFaceLandmarker } from './vision/mediapipe';
import { analyzePassportCanvas } from './vision/evaluate';
import { UploadStep } from './components/UploadStep';
import { CropAdjustStep } from './components/CropAdjustStep';
import { CompliancePanel } from './components/CompliancePanel';
import { PrintSheetStep } from './components/PrintSheetStep';
import { HomePage } from './components/HomePage';
import { UserGuidePage } from './components/UserGuidePage';
import { AboutPage } from './components/AboutPage';

type Page = 'home' | 'app' | 'guide' | 'about';
type Step = 'upload' | 'crop' | 'verify' | 'print';

const STEPS: { id: Step; label: string }[] = [
  { id: 'upload', label: '1. Upload' },
  { id: 'crop', label: '2. Crop' },
  { id: 'verify', label: '3. Verify' },
  { id: 'print', label: '4. Print Sheet' },
];

const NAV_ITEMS: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home className="h-3.5 w-3.5" /> },
  { id: 'app', label: 'App', icon: <Sliders className="h-3.5 w-3.5" /> },
  { id: 'guide', label: 'User Guide', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'about', label: 'About', icon: <Info className="h-3.5 w-3.5" /> },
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

  // Re-run verification smoothly when the user drags the crown fine-tune slider
  useEffect(() => {
    if (page === 'app' && step === 'verify' && passportCanvas && crownYOverride !== undefined) {
      const timer = setTimeout(() => {
        void runVerification(passportCanvas, crownYOverride);
      }, 120);
      return () => clearTimeout(timer);
    }
  }, [page, step, passportCanvas, crownYOverride, runVerification]);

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

      // Auto-detect face on raw portrait to propose a compliant crop
      let landmarks = null;
      try {
        const landmarker = await getFaceLandmarker();
        const detection = landmarker.detect(img);
        landmarks = detection.faceLandmarks[0] ?? null;
      } catch {
        // Fallback to centered aspect crop if model load fails
      }

      const targetAspect =
        rules.photoDimensionsMm.defaultTarget.width /
        rules.photoDimensionsMm.defaultTarget.height;
      const autoCrop = landmarks
        ? computeSuggestedCrop(img.naturalWidth, img.naturalHeight, landmarks, rules, profile)
        : computeCenteredAspectCrop(img.naturalWidth, img.naturalHeight, targetAspect);

      setSuggestedCrop(autoCrop);
      setActiveCrop(autoCrop);
      setStep('crop');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load image.');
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

  const activeStepIndex = STEPS.findIndex((s) => s.id === step);
  const issuesUrl = `${__REPO_URL__.replace(/\/$/, '')}/issues`;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                PhotoSpec
              </div>
              <div className="text-[11px] text-slate-500">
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
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 md:inline-flex">
            <Lock className="h-3.5 w-3.5" />
            On-Device • Zero Uploads
          </div>
        </div>

        {/* App Workflow Stepper (visible only inside the App view) */}
        {page === 'app' && (
          <div className="border-t border-slate-100 bg-slate-50/80">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 overflow-x-auto px-4 py-2 sm:px-6">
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
                          ? 'bg-slate-900 text-white'
                          : isDone
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'text-slate-400'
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
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                <BookOpen className="h-3.5 w-3.5" />
                Need help?
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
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
                isLoading={isLoading}
                error={error}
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
              <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
                {error ? (
                  <div className="space-y-4">
                    <p className="text-sm font-medium text-rose-700">{error}</p>
                    <div className="flex justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void runVerification(passportCanvas, crownYOverride)}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
                      >
                        Retry Verification
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep('print')}
                        className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Skip to Print Sheet
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-600">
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

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-slate-500 sm:px-6">
          <div>
            <strong>PhotoSpec</strong> v{__APP_VERSION__} • Released {__RELEASE_DATE__} • MIT
            License
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('guide')}
              className="hover:text-slate-900"
            >
              User Guide
            </button>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="hover:text-slate-900"
            >
              About
            </button>
            <a
              href={issuesUrl}
              target="_blank"
              rel="noreferrer"
              className="hover:text-slate-900"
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
