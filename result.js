// Result page: fetches captured frames from the service worker, stitches
// them onto one canvas, shows a preview, and exports JPEG / PDF.

const JPEG_QUALITY = 0.92;
// Chrome's hard per-side canvas limit is 65535px, but very tall canvases
// get memory-hungry; stay comfortably below.
const MAX_CANVAS_SIDE = 32760;
// PDF spec limit on page size is 14400pt (200 inches) per side.
const MAX_PDF_PAGE_PT = 14400;
const PX_TO_PT = 72 / 96; // CSS px -> PDF points

const loaderEl = document.getElementById("loader");
const loaderNote = document.getElementById("loader-note");
const loaderPct = document.getElementById("loader-pct");
const barFill = document.getElementById("bar-fill");
const previewEl = document.getElementById("preview");
const titleEl = document.getElementById("title");
const metaEl = document.getElementById("meta");
const jpegBtn = document.getElementById("dl-jpeg");
const pdfBtn = document.getElementById("dl-pdf");
const copyBtn = document.getElementById("copy-img");

let canvas = null;
let cssWidth = 0;
let cssHeight = 0;
let baseName = "capture";

function setLoaderProgress(done, total, note) {
  const pct = Math.round((done / total) * 100);
  barFill.style.width = `${pct}%`;
  loaderPct.textContent = `${pct}%`;
  if (note) loaderNote.textContent = note;
}

function showLoaderError(text) {
  loaderEl.hidden = false;
  loaderEl.classList.add("error");
  document.querySelector("#loader .progress-row").hidden = true;
  document.getElementById("loader-track").hidden = true;
  loaderNote.textContent = text;
}

function nextFrame() {
  return new Promise((r) => requestAnimationFrame(r));
}

function loadImage(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });
}

function sanitizeFilename(name) {
  return (
    name.replace(/[\\/:*?"<>|#%&{}$!'@+`=]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) ||
    "capture"
  );
}

function timestamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

function canvasToBlob(cnv, type, quality) {
  return new Promise((resolve, reject) => {
    cnv.toBlob((b) => (b ? resolve(b) : reject(new Error("Canvas export failed."))), type, quality);
  });
}

async function stitch(capture) {
  const { frames, metrics } = capture;
  if (!frames || !frames.length) throw new Error("No frames were captured.");

  const firstImg = await loadImage(frames[0].dataUrl);
  // Effective device-pixel scale: how many image pixels per CSS pixel.
  // Derived from the captured width (innerWidth has no browser-chrome
  // ambiguity, unlike height) rather than devicePixelRatio, since browser
  // zoom changes it.
  const imgScale = firstImg.width / metrics.winW;
  // The region of each frame to keep: the scroll container's visible box
  // for app-style pages, or the whole viewport for window-scrolled pages.
  const rect = metrics.rect;

  cssWidth = rect.w;
  // If scrolling stalled early (page height was overestimated), crop the
  // canvas to what the frames actually cover instead of leaving blank space.
  const maxY = Math.max(...frames.map((f) => f.y));
  cssHeight = Math.min(metrics.totalHeight, maxY + rect.h);

  let scale = imgScale;
  let outWidth = Math.round(cssWidth * scale);
  let outHeight = Math.round(cssHeight * scale);

  // If the page is extremely tall, downscale to stay within canvas limits.
  if (outHeight > MAX_CANVAS_SIDE || outWidth > MAX_CANVAS_SIDE) {
    const shrink = Math.min(MAX_CANVAS_SIDE / outHeight, MAX_CANVAS_SIDE / outWidth);
    scale *= shrink;
    outWidth = Math.round(cssWidth * scale);
    outHeight = Math.round(cssHeight * scale);
  }

  canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext("2d");
  // White base so any uncovered sliver exports as white, not JPEG-black.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outWidth, outHeight);

  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    const img = i === 0 ? firstImg : await loadImage(frame.dataUrl);
    const fScale = img.width / metrics.winW;
    ctx.drawImage(
      img,
      rect.x * fScale, rect.y * fScale, rect.w * fScale, rect.h * fScale,
      0, Math.round(frame.y * scale),
      Math.round(rect.w * scale), Math.round(rect.h * scale)
    );
    setLoaderProgress(i + 1, frames.length, `Assembling frame ${i + 1} of ${frames.length}…`);
    await nextFrame(); // let the loader bar paint between frames
  }
}

async function exportJpeg() {
  const blob = await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
  downloadBlob(blob, `${baseName}_${timestamp()}.jpg`);
  return blob;
}

async function exportPdf() {
  const { jsPDF } = window.jspdf;
  const pageWPt = cssWidth * PX_TO_PT;
  const fullHPt = cssHeight * PX_TO_PT;

  if (fullHPt <= MAX_PDF_PAGE_PT) {
    // Single tall page sized exactly to the screenshot.
    const doc = new jsPDF({
      orientation: pageWPt > fullHPt ? "landscape" : "portrait",
      unit: "pt",
      format: [pageWPt, fullHPt]
    });
    doc.addImage(canvas.toDataURL("image/jpeg", JPEG_QUALITY), "JPEG", 0, 0, pageWPt, fullHPt);
    downloadBlob(doc.output("blob"), `${baseName}_${timestamp()}.pdf`);
    return;
  }

  // Page too tall for a single PDF page: slice into max-height pages.
  const sliceCssH = MAX_PDF_PAGE_PT / PX_TO_PT;
  const pxPerCss = canvas.height / cssHeight;
  let doc = null;
  for (let cssY = 0; cssY < cssHeight; cssY += sliceCssH) {
    const thisCssH = Math.min(sliceCssH, cssHeight - cssY);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = Math.round(thisCssH * pxPerCss);
    slice.getContext("2d").drawImage(canvas, 0, -Math.round(cssY * pxPerCss));
    const fmt = [pageWPt, thisCssH * PX_TO_PT];
    if (!doc) {
      doc = new jsPDF({ orientation: "portrait", unit: "pt", format: fmt });
    } else {
      doc.addPage(fmt, "portrait");
    }
    doc.addImage(slice.toDataURL("image/jpeg", JPEG_QUALITY), "JPEG", 0, 0, fmt[0], fmt[1]);
  }
  downloadBlob(doc.output("blob"), `${baseName}_${timestamp()}.pdf`);
}

async function copyImage() {
  // The async clipboard API only accepts PNG for images, so export the
  // canvas as PNG regardless of the chosen download format.
  const label = copyBtn.lastChild;
  try {
    const blob = await canvasToBlob(canvas, "image/png");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    label.textContent = " Copied ✓";
  } catch (err) {
    label.textContent = " Copy failed";
    console.error("Clipboard write failed:", err);
  }
  setTimeout(() => (label.textContent = " Copy Image"), 1800);
}

function guard(fn, btn) {
  return async () => {
    btn.disabled = true;
    try {
      await fn();
    } catch (err) {
      showLoaderError(`Export failed: ${err.message || err}`);
    } finally {
      btn.disabled = false;
    }
  };
}

async function init() {
  const capture = await chrome.runtime.sendMessage({ type: "fpc-get-result" });
  if (!capture) {
    showLoaderError(
      "No capture data found. Take a new capture from the extension popup (the result can only be opened once per capture session)."
    );
    return;
  }

  baseName = sanitizeFilename(capture.title);
  titleEl.textContent = capture.title;
  document.title = `Capture — ${capture.title}`;

  await stitch(capture);
  metaEl.textContent = `${canvas.width} × ${canvas.height}px`;

  // Preview from the stitched JPEG so what you see is what you save.
  const previewBlob = await canvasToBlob(canvas, "image/jpeg", JPEG_QUALITY);
  previewEl.src = URL.createObjectURL(previewBlob);
  previewEl.hidden = false;
  // Add the reveal class one frame later so the opacity/transform
  // transition actually plays instead of applying instantly.
  requestAnimationFrame(() => requestAnimationFrame(() => previewEl.classList.add("reveal")));
  loaderEl.hidden = true;

  jpegBtn.disabled = false;
  pdfBtn.disabled = false;
  copyBtn.disabled = false;
  jpegBtn.addEventListener("click", guard(exportJpeg, jpegBtn));
  pdfBtn.addEventListener("click", guard(exportPdf, pdfBtn));
  copyBtn.addEventListener("click", copyImage);

  // Auto-download in the format chosen in the popup.
  if (capture.format === "jpeg") await exportJpeg();
  if (capture.format === "pdf") await exportPdf();
}

init().catch((err) => {
  showLoaderError(`Something went wrong: ${err.message || err}`);
});
