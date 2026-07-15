export interface LineItem {
  rawName: string          // product name exactly as printed on the tag, e.g. "Fishers Platinum Hand Towel"
  quantityDetected: number // what OCR read
  quantityFinal: number    // what the porter confirmed/edited — this is what counts toward totals
  wasEdited: boolean
}

export interface Tag {
  barcodeId: string        // decoded barcode value, used for dedup
  extractedDate: string    // OCR-read delivery date from the tag
  imagePath: string        // local reference to the captured photo (data URI or Object URL)
  status: 'accepted' | 'duplicate' | 'wrongDate' | 'unreadable'
  lineItems: LineItem[]
}

export interface Session {
  date: string             // target delivery date for this count, e.g. YYYY-MM-DD
  status: 'active' | 'complete'
}
