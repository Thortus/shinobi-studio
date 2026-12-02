'use client';

interface DocPiP {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

/**
 * Opens an ALWAYS-ON-TOP floating Teleprompter window using Chrome's Document Picture-in-Picture API
 * (falls back to a compact detached popup window if PiP is unavailable).
 *
 * Because it floats in its own OS-level PiP window:
 * - It stays visible over Instagram, PDFs, Word, PowerPoint, or ANY app on your Mac.
 * - It is NEVER captured when you record a Browser Tab or App Window!
 */
export async function openFloatingTeleprompter(
  script: string,
  initialSpeed = 0.8
): Promise<Window | null> {
  const safeScript = script.trim() || 'Paste your script in ShinobiRise Studio to start reading…';

  let pipWin: Window | null = null;
  const docPiP = (window as unknown as { documentPictureInPicture?: DocPiP })
    .documentPictureInPicture;

  if (docPiP && typeof docPiP.requestWindow === 'function') {
    try {
      pipWin = await docPiP.requestWindow({ width: 620, height: 280 });
    } catch {
      pipWin = null;
    }
  }

  if (!pipWin) {
    pipWin = window.open(
      '',
      'shinobi_teleprompter',
      'width=620,height=300,top=40,left=360,resizable=yes,scrollbars=yes'
    );
  }
  if (!pipWin) return null;

  const doc = pipWin.document;
  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>ShinobiRise Teleprompter</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      height: 100%;
      background: #0b090c;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 12px;
      background: #141016;
      border-bottom: 1px solid rgba(255,255,255,0.12);
      flex-shrink: 0;
    }
    .group { display: flex; align-items: center; gap: 8px; }
    button {
      background: #1d1720;
      color: #ffffff;
      border: 1px solid rgba(255,255,255,0.16);
      border-radius: 8px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    button.primary { background: #a52a3a; border-color: #a52a3a; }
    button:hover { filter: brightness(1.12); }
    label { font-size: 11px; color: #c7bfd0; display: flex; align-items: center; gap: 6px; font-family: ui-monospace, monospace; }
    input[type="range"] { accent-color: #a52a3a; width: 78px; cursor: pointer; }
    .guide {
      position: relative;
      flex: 1;
      overflow: hidden;
    }
    .guide::before {
      content: "";
      position: absolute;
      left: 0; right: 0; top: 34%;
      height: 2px;
      background: rgba(165, 42, 58, 0.55);
      pointer-events: none;
      z-index: 2;
    }
    #scroller {
      height: 100%;
      overflow-y: auto;
      padding: 28px 26px 200px;
      text-align: center;
      font-size: 30px;
      line-height: 1.45;
      font-weight: 600;
      color: #ffffff;
      scrollbar-width: none;
    }
    #scroller::-webkit-scrollbar { display: none; }
    #scroller p { margin-bottom: 18px; }
  </style>
</head>
<body>
  <div class="bar">
    <div class="group">
      <button id="toggleBtn" class="primary">Pause</button>
      <button id="resetBtn">Top</button>
    </div>
    <div class="group">
      <label>Speed <input id="speedRange" type="range" min="0.2" max="3.0" step="0.1" value="${initialSpeed.toFixed(1)}" /><span id="speedVal">${initialSpeed.toFixed(1)}x</span></label>
      <label>Size <input id="sizeRange" type="range" min="18" max="52" step="2" value="30" /><span id="sizeVal">30</span></label>
    </div>
  </div>
  <div class="guide">
    <div id="scroller"></div>
  </div>
</body>
</html>`);
  doc.close();

  // Populate paragraphs safely via textContent (no XSS)
  const scroller = doc.getElementById('scroller') as HTMLDivElement;
  safeScript.split('\n').forEach((line) => {
    const p = doc.createElement('p');
    p.textContent = line || '\u00A0';
    scroller.appendChild(p);
  });

  const toggleBtn = doc.getElementById('toggleBtn') as HTMLButtonElement;
  const resetBtn = doc.getElementById('resetBtn') as HTMLButtonElement;
  const speedRange = doc.getElementById('speedRange') as HTMLInputElement;
  const speedVal = doc.getElementById('speedVal') as HTMLSpanElement;
  const sizeRange = doc.getElementById('sizeRange') as HTMLInputElement;
  const sizeVal = doc.getElementById('sizeVal') as HTMLSpanElement;

  let paused = false;
  let speed = initialSpeed;
  let rafId = 0;
  let last = performance.now();

  toggleBtn.onclick = () => {
    paused = !paused;
    toggleBtn.textContent = paused ? 'Play' : 'Pause';
  };
  resetBtn.onclick = () => {
    scroller.scrollTop = 0;
  };
  speedRange.oninput = () => {
    speed = parseFloat(speedRange.value);
    speedVal.textContent = `${speed.toFixed(1)}x`;
  };
  sizeRange.oninput = () => {
    const sz = parseInt(sizeRange.value, 10);
    scroller.style.fontSize = `${sz}px`;
    sizeVal.textContent = String(sz);
  };

  // Space pauses/resumes inside the PiP window
  pipWin.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      toggleBtn.click();
    }
  });

  const tick = (now: number) => {
    if (pipWin?.closed) return;
    const dt = now - last;
    last = now;
    if (!paused) {
      scroller.scrollTop += speed * dt * 0.032;
    }
    rafId = pipWin!.requestAnimationFrame(tick);
  };
  rafId = pipWin.requestAnimationFrame(tick);

  pipWin.addEventListener('pagehide', () => {
    pipWin?.cancelAnimationFrame(rafId);
  });

  return pipWin;
}
