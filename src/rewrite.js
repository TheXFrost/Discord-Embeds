// Pure link-rewriting logic. Shared by the isolated content script, the
// service worker, the popup/options pages and the Node unit tests.
// No network access, no DOM access.
//
// NOTE: never list this file in more than one content_scripts entry. Chrome
// injects a given file only once per frame, even across worlds, so a second
// entry would silently run without it.
(function (root) {
  'use strict';

  // Prefix shared by every rule. The look-behinds stop matches inside other
  // hosts (the "twitter.com" in "vxtwitter.com", so converted links are left
  // alone) and inside other URLs' query strings (?u=https://x.com/...).
  const PRE = String.raw`(?:(?<![\w.\/@=?&%-])https?:\/\/|(?<![\w.\/@=?&%:-]))`;
  // End of the path: reject longer paths such as /status/1/analytics.
  const END = String.raw`\/?(?![\w\/-])`;
  // Query/fragment: consumed (and dropped) but never ends in sentence
  // punctuation, so "see x.com/a/status/1." keeps its full stop.
  const QUERY = String.raw`(?:[?#][^\s<>"'\x60()\[\]]*[^\s<>"'\x60()\[\].,;:!?])?`;
  const re = (body) => new RegExp(PRE + body + END + QUERY, 'gi');

  // Embed services, checked on 2026-12-12 with a Discordbot user agent
  // (server responses only, not Discord's rendering). The first target of
  // each site is its default; the "consigliato" ones serve classic og:image /
  // og:video tags, FxEmbed ones deliver media through ActivityPub instead.
  const SITES = Object.freeze({
    x: {
      label: 'X / Twitter',
      targets: {
        'vxtwitter.com': 'vxtwitter.com — consigliato',
        'fixupx.com': 'fixupx.com — FxEmbed',
        'fxtwitter.com': 'fxtwitter.com — FxEmbed',
      },
      rules: [
        {
          re: re(String.raw`(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{1,25})(\/(?:photo|video)\/\d{1,2})?`),
          out: (t, user, id, media) => `https://${t}/${user}/status/${id}${media || ''}`,
        },
      ],
    },
    tiktok: {
      label: 'TikTok',
      targets: { 'tnktok.com': 'tnktok.com — fxTikTok' },
      rules: [
        {
          re: re(String.raw`(?:(?:www|m)\.)?tiktok\.com\/(@[\w.-]{1,40})\/video\/(\d{5,25})`),
          out: (t, user, id) => `https://www.${t}/${user}/video/${id}`,
        },
        {
          // Short links: vm.tiktok.com/CODE, vt.tiktok.com/CODE, tiktok.com/t/CODE
          re: re(String.raw`(?:(?:vm|vt)\.tiktok\.com\/|(?:(?:www|m)\.)?tiktok\.com\/t\/)([A-Za-z0-9]{5,20})`),
          out: (t, code) => `https://${t}/t/${code}/`,
        },
      ],
    },
    reddit: {
      label: 'Reddit',
      targets: { 'vxreddit.com': 'vxreddit.com' },
      rules: [
        {
          // /r/<sub>/comments/<id>[/<slug>[/<comment>]], /user/<u>/comments/...,
          // /r/<sub>/s/<share code>, /comments/<id>[/<slug>]
          re: re(
            String.raw`(?:(?:www|old|new|np|m)\.)?reddit\.com(\/(?:(?:r|u|user)\/[\w-]{1,30}\/(?:comments\/[a-z0-9]{2,12}(?:\/[\w%-]+)?(?:\/[a-z0-9]{2,12})?|s\/[A-Za-z0-9]{4,20})|comments\/[a-z0-9]{2,12}(?:\/[\w%-]+)?))`
          ),
          out: (t, path) => `https://${t}${path}`,
        },
        {
          re: re(String.raw`redd\.it\/([a-z0-9]{2,12})`),
          out: (t, id) => `https://${t}/${id}`,
        },
      ],
    },
    bluesky: {
      label: 'Bluesky',
      targets: {
        'bskye.app': 'bskye.app — consigliato',
        'fxbsky.app': 'fxbsky.app — FxEmbed',
      },
      rules: [
        {
          re: re(String.raw`(?:www\.)?bsky\.app\/profile\/([\w.:-]{3,253})\/post\/([a-z0-9]{8,16})`),
          out: (t, handle, rkey) => `https://${t}/profile/${handle}/post/${rkey}`,
        },
      ],
    },
    instagram: {
      label: 'Instagram',
      targets: { 'uuinstagram.com': 'uuinstagram.com — InstaFix, instabile' },
      rules: [
        {
          // /p/<id>, /reel/<id>, /reels/<id>, also /<username>/p|reel/<id>
          re: re(String.raw`(?:(?:www|m)\.)?instagram\.com\/(?:[\w.]{1,30}\/)?(p|reels?)\/([\w-]{5,40})`),
          out: (t, kind, id) => `https://www.${t}/${kind}/${id}/`,
        },
      ],
    },
  });

  const SITE_IDS = Object.freeze(Object.keys(SITES));

  function defaultSettings() {
    const sites = {};
    for (const id of SITE_IDS) sites[id] = { enabled: true, target: Object.keys(SITES[id].targets)[0] };
    return { sites, copyPageWhenNothingSelected: true };
  }

  // Accepts anything (stored settings, partial objects, the v0.1 "target"
  // string) and returns a complete, valid settings object.
  function normalizeSettings(input) {
    const out = defaultSettings();
    if (!input || typeof input !== 'object') return out;
    // v0.1 stored only the X target as { target: '...' }.
    if (typeof input.target === 'string' && SITES.x.targets[input.target]) out.sites.x.target = input.target;
    const sites = input.sites && typeof input.sites === 'object' ? input.sites : {};
    for (const id of SITE_IDS) {
      const s = sites[id];
      if (!s || typeof s !== 'object') continue;
      if (typeof s.enabled === 'boolean') out.sites[id].enabled = s.enabled;
      if (typeof s.target === 'string' && SITES[id].targets[s.target]) out.sites[id].target = s.target;
    }
    if (typeof input.copyPageWhenNothingSelected === 'boolean') {
      out.copyPageWhenNothingSelected = input.copyPageWhenNothingSelected;
    }
    return out;
  }

  // Rewrite every supported link inside `text`; everything else is unchanged.
  function rewriteText(text, settings) {
    if (typeof text !== 'string' || text.length === 0) return text;
    const s = normalizeSettings(settings);
    let out = text;
    for (const id of SITE_IDS) {
      const site = s.sites[id];
      if (!site.enabled) continue;
      for (const rule of SITES[id].rules) {
        rule.re.lastIndex = 0;
        out = out.replace(rule.re, (_m, ...groups) => rule.out(site.target, ...groups.slice(0, -2)));
      }
    }
    return out;
  }

  // Convert a single URL. Returns null if it is not a supported post link.
  function convertUrl(url, settings) {
    if (typeof url !== 'string') return null;
    const trimmed = url.trim();
    if (!trimmed || /\s/.test(trimmed)) return null;
    const out = rewriteText(trimmed, settings);
    if (out === trimmed) return null;
    // Only accept a whole-string match, not a link buried in other text.
    return /^https:\/\/\S+$/.test(out) && !/\s/.test(out) ? out : null;
  }

  // Which site a URL belongs to (or null). Used for UI labels.
  function siteOf(url) {
    if (typeof url !== 'string') return null;
    for (const id of SITE_IDS) {
      const only = { sites: { [id]: { enabled: true } } };
      for (const other of SITE_IDS) if (other !== id) only.sites[other] = { enabled: false };
      if (convertUrl(url, only)) return id;
    }
    return null;
  }

  const api = Object.freeze({ SITES, SITE_IDS, defaultSettings, normalizeSettings, rewriteText, convertUrl, siteOf });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.DiscordEmbedRewrite = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
