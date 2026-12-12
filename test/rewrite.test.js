'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { rewriteText, convertUrl, normalizeSettings, defaultSettings, siteOf } = require('../src/rewrite.js');

const r = (s, settings) => rewriteText(s, settings);
const withX = (target) => ({ sites: { x: { target } } });

// ---------------------------------------------------------------- settings

test('defaults: every site on, first target, empty-selection copy on', () => {
  const d = defaultSettings();
  assert.deepEqual(d.sites.x, { enabled: true, target: 'vxtwitter.com' });
  assert.deepEqual(d.sites.tiktok, { enabled: true, target: 'tnktok.com' });
  assert.deepEqual(d.sites.reddit, { enabled: true, target: 'vxreddit.com' });
  assert.deepEqual(d.sites.bluesky, { enabled: true, target: 'bskye.app' });
  assert.deepEqual(d.sites.instagram, { enabled: true, target: 'uuinstagram.com' });
  assert.equal(d.copyPageWhenNothingSelected, true);
});

test('normalizeSettings: junk, unknown targets, v0.1 migration', () => {
  assert.deepEqual(normalizeSettings(null), defaultSettings());
  assert.deepEqual(normalizeSettings('x'), defaultSettings());
  assert.equal(normalizeSettings({ sites: { x: { target: 'evil.example' } } }).sites.x.target, 'vxtwitter.com');
  assert.equal(normalizeSettings({ target: 'fixupx.com' }).sites.x.target, 'fixupx.com');
  assert.equal(normalizeSettings({ sites: { reddit: { enabled: false } } }).sites.reddit.enabled, false);
  assert.equal(normalizeSettings({ copyPageWhenNothingSelected: false }).copyPageWhenNothingSelected, false);
});

test('disabled site is left alone', () => {
  const s = { sites: { tiktok: { enabled: false } } };
  assert.equal(r('https://www.tiktok.com/@a/video/12345678', s), 'https://www.tiktok.com/@a/video/12345678');
  assert.equal(r('https://x.com/a/status/1', s), 'https://vxtwitter.com/a/status/1');
});

// ---------------------------------------------------------------- X

test('X: hosts and targets', () => {
  for (const u of [
    'https://x.com/jack/status/20',
    'https://twitter.com/jack/status/20',
    'https://www.x.com/jack/status/20',
    'https://mobile.twitter.com/jack/status/20',
    'http://twitter.com/jack/status/20',
    'x.com/jack/status/20',
    'HTTPS://X.COM/jack/status/20',
  ]) {
    assert.equal(r(u), 'https://vxtwitter.com/jack/status/20', u);
    assert.equal(r(u, withX('fixupx.com')), 'https://fixupx.com/jack/status/20', u);
  }
});

test('X: query, fragment, trailing slash, media suffix', () => {
  assert.equal(r('https://x.com/IzayoiBlake/status/2131271619935125554?s=20'), 'https://vxtwitter.com/IzayoiBlake/status/2131271619935125554');
  assert.equal(r('https://x.com/a/status/1#m'), 'https://vxtwitter.com/a/status/1');
  assert.equal(r('https://x.com/a/status/1/'), 'https://vxtwitter.com/a/status/1');
  assert.equal(r('https://x.com/a/status/1/photo/2'), 'https://vxtwitter.com/a/status/1/photo/2');
});

// ---------------------------------------------------------------- TikTok

test('TikTok: video and short links', () => {
  assert.equal(
    r('https://www.tiktok.com/@illit_official/video/7711967551223532801?is_from_webapp=1&sender_device=pc'),
    'https://www.tnktok.com/@illit_official/video/7711967551223532801'
  );
  assert.equal(r('tiktok.com/@a.b-c/video/12345678'), 'https://www.tnktok.com/@a.b-c/video/12345678');
  assert.equal(r('https://vm.tiktok.com/ZN8aUY3HA/'), 'https://tnktok.com/t/ZN8aUY3HA/');
  assert.equal(r('https://vt.tiktok.com/ZSsC1nKnb'), 'https://tnktok.com/t/ZSsC1nKnb/');
  assert.equal(r('https://www.tiktok.com/t/ZPNNqt3cN/'), 'https://tnktok.com/t/ZPNNqt3cN/');
});

test('TikTok: non-post pages untouched', () => {
  for (const s of ['https://www.tiktok.com/@tiktok', 'https://www.tiktok.com/foryou', 'https://www.tnktok.com/@a/video/12345678']) {
    assert.equal(r(s), s, s);
  }
});

// ---------------------------------------------------------------- Reddit

test('Reddit: posts, comments, share links, redd.it', () => {
  const cases = [
    ['https://www.reddit.com/r/pics/comments/1yhs2p0/oc_i_grew_a_giant_sequoia_tree/', 'https://vxreddit.com/r/pics/comments/1yhs2p0/oc_i_grew_a_giant_sequoia_tree'],
    ['https://old.reddit.com/r/pics/comments/1yhs2p0/', 'https://vxreddit.com/r/pics/comments/1yhs2p0'],
    ['https://reddit.com/r/pics/comments/1yhs2p0/title/abc1234/?context=3', 'https://vxreddit.com/r/pics/comments/1yhs2p0/title/abc1234'],
    ['https://www.reddit.com/r/RedditSafety/s/pxGYkcTR4U', 'https://vxreddit.com/r/RedditSafety/s/pxGYkcTR4U'],
    ['https://www.reddit.com/comments/1yhs2p0', 'https://vxreddit.com/comments/1yhs2p0'],
    ['https://www.reddit.com/user/someone/comments/1abcd2/my_post/', 'https://vxreddit.com/user/someone/comments/1abcd2/my_post'],
    ['https://redd.it/1yhs2p0', 'https://vxreddit.com/1yhs2p0'],
    ['https://www.reddit.com/r/pics/comments/1yhs2p0/title/?utm_source=share&utm_medium=web', 'https://vxreddit.com/r/pics/comments/1yhs2p0/title'],
  ];
  for (const [i, o] of cases) assert.equal(r(i), o, i);
});

test('Reddit: non-post pages and media hosts untouched', () => {
  for (const s of [
    'https://www.reddit.com/r/pics/',
    'https://www.reddit.com/user/someone',
    'https://i.redd.it/abcdef123.jpg',
    'https://v.redd.it/abcdef123',
    'https://vxreddit.com/r/pics/comments/1yhs2p0/title/',
  ]) {
    assert.equal(r(s), s, s);
  }
});

// ---------------------------------------------------------------- Bluesky

test('Bluesky: handles and DIDs', () => {
  assert.equal(r('https://bsky.app/profile/bsky.app/post/3n4dlnvtgi22g'), 'https://bskye.app/profile/bsky.app/post/3n4dlnvtgi22g');
  assert.equal(
    r('https://bsky.app/profile/did:plc:z72i7hdynmk6r22z27h6tvur/post/3n22yg6lg2k2f'),
    'https://bskye.app/profile/did:plc:z72i7hdynmk6r22z27h6tvur/post/3n22yg6lg2k2f'
  );
  assert.equal(
    r('https://bsky.app/profile/bsky.app/post/3n4dlnvtgi22g', { sites: { bluesky: { target: 'fxbsky.app' } } }),
    'https://fxbsky.app/profile/bsky.app/post/3n4dlnvtgi22g'
  );
  for (const s of ['https://bsky.app/profile/bsky.app', 'https://fxbsky.app/profile/bsky.app/post/3n4dlnvtgi22g', 'https://bskye.app/profile/a.b/post/3n4dlnvtgi22g']) {
    assert.equal(r(s), s, s);
  }
});

// ---------------------------------------------------------------- Instagram

test('Instagram: post, reel, reels, username form', () => {
  assert.equal(r('https://www.instagram.com/p/DfsuCkihbjT/?igsh=abc'), 'https://www.uuinstagram.com/p/DfsuCkihbjT/');
  assert.equal(r('https://www.instagram.com/reel/DgIq7HLDxrZ/'), 'https://www.uuinstagram.com/reel/DgIq7HLDxrZ/');
  assert.equal(r('https://instagram.com/reels/DgIq7HLDxrZ'), 'https://www.uuinstagram.com/reels/DgIq7HLDxrZ/');
  assert.equal(r('https://www.instagram.com/ontariondp/reel/DgIq7HLDxrZ/'), 'https://www.uuinstagram.com/reel/DgIq7HLDxrZ/');
  for (const s of ['https://www.instagram.com/natgeo/', 'https://www.uuinstagram.com/p/DfsuCkihbjT/', 'https://www.ddinstagram.com/p/DfsuCkihbjT/']) {
    assert.equal(r(s), s, s);
  }
});

// ---------------------------------------------------------------- general

test('links inside longer text, multiple sites, punctuation', () => {
  assert.equal(
    r('Look: https://x.com/a/status/1?s=20, (https://redd.it/abc12) and https://vm.tiktok.com/ZN8aUY3HA. Wow!'),
    'Look: https://vxtwitter.com/a/status/1, (https://vxreddit.com/abc12) and https://tnktok.com/t/ZN8aUY3HA/. Wow!'
  );
  assert.equal(r('is this x.com/a/status/1?'), 'is this https://vxtwitter.com/a/status/1?');
  assert.equal(r('line1\nhttps://x.com/a/status/1\nline3'), 'line1\nhttps://vxtwitter.com/a/status/1\nline3');
});

test('already converted links are untouched (idempotent)', () => {
  for (const u of [
    'https://fixupx.com/a/status/1',
    'https://fxtwitter.com/a/status/1',
    'https://vxtwitter.com/a/status/1',
    'https://fixvx.com/a/status/1',
    'https://d.fxtwitter.com/a/status/1',
  ]) {
    assert.equal(r(u), u);
  }
  const text = 'https://x.com/a/status/1 https://www.reddit.com/r/a/comments/abc12/t/ https://bsky.app/profile/a.b/post/3n4dlnvtgi22g';
  const once = r(text);
  assert.equal(r(once), once);
});

test('unsupported links and text are untouched', () => {
  for (const s of [
    'https://x.com/jack',
    'https://x.com/a/status/1/analytics',
    'https://notx.com/a/status/1',
    'https://example.com/?u=x.com/a/status/1',
    'https://example.com/?u=https://x.com/a/status/1',
    'https://example.com/r?a=1&u=https%3A//x.com/a/status/1',
    'https://youtube.com/watch?v=abc',
    'user@x.com/a/status/1',
    'plain text',
    '',
  ]) {
    assert.equal(r(s), s, s);
  }
});

test('convertUrl: whole-URL only', () => {
  assert.equal(convertUrl('https://x.com/a/status/1?s=20'), 'https://vxtwitter.com/a/status/1');
  assert.equal(convertUrl('  https://vm.tiktok.com/ZN8aUY3HA  '), 'https://tnktok.com/t/ZN8aUY3HA/');
  assert.equal(convertUrl('https://x.com/a'), null);
  assert.equal(convertUrl('https://vxtwitter.com/a/status/1'), null);
  assert.equal(convertUrl('see https://x.com/a/status/1'), null);
  assert.equal(convertUrl(undefined), null);
});

test('siteOf', () => {
  assert.equal(siteOf('https://x.com/a/status/1'), 'x');
  assert.equal(siteOf('https://redd.it/abc12'), 'reddit');
  assert.equal(siteOf('https://www.instagram.com/p/DfsuCkihbjT/'), 'instagram');
  assert.equal(siteOf('https://example.com'), null);
});

test('regex state does not leak between calls', () => {
  for (let i = 0; i < 3; i++) assert.equal(r('https://x.com/a/status/1'), 'https://vxtwitter.com/a/status/1');
});
