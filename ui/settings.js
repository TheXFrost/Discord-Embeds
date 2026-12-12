// Settings helpers shared by the popup and the options page.
(function (root) {
  'use strict';
  const { normalizeSettings, SITES, SITE_IDS } = root.DiscordEmbedRewrite;

  async function load() {
    const items = await chrome.storage.sync.get(['settings', 'target']);
    return normalizeSettings(items.settings || { target: items.target });
  }

  async function save(settings) {
    await chrome.storage.sync.set({ settings: normalizeSettings(settings) });
    await chrome.storage.sync.remove('target'); // v0.1 key, now migrated
  }

  async function shortcutText() {
    const cmds = await chrome.commands.getAll();
    const c = cmds.find((x) => x.name === 'copy-embed-link');
    return c && c.shortcut ? c.shortcut : null;
  }

  function openShortcuts() {
    chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
  }

  // Small inline icons (thin square stroke), one per site.
  const ICONS = {
    x: '<path d="M5 5l14 14M19 5L5 19"/>',
    tiktok: '<path d="M14 4v10a4 4 0 1 1-4-4M14 4c0 3 2 5 5 5"/>',
    reddit: '<circle cx="12" cy="14" r="6"/><path d="M12 8l1-4 4 1M9.5 13v.5M14.5 13v.5M9.5 16.5c1.5 1 3.5 1 5 0"/>',
    bluesky: '<path d="M12 11C9 6 6 4 4 5c-1 2 1 7 4 8-3 1-3 4-1 5s4-2 5-5c1 3 3 6 5 5s2-4-1-5c3-1 5-6 4-8-2-1-5 1-8 6z"/>',
    instagram: '<rect x="4" y="4" width="16" height="16"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>',
  };
  const icon = (id) => `<span class="icon" aria-hidden="true"><svg viewBox="0 0 24 24">${ICONS[id] || ''}</svg></span>`;

  root.DelSettings = Object.freeze({ load, save, shortcutText, openShortcuts, icon, SITES, SITE_IDS });
})(globalThis);
