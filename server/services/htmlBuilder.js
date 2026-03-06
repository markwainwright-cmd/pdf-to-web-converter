function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatTextAsParagraphs(text) {
  if (!text || !text.trim()) {
    return "<p class=\"empty\">No text extracted for this page.</p>";
  }

  return text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("\n");
}

function buildPageSection(page) {
  const content = formatTextAsParagraphs(page.finalText || page.text);
  const imageMarkup =
    page.embeddedImages && page.embeddedImages.length > 0
      ? `<div class="embedded-images">${page.embeddedImages
          .map(
            (img, idx) =>
              `<figure class="image-frame"><img src="${escapeHtml(
                img.imageRelativePath
              )}" alt="Extracted image ${idx + 1} from page ${page.pageNumber}" loading="lazy" /></figure>`
          )
          .join("")}</div>`
      : "";
  return `
    <article class="page" id="page-${page.pageNumber}">
      <header>
        <h2>Page ${page.pageNumber}</h2>
        ${page.needsOcr ? "<span class=\"badge\">OCR</span>" : "<span class=\"badge text\">Text layer</span>"}
      </header>
      <section class="content">${content}</section>
      ${imageMarkup}
    </article>
  `;
}

function buildHtmlDocument({ sourceFileName, pages, warnings = [], generatedAt = new Date().toISOString() }) {
  const warningMarkup =
    warnings.length > 0
      ? `<section class="warnings"><h2>Warnings</h2><ul>${warnings
          .map((warning) => `<li>${escapeHtml(warning)}</li>`)
          .join("")}</ul></section>`
      : "";

  const pageMarkup = pages.map(buildPageSection).join("\n");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(sourceFileName)} - Converted Output</title>
    <style>
      :root {
        color-scheme: light;
        --bg: #f6f8fb;
        --card: #ffffff;
        --ink: #1a2632;
        --accent: #0a6c8f;
        --muted: #607080;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
        background: radial-gradient(circle at top, #f0f7fa 0%, var(--bg) 42%);
        color: var(--ink);
      }
      main {
        max-width: 1080px;
        margin: 0 auto;
        padding: 2rem 1rem 4rem;
      }
      .meta {
        background: var(--card);
        border: 1px solid #dbe6ee;
        border-radius: 12px;
        padding: 1rem;
        margin-bottom: 1rem;
      }
      .warnings {
        background: #fff8e8;
        border: 1px solid #f2d389;
        border-radius: 12px;
        padding: 0.75rem 1rem;
      }
      .page {
        background: var(--card);
        border: 1px solid #dbe6ee;
        border-radius: 14px;
        padding: 1rem;
        margin-top: 1rem;
        box-shadow: 0 12px 30px rgba(17, 24, 39, 0.06);
      }
      .page > header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .badge {
        border-radius: 999px;
        padding: 0.2rem 0.7rem;
        font-size: 0.85rem;
        background: #dff0f6;
        color: var(--accent);
      }
      .badge.text {
        background: #e9f6ea;
        color: #1e7c38;
      }
      .content {
        margin-top: 1rem;
        line-height: 1.6;
      }
      .embedded-images {
        margin-top: 1rem;
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
        gap: 0.7rem;
      }
      .image-frame {
        margin: 0;
        height: 260px;
        border-radius: 8px;
        border: 1px solid #dbe6ee;
        background: #f8fafc;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .embedded-images img {
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
      .content p {
        margin: 0 0 0.8rem;
      }
      .empty {
        color: var(--muted);
        font-style: italic;
      }
      @media (max-width: 760px) {
        main { padding: 1rem 0.7rem 2rem; }
      }
    </style>
  </head>
  <body>
    <main>
      <section class="meta">
        <h1>Converted PDF Output</h1>
        <p><strong>Source:</strong> ${escapeHtml(sourceFileName)}</p>
        <p><strong>Pages:</strong> ${pages.length}</p>
        <p><strong>Generated:</strong> ${escapeHtml(generatedAt)}</p>
      </section>
      ${warningMarkup}
      ${pageMarkup}
    </main>
  </body>
</html>`;
}

module.exports = {
  escapeHtml,
  buildHtmlDocument
};
