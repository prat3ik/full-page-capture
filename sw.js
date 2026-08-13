// Service worker: orchestrates the capture. Injects the content script,
// walks the page viewport-by-viewport, captures each frame, then opens
// result.html which stitches the frames and offers JPEG/PDF downloads.

// captureVisibleTab is rate-limited by Chrome (~2 calls/sec), so we space
// captures out by this many milliseconds.
const CAPTURE_INTERVAL_MS = 600;

// Held in memory between capture completion and the result page asking for it.
let lastCapture = null;

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "fpc-start") {
    startCapture(msg.format)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err && err.message || err) }));
    return true; // async response
  }
  if (msg.type === "fpc-get-result") {
    sendResponse(lastCapture);
    return false;
  }
});

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function sendToTab(tabId, message) {
  return chrome.tabs.sendMessage(tabId, message);
}

function reportProgress(done, total) {
  // Popup may already be closed; ignore delivery failures.
  chrome.runtime.sendMessage({ type: "fpc-progress", done, total }).catch(() => {});
}

async function captureFrame(windowId) {
  // Retry once in case we still hit the rate limiter.
  try {
    return await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  } catch (err) {
    await delay(1000);
    return await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  }
}

async function startCapture(format) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) throw new Error("No active tab found.");

  const url = tab.url || "";
  if (/^(chrome|chrome-extension|edge|about|devtools):/.test(url) || url.startsWith("https://chromewebstore.google.com")) {
    throw new Error("This page can't be captured (browser-internal pages are blocked by Chrome).");
  }

  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });

  // prepare() before metrics: it hides scrollbars (which changes widths)
  // and detects the real scroll container that metrics are based on.
  await sendToTab(tab.id, { type: "fpc-prepare" });
  const metrics = await sendToTab(tab.id, { type: "fpc-metrics" });

  // Build the list of scroll positions: one viewport per step, with the
  // final step pinned to the bottom of the page (it may overlap the
  // previous one; the stitcher draws by absolute Y so overlap is fine).
  const positions = [];
  const { totalHeight, viewportHeight } = metrics;
  for (let y = 0; y < totalHeight; y += viewportHeight) {
    positions.push(Math.min(y, Math.max(0, totalHeight - viewportHeight)));
    if (y + viewportHeight >= totalHeight) break;
  }
  const uniquePositions = [...new Set(positions)];

  const frames = [];
  try {
    let prevY = -1;
    for (let i = 0; i < uniquePositions.length; i++) {
      const { y } = await sendToTab(tab.id, {
        type: "fpc-scroll",
        y: uniquePositions[i],
        hideSticky: i > 0
      });
      // The page refused to scroll further (measured height was larger than
      // the truly reachable scroll range) — stop instead of stacking
      // duplicate frames; the stitcher crops the canvas to what was covered.
      if (i > 0 && y <= prevY) break;
      prevY = y;
      if (i > 0) await delay(CAPTURE_INTERVAL_MS);
      const dataUrl = await captureFrame(tab.windowId);
      frames.push({ y, dataUrl });
      reportProgress(i + 1, uniquePositions.length);
    }
  } finally {
    try {
      await sendToTab(tab.id, { type: "fpc-restore" });
    } catch (_) {
      // Tab may have navigated away mid-capture; nothing to restore.
    }
  }

  lastCapture = {
    frames,
    metrics,
    format,
    pageUrl: url,
    title: tab.title || metrics.title || "page"
  };

  await chrome.tabs.create({ url: chrome.runtime.getURL("result.html") });
}
