// Service worker: context-menu items, keyboard shortcut, popup support,
// injection into tabs that were open before install, and the "copied" badge.
importScripts('src/rewrite.js');
const { convertUrl, normalizeSettings } = self.DiscordEmbedRewrite;

// Link / page patterns for the context menus (Chrome match patterns).
const POST_PATTERNS = [
  '*://x.com/*/status/*', '*://*.x.com/*/status/*', '*://twitter.com/*/status/*', '*://*.twitter.com/*/status/*',
  '*://*.tiktok.com/*/video/*', '*://vm.tiktok.com/*', '*://vt.tiktok.com/*', '*://*.tiktok.com/t/*',
  '*://*.reddit.com/*/comments/*', '*://*.reddit.com/r/*/s/*', '*://redd.it/*',
  '*://bsky.app/profile/*/post/*',
  '*://*.instagram.com/p/*', '*://*.instagram.com/reel/*', '*://*.instagram.com/reels/*', '*://*.instagram.com/*/p/*', '*://*.instagram.com/*/reel/*',
];
const MENU_LINK = 'copy-embed-link';
const MENU_PAGE = 'copy-embed-page';

async function getSettings() {
  const items = await chrome.storage.sync.get(['settings', 'target']);
  return normalizeSettings(items.settings || { target: items.target });
}

// ---- Tabs open before install ------------------------------------------------
// Chrome only runs manifest content scripts in pages loaded after install.

async function injectIntoOpenTabs() {
  const manifest = chrome.runtime.getManifest();
  const [isolated, main] = manifest.content_scripts;
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] });
  for (const tab of tabs) {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: isolated.js });
    } catch (_) {
      continue; // Restricted page (Web Store, PDF viewer, ...).
    }
    const mainMatches = main.matches.map((p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));
    if (mainMatches.some((m) => m.test(tab.url))) {
      try {
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: main.js, world: 'MAIN' });
      } catch (_) {}
    }
  }
}

chrome.runtime.onInstalled.addListener(() => {
  injectIntoOpenTabs();
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_LINK,
      title: 'Copia link embed (Discord)',
      contexts: ['link'],
      targetUrlPatterns: POST_PATTERNS,
    });
    chrome.contextMenus.create({
      id: MENU_PAGE,
      title: 'Copia link embed di questa pagina',
      contexts: ['page'],
      documentUrlPatterns: POST_PATTERNS,
    });
  });
});

// ---- Clipboard writing -------------------------------------------------------
// 1. Directly from the service worker (Chrome 157+ with clipboardWrite).
// 2. Offscreen document (older Chrome).
// 3. From the tab itself (browsers without chrome.offscreen).

let creatingOffscreen = null;

async function ensureOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen
      .createDocument({
        url: 'offscreen/offscreen.html',
        reasons: [chrome.offscreen.Reason.CLIPBOARD],
        justification: 'Write the converted embed link to the clipboard.',
      })
      .finally(() => (creatingOffscreen = null));
  }
  await creatingOffscreen;
}

async function copyViaOffscreen(text) {
  await ensureOffscreen();
  const res = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'copy', text });
  if (!res || !res.ok) throw new Error('offscreen copy failed');
}

async function copyViaTab(tabId, text) {
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [text],
    func: async (t) => {
      try {
        await navigator.clipboard.writeText(t);
        return true;
      } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = t;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.documentElement.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      }
    },
  });
  if (!result || !result.result) throw new Error('tab copy failed');
}

async function copyText(text, tabId) {
  if (self.navigator && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      return await navigator.clipboard.writeText(text);
    } catch (err) {
      console.warn('Service worker clipboard write failed:', err);
    }
  }
  if (chrome.offscreen) {
    try {
      return await copyViaOffscreen(text);
    } catch (err) {
      console.warn('Offscreen copy failed:', err);
    }
  }
  if (tabId == null) throw new Error('no way to write the clipboard');
  await copyViaTab(tabId, text);
}

// ---- Feedback ----------------------------------------------------------------

function flashBadge(tabId, ok) {
  if (tabId == null) return;
  chrome.action.setBadgeBackgroundColor({ tabId, color: ok ? '#e11d48' : '#51545a' });
  chrome.action.setBadgeTextColor && chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' });
  chrome.action.setBadgeText({ tabId, text: ok ? 'OK' : '–' });
  setTimeout(() => chrome.action.setBadgeText({ tabId, text: '' }), 1500);
}

async function copyConverted(url, tabId) {
  const converted = convertUrl(url || '', await getSettings());
  if (!converted) {
    flashBadge(tabId, false);
    return { ok: false, reason: 'unsupported' };
  }
  try {
    await copyText(converted, tabId);
    flashBadge(tabId, true);
    return { ok: true, url: converted };
  } catch (err) {
    console.error('Copy failed:', err);
    flashBadge(tabId, false);
    return { ok: false, reason: String(err) };
  }
}

// ---- Entry points ------------------------------------------------------------

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const tabId = tab && tab.id;
  if (info.menuItemId === MENU_LINK) copyConverted(info.linkUrl, tabId);
  else if (info.menuItemId === MENU_PAGE) copyConverted(info.pageUrl || (tab && tab.url), tabId);
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'copy-embed-link') return;
  if (!tab) [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab) copyConverted(tab.url, tab.id);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.target === 'offscreen') return false;
  if (msg.type === 'copied' && sender.tab) {
    flashBadge(sender.tab.id, true);
    return false;
  }
  return false;
});
