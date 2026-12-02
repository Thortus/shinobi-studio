// Automatically bridges ShinobiRise Studio web app <-> Chrome Extension background service worker.
// Zero manual JSON exporting needed!

window.postMessage({ type: 'SHINOBI_EXTENSION_READY', version: '2.0.0' }, '*');

window.addEventListener('message', (event) => {
  if (event.source !== window || !event.data) return;

  if (event.data.type === 'SHINOBI_EXTENSION_PING') {
    window.postMessage({ type: 'SHINOBI_EXTENSION_READY', version: '2.0.0' }, '*');
    return;
  }

  if (event.data.type === 'SHINOBI_RECORD_START') {
    chrome.runtime.sendMessage({ type: 'STUDIO_RECORD_START' }, () => {
      void chrome.runtime.lastError;
    });
    return;
  }

  if (event.data.type === 'SHINOBI_RECORD_STOP') {
    chrome.runtime.sendMessage({ type: 'STUDIO_RECORD_STOP' }, (res) => {
      void chrome.runtime.lastError;
      window.postMessage(
        {
          type: 'SHINOBI_RECORD_EVENTS',
          events: Array.isArray(res?.events) ? res.events : [],
        },
        '*'
      );
    });
  }
});
