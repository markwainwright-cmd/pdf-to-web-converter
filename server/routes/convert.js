const fs = require("fs/promises");
const path = require("path");
const multer = require("multer");
const express = require("express");
const { extractPdfContent } = require("../services/pdfExtract");
const { applyOcrFallback } = require("../services/ocr");
const { buildHtmlDocument } = require("../services/htmlBuilder");
const { AppError, mapConversionError } = require("../services/errors");
const { UPLOADS_DIR, createJobDirs, ensureRuntimeDirsSync, removeFileSafe } = require("../services/jobStore");

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function createUploader() {
  ensureRuntimeDirsSync();
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
    filename: (_req, file, cb) => {
      const safeName = file.originalname.replace(/[^a-z0-9_.-]/gi, "_");
      cb(null, `${Date.now()}-${safeName}`);
    }
  });

  return multer({
    storage,
    limits: {
      fileSize: MAX_UPLOAD_BYTES
    },
    fileFilter: (_req, file, cb) => {
      const extOk = file.originalname.toLowerCase().endsWith(".pdf");
      const mime = (file.mimetype || "").toLowerCase();
      const mimeOk = mime === "application/pdf" || mime.endsWith("/pdf") || mime === "application/octet-stream";
      if (!extOk || !mimeOk) {
        cb(
          new AppError({
            message: "Invalid file type. Only .pdf files are allowed.",
            statusCode: 400,
            code: "INVALID_FILE_TYPE"
          })
        );
        return;
      }
      cb(null, true);
    }
  });
}

function createConvertRouter(deps = {}) {
  const router = express.Router();
  const upload = createUploader();

  const extractContent = deps.extractPdfContent || extractPdfContent;
  const runOcr = deps.applyOcrFallback || applyOcrFallback;
  const createHtml = deps.buildHtmlDocument || buildHtmlDocument;
  const createJob = deps.createJobDirs || createJobDirs;

  router.post("/convert", upload.single("file"), async (req, res, next) => {
    const uploadedPath = req.file?.path;
    let tempDir = null;

    try {
      if (!req.file) {
        throw new AppError({
          message: "No file uploaded. Attach a PDF in field 'file'.",
          statusCode: 400,
          code: "FILE_REQUIRED"
        });
      }

      const { jobId, jobDir, assetsDir, tempDir: jobTempDir } = await createJob();
      tempDir = jobTempDir;

      const extraction = await extractContent({
        pdfPath: uploadedPath,
        assetsDir,
        tempDir
      });

      const ocrResult = await runOcr({
        pages: extraction.pages,
        language: "eng",
        threshold: 80,
        onProgress: () => {}
      });

      const mergedWarnings = [...(extraction.warnings || []), ...(ocrResult.warnings || [])];
      const hasAnyText = ocrResult.pages.some((p) => (p.finalText || p.text || "").trim().length > 0);
      if (!hasAnyText) {
        throw new AppError({
          message: "No readable text could be extracted. Try a clearer scan or higher quality PDF.",
          statusCode: 500,
          code: "EMPTY_EXTRACTION"
        });
      }

      const html = createHtml({
        sourceFileName: req.file.originalname,
        pages: ocrResult.pages,
        warnings: mergedWarnings
      });

      await fs.writeFile(path.join(jobDir, "index.html"), html, "utf8");

      res.status(200).json({
        jobId,
        outputUrl: `/outputs/${jobId}/index.html`,
        pages: extraction.metadata.pages,
        ocrPages: ocrResult.ocrPages,
        warnings: mergedWarnings
      });
    } catch (err) {
      next(mapConversionError(err));
    } finally {
      await removeFileSafe(uploadedPath);
      await removeFileSafe(tempDir);
    }
  });

  return router;
}

module.exports = createConvertRouter;
