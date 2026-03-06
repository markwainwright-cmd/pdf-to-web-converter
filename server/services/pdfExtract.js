const fs = require("fs/promises");
const path = require("path");
const { createCanvas } = require("@napi-rs/canvas");

let pdfjsLibPromise = null;

async function getPdfJsLib() {
  if (!pdfjsLibPromise) {
    pdfjsLibPromise = import("pdfjs-dist/legacy/build/pdf.mjs");
  }
  return pdfjsLibPromise;
}

const DEFAULT_MIN_TEXT_CHARS = 80;
const DEFAULT_SCALE = 2.0;
const MAX_IMAGES_PER_PAGE = 24;

function normalizeText(raw) {
  return raw.replace(/\s+/g, " ").trim();
}

function extractTextFromContent(textContent) {
  const text = textContent.items
    .map((item) => ("str" in item ? item.str : ""))
    .join(" ");
  return normalizeText(text);
}

function toRgbaBuffer(imageData, imageKind) {
  const { width, height, data, kind } = imageData;
  const currentKind = kind ?? imageKind;
  const pixelCount = width * height;

  if (currentKind === 3 || data.length === pixelCount * 4) {
    return Buffer.from(data);
  }

  if (currentKind === 2 || data.length === pixelCount * 3) {
    const rgba = Buffer.alloc(pixelCount * 4);
    for (let i = 0, j = 0; i < data.length; i += 3, j += 4) {
      rgba[j] = data[i];
      rgba[j + 1] = data[i + 1];
      rgba[j + 2] = data[i + 2];
      rgba[j + 3] = 255;
    }
    return rgba;
  }

  if (currentKind === 1) {
    const rgba = Buffer.alloc(pixelCount * 4);
    for (let p = 0; p < pixelCount; p += 1) {
      const byte = data[p >> 3];
      const bit = 7 - (p & 7);
      const isOn = (byte >> bit) & 1;
      const value = isOn ? 0 : 255;
      const idx = p * 4;
      rgba[idx] = value;
      rgba[idx + 1] = value;
      rgba[idx + 2] = value;
      rgba[idx + 3] = 255;
    }
    return rgba;
  }

  return null;
}

async function writeImagePng({ imageData, imageKind, filePath }) {
  const rgba = toRgbaBuffer(imageData, imageKind);
  if (!rgba) return false;

  const { width, height } = imageData;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  const canvasImageData = context.createImageData(width, height);
  canvasImageData.data.set(rgba);
  context.putImageData(canvasImageData, 0, 0);
  await fs.writeFile(filePath, canvas.toBuffer("image/png"));
  return true;
}

function getPageObj(page, objId, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out loading page object ${objId}`)), timeoutMs);
    try {
      page.objs.get(objId, (obj) => {
        clearTimeout(timeout);
        resolve(obj);
      });
    } catch (err) {
      clearTimeout(timeout);
      reject(err);
    }
  });
}

async function extractEmbeddedImagesFromPage({ pdfjsLib, page, pageNumber, assetsDir, warnings }) {
  const operatorList = await page.getOperatorList();
  const ops = pdfjsLib.OPS;
  const imageKind = pdfjsLib.ImageKind;
  const embeddedImages = [];
  const seenXObjectIds = new Set();
  let imageCounter = 0;

  for (let i = 0; i < operatorList.fnArray.length; i += 1) {
    if (imageCounter >= MAX_IMAGES_PER_PAGE) {
      warnings.push(`Image extraction limit reached on page ${pageNumber}.`);
      break;
    }

    const fn = operatorList.fnArray[i];
    const args = operatorList.argsArray[i];
    let candidate = null;
    let dedupeKey = null;

    if (fn === ops.paintImageXObject && args?.[0]) {
      const objId = String(args[0]);
      if (seenXObjectIds.has(objId)) {
        continue;
      }
      seenXObjectIds.add(objId);
      dedupeKey = `xobj:${objId}`;
      try {
        candidate = await getPageObj(page, objId);
      } catch (err) {
        warnings.push(`Could not load embedded image ${objId} on page ${pageNumber}: ${err.message}`);
        continue;
      }
    } else if (fn === ops.paintInlineImageXObject && args?.[0]) {
      candidate = args[0];
      dedupeKey = `inline:${pageNumber}:${i}`;
    } else {
      continue;
    }

    if (!candidate?.data || !candidate?.width || !candidate?.height) {
      continue;
    }

    imageCounter += 1;
    const filename = `page-${pageNumber}-image-${imageCounter}.png`;
    const absolutePath = path.join(assetsDir, filename);
    const success = await writeImagePng({
      imageData: candidate,
      imageKind,
      filePath: absolutePath
    });

    if (!success) {
      warnings.push(`Skipped unsupported image format (${dedupeKey}) on page ${pageNumber}.`);
      imageCounter -= 1;
      continue;
    }

    embeddedImages.push({
      imageRelativePath: `./assets/${filename}`,
      imageFilename: filename
    });
  }

  return embeddedImages;
}

async function renderPageForOcr({ page, pageNumber, tempDir, scale = DEFAULT_SCALE }) {
  const viewport = page.getViewport({ scale });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const context = canvas.getContext("2d");
  await page.render({ canvasContext: context, viewport }).promise;

  const filename = `ocr-page-${pageNumber}.png`;
  const absolutePath = path.join(tempDir, filename);
  await fs.writeFile(absolutePath, canvas.toBuffer("image/png"));
  return absolutePath;
}

async function extractPdfContent({
  pdfPath,
  assetsDir,
  tempDir,
  minTextChars = DEFAULT_MIN_TEXT_CHARS,
  scale = DEFAULT_SCALE
}) {
  const pdfjsLib = await getPdfJsLib();
  const pdfBytes = await fs.readFile(pdfPath);
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(pdfBytes),
    disableWorker: true,
    useSystemFonts: true
  });

  const pdfDoc = await loadingTask.promise;
  const pages = [];
  const warnings = [];

  for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber += 1) {
    const page = await pdfDoc.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const extractedText = extractTextFromContent(textContent);
    const needsOcr = extractedText.length < minTextChars;
    const embeddedImages = await extractEmbeddedImagesFromPage({
      pdfjsLib,
      page,
      pageNumber,
      assetsDir,
      warnings
    });

    let ocrImageAbsolutePath = null;
    if (needsOcr && tempDir) {
      ocrImageAbsolutePath = await renderPageForOcr({ page, pageNumber, tempDir, scale });
      warnings.push(`Low text density detected on page ${pageNumber}. OCR fallback enabled.`);
    }

    pages.push({
      pageNumber,
      text: extractedText,
      needsOcr,
      embeddedImages,
      ocrImageAbsolutePath
    });
  }

  return {
    pages,
    warnings,
    metadata: {
      pages: pdfDoc.numPages
    }
  };
}

module.exports = {
  DEFAULT_MIN_TEXT_CHARS,
  extractPdfContent
};
