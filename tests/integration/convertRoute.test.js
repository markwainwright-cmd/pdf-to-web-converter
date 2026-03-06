const path = require("path");
const express = require("express");
const request = require("supertest");
const createConvertRouter = require("../../server/routes/convert");

function createMockDeps() {
  const extractPdfContent = vi.fn(async () => ({
    pages: [
      {
        pageNumber: 1,
        text: "Hello from text layer",
        finalText: "Hello from text layer",
        needsOcr: false,
        embeddedImages: [{ imageRelativePath: "./assets/page-1-image-1.png" }],
        ocrImageAbsolutePath: null
      }
    ],
    warnings: [],
    metadata: { pages: 1 }
  }));

  const applyOcrFallback = vi.fn(async ({ pages }) => ({
    pages,
    ocrPages: [],
    warnings: []
  }));

  const buildHtmlDocument = vi.fn(() => "<!doctype html><html><body>ok</body></html>");
  const createJobDirs = vi.fn(async () => {
    const fs = require("fs/promises");
    const dir = path.join(process.cwd(), "outputs", "job-1");
    const assets = path.join(dir, "assets");
    await fs.mkdir(assets, { recursive: true });
    const tmp = path.join(dir, "tmp");
    await fs.mkdir(tmp, { recursive: true });
    return { jobId: "job-1", jobDir: dir, assetsDir: assets, tempDir: tmp };
  });

  return {
    extractPdfContent,
    applyOcrFallback,
    buildHtmlDocument,
    createJobDirs
  };
}

describe("POST /api/convert", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns conversion payload on success", async () => {
    const deps = createMockDeps();
    const app = express();
    app.use("/api", createConvertRouter(deps));
    app.use((err, _req, res, _next) => {
      res.status(err.statusCode || 500).json({
        error: {
          code: err.code || "INTERNAL_ERROR",
          message: err.message
        }
      });
    });

    const res = await request(app)
      .post("/api/convert")
      .attach("file", Buffer.from("%PDF-1.4 fake"), "sample.pdf");

    expect(res.status).toBe(200);
    expect(res.body.outputUrl).toBe("/outputs/job-1/index.html");
    expect(res.body.pages).toBe(1);
  });

  it("returns 400 for invalid file type", async () => {
    const deps = createMockDeps();
    const app = express();
    app.use("/api", createConvertRouter(deps));
    app.use((err, _req, res, _next) => {
      res.status(err.statusCode || 500).json({
        error: {
          code: err.code || "INTERNAL_ERROR",
          message: err.message
        }
      });
    });

    const res = await request(app).post("/api/convert").attach("file", Buffer.from("abc"), "bad.txt");

    expect(res.status).toBe(400);
  });

  it("returns 500 when extraction fails", async () => {
    const deps = createMockDeps();
    deps.extractPdfContent.mockRejectedValueOnce(new Error("Invalid PDF structure"));
    const app = express();
    app.use("/api", createConvertRouter(deps));
    app.use((err, _req, res, _next) => {
      res.status(err.statusCode || 500).json({
        error: {
          code: err.code || "INTERNAL_ERROR",
          message: err.message
        }
      });
    });

    const res = await request(app)
      .post("/api/convert")
      .attach("file", Buffer.from("%PDF-1.4 fake"), "broken.pdf");

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe("PDF_PARSE_FAILED");
  });
});
