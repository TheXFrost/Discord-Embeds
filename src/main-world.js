// MAIN-world content script on the supported social sites (top frame).
// Wraps the async Clipboard API so a site's own "Copy link" button writes the
// embed link instead. The rewriting itself happens in the isolated world
// (content-copy.js), reached through synchronous DOM events, so this file
// needs no other script and never sees the user's settings.
(function () {
  'use strict';
  if (typeof Clipboard === 'undefined') return;
  const proto = Clipboard.prototype;
  // Guard against wrapping twice (manifest + injectIntoOpenTabs, or a reload).
  const MARK = Symbol.for('discordEmbedLinks.wrapped');
  if (proto[MARK]) return;
  Object.defineProperty(proto, MARK, { value: true });

  const REQ = 'discord-embed-links:rewrite';
  const RES = 'discord-embed-links:rewritten';
  const dispatch = EventTarget.prototype.dispatchEvent;
  const listen = EventTarget.prototype.addEventListener;
  const unlisten = EventTarget.prototype.removeEventListener;

  function rewrite(text) {
    if (typeof text !== 'string' || !text) return text;
    let out = text;
    const onResult = (e) => {
      if (typeof e.detail === 'string') out = e.detail;
    };
    listen.call(document, RES, onResult);
    try {
      dispatch.call(document, new CustomEvent(REQ, { detail: text }));
    } finally {
      unlisten.call(document, RES, onResult);
    }
    return out;
  }

  const origWriteText = proto.writeText;
  if (typeof origWriteText === 'function') {
    proto.writeText = function writeText(text) {
      return origWriteText.call(this, rewrite(text));
    };
  }

  const origWrite = proto.write;
  if (typeof origWrite === 'function' && typeof ClipboardItem !== 'undefined') {
    proto.write = async function write(items) {
      try {
        let changed = false;
        const rebuilt = [];
        for (const item of items) {
          const parts = {};
          for (const type of item.types) {
            const blob = await item.getType(type);
            if (type === 'text/plain' || type === 'text/html') {
              const text = await blob.text();
              const out = rewrite(text);
              if (out !== text) changed = true;
              parts[type] = new Blob([out], { type });
            } else {
              parts[type] = blob;
            }
          }
          rebuilt.push(new ClipboardItem(parts));
        }
        return origWrite.call(this, changed ? rebuilt : items);
      } catch (_) {
        return origWrite.call(this, items);
      }
    };
  }
})();
