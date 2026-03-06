const form = document.getElementById("convert-form");
const fileInput = document.getElementById("pdf-file");
const submitBtn = document.getElementById("submit-btn");
const statusEl = document.getElementById("status");
const resultEl = document.getElementById("result");
const outputLink = document.getElementById("output-link");
const resultJson = document.getElementById("result-json");

function setStatus(message) {
  statusEl.textContent = message;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  resultEl.classList.add("hidden");

  if (!fileInput.files || !fileInput.files[0]) {
    setStatus("Error: Please select a PDF file.");
    return;
  }

  const payload = new FormData();
  payload.append("file", fileInput.files[0]);

  submitBtn.disabled = true;
  setStatus("Uploading...");
  const statusSequence = ["Extracting...", "OCR in progress..."];
  let statusIndex = 0;
  const ticker = setInterval(() => {
    setStatus(statusSequence[statusIndex % statusSequence.length]);
    statusIndex += 1;
  }, 1400);

  try {
    const response = await fetch("/api/convert", {
      method: "POST",
      body: payload
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const baseMessage = errorBody?.error?.message || `Request failed (${response.status})`;
      const reason = errorBody?.error?.details?.reason;
      const message = reason ? `${baseMessage} (${reason})` : baseMessage;
      throw new Error(message);
    }

    setStatus("Done");
    const data = await response.json();
    outputLink.href = data.outputUrl;
    resultJson.textContent = JSON.stringify(data, null, 2);
    resultEl.classList.remove("hidden");
  } catch (err) {
    setStatus(`Error: ${err.message}`);
  } finally {
    clearInterval(ticker);
    submitBtn.disabled = false;
  }
});
