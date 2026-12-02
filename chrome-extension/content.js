// Captures normal clicks (Smooth Zoom 2.0x) and long presses >= 1.5-3s (Ultra Zoom 4.5x)
// Works on any website AND PDFs opened in Chrome!

let downInfo = null;

window.addEventListener(
  'mousedown',
  (e) => {
    if (e.button !== 0) return; // Left click only
    downInfo = {
      downAt: Date.now(),
      x: Number(((e.clientX / Math.max(1, window.innerWidth)) * 100).toFixed(1)),
      y: Number(((e.clientY / Math.max(1, window.innerHeight)) * 100).toFixed(1)),
    };
  },
  true
);

window.addEventListener(
  'mouseup',
  () => {
    if (!downInfo) return;
    const holdMs = Math.max(50, Date.now() - downInfo.downAt);
    const payload = {
      type: 'CONTENT_CLICK_EVENT',
      downAt: downInfo.downAt,
      holdMs,
      x: downInfo.x,
      y: downInfo.y,
    };
    downInfo = null;

    try {
      chrome.runtime.sendMessage(payload, () => {
        void chrome.runtime.lastError;
      });
    } catch {
      // Extension context invalidated on reload
    }
  },
  true
);
