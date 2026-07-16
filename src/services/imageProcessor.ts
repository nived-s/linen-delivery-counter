import { BrowserMultiFormatReader } from '@zxing/browser';
import { createWorker, PSM } from 'tesseract.js';
import type { Tag, LineItem } from '../types';
import { matchCatalogProductName } from './productCatalog';

const barcodeReader = new BrowserMultiFormatReader();
const MAX_IMAGE_DIMENSION = 2200;
const PREVIEW_MAX_DIMENSION = 900;
const TAG_WHITE_THRESHOLD = 210;
const DESKEW_MAX_ANGLE = 5;
const DESKEW_STEP = 1;

type ImageVariant = {
  label: string;
  dataUrl: string;
};

type Bounds = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const clamp = (value: number, min: number, max: number): number => {
  return Math.min(max, Math.max(min, value));
};

const degreesToRadians = (degrees: number): number => {
  return (degrees * Math.PI) / 180;
};

async function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = (error) => reject(error);
    image.src = dataUrl;
  });
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

function canvasToDataUrl(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/png');
}

function getCanvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas context unavailable');
  }
  return ctx;
}

function createBaseCanvas(image: HTMLImageElement): HTMLCanvasElement {
  const maxSide = Math.max(image.width, image.height);
  const scale = maxSide > MAX_IMAGE_DIMENSION ? MAX_IMAGE_DIMENSION / maxSide : 1;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = createCanvas(width, height);
  const ctx = getCanvasContext(canvas);

  ctx.drawImage(image, 0, 0, width, height);
  return canvas;
}

function cloneCanvas(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = createCanvas(sourceCanvas.width, sourceCanvas.height);
  const ctx = getCanvasContext(canvas);
  ctx.drawImage(sourceCanvas, 0, 0);
  return canvas;
}

function resizeCanvas(sourceCanvas: HTMLCanvasElement, maxDimension: number): HTMLCanvasElement {
  const maxSide = Math.max(sourceCanvas.width, sourceCanvas.height);
  if (maxSide <= maxDimension) {
    return cloneCanvas(sourceCanvas);
  }

  const scale = maxDimension / maxSide;
  const canvas = createCanvas(sourceCanvas.width * scale, sourceCanvas.height * scale);
  const ctx = getCanvasContext(canvas);
  ctx.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function cropCanvas(sourceCanvas: HTMLCanvasElement, bounds: Bounds): HTMLCanvasElement {
  const canvas = createCanvas(bounds.width, bounds.height);
  const ctx = getCanvasContext(canvas);
  ctx.drawImage(
    sourceCanvas,
    bounds.left,
    bounds.top,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height
  );
  return canvas;
}

function getAverageLuminance(red: number, green: number, blue: number): number {
  return Math.round(red * 0.299 + green * 0.587 + blue * 0.114);
}

function applyContrastBoost(sourceCanvas: HTMLCanvasElement, factor = 1.35): HTMLCanvasElement {
  const canvas = cloneCanvas(sourceCanvas);
  const ctx = getCanvasContext(canvas);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;

  for (let i = 0; i < data.length; i += 4) {
    data[i] = clamp(Math.round((data[i] - 128) * factor + 128), 0, 255);
    data[i + 1] = clamp(Math.round((data[i + 1] - 128) * factor + 128), 0, 255);
    data[i + 2] = clamp(Math.round((data[i + 2] - 128) * factor + 128), 0, 255);
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function applyDenoise(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const canvas = cloneCanvas(sourceCanvas);
  const ctx = getCanvasContext(canvas);
  const source = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = ctx.createImageData(canvas.width, canvas.height);
  const { data: sourceData } = source;
  const { data: resultData } = result;

  const width = canvas.width;
  const height = canvas.height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let redSum = 0;
      let greenSum = 0;
      let blueSum = 0;
      let count = 0;

      for (let offsetY = -1; offsetY <= 1; offsetY++) {
        const sampleY = y + offsetY;
        if (sampleY < 0 || sampleY >= height) continue;

        for (let offsetX = -1; offsetX <= 1; offsetX++) {
          const sampleX = x + offsetX;
          if (sampleX < 0 || sampleX >= width) continue;

          const index = (sampleY * width + sampleX) * 4;
          redSum += sourceData[index];
          greenSum += sourceData[index + 1];
          blueSum += sourceData[index + 2];
          count += 1;
        }
      }

      const targetIndex = (y * width + x) * 4;
      resultData[targetIndex] = Math.round(redSum / count);
      resultData[targetIndex + 1] = Math.round(greenSum / count);
      resultData[targetIndex + 2] = Math.round(blueSum / count);
      resultData[targetIndex + 3] = sourceData[targetIndex + 3];
    }
  }

  ctx.putImageData(result, 0, 0);
  return canvas;
}

function computeOtsuThreshold(sourceCanvas: HTMLCanvasElement): number {
  const ctx = getCanvasContext(sourceCanvas);
  const imageData = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const histogram = new Array<number>(256).fill(0);
  const { data } = imageData;

  for (let i = 0; i < data.length; i += 4) {
    histogram[getAverageLuminance(data[i], data[i + 1], data[i + 2])] += 1;
  }

  const totalPixels = sourceCanvas.width * sourceCanvas.height;
  let sum = 0;
  for (let i = 0; i < histogram.length; i++) {
    sum += i * histogram[i];
  }

  let sumBackground = 0;
  let weightBackground = 0;
  let bestThreshold = 128;
  let bestVariance = 0;

  for (let threshold = 0; threshold < histogram.length; threshold++) {
    weightBackground += histogram[threshold];
    if (weightBackground === 0) continue;

    const weightForeground = totalPixels - weightBackground;
    if (weightForeground === 0) break;

    sumBackground += threshold * histogram[threshold];
    const meanBackground = sumBackground / weightBackground;
    const meanForeground = (sum - sumBackground) / weightForeground;
    const betweenClassVariance =
      weightBackground * weightForeground * Math.pow(meanBackground - meanForeground, 2);

    if (betweenClassVariance > bestVariance) {
      bestVariance = betweenClassVariance;
      bestThreshold = threshold;
    }
  }

  return bestThreshold;
}

function applyBinarization(sourceCanvas: HTMLCanvasElement, threshold = computeOtsuThreshold(sourceCanvas)): HTMLCanvasElement {
  const canvas = cloneCanvas(sourceCanvas);
  const ctx = getCanvasContext(canvas);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = imageData;

  for (let i = 0; i < data.length; i += 4) {
    const luminance = getAverageLuminance(data[i], data[i + 1], data[i + 2]);
    const value = luminance > threshold ? 255 : 0;
    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

function rotateCanvas(sourceCanvas: HTMLCanvasElement, angleDegrees: number): HTMLCanvasElement {
  const angleRadians = degreesToRadians(angleDegrees);
  const sin = Math.abs(Math.sin(angleRadians));
  const cos = Math.abs(Math.cos(angleRadians));
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const rotatedWidth = Math.max(1, Math.ceil(width * cos + height * sin));
  const rotatedHeight = Math.max(1, Math.ceil(width * sin + height * cos));

  const canvas = createCanvas(rotatedWidth, rotatedHeight);
  const ctx = getCanvasContext(canvas);
  ctx.translate(rotatedWidth / 2, rotatedHeight / 2);
  ctx.rotate(angleRadians);
  ctx.drawImage(sourceCanvas, -width / 2, -height / 2);
  return canvas;
}

function scoreHorizontalTextAlignment(sourceCanvas: HTMLCanvasElement): number {
  const threshold = computeOtsuThreshold(sourceCanvas);
  const ctx = getCanvasContext(sourceCanvas);
  const imageData = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const { data } = imageData;
  const rowTotals = new Array<number>(sourceCanvas.height).fill(0);

  for (let y = 0; y < sourceCanvas.height; y++) {
    let rowScore = 0;
    for (let x = 0; x < sourceCanvas.width; x++) {
      const index = (y * sourceCanvas.width + x) * 4;
      const luminance = getAverageLuminance(data[index], data[index + 1], data[index + 2]);
      if (luminance < threshold) {
        rowScore += 1;
      }
    }
    rowTotals[y] = rowScore;
  }

  const mean = rowTotals.reduce((accumulator, value) => accumulator + value, 0) / rowTotals.length;
  return rowTotals.reduce((accumulator, value) => accumulator + Math.pow(value - mean, 2), 0);
}

function estimateDeskewAngle(sourceCanvas: HTMLCanvasElement): number {
  const previewCanvas = resizeCanvas(sourceCanvas, PREVIEW_MAX_DIMENSION);
  const candidates: number[] = [];

  for (let angle = -DESKEW_MAX_ANGLE; angle <= DESKEW_MAX_ANGLE; angle += DESKEW_STEP) {
    candidates.push(angle);
  }

  let bestAngle = 0;
  let bestScore = -1;

  for (const angle of candidates) {
    const rotatedCanvas = rotateCanvas(previewCanvas, angle);
    const score = scoreHorizontalTextAlignment(rotatedCanvas);
    if (score > bestScore) {
      bestScore = score;
      bestAngle = angle;
    }
  }

  return bestAngle;
}

function detectTagBounds(sourceCanvas: HTMLCanvasElement): Bounds {
  const ctx = getCanvasContext(sourceCanvas);
  const imageData = ctx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
  const { data } = imageData;
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const visited = new Uint8Array(width * height);

  const isBrightPixel = (pixelIndex: number): boolean => {
    const offset = pixelIndex * 4;
    return getAverageLuminance(data[offset], data[offset + 1], data[offset + 2]) >= TAG_WHITE_THRESHOLD;
  };

  let bestComponent: Bounds | null = null;
  let bestArea = 0;

  for (let startIndex = 0; startIndex < width * height; startIndex++) {
    if (visited[startIndex] || !isBrightPixel(startIndex)) {
      continue;
    }

    const queue = [startIndex];
    visited[startIndex] = 1;
    let head = 0;

    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let area = 0;

    while (head < queue.length) {
      const currentIndex = queue[head];
      head += 1;
      area += 1;

      const currentY = Math.floor(currentIndex / width);
      const currentX = currentIndex % width;

      minX = Math.min(minX, currentX);
      minY = Math.min(minY, currentY);
      maxX = Math.max(maxX, currentX);
      maxY = Math.max(maxY, currentY);

      const neighbors = [
        currentIndex - 1,
        currentIndex + 1,
        currentIndex - width,
        currentIndex + width,
      ];

      for (const neighborIndex of neighbors) {
        if (neighborIndex < 0 || neighborIndex >= width * height) {
          continue;
        }

        const neighborX = neighborIndex % width;
        const neighborY = Math.floor(neighborIndex / width);
        const sameRow = Math.abs(neighborX - currentX) <= 1 && neighborY === currentY;
        const sameColumn = neighborX === currentX && Math.abs(neighborY - currentY) <= 1;
        if (!(sameRow || sameColumn)) {
          continue;
        }

        if (!visited[neighborIndex] && isBrightPixel(neighborIndex)) {
          visited[neighborIndex] = 1;
          queue.push(neighborIndex);
        }
      }
    }

    const componentWidth = maxX - minX + 1;
    const componentHeight = maxY - minY + 1;
    const componentArea = componentWidth * componentHeight;
    const aspectRatio = componentWidth / componentHeight;
    const areaRatio = area / (width * height);

    if (areaRatio < 0.04) {
      continue;
    }

    if (aspectRatio < 0.35 || aspectRatio > 3.5) {
      continue;
    }

    if (componentArea > bestArea) {
      bestArea = componentArea;
      bestComponent = {
        left: minX,
        top: minY,
        width: componentWidth,
        height: componentHeight,
      };
    }
  }

  if (!bestComponent) {
    return {
      left: 0,
      top: 0,
      width,
      height,
    };
  }

  const padding = Math.round(Math.max(width, height) * 0.03);
  return {
    left: clamp(bestComponent.left - padding, 0, width - 1),
    top: clamp(bestComponent.top - padding, 0, height - 1),
    width: clamp(bestComponent.width + padding * 2, 1, width),
    height: clamp(bestComponent.height + padding * 2, 1, height),
  };
}

async function buildImageVariants(baseDataUrl: string): Promise<ImageVariant[]> {
  try {
    const image = await loadImageFromDataUrl(baseDataUrl);
    const baseCanvas = createBaseCanvas(image);
    const cropBounds = detectTagBounds(baseCanvas);
    const croppedCanvas = cropCanvas(baseCanvas, cropBounds);
    const deskewAngle = estimateDeskewAngle(croppedCanvas);
    const deskewedCanvas = rotateCanvas(croppedCanvas, deskewAngle);

    const contrastBoostedCanvas = applyContrastBoost(deskewedCanvas);
    const denoisedCanvas = applyDenoise(croppedCanvas);
    const denoisedDeskewedCanvas = rotateCanvas(denoisedCanvas, deskewAngle);
    const denoisedContrastCanvas = applyContrastBoost(denoisedDeskewedCanvas);
    const binarizedCanvas = applyBinarization(contrastBoostedCanvas);
    const denoisedBinarizedCanvas = applyBinarization(denoisedContrastCanvas);

    const variants: ImageVariant[] = [
      {
        label: 'cropped',
        dataUrl: canvasToDataUrl(croppedCanvas),
      },
      {
        label: 'cropped-deskewed-contrast',
        dataUrl: canvasToDataUrl(contrastBoostedCanvas),
      },
      {
        label: 'cropped-denoised',
        dataUrl: canvasToDataUrl(denoisedCanvas),
      },
      {
        label: 'cropped-denoised-deskewed-contrast',
        dataUrl: canvasToDataUrl(denoisedContrastCanvas),
      },
      {
        label: 'cropped-binarized',
        dataUrl: canvasToDataUrl(binarizedCanvas),
      },
      {
        label: 'cropped-denoised-binarized',
        dataUrl: canvasToDataUrl(denoisedBinarizedCanvas),
      },
    ];

    return variants;
  } catch (error) {
    console.warn('Image preprocessing failed, using original image only:', error);
    return [{ label: 'original', dataUrl: baseDataUrl }];
  }
}

async function decodeBarcodeWithFallbacks(
  variants: ImageVariant[],
  onProgress?: (status: string) => void
): Promise<string> {
  for (let i = 0; i < variants.length; i++) {
    const variant = variants[i];
    if (i > 0) {
      onProgress?.(`Retrying barcode (${variant.label})...`);
    }

    try {
      return await decodeBarcode(variant.dataUrl);
    } catch {
      // Try next image variant.
    }
  }

  throw new Error('Barcode not detected in any variant');
}

function scoreParsedOCR(extractedDate: string, lineItems: LineItem[], rawText: string): number {
  let score = 0;
  score += extractedDate ? 20 : 0;
  score += lineItems.length * 12;
  score += lineItems.some((item) => item.quantityDetected > 0) ? 8 : 0;
  score += rawText.length > 100 ? 3 : 0;
  return score;
}

const PRODUCT_NOISE_WORDS = /\b(product|qty|quantity|date|delivery|page|department|summary|total|ref|invoice|stop|acc)\b/i;
const PRODUCT_HINT_WORDS = /\b(sheet|towel|pillow|slip|duvet|rug|cloth|linen|cover|bath|face|king|double)\b/i;

function isLikelyNoiseProductName(rawName: string): boolean {
  const normalized = rawName.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return true;
  }

  if (PRODUCT_NOISE_WORDS.test(normalized)) {
    return true;
  }

  const alphaChars = (normalized.match(/[a-z]/gi) ?? []).length;
  const digitChars = (normalized.match(/\d/g) ?? []).length;
  const punctuationChars = (normalized.match(/[^a-z0-9\s]/gi) ?? []).length;
  const tokenCount = normalized.split(/\s+/).filter(Boolean).length;
  const totalChars = normalized.length;

  if (alphaChars < 4) {
    return true;
  }

  if (digitChars > alphaChars) {
    return true;
  }

  if (tokenCount < 2) {
    return true;
  }

  if (punctuationChars / Math.max(1, totalChars) > 0.22) {
    return true;
  }

  return false;
}

/**
 * Converts a File/Blob to a base64 data URL.
 */
export const fileToBase64 = (file: Blob): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
    reader.readAsDataURL(file);
  });
};

/**
 * Decodes the barcode from an image source (data URI or Object URL).
 */
export async function decodeBarcode(imageSrc: string): Promise<string> {
  try {
    const result = await barcodeReader.decodeFromImageUrl(imageSrc);
    return result.getText();
  } catch (error) {
    console.warn('Barcode decoding failed:', error);
    throw new Error('Barcode not detected');
  }
}

/**
 * Normalizes extracted date strings into YYYY-MM-DD.
 * e.g., "15/07/2026" -> "2026-07-15", "15-07-26" -> "2026-07-15"
 */
export function normalizeDateToYYYYMMDD(rawDateStr: string): string {
  // Strip whitespace
  const cleanStr = rawDateStr.replace(/\s+/g, '');
  
  // Match DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, etc.
  const dateRegex = /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})\b/;
  const match = cleanStr.match(dateRegex);
  
  if (match) {
    const [_, dayStr, monthStr, yearStr] = match;
    const day = dayStr.padStart(2, '0');
    const month = monthStr.padStart(2, '0');
    let year = yearStr;
    if (year.length === 2) {
      year = `20${year}`;
    }
    return `${year}-${month}-${day}`;
  }
  
  // Match YYYY-MM-DD
  const yyyymmddRegex = /\b(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})\b/;
  const match2 = cleanStr.match(yyyymmddRegex);
  if (match2) {
    const [_, year, month, day] = match2;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  
  return rawDateStr;
}

/**
 * Parses OCR text to extract the delivery date and line items.
 */
export function parseOCRText(text: string): { extractedDate: string; lineItems: LineItem[] } {
  const lines = text.split('\n').map((line) => line.replace(/\s+/g, ' ').trim());
  let extractedDate = '';
  const lineItems: LineItem[] = [];

  const parseQuantityLine = (line: string): { rawName: string; quantityDetected: number } | null => {
    const candidate = line.replace(/\s+/g, ' ').trim();
    if (!candidate) return null;

    // Common OCR confusion where O is interpreted instead of 0 around numeric tokens.
    const normalizedDigits = candidate.replace(/(?<=\d)[oO](?=\d)|(?<=\s)[oO](?=\d)|(?<=\d)[oO](?=\s|$)/g, '0');

    const patterns = [
      /^(.+?)\s+(\d{1,4})\s*(pcs?|pieces?|x)?$/i,
      /^(.+?)\s*[\.:|-]\s*(\d{1,4})\s*$/,
      /^(\d{1,4})\s+(.+)$/,
    ];

    for (let i = 0; i < patterns.length; i++) {
      const match = normalizedDigits.match(patterns[i]);
      if (!match) continue;

      const first = match[1]?.trim() ?? '';
      const second = match[2]?.trim() ?? '';
      const qtyText = /^\d{1,4}$/.test(first) ? first : second;
      const nameText = /^\d{1,4}$/.test(first) ? second : first;
      const quantityDetected = parseInt(qtyText, 10);
      if (!Number.isFinite(quantityDetected) || quantityDetected <= 0 || quantityDetected > 999) {
        continue;
      }

      const rawName = nameText.replace(/\s+/g, ' ').trim();
      if (rawName.length < 3 || /^[^\w]+$/.test(rawName)) {
        continue;
      }

      return { rawName, quantityDetected };
    }

    return null;
  };

  const extractDateFromString = (input: string): string => {
    const normalized = input
      .replace(/\b[oO](?=\d)/g, '0')
      .replace(/(?<=\d)[oO]\b/g, '0')
      .replace(/\s+/g, ' ')
      .trim();

    const direct = normalizeDateToYYYYMMDD(normalized);
    if (direct !== normalized && /^\d{4}-\d{2}-\d{2}$/.test(direct)) {
      return direct;
    }

    // Also support day-month-year text mixed with labels or punctuation.
    const compactMatch = normalized.match(/(\d{1,2})[^\d](\d{1,2})[^\d](\d{2,4})/);
    if (compactMatch) {
      const reparsed = normalizeDateToYYYYMMDD(compactMatch[0]);
      if (/^\d{4}-\d{2}-\d{2}$/.test(reparsed)) {
        return reparsed;
      }
    }

    return '';
  };

  // 1. Try to find the date first in the whole text or line-by-line
  for (const line of lines) {
    const trimmed = line.trim();
    if (/date/i.test(trimmed) || /delivery/i.test(trimmed)) {
      const normalized = extractDateFromString(trimmed);
      if (normalized) {
        extractedDate = normalized;
        break;
      }
    }
  }
  
  // Fallback date search if the labeled line check didn't succeed
  if (!extractedDate) {
    for (const line of lines) {
      const normalized = extractDateFromString(line);
      if (normalized) {
        extractedDate = normalized;
        break;
      }
    }
  }

  // 2. Find the table anchor: look for "Product" and "Quantity" headers
  // Only parse lines AFTER the table headers to skip tag metadata
  let tableStartIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/(product|item|description)/i.test(line) && /(quantity|qty|qnty)/i.test(line)) {
      tableStartIdx = i + 1; // Start parsing from the line AFTER headers
      break;
    }
  }

  // If no table header found, fall back to parsing from the beginning
  // This handles edge cases where OCR might not capture the header
  if (tableStartIdx === -1) {
    tableStartIdx = 0;
  }

  // 3. Parse only lines within the table (after headers)
  for (let i = tableStartIdx; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Stop parsing if we hit a "Total" or "Summary" line (end of table marker)
    if (/^total/i.test(trimmed) || /^summary/i.test(trimmed)) {
      break;
    }

    // Ignore lines that are metadata/footers
    if (
      /delivery/i.test(trimmed) ||
      /date/i.test(trimmed) ||
      /page/i.test(trimmed) ||
      (/fishers/i.test(trimmed) && !/towel|sheet|pillowcase|slip|cloth|linen/i.test(trimmed))
    ) {
      continue;
    }

    const parsedLine = parseQuantityLine(trimmed);
    if (parsedLine) {
      const match = matchCatalogProductName(parsedLine.rawName);
      const normalizedName = match.matchedName ?? parsedLine.rawName;

      // If a line does not map to catalog and does not resemble a linen product, drop it as OCR noise.
      if (!match.matchedName) {
        if (isLikelyNoiseProductName(parsedLine.rawName)) {
          continue;
        }

        if (!PRODUCT_HINT_WORDS.test(parsedLine.rawName)) {
          continue;
        }
      }

      lineItems.push({
        rawName: normalizedName,
        quantityDetected: parsedLine.quantityDetected,
        quantityFinal: parsedLine.quantityDetected,
        wasEdited: false,
      });
    }
  }

  return {
    extractedDate,
    lineItems,
  };
}

/**
 * Runs barcode decoding followed by OCR, then parses the content.
 * Returns a partial Tag object.
 */
export async function processTagImage(
  file: File,
  onProgress?: (status: string) => void
): Promise<Omit<Tag, 'status'>> {
  onProgress?.('Converting image...');
  const imagePath = await fileToBase64(file);
  onProgress?.('Preprocessing image...');
  const imageVariants = await buildImageVariants(imagePath);

  // 1. Decode barcode
  onProgress?.('Decoding barcode...');
  let barcodeId = '';
  try {
    barcodeId = await decodeBarcodeWithFallbacks(imageVariants, onProgress);
  } catch (error) {
    console.warn('Barcode failed, using fallback unreadable ID', error);
    barcodeId = `unreadable-${Date.now()}`;
  }

  // 2. Perform OCR
  onProgress?.('Initializing OCR...');
  const worker = await createWorker('eng');
  await worker.setParameters({
    preserve_interword_spaces: '1',
    tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
  });
  
  onProgress?.('Reading text...');
  let ocrResult = '';
  let bestExtractedDate = '';
  let bestLineItems: LineItem[] = [];
  let bestScore = -1;
  try {
    for (let i = 0; i < imageVariants.length; i++) {
      const variant = imageVariants[i];
      if (i > 0) {
        onProgress?.(`Retrying OCR (${variant.label})...`);
      }

      const { data } = await worker.recognize(variant.dataUrl);
      const text = data.text ?? '';
      const { extractedDate, lineItems } = parseOCRText(text);
      const score = scoreParsedOCR(extractedDate, lineItems, text);

      if (score > bestScore) {
        bestScore = score;
        ocrResult = text;
        bestExtractedDate = extractedDate;
        bestLineItems = lineItems;
      }

      // Early exit when parse looks strong enough.
      if (extractedDate && lineItems.length >= 2) {
        break;
      }
    }
  } catch (error) {
    console.error('OCR failed:', error);
  } finally {
    await worker.terminate();
  }

  // 3. Parse OCR output
  onProgress?.('Parsing data...');
  const parsed = bestScore >= 0 ? { extractedDate: bestExtractedDate, lineItems: bestLineItems } : parseOCRText(ocrResult);

  return {
    barcodeId,
    extractedDate: parsed.extractedDate,
    imagePath,
    lineItems: parsed.lineItems,
  };
}
