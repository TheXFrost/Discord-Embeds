# Discord Embed Links

Chrome/Opera (Manifest V3) extension that rewrites copied social links to embed-friendly domains,
so they show a rich preview in Discord. Not affiliated with Discord or any of the sites below.

## Quick install (English)

1. Download `discord-embed-links-vX.Y.Z.zip` from this repository's **Releases** page.
2. Extract it into a folder you won't delete (e.g. `Documents\Discord Embed Links`).
3. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the
   `discord-embed-links` folder.
4. To update: replace the contents of the same folder with the new ZIP and press the reload icon
   on the extension's card.

Full instructions: [INSTALL.txt](INSTALL.txt).

## Installazione rapida (Italiano)

1. Scarica `discord-embed-links-vX.Y.Z.zip` dalla pagina **Releases** di questo repository.
2. Estrailo in una cartella che non cancellerai (es. `Documenti\Discord Embed Links`).
3. Apri `chrome://extensions`, attiva **Modalità sviluppatore**, clicca
   **Carica estensione non pacchettizzata** e scegli la cartella `discord-embed-links`.
4. Per aggiornare: sostituisci il contenuto della stessa cartella con il nuovo ZIP e premi
   l'icona di ricarica sulla scheda dell'estensione.

Istruzioni complete: [INSTALLA.txt](INSTALLA.txt).

| Site | Example | Default service | Other choices |
|---|---|---|---|
| X / Twitter | `x.com/user/status/123?s=20` → `https://vxtwitter.com/user/status/123` | vxtwitter.com | fixupx.com, fxtwitter.com |
| TikTok | `tiktok.com/@user/video/123` → `https://www.tnktok.com/@user/video/123`; `vm.tiktok.com/CODE` → `https://tnktok.com/t/CODE/` | tnktok.com | — |
| Reddit | `reddit.com/r/sub/comments/id/slug/` → `https://vxreddit.com/r/sub/comments/id/slug`; `/r/sub/s/CODE`, `redd.it/id` too | vxreddit.com | — |
| Bluesky | `bsky.app/profile/h/post/rkey` → `https://bskye.app/profile/h/post/rkey` | bskye.app | fxbsky.app |
| Instagram | `instagram.com/reel/ID/` → `https://www.uuinstagram.com/reel/ID/` | uuinstagram.com (unstable) | — |

Each site can be switched off and its service changed in the settings (popup → Impostazioni).
Tracking parameters are dropped. Already converted links, non-post pages and other sites are left
alone. Everything runs locally; the extension makes no network requests and never reads the clipboard.

## What gets rewritten

| Copy method | Behaviour |
|---|---|
| Ctrl/Cmd+C on selected text, on any web page | Rewritten automatically (every supported link in the selection) |
| A site's own "Copy link" button (X, TikTok, Reddit, Bluesky, Instagram) | Rewritten automatically |
| Ctrl/Cmd+C with nothing selected on a supported post page | Copies the page's embed link (option, on by default) |
| Chrome's right-click "Copy link address" | Not interceptable. Use **Copia link embed (Discord)** in the same menu |
| Address bar | Not interceptable. Use **Alt+Shift+L**, the popup, or Ctrl+C with nothing selected on the page |
| chrome:// pages, Chrome Web Store, PDF viewer | Extensions cannot run there |

The toolbar badge flashes **OK** after a conversion.

## Install / update (unpacked)

1. Open `chrome://extensions` (Opera: `opera://extensions`) and turn on **Developer mode**.
2. **Load unpacked** and pick this folder, or press the reload icon on the existing card.
3. Check the shortcut at `chrome://extensions/shortcuts` (or popup → Scorciatoie). The default is
   **Alt+Shift+L**. An installation that already had Alt+Shift+C may keep it: change it there.

Requires Chrome 116 or later.

## Permissions

| Permission | Why |
|---|---|
| Site access to all sites | The Ctrl+C listener must run on any page where you select a link. It only looks at the selection when you copy. |
| `clipboardWrite` | Write the converted link from the menu item, shortcut and popup |
| `contextMenus`, `offscreen`, `scripting`, `storage` | Menu items, clipboard fallback for older Chrome, injection into tabs open before install, settings |

## Troubleshooting

- After installing or reloading, the extension injects itself into open tabs; if a tab still copies
  unconverted links, reload it.
- Site access must be "On all sites" (extension details page), not "On click".
- Errors appear on the extension's card in `chrome://extensions` (**Errors**).

## Tests

```powershell
node --test test/rewrite.test.js
```

```powershell
powershell -ExecutionPolicy Bypass -File test\e2e\run-e2e.ps1
```

The second runs real copy tests in a throwaway Chrome profile (Ctrl+C through Chrome's copy command,
page clipboard writes, X's real "Copia link" button) and checks the Windows clipboard. It overwrites
your clipboard. `test/copy-page.html` is the local test page it uses.

## Release

```powershell
powershell -ExecutionPolicy Bypass -File tools\build-release.ps1
```

Creates `dist\discord-embed-links-v<version>.zip` (extension files + `INSTALLA.txt`, no tests) to
attach to a GitHub release.

`manifest.json` contains a public `key`, which fixes the extension ID
(`dbadgimmokllpgnepoojdobclippphmd`) wherever the folder is loaded from. Remove the `key` line
before uploading to the Chrome Web Store, which assigns its own ID.

## Developer note

Never list the same script file in two `content_scripts` entries: Chrome injects a file only once per
frame, even across worlds, so the second entry runs without it. That is why `main-world.js` has no
dependencies and asks `content-copy.js` to do the rewriting through synchronous DOM events.
