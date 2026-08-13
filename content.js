// Content script: measures the page, scrolls it in steps, and hides
// fixed/sticky elements + scrollbars so they don't repeat in every frame.
// Injected on demand by the service worker; guard against double injection.
(() => {
  if (window.__fpcInjected) return;
  window.__fpcInjected = true;

  let originalScrollX = 0;
  let originalScrollY = 0;
  let hiddenEls = [];
  let styleEl = null;
  let stickyHidden = false;

  function getMetrics() {
    const doc = document.documentElement;
    const body = document.body;
    return {
      totalHeight: Math.max(
        doc.scrollHeight,
        body ? body.scrollHeight : 0,
        doc.offsetHeight,
        body ? body.offsetHeight : 0
      ),
      viewportWidth: doc.clientWidth,
      viewportHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      title: document.title || "page"
    };
  }

  function prepare() {
    originalScrollX = window.scrollX;
    originalScrollY = window.scrollY;
    hiddenEls = [];
    stickyHidden = false;
    styleEl = document.createElement("style");
    styleEl.id = "__fpc_style";
    // Hide classic scrollbars and kill smooth scrolling / animations that
    // could smear frames while we jump between positions.
    styleEl.textContent = [
      "html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }",
      "html, body { scroll-behavior: auto !important; }",
      "*, *::before, *::after { animation-play-state: paused !important; transition: none !important; }"
    ].join("\n");
    document.documentElement.appendChild(styleEl);
  }

  // After the first frame is captured, hide position:fixed/sticky elements
  // (headers, cookie bars, chat bubbles) so they appear only once at the top.
  function hideStickyElements() {
    if (stickyHidden) return;
    stickyHidden = true;
    const all = document.querySelectorAll("body *");
    for (const el of all) {
      const pos = getComputedStyle(el).position;
      if (pos === "fixed" || pos === "sticky") {
        hiddenEls.push([el, el.style.visibility]);
        el.style.setProperty("visibility", "hidden", "important");
      }
    }
  }

  function restore() {
    for (const [el, vis] of hiddenEls) {
      el.style.visibility = vis;
    }
    hiddenEls = [];
    stickyHidden = false;
    if (styleEl) {
      styleEl.remove();
      styleEl = null;
    }
    window.scrollTo(originalScrollX, originalScrollY);
  }

  function scrollTo(y, hideSticky) {
    return new Promise((resolve) => {
      if (hideSticky) hideStickyElements();
      window.scrollTo(0, y);
      // Two animation frames + a short settle delay lets lazy-loaded
      // images and layout shifts land before the capture is taken.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTimeout(() => resolve(window.scrollY), 150);
        });
      });
    });
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    switch (msg.type) {
      case "fpc-metrics":
        sendResponse(getMetrics());
        return false;
      case "fpc-prepare":
        prepare();
        sendResponse({ ok: true });
        return false;
      case "fpc-scroll":
        scrollTo(msg.y, msg.hideSticky).then((actualY) =>
          sendResponse({ y: actualY })
        );
        return true; // async response
      case "fpc-restore":
        restore();
        sendResponse({ ok: true });
        return false;
    }
  });
})();
