# PDF to Web Converter

Local-first web app that converts a PDF into a single readable HTML page and uses OCR fallback for scanned pages.

## Features

- Browser upload (`.pdf`, max 25 MB)
- Text extraction from PDF text layer
- OCR fallback for low-text pages via `tesseract.js` (`eng`)
- One generated output page per job: `outputs/<jobId>/index.html`
- Page preview images stored in `outputs/<jobId>/assets`
- Health endpoint: `GET /api/health`

## Prerequisites

- Node.js 20+
- npm

## Install

```bash
npm install
```

## Run

```bash
npm start
```

Open `http://localhost:3000`.

## Test

```bash
npm test
```

## API

### POST `/api/convert`

`multipart/form-data` with field `file`.

Success response:

```json
{
  "jobId": "string",
  "outputUrl": "/outputs/<jobId>/index.html",
  "pages": 12,
  "ocrPages": [2, 5, 7],
  "warnings": []
}
```

Error responses:

- `400` invalid/missing file
- `413` file too large
- `500` conversion failure

### GET `/api/health`

```json
{ "ok": true }
```

## Notes

- Processing is local/offline; no external API calls.
- OCR can be CPU intensive on large scanned PDFs.
