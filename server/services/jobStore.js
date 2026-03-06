const fs = require("fs/promises");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
const OUTPUTS_DIR = path.join(process.cwd(), "outputs");

async function ensureRuntimeDirs() {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.mkdir(OUTPUTS_DIR, { recursive: true });
}

function ensureRuntimeDirsSync() {
  const fsSync = require("fs");
  fsSync.mkdirSync(UPLOADS_DIR, { recursive: true });
  fsSync.mkdirSync(OUTPUTS_DIR, { recursive: true });
}

async function createJobDirs() {
  const jobId = uuidv4();
  const jobDir = path.join(OUTPUTS_DIR, jobId);
  const assetsDir = path.join(jobDir, "assets");
  const tempDir = path.join(jobDir, "tmp");
  await fs.mkdir(assetsDir, { recursive: true });
  await fs.mkdir(tempDir, { recursive: true });
  return { jobId, jobDir, assetsDir, tempDir };
}

async function cleanupOldFiles({ maxAgeHours = 24 } = {}) {
  const cutoff = Date.now() - maxAgeHours * 60 * 60 * 1000;
  await Promise.all([cleanupDir(UPLOADS_DIR, cutoff), cleanupDir(OUTPUTS_DIR, cutoff)]);
}

async function cleanupDir(dirPath, cutoff) {
  let entries = [];
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dirPath, entry.name);
      try {
        const stat = await fs.stat(fullPath);
        if (stat.mtimeMs < cutoff) {
          await fs.rm(fullPath, { recursive: true, force: true });
        }
      } catch {
        // Best effort cleanup.
      }
    })
  );
}

async function removeFileSafe(filePath) {
  if (!filePath) return;
  try {
    await fs.rm(filePath, { recursive: true, force: true });
  } catch {
    // Best effort cleanup.
  }
}

module.exports = {
  UPLOADS_DIR,
  OUTPUTS_DIR,
  ensureRuntimeDirs,
  ensureRuntimeDirsSync,
  createJobDirs,
  cleanupOldFiles,
  removeFileSafe
};
