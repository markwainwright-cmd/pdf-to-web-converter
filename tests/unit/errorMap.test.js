const { mapConversionError } = require("../../server/services/errors");

describe("mapConversionError", () => {
  it("maps multer size limit to 413", () => {
    const err = mapConversionError({ code: "LIMIT_FILE_SIZE", message: "too large" });
    expect(err.statusCode).toBe(413);
    expect(err.code).toBe("FILE_TOO_LARGE");
  });

  it("maps password errors to 400", () => {
    const err = mapConversionError(new Error("PasswordException: need password"));
    expect(err.statusCode).toBe(400);
    expect(err.code).toBe("PDF_PASSWORD_REQUIRED");
  });
});
