// Isolated-world content script, every site.
// - Rewrites Ctrl/Cmd+C and execCommand('copy') copies that contain a
//   supported post link. Copies without one are left completely alone.
// - Ctrl/Cmd+C with nothing selected on a supported post page copies the
//   page's embed link (Chrome gives extensions no access to the address bar).
// - Answers rewrite requests from main-world.js (site "Copy link" buttons).
(function () {
  'use strict';
  // Guard against double injection (manifest + injectIntoOpenTabs).
  if (window.__discordEmbedCopyInstalled) return;
  window.__discordEmbedCopyInstalled = true;

  const { rewriteText, convertUrl, normalizeSettings } = globalThis.DiscordEmbedRewrite;
  const REQ = 'discord-embed-links:rewrite';
  const RES = 'discord-embed-links:rewritten';
  let settings = normalizeSettings(null);

  function load(items) {
    settings = normalizeSettings(items.settings || { target: items.target });
  }
  try {
    chrome.storage.sync.get(['settings', 'target'], load);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && (changes.settings || changes.target)) chrome.storage.sync.get(['settings', 'target'], load);
    });
  } catch (_) {
    // Extension reloaded: this old copy keeps working with its last settings.
  }

  function notifyCopied() {
    try {
      chrome.runtime.sendMessage({ type: 'copied' });
    } catch (_) {}
  }

  function isEditable(el) {
    return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  function selectedText() {
    const el = document.activeElement;
    if (el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')) {
      try {
        const { selectionStart: s, selectionEnd: e, value } = el;
        if (typeof s === 'number' && typeof e === 'number' && e > s) return value.slice(s, e);
        return '';
      } catch (_) {
        // Inputs such as type=email throw on selectionStart.
      }
    }
    const sel = window.getSelection();
    return sel ? sel.toString() : '';
  }

  // A selected link whose visible text is shortened ("x.com/user/status/12…",
  // as X shows links in posts) or whose href is a t.co redirect: use the
  // link element itself. Only for a single word-like selection inside one <a>.
  function fromAnchor(text) {
    if (!/^\S+$/.test(text.trim())) return null;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount !== 1) return null;
    let node = sel.getRangeAt(0).commonAncestorContainer;
    if (node && node.nodeType !== 1) node = node.parentElement;
    const a = node && node.closest ? node.closest('a[href]') : null;
    if (!a) return null;
    for (const candidate of [a.textContent.replace(/…+\s*$/, '').trim(), a.href]) {
      const url = convertUrl(candidate, settings);
      if (url) return url;
    }
    return null;
  }

  function rewriteCopy(e) {
    const text = selectedText();
    if (text) {
      let out = rewriteText(text, settings);
      if (out === text) out = fromAnchor(text) || text;
      return out === text ? null : out;
    }
    // Nothing selected.
    if (!settings.copyPageWhenNothingSelected || window !== window.top) return null;
    if (isEditable(document.activeElement) || isEditable(e.target)) return null;
    return convertUrl(location.href, settings);
  }

  // Capture phase on window: runs before the page's own handlers.
  window.addEventListener(
    'copy',
    (e) => {
      if (!e.clipboardData) return;
      const out = rewriteCopy(e);
      if (!out) return; // Nothing supported: leave the normal copy alone.
      e.clipboardData.setData('text/plain', out);
      e.preventDefault();
      notifyCopied();
    },
    true
  );

  // Bubble phase on window (last listener to run): if the page replaced the
  // clipboard data with its own text, rewrite that text too.
  window.addEventListener('copy', (e) => {
    if (!e.clipboardData || !e.defaultPrevented) return;
    const current = e.clipboardData.getData('text/plain');
    if (!current) return;
    const out = rewriteText(current, settings);
    if (out !== current) e.clipboardData.setData('text/plain', out);
  });

  // Bridge for main-world.js. DOM events dispatch synchronously across
  // worlds, and string details cross intact.
  document.addEventListener(REQ, (e) => {
    if (typeof e.detail !== 'string') return;
    const out = rewriteText(e.detail, settings);
    if (out !== e.detail) notifyCopied();
    document.dispatchEvent(new CustomEvent(RES, { detail: out }));
  });
})();
