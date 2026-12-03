export interface PixelRoi {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BackgroundAnalysis {
  meanLuminance: number;
  meanSaturation: number;
  luminanceStdDev: number;
  pixelCount: number;
}

export interface LightingAnalysis {
  leftCheekLuminance: number;
  rightCheekLuminance: number;
  leftRightDiff: number;
  clippedHighlightRatio: number;
}

export interface EyeAppearanceAnalysis {
  specularGlareRatio: number;
  redEyeRatio: number;
}

function clampRoi(roi: PixelRoi, imgW: number, imgH: number): PixelRoi {
  const x = Math.max(0, Math.min(imgW - 1, Math.floor(roi.x)));
  const y = Math.max(0, Math.min(imgH - 1, Math.floor(roi.y)));
  const width = Math.max(1, Math.min(imgW - x, Math.floor(roi.width)));
  const height = Math.max(1, Math.min(imgH - y, Math.floor(roi.height)));
  return { x, y, width, height };
}

/**
 * Variance of the discrete Laplacian operator on grayscale luminance inside `roi`.
 * Higher values indicate sharper edges; blurry/out-of-focus faces drop below ~45.
 */
export function computeLaplacianSharpness(
  imageData: ImageData,
  roi: PixelRoi
): number {
  const { width: imgW, height: imgH, data } = imageData;
  const r = clampRoi(roi, imgW, imgH);
  if (r.width < 3 || r.height < 3) return 0;

  const gray = new Float32Array(r.width * r.height);
  for (let row = 0; row < r.height; row++) {
    for (let col = 0; col < r.width; col++) {
      const idx = ((r.y + row) * imgW + (r.x + col)) * 4;
      gray[row * r.width + col] =
        0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;

  for (let row = 1; row < r.height - 1; row++) {
    for (let col = 1; col < r.width - 1; col++) {
      const center = gray[row * r.width + col];
      const lap =
        gray[(row - 1) * r.width + col] +
        gray[(row + 1) * r.width + col] +
        gray[row * r.width + (col - 1)] +
        gray[row * r.width + (col + 1)] -
        4 * center;
      sum += lap;
      sumSq += lap * lap;
      count++;
    }
  }

  if (count === 0) return 0;
  const mean = sum / count;
  return Math.max(0, sumSq / count - mean * mean);
}

/**
 * Analyzes background pixels (where `categoryMask[i] === 0` or falls back to top/side border strips).
 */
export function analyzeBackground(
  imageData: ImageData,
  categoryMask: Uint8Array | null
): BackgroundAnalysis {
  const { width, height, data } = imageData;
  let lumSum = 0;
  let lumSqSum = 0;
  let satSum = 0;
  let count = 0;

  // Sample every 2nd pixel for speed on high-res photos
  const step = width * height > 250_000 ? 2 : 1;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const pIdx = y * width + x;
      let isBackground = false;
      if (categoryMask && categoryMask.length === width * height) {
        // MediaPipe selfie_segmenter: 0 = background, 1 = person (or inverted depending on model).
        // We check the top-left/top-right corners' dominant class as background reference.
        const bgClass = categoryMask[0];
        isBackground = categoryMask[pIdx] === bgClass;
      } else {
        // Fallback: top 12% and side 10% borders in upper half
        const inTop = y < height * 0.12;
        const inSides = y < height * 0.55 && (x < width * 0.1 || x > width * 0.9);
        isBackground = inTop || inSides;
      }

      if (!isBackground) continue;

      const idx = pIdx * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

      lumSum += lum;
      lumSqSum += lum * lum;
      satSum += sat;
      count++;
    }
  }

  if (count === 0) {
    return { meanLuminance: 0, meanSaturation: 1, luminanceStdDev: 100, pixelCount: 0 };
  }

  const meanLuminance = lumSum / count;
  const variance = Math.max(0, lumSqSum / count - meanLuminance * meanLuminance);
  return {
    meanLuminance,
    meanSaturation: satSum / count,
    luminanceStdDev: Math.sqrt(variance),
    pixelCount: count,
  };
}

function meanLuminanceInRoi(imageData: ImageData, roi: PixelRoi): number {
  const { width, height, data } = imageData;
  const r = clampRoi(roi, width, height);
  let sum = 0;
  let count = 0;
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) {
      const idx = (y * width + x) * 4;
      sum += 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      count++;
    }
  }
  return count === 0 ? 0 : sum / count;
}

export function analyzeFaceLighting(
  imageData: ImageData,
  leftCheekRoi: PixelRoi,
  rightCheekRoi: PixelRoi,
  faceRoi: PixelRoi
): LightingAnalysis {
  const leftCheekLuminance = meanLuminanceInRoi(imageData, leftCheekRoi);
  const rightCheekLuminance = meanLuminanceInRoi(imageData, rightCheekRoi);

  const { width, height, data } = imageData;
  const r = clampRoi(faceRoi, width, height);
  let clipped = 0;
  let total = 0;
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx] > 248 && data[idx + 1] > 248 && data[idx + 2] > 248) {
        clipped++;
      }
      total++;
    }
  }

  return {
    leftCheekLuminance,
    rightCheekLuminance,
    leftRightDiff: Math.abs(leftCheekLuminance - rightCheekLuminance),
    clippedHighlightRatio: total === 0 ? 0 : clipped / total,
  };
}

export function analyzeEyeGlareAndRedEye(
  imageData: ImageData,
  eyeRois: PixelRoi[]
): EyeAppearanceAnalysis {
  const { width, height, data } = imageData;
  let glarePixels = 0;
  let redEyePixels = 0;
  let totalPixels = 0;

  for (const roi of eyeRois) {
    const r = clampRoi(roi, width, height);
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + r.width; x++) {
        const idx = (y * width + x) * 4;
        const red = data[idx];
        const green = data[idx + 1];
        const blue = data[idx + 2];

        // Specular lens reflection: bright, near-achromatic pixels
        if (red > 240 && green > 240 && blue > 240) {
          glarePixels++;
        }
        // Red-eye heuristic: strong red dominance over green & blue
        if (red > 140 && red > (green + blue) * 0.95 && green < 90 && blue < 90) {
          redEyePixels++;
        }
        totalPixels++;
      }
    }
  }

  return {
    specularGlareRatio: totalPixels === 0 ? 0 : glarePixels / totalPixels,
    redEyeRatio: totalPixels === 0 ? 0 : redEyePixels / totalPixels,
  };
}
