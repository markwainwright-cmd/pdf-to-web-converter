const path = require("path");
const express = require("express");
const createConvertRouter = require("./routes/convert");
const { ensureRuntimeDirsSync, cleanupOldFiles } = require("./services/jobStore");

const app = express();
const PORT = process.env.PORT || 3000;

ensureRuntimeDirsSync();

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.use("/api", createConvertRouter());
app.use(express.static(path.join(process.cwd(), "public")));
app.use("/outputs", express.static(path.join(process.cwd(), "outputs")));

app.use((err, _req, res, _next) => {
  console.error("Request failed:", err.stack || err);
  const statusCode = err.statusCode || 500;
  const code = err.code || "INTERNAL_ERROR";
  const message = err.expose === false ? "Internal server error" : err.message;
  res.status(statusCode).json({ error: { code, message, details: err.details || null } });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`PDF-to-web converter running on http://localhost:${PORT}`);
  });
  cleanupOldFiles().catch((err) => {
    console.error("Cleanup task failed:", err.message);
  });
}

module.exports = app;
