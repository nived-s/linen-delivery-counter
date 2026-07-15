import { BrowserMultiFormatReader } from '@zxing/browser';
import { createWorker } from 'tesseract.js';
import type { Tag, LineItem } from '../types';

const barcodeReader = new BrowserMultiFormatReader();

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
  const lines = text.split('\n');
  let extractedDate = '';
  const lineItems: LineItem[] = [];

  // 1. Try to find the date first in the whole text or line-by-line
  for (const line of lines) {
    const trimmed = line.trim();
    if (/date/i.test(trimmed) || /delivery/i.test(trimmed)) {
      const normalized = normalizeDateToYYYYMMDD(trimmed);
      // Validate that the normalized output is YYYY-MM-DD
      if (normalized && normalized !== trimmed && /^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
        extractedDate = normalized;
        break;
      }
    }
  }
  
  // Fallback date search if the labeled line check didn't succeed
  if (!extractedDate) {
    const dateRegex = /\b(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})\b/;
    const match = text.match(dateRegex);
    if (match) {
      extractedDate = normalizeDateToYYYYMMDD(match[0]);
    }
  }

  // 2. Find the table anchor: look for "Product" and "Quantity" headers
  // Only parse lines AFTER the table headers to skip tag metadata
  let tableStartIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/product/i.test(line) && /quantity/i.test(line)) {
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

    // Match name + number at the end
    // e.g. "Fishers Platinum Hand Towel 15"
    const match = trimmed.match(/^(.+?)\s+(\d+)\s*$/);
    if (match) {
      const rawName = match[1].trim();
      const quantityDetected = parseInt(match[2], 10);
      
      // Filter out short noise or pure symbol names
      if (rawName.length >= 3 && !/^[^\w]+$/.test(rawName)) {
        lineItems.push({
          rawName,
          quantityDetected,
          quantityFinal: quantityDetected,
          wasEdited: false,
        });
      }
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

  // 1. Decode barcode
  onProgress?.('Decoding barcode...');
  let barcodeId = '';
  try {
    barcodeId = await decodeBarcode(imagePath);
  } catch (error) {
    console.warn('Barcode failed, using fallback unreadable ID', error);
    barcodeId = `unreadable-${Date.now()}`;
  }

  // 2. Perform OCR
  onProgress?.('Initializing OCR...');
  const worker = await createWorker('eng');
  
  onProgress?.('Reading text...');
  let ocrResult = '';
  try {
    const { data } = await worker.recognize(imagePath);
    ocrResult = data.text;
  } catch (error) {
    console.error('OCR failed:', error);
  } finally {
    await worker.terminate();
  }

  // 3. Parse OCR output
  onProgress?.('Parsing data...');
  const { extractedDate, lineItems } = parseOCRText(ocrResult);

  return {
    barcodeId,
    extractedDate,
    imagePath,
    lineItems,
  };
}
