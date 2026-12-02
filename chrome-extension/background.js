let isRecording = false;
let startedAt = 0;
let capturedEvents = [];

chrome.runtime.onInstalled.addListener(() => {
  console.log('ShinobiRise Auto-Zoom v2 installed.');
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'STUDIO_RECORD_START') {
    isRecording = true;
    startedAt = Date.now();
    capturedEvents = [];
    chrome.action.setBadgeText({ text: 'REC' });
    chrome.action.setBadgeBackgroundColor({ color: '#A52A3A' });
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'STUDIO_RECORD_STOP') {
    isRecording = false;
    chrome.action.setBadgeText({ text: '' });
    const events = [...capturedEvents];
    sendResponse({ ok: true, events });
    return true;
  }

  if (msg.type === 'CONTENT_CLICK_EVENT') {
    if (!isRecording) {
      sendResponse({ ignored: true });
      return true;
    }
    const timeSec = Math.max(0, Number(((msg.downAt - startedAt) / 1000).toFixed(2)));
    const holdSec = Number((msg.holdMs / 1000).toFixed(2));
    const isUltra = holdSec >= 1.5; // Hold ~2-3s triggers Ultra Zoom; normal click triggers Smooth Zoom

    capturedEvents.push({
      type: 'zoom',
      mode: isUltra ? 'ultra' : 'normal',
      scale: isUltra ? 4.5 : 2.0,
      durationSec: isUltra ? Math.max(3.0, Number((holdSec + 0.8).toFixed(2))) : 2.4,
      x: msg.x,
      y: msg.y,
      timeSec,
    });
    sendResponse({ ok: true, count: capturedEvents.length });
    return true;
  }

  if (msg.type === 'GET_STATUS') {
    sendResponse({ isRecording, count: capturedEvents.length, events: capturedEvents });
    return true;
  }

  return true;
});
