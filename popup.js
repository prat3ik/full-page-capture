const statusEl = document.getElementById("status");
const buttonsEl = document.getElementById("buttons");
const captureUi = document.getElementById("capture-ui");
const barFill = document.getElementById("bar-fill");
const spinnerEl = document.getElementById("spinner");
const labelEl = document.getElementById("label");
const pctEl = document.getElementById("pct");
const framesEl = document.getElementById("frames");
const jpegBtn = document.getElementById("jpeg");
const pdfBtn = document.getElementById("pdf");

function showCaptureUi(show) {
  buttonsEl.hidden = show;
  captureUi.hidden = !show;
}

function setProgress(done, total) {
  const pct = Math.round((done / total) * 100);
  barFill.style.width = `${pct}%`;
  pctEl.textContent = `${pct}%`;
  framesEl.textContent = `Frame ${done} of ${total}`;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "fpc-progress") setProgress(msg.done, msg.total);
});

async function start(format) {
  statusEl.hidden = true;
  showCaptureUi(true);
  try {
    const res = await chrome.runtime.sendMessage({ type: "fpc-start", format });
    if (!res || !res.ok) {
      throw new Error(res && res.error ? res.error : "Capture failed.");
    }
    barFill.style.width = "100%";
    pctEl.textContent = "100%";
    labelEl.textContent = "Complete";
    spinnerEl.hidden = true;
    framesEl.textContent = "Opening result…";
    setTimeout(() => window.close(), 250);
  } catch (err) {
    showCaptureUi(false);
    statusEl.hidden = false;
    statusEl.textContent = String(err.message || err);
  }
}

jpegBtn.addEventListener("click", () => start("jpeg"));
pdfBtn.addEventListener("click", () => start("pdf"));
