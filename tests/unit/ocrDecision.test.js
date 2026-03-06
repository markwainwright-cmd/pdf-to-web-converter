const { shouldRunOcr } = require("../../server/services/ocr");

describe("shouldRunOcr", () => {
  it("returns true when text is sparse", () => {
    expect(shouldRunOcr("short", 80)).toBe(true);
  });

  it("returns false when text length crosses threshold", () => {
    expect(shouldRunOcr("a".repeat(90), 80)).toBe(false);
  });
});
