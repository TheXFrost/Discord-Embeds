(async function () {
  'use strict';
  const { convertUrl, siteOf } = globalThis.DiscordEmbedRewrite;
  const { load, save, shortcutText, openShortcuts, icon, SITES, SITE_IDS } = globalThis.DelSettings;
  const $ = (id) => document.getElementById(id);

  $('version').textContent = 'v' + chrome.runtime.getManifest().version;
  $('options').addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('shortcuts').addEventListener('click', openShortcuts);
  const sc = await shortcutText();
  $('shortcut').textContent = sc || 'nessuna scorciatoia';

  let settings = await load();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const pageUrl = (tab && tab.url) || '';

  function renderCurrent() {
    const site = siteOf(pageUrl);
    const converted = convertUrl(pageUrl, settings);
    $('site').textContent = site ? SITES[site].label + (settings.sites[site].enabled ? '' : ' — disattivato') : 'Nessun sito supportato';
    $('out').textContent = converted || 'Questa pagina non è un post supportato.';
    $('out').classList.toggle('empty', !converted);
    $('copy').disabled = !converted;
    return converted;
  }

  $('copy').addEventListener('click', async () => {
    const converted = renderCurrent();
    if (!converted) return;
    try {
      await navigator.clipboard.writeText(converted);
      $('status').textContent = '> copiato negli appunti';
      $('status').className = 'small status ok';
    } catch (err) {
      $('status').textContent = '> errore: ' + err.message;
      $('status').className = 'small status err';
    }
  });

  function renderSites() {
    const box = $('sites');
    box.textContent = '';
    for (const id of SITE_IDS) {
      const row = document.createElement('label');
      row.className = 'site-row';
      row.innerHTML = `${icon(id)}<span class="name">${SITES[id].label}<br><span class="target"></span></span>
        <span class="switch"><input type="checkbox"><span></span></span>`;
      row.querySelector('.target').textContent = '→ ' + settings.sites[id].target;
      const input = row.querySelector('input');
      input.checked = settings.sites[id].enabled;
      input.setAttribute('aria-label', SITES[id].label);
      input.addEventListener('change', async () => {
        settings.sites[id].enabled = input.checked;
        await save(settings);
        renderCurrent();
      });
      box.appendChild(row);
    }
  }

  renderCurrent();
  renderSites();
})();
