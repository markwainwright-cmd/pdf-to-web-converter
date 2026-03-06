const { escapeHtml, buildHtmlDocument } = require("../../server/services/htmlBuilder");

describe("htmlBuilder", () => {
  it("escapes HTML entities", () => {
    expect(escapeHtml("<script>alert('x')</script>")).toBe(
      "&lt;script&gt;alert(&#39;x&#39;)&lt;/script&gt;"
    );
  });

  it("builds markup with page image and text", () => {
    const html = buildHtmlDocument({
      sourceFileName: "sample.pdf",
      pages: [
        {
          pageNumber: 1,
          text: "Hello world",
          finalText: "Hello world",
          needsOcr: false,
          embeddedImages: [{ imageRelativePath: "./assets/page-1-image-1.png" }]
        }
      ],
      warnings: []
    });

    expect(html).toContain("sample.pdf");
    expect(html).toContain("Hello world");
    expect(html).toContain("./assets/page-1-image-1.png");
  });
});
