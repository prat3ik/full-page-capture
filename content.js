// Content script: measures the page, scrolls it in steps, and hides
// fixed/sticky elements + scrollbars so they don't repeat in every frame.
// Handles both window-scrolling pages and app-style layouts where an inner
// container (docs sites, dashboards) is the real scroller.
// Injected on demand by the service worker; guard against double injection.
(() => {
  if (window.__fpcInjected) return;
  window.__fpcInjected = true;

  let scroller = null; // null => the window scrolls; else the inner scroll container
  let originalScroll = { x: 0, y: 0, el: 0 };
  let hiddenEls = [];
  let styleEl = null;
  let stickyHidden = false;
  let lastMutation = 0;
  let mutationObserver = null;

  function contentHeight() {
    if (scroller) return scroller.scrollHeight;
    return Math.max(
      document.documentElement.scrollHeight,
      document.body ? document.body.scrollHeight : 0
    );
  }

  // Images near the viewport that haven't finished loading yet.
  function pendingImages() {
    let n = 0;
    for (const img of document.images) {
      if (img.complete || !img.src) continue;
      const r = img.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.bottom > -300 && r.top < window.innerHeight + 300) n++;
    }
    return n;
  }

  // Wait until the page looks stable. "Activity" is any DOM mutation,
  // pending nearby image, or content-height change; we resolve once the
  // page has been quiet for a while (or maxMs is reached). Lazy pages often
  // hydrate on a delayed timer with no observable signal until it fires, so
  // once a page shows late activity we require a longer quiet window for
  // the rest of the capture. Static pages keep the fast path.
  let sawLateActivity = false;
  function settle(maxMs, minObserveMs) {
    return new Promise((resolve) => {
      const start = performance.now();
      let lastH = contentHeight();
      let lastActivity = start;
      const tick = () => {
        const now = performance.now();
        const h = contentHeight();
        if (h !== lastH || pendingImages() > 0) lastActivity = now;
        if (lastMutation > lastActivity) lastActivity = lastMutation;
        lastH = h;
        if (lastActivity - start > 300) sawLateActivity = true;
        const elapsed = now - start;
        const quietFor = now - lastActivity;
        const quietNeeded = sawLateActivity ? 900 : 250;
        if ((quietFor >= quietNeeded && elapsed >= (minObserveMs || 0)) || elapsed >= maxMs) {
          resolve();
        } else {
          setTimeout(tick, 150);
        }
      };
      requestAnimationFrame(() => requestAnimationFrame(tick));
    });
  }

  // If the window itself can't scroll, find the largest visible element that
  // can — that's the page's real scroll container.
  function findScroller() {
    const doc = document.documentElement;
    if (doc.scrollHeight > doc.clientHeight + 1) return null;
    let best = null;
    let bestArea = 0;
    for (const el of document.querySelectorAll("body, body *")) {
      if (el.scrollHeight <= el.clientHeight + 1) continue;
      const cs = getComputedStyle(el);
      if (!/(auto|scroll|overlay)/.test(cs.overflowY)) continue;
      const r = el.getBoundingClientRect();
      const visW = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
      const visH = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
      if (visW <= 0 || visH <= 0) continue;
      const area = visW * visH;
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    }
    return best;
  }

  function prepare() {
    styleEl = document.createElement("style");
    styleEl.id = "__fpc_style";
    // Hide classic scrollbars everywhere (window AND inner scrollers) and
    // kill smooth scrolling / animations that could smear frames.
    styleEl.textContent = [
      "*::-webkit-scrollbar { display: none !important; }",
      "* { scroll-behavior: auto !important; }",
      "*, *::before, *::after { animation-play-state: paused !important; transition: none !important; }"
    ].join("\n");
    document.documentElement.appendChild(styleEl);
    scroller = findScroller();
    originalScroll = {
      x: window.scrollX,
      y: window.scrollY,
      el: scroller ? scroller.scrollTop : 0
    };
    hiddenEls = [];
    stickyHidden = false;
    lastMutation = 0;
    sawLateActivity = false;
    mutationObserver = new MutationObserver(() => {
      lastMutation = performance.now();
    });
    mutationObserver.observe(document.body || document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true
    });
  }

  function getMetrics() {
    const doc = document.documentElement;
    let rect, totalHeight, viewportHeight;
    if (scroller) {
      // Capture region = the scroll container's visible box; everything
      // around it (sidebars, fixed chrome) is cropped out of every frame.
      const r = scroller.getBoundingClientRect();
      const x = Math.max(r.left, 0);
      const y = Math.max(r.top, 0);
      rect = {
        x,
        y,
        w: Math.min(r.right, window.innerWidth) - x,
        h: Math.min(r.bottom, window.innerHeight) - y
      };
      totalHeight = scroller.scrollHeight;
      viewportHeight = rect.h;
    } else {
      rect = { x: 0, y: 0, w: doc.clientWidth, h: window.innerHeight };
      totalHeight = Math.max(
        doc.scrollHeight,
        document.body ? document.body.scrollHeight : 0
      );
      viewportHeight = window.innerHeight;
    }
    return {
      totalHeight,
      viewportHeight,
      rect,
      winW: window.innerWidth,
      winH: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      mode: scroller ? "element" : "window",
      title: document.title || "page"
    };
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
    if (mutationObserver) {
      mutationObserver.disconnect();
      mutationObserver = null;
    }
    for (const [el, vis] of hiddenEls) {
      el.style.visibility = vis;
    }
    hiddenEls = [];
    stickyHidden = false;
    if (styleEl) {
      styleEl.remove();
      styleEl = null;
    }
    if (scroller) scroller.scrollTop = originalScroll.el;
    window.scrollTo(originalScroll.x, originalScroll.y);
    scroller = null;
  }

  async function scrollTo(y, hideSticky, settleMs, observeMs) {
    if (hideSticky) hideStickyElements();
    if (scroller) {
      scroller.scrollTop = y;
    } else {
      window.scrollTo(0, y);
    }
    await settle(settleMs || 3500, observeMs || 0);
    return {
      y: scroller ? scroller.scrollTop : window.scrollY,
      // Report the current height too: lazy pages grow while we scroll and
      // the capture loop extends itself to cover the new content.
      totalHeight: contentHeight()
    };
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
        scrollTo(msg.y, msg.hideSticky, msg.settleMs, msg.observeMs).then(sendResponse);
        return true; // async response
      case "fpc-restore":
        restore();
        sendResponse({ ok: true });
        return false;
    }
  });
})();
