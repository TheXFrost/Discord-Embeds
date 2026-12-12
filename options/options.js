(async function () {
  'use strict';
  const { load, save, shortcutText, openShortcuts, icon, SITES, SITE_IDS } = globalThis.DelSettings;
  const $ = (id) => document.getElementById(id);

  const EXAMPLES = {
    x: 'https://x.com/user/status/123',
    tiktok: 'https://www.tiktok.com/@user/video/123456789',
    reddit: 'https://www.reddit.com/r/pics/comments/abc123/title/',
    bluesky: 'https://bsky.app/profile/user.bsky.social/post/3n4dlnvtgi22g',
    instagram: 'https://www.instagram.com/reel/DgIq7HLDxrZ/',
  };

  $('version').textContent = 'v' + chrome.runtime.getManifest().version;
  $('shortcuts').addEventListener('click', openShortcuts);
  $('shortcut').textContent = (await shortcutText()) || 'nessuna';

  let settings = await load();
  let timer;
  async function persist() {
    await save(settings);
    $('status').textContent = '> salvato';
    clearTimeout(timer);
    timer = setTimeout(() => ($('status').textContent = ''), 1400);
    renderExamples();
  }

  function renderExamples() {
    for (const id of SITE_IDS) {
      const el = document.querySelector(`[data-example="${id}"]`);
      if (el) el.textContent = EXAMPLES[id] + '  →  ' + (globalThis.DiscordEmbedRewrite.convertUrl(EXAMPLES[id], settings) || '(disattivato)');
    }
  }

  const tbody = $('sites');
  for (const id of SITE_IDS) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${icon(id)}</td>
      <td><span class="site-name"></span><span class="example" data-example="${id}"></span></td>
      <td><select></select></td>
      <td><span class="switch"><input type="checkbox"><span></span></span></td>`;
    tr.querySelector('.site-name').textContent = SITES[id].label;
    const select = tr.querySelector('select');
    select.setAttribute('aria-label', 'Servizio per ' + SITES[id].label);
    for (const [host, label] of Object.entries(SITES[id].targets)) {
      const opt = document.createElement('option');
      opt.value = host;
      opt.textContent = label;
      select.appendChild(opt);
    }
    select.value = settings.sites[id].target;
    select.disabled = select.options.length < 2;
    select.addEventListener('change', () => {
      settings.sites[id].target = select.value;
      persist();
    });
    const input = tr.querySelector('input');
    input.setAttribute('aria-label', 'Attiva ' + SITES[id].label);
    input.checked = settings.sites[id].enabled;
    input.addEventListener('change', () => {
      settings.sites[id].enabled = input.checked;
      persist();
    });
    tbody.appendChild(tr);
  }

  $('emptyCopy').checked = settings.copyPageWhenNothingSelected;
  $('emptyCopy').addEventListener('change', () => {
    settings.copyPageWhenNothingSelected = $('emptyCopy').checked;
    persist();
  });

  renderExamples();
})();
