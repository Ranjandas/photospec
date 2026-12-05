import {
  FaceLandmarker,
  FilesetResolver,
  ImageSegmenter,
} from '@mediapipe/tasks-vision';

const BASE_URL = import.meta.env.BASE_URL ?? '/';
const LOCAL_WASM_DIR = `${BASE_URL}wasm`;
const LOCAL_FACE_MODEL = `${BASE_URL}models/face_landmarker.task`;
const LOCAL_SEGMENTER_MODEL = `${BASE_URL}models/selfie_segmenter.tflite`;
const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const FACE_LANDMARKER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const SELFIE_SEGMENTER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

let faceLandmarkerPromise: Promise<FaceLandmarker> | null = null;
let videoFaceLandmarkerPromise: Promise<FaceLandmarker> | null = null;
let imageSegmenterPromise: Promise<ImageSegmenter> | null = null;

async function isBinaryAssetAvailable(localPath: string): Promise<boolean> {
  try {
    const res = await fetch(localPath, { method: 'HEAD' });
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
    // Guard against Vite/SPA index.html fallback returning 200 OK text/html
    if (contentType.includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

async function resolveModelPath(localPath: string, fallbackUrl: string): Promise<string> {
  if (await isBinaryAssetAvailable(localPath)) {
    return localPath;
  }
  return fallbackUrl;
}

async function resolveVisionTasks() {
  const localWasmOk = await isBinaryAssetAvailable(
    `${LOCAL_WASM_DIR}/vision_wasm_internal.wasm`
  );
  return FilesetResolver.forVisionTasks(localWasmOk ? LOCAL_WASM_DIR : WASM_CDN);
}

export async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!faceLandmarkerPromise) {
    faceLandmarkerPromise = (async () => {
      const vision = await resolveVisionTasks();
      const modelAssetPath = await resolveModelPath(
        LOCAL_FACE_MODEL,
        FACE_LANDMARKER_MODEL
      );
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        numFaces: 3,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      }).catch(async () => {
        // Fallback to CPU delegate if WebGL/GPU delegate fails on device
        return FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          numFaces: 3,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      });
    })().catch((err) => {
      faceLandmarkerPromise = null;
      throw err;
    });
  }
  return faceLandmarkerPromise;
}

export async function getVideoFaceLandmarker(): Promise<FaceLandmarker> {
  if (!videoFaceLandmarkerPromise) {
    videoFaceLandmarkerPromise = (async () => {
      const vision = await resolveVisionTasks();
      const modelAssetPath = await resolveModelPath(
        LOCAL_FACE_MODEL,
        FACE_LANDMARKER_MODEL
      );
      return FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 2,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      }).catch(async () => {
        return FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        });
      });
    })().catch((err) => {
      videoFaceLandmarkerPromise = null;
      throw err;
    });
  }
  return videoFaceLandmarkerPromise;
}

export async function getImageSegmenter(): Promise<ImageSegmenter> {
  if (!imageSegmenterPromise) {
    imageSegmenterPromise = (async () => {
      const vision = await resolveVisionTasks();
      const modelAssetPath = await resolveModelPath(
        LOCAL_SEGMENTER_MODEL,
        SELFIE_SEGMENTER_MODEL
      );
      return ImageSegmenter.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate: 'GPU',
        },
        runningMode: 'IMAGE',
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      }).catch(async () => {
        return ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          outputCategoryMask: true,
          outputConfidenceMasks: false,
        });
      });
    })().catch((err) => {
      imageSegmenterPromise = null;
      throw err;
    });
  }
  return imageSegmenterPromise;
}
