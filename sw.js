// Service worker: orchestrates the capture. Injects the content script,
// walks the page viewport-by-viewport, captures each frame, then opens
// result.html which stitches the frames and offers JPEG/PDF downloads.

// captureVisibleTab is rate-limited by Chrome (~2 calls/sec), so we space
// captures out by this many milliseconds.
const CAPTURE_INTERVAL_MS = 600;
// Per-frame budget for lazy content to finish loading after each scroll.
const SETTLE_MS = 3500;
// Very high safety caps so pages that keep growing (infinite feeds) still
// terminate eventually.
const MAX_TOTAL_HEIGHT = 150000; // CSS px
const MAX_FRAMES = 250;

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
  // JPEG frames keep memory/message sizes manageable on very long captures.
  const opts = { format: "jpeg", quality: 92 };
  // Retry once in case we still hit the rate limiter.
  try {
    return await chrome.tabs.captureVisibleTab(windowId, opts);
  } catch (err) {
    await delay(1000);
    return await chrome.tabs.captureVisibleTab(windowId, opts);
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

  // Walk the page one viewport per step. The plan is dynamic rather than
  // precomputed: lazy pages grow while we scroll, and each scroll response
  // reports the current height so the loop extends itself to cover new
  // content — up to the (very high) MAX_TOTAL_HEIGHT / MAX_FRAMES caps.
  const viewportHeight = metrics.viewportHeight;
  let totalHeight = metrics.totalHeight;

  const frames = [];
  let lastShotAt = 0;
  try {
    let targetY = 0;
    let prevY = -1;
    while (frames.length < MAX_FRAMES) {
      const cap = Math.min(totalHeight, MAX_TOTAL_HEIGHT);
      const res = await sendToTab(tab.id, {
        type: "fpc-scroll",
        y: Math.min(targetY, Math.max(0, cap - viewportHeight)),
        hideSticky: frames.length > 0,
        settleMs: SETTLE_MS,
        // Watch the first frame a full second: the page may still be
        // hydrating right after load with no observable signals yet.
        observeMs: frames.length === 0 ? 1000 : 0
      });
      const y = res.y;
      if (res.totalHeight > totalHeight) totalHeight = res.totalHeight;
      // The page refused to scroll further (measured height was larger than
      // the truly reachable scroll range) — stop instead of stacking
      // duplicate frames; the stitcher crops the canvas to what was covered.
      if (frames.length > 0 && y <= prevY) break;
      prevY = y;
      // Respect the capture rate limit, minus time already spent settling.
      const wait = CAPTURE_INTERVAL_MS - (Date.now() - lastShotAt);
      if (wait > 0) await delay(wait);
      const dataUrl = await captureFrame(tab.windowId);
      lastShotAt = Date.now();
      frames.push({ y, dataUrl });
      const capNow = Math.min(totalHeight, MAX_TOTAL_HEIGHT);
      reportProgress(
        frames.length,
        Math.max(frames.length, Math.ceil(capNow / viewportHeight))
      );
      if (y + viewportHeight >= capNow - 1) break; // reached the bottom
      targetY = y + viewportHeight;
    }
  } finally {
    try {
      await sendToTab(tab.id, { type: "fpc-restore" });
    } catch (_) {
      // Tab may have navigated away mid-capture; nothing to restore.
    }
  }

  // Reflect any growth that happened during capture so the stitcher sizes
  // the canvas for the full covered content.
  metrics.totalHeight = totalHeight;

  lastCapture = {
    frames,
    metrics,
    format,
    pageUrl: url,
    title: tab.title || metrics.title || "page"
  };

  await chrome.tabs.create({ url: chrome.runtime.getURL("result.html") });
}
