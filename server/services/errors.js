class AppError extends Error {
  constructor({ message, statusCode = 500, code = "INTERNAL_ERROR", details = null, expose = true }) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.expose = expose;
  }
}

function mapConversionError(err) {
  if (!err) {
    return new AppError({
      message: "Unknown conversion error",
      statusCode: 500,
      code: "UNKNOWN_ERROR",
      expose: false
    });
  }

  if (err.code === "LIMIT_FILE_SIZE") {
    return new AppError({
      message: "File is too large. Maximum supported size is 25 MB.",
      statusCode: 413,
      code: "FILE_TOO_LARGE"
    });
  }

  if (err instanceof AppError) {
    return err;
  }

  const raw = `${err.name || ""} ${err.message || ""}`.toLowerCase();

  if (raw.includes("password") || raw.includes("encrypted")) {
    return new AppError({
      message: "This PDF is password-protected. Remove the password and try again.",
      statusCode: 400,
      code: "PDF_PASSWORD_REQUIRED"
    });
  }

  if (raw.includes("invalid pdf") || raw.includes("formaterror") || raw.includes("corrupt")) {
    return new AppError({
      message: "The uploaded file could not be parsed as a valid PDF.",
      statusCode: 500,
      code: "PDF_PARSE_FAILED"
    });
  }

  if (raw.includes("unsupported") || raw.includes("font")) {
    return new AppError({
      message: "Conversion completed with unsupported PDF features.",
      statusCode: 500,
      code: "PDF_UNSUPPORTED_FEATURE"
    });
  }

  return new AppError({
    message: "Failed to convert PDF.",
    statusCode: 500,
    code: "CONVERSION_FAILED",
    details: { reason: err.message || String(err) }
  });
}

module.exports = {
  AppError,
  mapConversionError
};
