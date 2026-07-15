# Linen Delivery Counter — Project Context

## What this project is
A mobile-first website used by a linen porter at a 5-star hotel to count daily linen deliveries from a third-party laundry company (Fishers). Each delivery cage has a printed tag (photo example available on request) with a barcode, a delivery date, and a table of products + quantities. Currently this count is done manually by eye across up to 30 cages a day. This app replaces that manual count.

**Core workflow:** porter photographs each cage tag with their phone → barcode is decoded and OCR extracts the date + product table, all on-device in the browser → porter reviews/corrects the extracted data on a per-photo card → totals accumulate across all photos in the session → porter copies the final table to paste into a message to their supervisor.

This is a solo personal-use tool for one porter, not a multi-tenant product. Favor simplicity over scalability.

## Tech stack (do not substitute without asking)
- **React + Vite** — app shell
- **Tailwind CSS** — styling, mobile-first breakpoints (design for one-handed phone use first)
- **Zustand** — state management for the active session
- **@zxing/browser** (ZXing-js) — on-device barcode decoding from a captured image, no network call
- **Tesseract.js** — on-device OCR via WebAssembly, no network call
- **idb** (IndexedDB wrapper) — local persistence of the active session
- **Clipboard API** (`navigator.clipboard.writeText`) — final export feature

No backend server for v1. Everything runs client-side. Should be deployable as a static site (Netlify/Vercel/GitHub Pages).

## Data model
```
Session {
  date: string          // target delivery date for this count, defaults to today, user-editable
  status: 'active' | 'complete'
}

Tag {
  barcodeId: string          // decoded barcode value, used for dedup
  extractedDate: string      // OCR-read delivery date from the tag
  imagePath: string          // local reference to the captured photo
  status: 'accepted' | 'duplicate' | 'wrongDate' | 'unreadable'
  lineItems: LineItem[]
}

LineItem {
  rawName: string           // product name exactly as printed on the tag, e.g. "Fishers Platinum Hand Towel"
  quantityDetected: number  // what OCR read
  quantityFinal: number     // what the porter confirmed/edited — this is what counts toward totals
  wasEdited: boolean
}
```

## Critical functional requirements — do not deviate
1. **No category mapping/normalization system.** `rawName` is the aggregation key directly, as printed on the tag (trimmed and case-normalized for matching only — do not build a canonical category lookup table or alias system). If two tags both say "Fishers Platinum Hand Towel", their quantities sum together automatically.
2. **Every quantity is user-editable**, always, not just on OCR failure. Printed quantities on real tags are sometimes struck through and hand-corrected in pen, so OCR will sometimes read the wrong number even when it "succeeds." The review card must let the porter tap into any quantity field and change it before it counts toward totals. `quantityFinal` (not `quantityDetected`) is what feeds every total.
3. **Barcode is the dedup key.** If a photo of an already-scanned barcode is taken again, mark it `duplicate` and exclude it from totals — but show it in a visible "already counted" list, never fail silently.
4. **Date filtering must be visible, not silent.** Compare each tag's OCR-extracted date against the session's target date. On mismatch, mark `wrongDate`, exclude from totals, and show it in a visible "skipped" list. Never just drop a photo with no trace.
5. **Per-photo feedback must be immediate**, right after each capture — not batched at the end of a bulk upload. The porter needs to know a tag was unreadable or wrong-dated while still standing next to that physical cage, so they can retake it on the spot.
6. **Totals view is expandable, not flat.** Show a collapsed list of `rawName → total quantity`. Each row expands (dropdown/chevron) to show which individual photos/tags contributed to that total — this lets the porter spot an outlier without re-checking every photo.
7. **Final export is a one-tap clipboard copy** of the full totals table as plain text (tab-separated works well — pastes cleanly into WhatsApp/Teams/email/Sheets), not a download or a share-sheet flow.
8. **On-device only.** Barcode decoding and OCR must not call an external API — this keeps the app free to run, works with poor connectivity, and keeps photos of hotel linen off third-party servers.

## Build order (follow this sequence)
1. Data model + project scaffold (Vite + React + Tailwind, mobile-first layout)
2. Camera capture (`<input type="file" accept="image/*" capture="environment">` is sufficient for v1 — no custom live-viewfinder needed)
3. On-device barcode decoding (ZXing-js) — get this working with real test photos before touching OCR
4. Date validation + dedup logic — build and test against typed/mocked data first, independent of OCR
5. On-device OCR (Tesseract.js) for delivery date + product table — anchor parsing on the tag's fixed labels ("Delivery date", "Product", "Quantity") since layout doesn't change between deliveries
6. Line item parsing — regex each table row into `{ rawName, quantityDetected }`, no category mapping
7. Per-photo review card with editable quantity fields
8. Aggregation with expandable totals list
9. Clipboard export
10. IndexedDB persistence (session survives refresh/crash mid-count)
11. Real-world testing pass with actual tag photos across lighting/angle/pen-correction variations — tune OCR parsing here
12. Polish: retake flow, edit-after-totals, loading states during OCR, PWA install (optional)

Prove steps 3–4 work end-to-end with real barcodes before investing time in OCR (step 5) — OCR/table-parsing is the highest-effort, most fragile part of this project, and isolating it from the barcode/dedup/date logic makes debugging much easier.

## Coding conventions
- Keep components small and focused — one screen/concern per file (`CaptureScreen`, `ReviewCard`, `TotalsScreen`)
- No canonical category constants/enums anywhere in the codebase — if you find yourself building one, stop and check requirement #1 above
- Prefer plain functions over classes; keep Zustand store logic separate from UI components
- Every async operation touching the camera, OCR, or IndexedDB needs a loading and an error state — Tesseract.js in particular can take a second or two per image, and the UI should reflect that rather than appear frozen
