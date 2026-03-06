const { createWorker } = require("tesseract.js");
const { removeFileSafe } = require("./jobStore");

const DEFAULT_OCR_THRESHOLD = 80;

function shouldRunOcr(text = "", threshold = DEFAULT_OCR_THRESHOLD) {
  return text.trim().length < threshold;
}

async function applyOcrFallback({
  pages,
  language = "eng",
  threshold = DEFAULT_OCR_THRESHOLD,
  onProgress = () => {}
}) {
  const ocrPages = [];
  const warnings = [];
  let worker = null;

  try {
    for (const page of pages) {
      const needsOcr = page.needsOcr || shouldRunOcr(page.text, threshold);
      page.needsOcr = needsOcr;
      if (!needsOcr) {
        page.finalText = page.text;
        continue;
      }

      if (!worker) {
        worker = await createWorker(language, 1, {
          logger: (m) => {
            if (m.status && typeof m.progress === "number") {
              onProgress({
                phase: "ocr",
                pageNumber: page.pageNumber,
                progress: m.progress
              });
            }
          }
        });
        await worker.setParameters({
          preserve_interword_spaces: "1",
          tessedit_pageseg_mode: "3"
        });
      }

      onProgress({ phase: "ocr", pageNumber: page.pageNumber, progress: 0 });
      try {
        const imagePath = page.ocrImageAbsolutePath;
        if (!imagePath) {
          page.finalText = page.text;
          warnings.push(`OCR skipped on page ${page.pageNumber}: no OCR render available.`);
          continue;
        }

        const result = await worker.recognize(imagePath);
        const ocrText = result?.data?.text?.replace(/\s+/g, " ").trim() || "";
        page.ocrText = ocrText;
        page.finalText = ocrText || page.text;
        ocrPages.push(page.pageNumber);
      } catch (err) {
        page.finalText = page.text;
        warnings.push(`OCR failed on page ${page.pageNumber}: ${err.message}`);
      } finally {
        await removeFileSafe(page.ocrImageAbsolutePath);
        page.ocrImageAbsolutePath = null;
      }
    }
  } finally {
    if (worker) {
      await worker.terminate();
    }
  }

  return {
    pages,
    ocrPages,
    warnings
  };
}

module.exports = {
  DEFAULT_OCR_THRESHOLD,
  shouldRunOcr,
  applyOcrFallback
};
