# Full Page Capture

A Chrome extension (Manifest V3) that captures a screenshot of the **entire page** — not just the visible part — and saves it as **JPEG** or **PDF**. Everything runs locally in the browser; no server, no hosting, no data leaves your machine.

## How it works

1. Click the toolbar icon and choose **Capture as JPEG** or **Capture as PDF**.
2. The extension scrolls the page one viewport at a time, capturing each step
   with `chrome.tabs.captureVisibleTab` (sticky headers and scrollbars are
   hidden after the first frame so they don't repeat).
3. A result tab opens with the stitched image; your chosen format downloads
   automatically, and both **Download JPEG** / **Download PDF** buttons are
   available for re-export.
4. **Copy Image** puts the screenshot on the clipboard as PNG, ready to paste
   directly into a chat (e.g. a Claude agent), doc, or design tool.

PDF export uses a locally bundled copy of [jsPDF](https://github.com/parallax/jsPDF)
(`lib/jspdf.umd.min.js`) — bundled because Chrome's extension CSP forbids
loading scripts from CDNs. Pages taller than the PDF page-size limit
(14,400 pt ≈ 200 in) are split across multiple PDF pages automatically.

## Install (developer mode)

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top-right toggle)
3. Click **Load unpacked** and select this folder
4. Pin the extension from the puzzle-piece menu and click it on any page

## Files

| File | Purpose |
|---|---|
| `manifest.json` | MV3 manifest — only `activeTab` + `scripting` permissions |
| `popup.html/js` | Toolbar popup with the two capture buttons |
| `sw.js` | Service worker: orchestrates scroll/capture loop |
| `content.js` | Injected into the page: scrolls, hides sticky elements |
| `result.html/js` | Stitches frames on a canvas, preview + JPEG/PDF export |
| `lib/jspdf.umd.min.js` | Bundled jsPDF (MIT license) |

## Known limitations

- Browser-internal pages (`chrome://`, the Web Store) can't be captured — Chrome blocks all extensions there.
- App-style pages that scroll inside an inner container (docs sites, dashboards) are supported:
  the extension detects the real scroll container and captures its full content, cropping out
  fixed chrome like sidebars. Pages with *multiple* independent scroll areas capture the largest one.
- Extremely tall pages are downscaled to fit Chrome's canvas size limits (~32,700 px).
- Chrome rate-limits captures to ~2/sec, so very long pages take a few seconds.

## Publishing (optional)

For personal use, "Load unpacked" is all you need. To distribute it on the
Chrome Web Store, you pay a one-time **$5 developer registration fee** and
upload a zip of this folder — still no hosting or servers involved.
