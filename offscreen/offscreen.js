// Offscreen document (reason CLIPBOARD): the service worker has no DOM, so it
// asks this page to write to the clipboard. Pattern from Chrome's offscreen docs.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'offscreen' || msg.type !== 'copy') return false;
  const ta = document.getElementById('buffer');
  ta.value = String(msg.text);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (_) {
    ok = false;
  }
  ta.value = '';
  sendResponse({ ok });
  return false;
});
