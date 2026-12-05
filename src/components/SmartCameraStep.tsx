import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  Check,
  Grid3x3,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  SwitchCamera,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ApplicantProfile, JurisdictionRuleSet } from '../rules/types';
import { getEffectiveHeadHeightRange } from '../rules/registry';
import { getVideoFaceLandmarker } from '../vision/mediapipe';
import { extractEulerAnglesDeg } from '../vision/evaluate';
import { playCountdownTick, playShutterClick } from '../vision/cameraAudio';
import {
  LANDMARK_CHIN,
  LANDMARK_FOREHEAD,
  LANDMARK_LEFT_CHEEK,
  LANDMARK_RIGHT_CHEEK,
} from '../vision/autoCrop';
import {
  computeGuideBoxInVideoNorm,
  evaluateLiveFrame,
  sampleQuickLighting,
  type LiveGuidanceState,
  type LivePillStatus,
  type QuickLightingSample,
} from '../vision/liveGuidance';
import { BottomSheet } from './BottomSheet';

interface SmartCameraStepProps {
  rules: JurisdictionRuleSet;
  profile: ApplicantProfile;
  onCancel: () => void;
  onFallbackToUpload: () => void;
  onPhotoCaptured: (image: HTMLImageElement) => void;
}

interface CapturedPreview {
  image: HTMLImageElement;
  url: string;
  width: number;
  height: number;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode captured photo.'));
    img.src = url;
  });
}

function pillClass(status: LivePillStatus): string {
  if (status === 'ok') {
    return 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200';
  }
  if (status === 'warn') {
    return 'border-amber-400/60 bg-amber-500/20 text-amber-200';
  }
  if (status === 'bad') {
    return 'border-rose-500/60 bg-rose-500/20 text-rose-200';
  }
  return 'border-white/15 bg-white/10 text-slate-300';
}

export const SmartCameraStep: React.FC<SmartCameraStepProps> = ({
  rules,
  profile,
  onCancel,
  onFallbackToUpload,
  onPhotoCaptured,
}) => {
  const isCoarsePointer = useMemo(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(pointer: coarse)').matches),
    []
  );

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(() =>
    isCoarsePointer ? 'environment' : 'user'
  );
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [deviceSheetOpen, setDeviceSheetOpen] = useState(false);

  const [autoCapture, setAutoCapture] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [modelLoading, setModelLoading] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [captured, setCaptured] = useState<CapturedPreview | null>(null);

  const [stageSize, setStageSize] = useState({ w: 390, h: 520 });
  const [videoSize, setVideoSize] = useState({ w: 1280, h: 720 });
  const [countdown, setCountdown] = useState<number | null>(null);
  const [ringProgress, setRingProgress] = useState(0);
  const [guidance, setGuidance] = useState<LiveGuidanceState>({
    isReady: false,
    headline: 'Starting smart camera…',
    headHeightMm: null,
    pills: {
      size: 'idle',
      pose: 'idle',
      expression: 'idle',
      light: 'idle',
      background: 'idle',
    },
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const capturingRef = useRef(false);
  const readySinceRef = useRef<number | null>(null);
  const lastTickRef = useRef<number | null>(null);
  const lastLightRef = useRef<{ ts: number; sample: QuickLightingSample | null }>({
    ts: 0,
    sample: null,
  });

  const targetW = rules.photoDimensionsMm.defaultTarget.width;
  const targetH = rules.photoDimensionsMm.defaultTarget.height;
  const targetAspect = targetW / targetH;
  const headRange = getEffectiveHeadHeightRange(rules, profile);

  // Mirror preview for front camera and desktop webcams, never for rear camera
  const isMirrored = selectedDeviceId
    ? !isCoarsePointer
    : facingMode === 'user';

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
  }, []);

  // Measure viewfinder stage dimensions cleanly
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ w: rect.width, h: rect.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Camera access is unavailable in this browser context. Please use HTTPS or upload a photo from your gallery.'
      );
      return;
    }

    const baseVideoConstraints: MediaTrackConstraints = selectedDeviceId
      ? {
          deviceId: { exact: selectedDeviceId },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        }
      : {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        };

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: baseVideoConstraints,
          audio: false,
        });
      } catch (firstErr) {
        // Retry with minimal constraints on hardware that rejects 1080p or facingMode
        if (
          firstErr instanceof DOMException &&
          (firstErr.name === 'OverconstrainedError' || firstErr.name === 'NotFoundError')
        ) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw firstErr;
        }
      }

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          setVideoSize({ w: video.videoWidth, h: video.videoHeight });
        }
      }
      setCameraReady(true);

      // Enumerate available cameras (built-in, external USB webcams, front/rear)
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setDevices(list.filter((d) => d.kind === 'videoinput'));
      } catch {
        // Ignore enumerateDevices errors
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setCameraError(
          'Camera permission was denied. Enable camera access in your browser settings or upload a photo instead.'
        );
      } else if (err instanceof DOMException && err.name === 'NotFoundError') {
        setCameraError('No camera was found on this device. You can upload a photo instead.');
      } else {
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Unable to start camera. Please upload a photo instead.'
        );
      }
    }
  }, [facingMode, selectedDeviceId, stopStream]);

  useEffect(() => {
    void startCamera();
    return () => {
      stopStream();
    };
  }, [startCamera, stopStream]);

  // Revoke any preview URL on unmount
  useEffect(() => {
    return () => {
      if (captured?.url) URL.revokeObjectURL(captured.url);
    };
  }, [captured]);

  const guideBox = useMemo(
    () =>
      computeGuideBoxInVideoNorm(
        videoSize.w,
        videoSize.h,
        stageSize.w,
        stageSize.h,
        targetAspect
      ),
    [videoSize.w, videoSize.h, stageSize.w, stageSize.h, targetAspect]
  );

  const capturePhoto = useCallback(async () => {
    if (capturingRef.current) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream || video.videoWidth === 0 || video.videoHeight === 0) return;

    capturingRef.current = true;
    setCapturing(true);
    readySinceRef.current = null;
    lastTickRef.current = null;
    setCountdown(null);
    setRingProgress(0);

    if (soundEnabled) {
      playShutterClick();
    }

    try {
      let blob: Blob | null = null;
      const track = stream.getVideoTracks()[0];

      // Attempt ImageCapture.takePhoto() for full camera sensor resolution where supported
      const ImageCaptureCtor = (
        window as unknown as {
          ImageCapture?: new (track: MediaStreamTrack) => { takePhoto: () => Promise<Blob> };
        }
      ).ImageCapture;

      if (track && ImageCaptureCtor) {
        try {
          const ic = new ImageCaptureCtor(track);
          blob = await ic.takePhoto();
        } catch {
          blob = null;
        }
      }

      if (!blob) {
        const capCanvas = document.createElement('canvas');
        capCanvas.width = video.videoWidth;
        capCanvas.height = video.videoHeight;
        const ctx = capCanvas.getContext('2d');
        if (!ctx) throw new Error('Unable to acquire capture canvas');
        // Always capture un-mirrored true orientation regardless of preview mirror
        ctx.drawImage(video, 0, 0, capCanvas.width, capCanvas.height);
        blob = await new Promise<Blob | null>((resolve) =>
          capCanvas.toBlob(resolve, 'image/jpeg', 0.96)
        );
      }

      if (!blob) throw new Error('Failed to encode captured frame');

      const url = URL.createObjectURL(blob);
      const img = await loadImageFromUrl(url);
      setCaptured({
        image: img,
        url,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Failed to capture photo. Please try again.'
      );
    } finally {
      capturingRef.current = false;
      setCapturing(false);
    }
  }, [soundEnabled]);

  // Real-time ~10 fps MediaPipe VIDEO detection & Auto-Capture loop
  useEffect(() => {
    if (!cameraReady || captured || cameraError) return;

    let cancelled = false;
    let rafId = 0;
    let lastInferTs = 0;
    let lastVideoTs = -1;

    if (!sampleCanvasRef.current) {
      sampleCanvasRef.current = document.createElement('canvas');
    }

    const startLoop = async () => {
      try {
        const landmarker = await getVideoFaceLandmarker();
        if (cancelled) return;
        setModelLoading(false);

        const tick = (now: number) => {
          if (cancelled) return;
          rafId = requestAnimationFrame(tick);

          const video = videoRef.current;
          if (!video || video.readyState < 2 || video.videoWidth === 0) return;

          if (now - lastInferTs < 90) return;
          const videoMs = Math.floor(performance.now());
          if (videoMs <= lastVideoTs) return;
          lastInferTs = now;
          lastVideoTs = videoMs;

          let result;
          try {
            result = landmarker.detectForVideo(video, videoMs);
          } catch {
            return;
          }

          const faceCount = result.faceLandmarks.length;
          const lm = result.faceLandmarks[0] ?? null;

          let poseDeg: { roll: number; yaw: number; pitch: number } | undefined;
          let blendshapes:
            | {
                jawOpen: number;
                mouthSmile: number;
                eyeBlinkLeft: number;
                eyeBlinkRight: number;
              }
            | undefined;

          if (lm) {
            const mat = result.facialTransformationMatrixes?.[0]?.data;
            if (mat && mat.length === 16) {
              poseDeg = extractEulerAnglesDeg(Array.from(mat));
            }
            const cats = result.faceBlendshapes?.[0]?.categories;
            if (cats) {
              const scoreOf = (name: string) =>
                cats.find((c) => c.categoryName === name)?.score ?? 0;
              blendshapes = {
                jawOpen: scoreOf('jawOpen'),
                mouthSmile: Math.max(scoreOf('mouthSmileLeft'), scoreOf('mouthSmileRight')),
                eyeBlinkLeft: scoreOf('eyeBlinkLeft'),
                eyeBlinkRight: scoreOf('eyeBlinkRight'),
              };
            }
          }

          // Sample lighting & background clutter roughly every 350ms to keep frame budget tiny
          let lighting = lastLightRef.current.sample;
          if (now - lastLightRef.current.ts > 350 && sampleCanvasRef.current) {
            let faceBoxInVideoNorm: { x: number; y: number; width: number; height: number } | null =
              null;
            if (lm && lm.length > LANDMARK_CHIN) {
              const lc = lm[LANDMARK_LEFT_CHEEK] ?? lm[LANDMARK_CHIN];
              const rc = lm[LANDMARK_RIGHT_CHEEK] ?? lm[LANDMARK_CHIN];
              const fh = lm[LANDMARK_FOREHEAD];
              const ch = lm[LANDMARK_CHIN];
              const minX = Math.min(lc.x, rc.x);
              const maxX = Math.max(lc.x, rc.x);
              const minY = Math.min(fh.y, ch.y);
              const maxY = Math.max(fh.y, ch.y);
              faceBoxInVideoNorm = {
                x: minX,
                y: minY,
                width: Math.max(0.05, maxX - minX),
                height: Math.max(0.05, maxY - minY),
              };
            }
            lighting = sampleQuickLighting(
              video,
              sampleCanvasRef.current,
              guideBox.videoNormBox,
              faceBoxInVideoNorm
            );
            lastLightRef.current = { ts: now, sample: lighting };
          }

          const nextGuidance = evaluateLiveFrame({
            faceCount,
            landmarks: lm,
            poseDeg,
            blendshapes,
            lighting,
            guideBoxNorm: guideBox.videoNormBox,
            rules,
            profile,
            isMirrored,
          });
          setGuidance(nextGuidance);

          if (autoCapture && nextGuidance.isReady && !capturingRef.current) {
            if (readySinceRef.current === null) {
              readySinceRef.current = now;
            }
            const elapsed = now - readySinceRef.current;
            const totalDuration = 2550;
            setRingProgress(Math.min(1, elapsed / totalDuration));

            if (elapsed >= totalDuration) {
              void capturePhoto();
            } else if (elapsed >= 1900) {
              setCountdown(1);
              if (lastTickRef.current !== 1) {
                lastTickRef.current = 1;
                if (soundEnabled) playCountdownTick(1);
              }
            } else if (elapsed >= 1250) {
              setCountdown(2);
              if (lastTickRef.current !== 2) {
                lastTickRef.current = 2;
                if (soundEnabled) playCountdownTick(2);
              }
            } else if (elapsed >= 600) {
              setCountdown(3);
              if (lastTickRef.current !== 3) {
                lastTickRef.current = 3;
                if (soundEnabled) playCountdownTick(3);
              }
            } else {
              setCountdown(null);
            }
          } else {
            readySinceRef.current = null;
            lastTickRef.current = null;
            setCountdown(null);
            setRingProgress(0);
          }
        };

        rafId = requestAnimationFrame(tick);
      } catch {
        if (!cancelled) {
          setModelLoading(false);
          setGuidance((prev) => ({
            ...prev,
            headline: 'Live guide unavailable — manual shutter ready',
          }));
        }
      }
    };

    void startLoop();
    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    cameraReady,
    captured,
    cameraError,
    guideBox.videoNormBox,
    rules,
    profile,
    isMirrored,
    autoCapture,
    soundEnabled,
    capturePhoto,
  ]);

  const handleFlipOrSelectCamera = () => {
    if (!isCoarsePointer && devices.length > 1) {
      setDeviceSheetOpen(true);
      return;
    }
    if (isCoarsePointer) {
      setSelectedDeviceId(null);
      setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'));
      return;
    }
    if (devices.length > 1) {
      setDeviceSheetOpen(true);
    }
  };

  const handleRetake = () => {
    if (captured?.url) URL.revokeObjectURL(captured.url);
    setCaptured(null);
    readySinceRef.current = null;
    lastTickRef.current = null;
    setCountdown(null);
    setRingProgress(0);
  };

  const handleUsePhoto = () => {
    if (!captured) return;
    stopStream();
    onPhotoCaptured(captured.image);
  };

  const handleClose = () => {
    stopStream();
    if (captured?.url) URL.revokeObjectURL(captured.url);
    onCancel();
  };

  const { left: sx, top: sy, width: sw, height: sh } = guideBox.screenBox;
  const crownY = sy + sh * 0.11;
  const chinMinY = sy + sh * (0.11 + headRange.min / targetH);
  const chinMaxY = sy + sh * (0.11 + headRange.max / targetH);
  const frameStroke = guidance.isReady
    ? '#10b981'
    : guidance.headHeightMm !== null
      ? '#f59e0b'
      : 'rgba(255,255,255,0.75)';

  // SVG progress ring around shutter
  const ringRadius = 34;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - ringProgress);

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden bg-slate-950 text-white md:mx-auto md:h-[min(82dvh,760px)] md:w-full md:max-w-4xl md:rounded-3xl md:border md:border-slate-800 md:shadow-2xl">
      {/* Top Floating Bar */}
      <div className="z-20 flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-slate-950/90 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2.5 backdrop-blur sm:px-4">
        <button
          type="button"
          onClick={handleClose}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
        >
          <X className="h-4 w-4" />
          <span>Close</span>
        </button>

        <div className="truncate rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
          {rules.countryCode} • {targetW}×{targetH} mm
          {profile === 'child_under_3' ? ' (Child <3)' : ''}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            aria-label="Toggle alignment grid"
            title="Toggle alignment grid"
            className={`rounded-xl border p-2 transition ${
              showGrid
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-white/15 bg-white/10 text-slate-300 hover:bg-white/20'
            }`}
          >
            <Grid3x3 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute sound cues' : 'Enable sound cues'}
            title={soundEnabled ? 'Sound cues ON' : 'Sound cues muted'}
            className={`rounded-xl border p-2 transition ${
              soundEnabled
                ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300'
                : 'border-white/15 bg-white/10 text-slate-300 hover:bg-white/20'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          {devices.length > 1 && (
            <button
              type="button"
              onClick={() => setDeviceSheetOpen(true)}
              aria-label="Select camera device"
              title="Select camera"
              className="hidden rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/20 md:inline-flex md:items-center md:gap-1"
            >
              <Camera className="h-3.5 w-3.5" />
              Camera
            </button>
          )}
        </div>
      </div>

      {/* Main Viewfinder Stage */}
      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-black"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            if (v.videoWidth > 0 && v.videoHeight > 0) {
              setVideoSize({ w: v.videoWidth, h: v.videoHeight });
            }
          }}
          className={`h-full w-full object-cover ${isMirrored ? '-scale-x-100' : ''}`}
        />

        {/* Captured Photo Instant Preview Overlay */}
        {captured && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950 p-4">
            <img
              src={captured.url}
              alt="Captured preview"
              className="max-h-full max-w-full rounded-2xl border border-white/20 object-contain shadow-2xl"
            />
            <div className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full border border-emerald-500/50 bg-slate-950/85 px-3.5 py-1 text-xs font-semibold text-emerald-300 backdrop-blur">
              Captured ({captured.width}×{captured.height} px) — Review Photo
            </div>
          </div>
        )}

        {/* Camera Permission / Hardware Error Overlay */}
        {cameraError && !captured && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
              <AlertCircle className="h-7 w-7" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-white">Camera Unavailable</h3>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-300">
              {cameraError}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
              >
                <RefreshCw className="h-4 w-4" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onFallbackToUpload();
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                <ImagePlus className="h-4 w-4" />
                Upload Photo Instead
              </button>
            </div>
          </div>
        )}

        {/* Live Passport Alignment SVG Overlay */}
        {!captured && !cameraError && (
          <>
            <svg
              className="pointer-events-none absolute inset-0 z-10 h-full w-full"
              viewBox={`0 0 ${stageSize.w} ${stageSize.h}`}
            >
              <defs>
                <mask id="passport-cutout-mask">
                  <rect width={stageSize.w} height={stageSize.h} fill="white" />
                  <rect x={sx} y={sy} width={sw} height={sh} rx="14" fill="black" />
                </mask>
              </defs>

              {/* Dimmed exterior around passport frame */}
              <rect
                width={stageSize.w}
                height={stageSize.h}
                fill="rgba(2, 6, 23, 0.56)"
                mask="url(#passport-cutout-mask)"
              />

              {/* Toggleable 3x3 grid + center line */}
              {showGrid && (
                <g stroke="rgba(255,255,255,0.22)" strokeWidth="1">
                  <line x1={sx + sw / 3} y1={sy} x2={sx + sw / 3} y2={sy + sh} />
                  <line x1={sx + (sw * 2) / 3} y1={sy} x2={sx + (sw * 2) / 3} y2={sy + sh} />
                  <line x1={sx} y1={sy + sh / 3} x2={sx + sw} y2={sy + sh / 3} />
                  <line x1={sx} y1={sy + (sh * 2) / 3} x2={sx + sw} y2={sy + (sh * 2) / 3} />
                  <line
                    x1={sx + sw / 2}
                    y1={sy}
                    x2={sx + sw / 2}
                    y2={sy + sh}
                    stroke="rgba(255,255,255,0.4)"
                    strokeDasharray="4 4"
                  />
                </g>
              )}

              {/* Crown line & Chin tolerance band */}
              <line
                x1={sx + sw * 0.14}
                y1={crownY}
                x2={sx + sw * 0.86}
                y2={crownY}
                stroke="#10b981"
                strokeWidth="1.8"
              />
              <rect
                x={sx + sw * 0.14}
                y={chinMinY}
                width={sw * 0.72}
                height={Math.max(4, chinMaxY - chinMinY)}
                fill="rgba(16, 185, 129, 0.16)"
                stroke="rgba(16, 185, 129, 0.75)"
                strokeWidth="1.2"
              />

              {/* Subtle head-and-shoulders target silhouette */}
              <ellipse
                cx={sx + sw / 2}
                cy={(crownY + (chinMinY + chinMaxY) / 2) / 2}
                rx={sw * 0.25}
                ry={((chinMinY + chinMaxY) / 2 - crownY) * 0.48}
                fill="none"
                stroke="rgba(255,255,255,0.45)"
                strokeDasharray="5 5"
                strokeWidth="1.4"
              />
              <path
                d={`M ${sx + sw * 0.16} ${sy + sh} C ${sx + sw * 0.2} ${sy + sh * 0.85}, ${sx + sw * 0.36} ${sy + sh * 0.82}, ${sx + sw * 0.5} ${sy + sh * 0.82} C ${sx + sw * 0.64} ${sy + sh * 0.82}, ${sx + sw * 0.8} ${sy + sh * 0.85}, ${sx + sw * 0.84} ${sy + sh}`}
                fill="none"
                stroke="rgba(255,255,255,0.35)"
                strokeDasharray="5 5"
                strokeWidth="1.4"
              />

              {/* Outer Aspect Frame */}
              <rect
                x={sx}
                y={sy}
                width={sw}
                height={sh}
                rx="14"
                fill="none"
                stroke={frameStroke}
                strokeWidth={guidance.isReady ? '3' : '2'}
              />
            </svg>

            {/* Single Priority Coaching Pill */}
            <div className="pointer-events-none absolute top-3 left-1/2 z-10 w-max max-w-[90%] -translate-x-1/2">
              <div
                className={`rounded-full border px-4 py-1.5 text-xs font-semibold shadow-lg backdrop-blur ${
                  guidance.isReady
                    ? 'border-emerald-400/60 bg-emerald-600/90 text-white'
                    : 'border-white/20 bg-slate-950/85 text-white'
                }`}
              >
                {modelLoading ? 'Loading on-device face guide…' : guidance.headline}
              </div>
            </div>

            {/* Big Auto-Capture Countdown Badge */}
            {countdown !== null && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-emerald-400 bg-slate-950/70 text-5xl font-extrabold text-white shadow-2xl backdrop-blur">
                  {countdown}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Tactile Control Dock */}
      {captured ? (
        <div className="z-20 flex shrink-0 items-center gap-3 border-t border-white/10 bg-slate-950 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={handleRetake}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 py-3.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            <RotateCcw className="h-4 w-4" />
            Retake
          </button>
          <button
            type="button"
            onClick={handleUsePhoto}
            className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-500"
          >
            Use Photo
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="z-20 shrink-0 space-y-3 border-t border-white/10 bg-slate-950/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur">
          {/* Live Status Pills */}
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${pillClass(
                guidance.pills.size
              )}`}
            >
              Size{guidance.headHeightMm ? ` ${guidance.headHeightMm.toFixed(0)}mm` : ''}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${pillClass(
                guidance.pills.pose
              )}`}
            >
              Pose
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${pillClass(
                guidance.pills.expression
              )}`}
            >
              {profile === 'child_under_3' ? 'Eyes' : 'Face'}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${pillClass(
                guidance.pills.light
              )}`}
            >
              Light
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${pillClass(
                guidance.pills.background
              )}`}
            >
              BG
            </span>
          </div>

          {/* 3-Column Shutter Row */}
          <div className="grid grid-cols-3 items-center gap-2">
            {/* Auto-Capture Toggle */}
            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => setAutoCapture((a) => !a)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition ${
                  autoCapture
                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/20 bg-white/10 text-slate-300'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Auto {autoCapture ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            {/* Large Shutter Button with Progress Ring */}
            <div className="flex justify-center">
              <button
                type="button"
                disabled={!cameraReady || Boolean(cameraError) || capturing}
                onClick={() => void capturePhoto()}
                aria-label="Capture photo"
                className="relative flex h-[76px] w-[76px] items-center justify-center rounded-full disabled:opacity-40"
              >
                <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 76 76">
                  <circle
                    cx="38"
                    cy="38"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.28)"
                    strokeWidth="4"
                  />
                  {ringProgress > 0 && (
                    <circle
                      cx="38"
                      cy="38"
                      r={ringRadius}
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="4"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                    />
                  )}
                </svg>
                <span
                  className={`h-[58px] w-[58px] rounded-full transition active:scale-95 ${
                    guidance.isReady ? 'bg-emerald-400' : 'bg-white'
                  }`}
                />
              </button>
            </div>

            {/* Flip Camera / Webcam Picker */}
            <div className="flex justify-end">
              {(isCoarsePointer || devices.length > 1) && (
                <button
                  type="button"
                  onClick={handleFlipOrSelectCamera}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <SwitchCamera className="h-4 w-4" />
                  <span>{isCoarsePointer ? 'Flip' : 'Switch'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Desktop / Multi-Camera Device Picker Bottom Sheet */}
      <BottomSheet
        open={deviceSheetOpen}
        onClose={() => setDeviceSheetOpen(false)}
        title="Choose Camera Device"
      >
        <div className="space-y-2">
          {devices.map((d, idx) => {
            const active = selectedDeviceId ? selectedDeviceId === d.deviceId : idx === 0;
            return (
              <button
                key={d.deviceId}
                type="button"
                onClick={() => {
                  setSelectedDeviceId(d.deviceId);
                  setDeviceSheetOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-950/40'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60'
                }`}
              >
                <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  {d.label || `Camera ${idx + 1}`}
                </span>
                {active && (
                  <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                )}
              </button>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
};
