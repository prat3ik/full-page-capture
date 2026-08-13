# Chrome Web Store Listing — copy-paste pack

Everything below is ready to paste into the [developer dashboard](https://chrome.google.com/webstore/devconsole).

---

## Name (auto-filled from manifest)

```
Full Page Capture – Screenshot to JPEG & PDF
```

## Short description (auto-filled from manifest, 129/132 chars)

```
Capture a full page screenshot in one click. Scrolls & stitches the entire page, then saves as JPEG or PDF. 100% local & private.
```

## Category

**Tools** (alternatively: Productivity)

## Language

English

---

## Detailed description (paste into "Description" field)

```
📸 FULL PAGE CAPTURE — SCREENSHOT THE ENTIRE PAGE, NOT JUST YOUR SCREEN

Take a full page screenshot of any website in one click. Full Page Capture automatically scrolls the whole page — top to bottom — and stitches every frame into one pixel-perfect image. Then save it as a high-quality JPEG or export it straight to PDF.

No account. No watermark. No uploads. 100% free.

⚡ HOW IT WORKS
1️⃣ Click the extension icon
2️⃣ Choose "Capture as JPEG" or "Capture as PDF"
3️⃣ Watch the live progress as the page is captured frame by frame
4️⃣ Your screenshot opens in a preview tab and downloads instantly

✨ FEATURES
📜 Captures the ENTIRE page — even very long, scrolling pages
🖼️ Save as high-quality JPEG (full resolution, Retina-sharp)
📄 Export to PDF — long pages split into clean multi-page PDFs automatically
📌 Smart capture: sticky headers, cookie bars & floating buttons don't repeat
👀 Instant preview tab with one-click downloads in both formats
🏷️ Files are auto-named after the page title with a timestamp
🎨 Clean, minimal, modern dark interface
⚡ Fast — captures most pages in seconds

🔒 PRIVATE BY DESIGN
Your screenshots NEVER leave your computer.
🚫 No data collection, no analytics, no tracking
🚫 No account or sign-up required
🚫 No servers — everything runs locally in your browser, even offline
🪶 Minimal permissions: the extension only runs when you click it

💼 PERFECT FOR
🐛 Bug reports & QA testing — capture the whole page state
🎨 Design reviews & website feedback
🧾 Receipts, invoices & order confirmations
📚 Saving articles, documentation & research
⚖️ Compliance records & legal archiving
🏫 Study notes and course materials

❓ WHY FULL PAGE CAPTURE?
Most screenshot tools only grab what's visible on your screen. Full Page Capture takes a scrolling screenshot of the complete webpage and gives you both image AND document formats — a full page screen capture and a webpage-to-PDF converter in one lightweight extension.

Keywords: full page screenshot, screen capture, entire page screenshot, scrolling screenshot, webpage to PDF, save page as PDF, save page as image, screenshot tool, capture webpage, screenshot to JPEG.

🦖 Built by the team at TestDino → https://testdino.com
```

> Note: the trailing "Keywords:" line is optional — it reads naturally enough to keep,
> but if you want to be extra conservative with the keyword-spam policy, delete it.
> The description above already works the key phrases in naturally.

---

## Graphic assets (in `store/assets/`)

| File | Purpose | Size |
|---|---|---|
| `screenshot-1.png` | Store screenshot #1 — hero | 1280×800 |
| `screenshot-2.png` | Store screenshot #2 — live progress | 1280×800 |
| `screenshot-3.png` | Store screenshot #3 — JPEG/PDF formats | 1280×800 |
| `screenshot-4.png` | Store screenshot #4 — privacy | 1280×800 |
| `promo-tile-440x280.png` | Small promo tile (required) | 440×280 |
| `promo-marquee-1400x560.png` | Marquee promo tile (optional, enables featuring) | 1400×560 |

Upload screenshots in the order above — the first one is what shoppers see in search results.

💡 Bonus: after publishing, consider replacing/adding one screenshot that shows a real
capture of a well-known public page (e.g. Wikipedia) so users see actual output.

---

## Privacy tab answers

- **Single purpose description:**
  "Captures a full-page screenshot of the current tab and saves it locally as a JPEG or PDF file."
- **Permission justifications:**
  - `activeTab`: "Grants temporary access to the current tab, only after the user clicks the extension, so the visible viewport can be captured."
  - `scripting`: "Injects a small script into the current page (only on user click) to scroll the page step-by-step and measure its size for full-page capture."
- **Are you using remote code?** No
- **Data usage:** check **none** of the data types — the extension collects no data.
- Certify the disclosures.

---

## Getting the testdino.com backlink (verified publisher domain)

The Web Store listing links to your site once you verify the domain — email host
(Zoho) is irrelevant; verification is DNS-based. One-time setup:

1. **Google account on your Zoho address** (skip if you already have one):
   [accounts.google.com/signup](https://accounts.google.com/signup) →
   **"Use my current email address instead"** → enter `you@testdino.com` →
   confirm with the code sent to your Zoho inbox. No Gmail needed.
2. **Register that account** as the CWS developer account ($5) so the
   publisher identity belongs to the domain, not a personal Gmail.
3. **Verify testdino.com in Search Console**:
   [search.google.com/search-console](https://search.google.com/search-console)
   → Add property → **Domain** → copy the TXT record → add it wherever
   testdino.com DNS lives (Cloudflare/GoDaddy/registrar — NOT Zoho mail
   settings, unless Zoho is also your DNS host) → Verify.
4. **Link it in the dashboard**: CWS dev console → **Account** → verified
   sites appear automatically (same Google account) → set
   **testdino.com** as the item's **Official URL**, and set the publisher
   display name (e.g. "TestDino").
5. Support email can be your Zoho address — it just gets a confirmation code.

Result: the listing shows **"Offered by testdino.com"** with a website link
and a verified-publisher checkmark on a `chromewebstore.google.com` page.

⚠️ Honest SEO note: the direct ranking value of that link is debated (Google
wraps/nofollows many of its own outbound links). Its reliable value is brand
trust, the verified badge, and referral traffic — plus the listing itself
ranking in Google search for "full page screenshot" queries, which points
users at your brand. Treat it as a trust asset, not a PageRank hack.

---

## Publishing steps

1. Register (one-time $5): https://chrome.google.com/webstore/devconsole
2. **New item** → upload `release/full-page-capture-v1.0.0.zip`
3. Paste the listing copy above; upload the 6 images
4. Fill the Privacy tab using the answers above
5. Distribution: Public, all regions → **Submit for review**

Review typically takes 1–3 days for a first submission. You'll get an email either way.
