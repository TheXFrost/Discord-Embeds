// Drive the test Chrome over CDP: real Ctrl+C (browser copy command) and read
// the system clipboard. Usage: node cdp.js <scenario.json>
const { execFileSync } = require('child_process');
const fs = require('fs');

const PORT = 9333;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readClipboard = () =>
  execFileSync('powershell', ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-Clipboard -Raw'], { encoding: 'utf8' }).replace(/\r?\n$/, '');
const setClipboard = (t) =>
  execFileSync('powershell', ['-NoProfile', '-Command', `Set-Clipboard -Value '${t.replace(/'/g, "''")}'`]);

async function connect(targetFilter) {
  const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
  const t = list.find(targetFilter);
  if (!t) throw new Error('target not found');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) =>
    new Promise((ok, no) => {
      const i = ++id;
      pending.set(i, (msg) => (msg.error ? no(new Error(method + ': ' + msg.error.message)) : ok(msg.result)));
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  return { ws, send, events };
}

async function main() {
  const scenario = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^﻿/, ''));
  const page = await connect((t) => t.type === 'page' && !t.url.startsWith('devtools'));
  const { send } = page;
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description));
    return r.result.value;
  };
  const key = async (opts) => {
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...opts });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...opts, commands: undefined });
  };
  const ctrlC = () => key({ modifiers: 2, key: 'c', code: 'KeyC', windowsVirtualKeyCode: 67, commands: ['copy'] });

  const results = [];
  for (const step of scenario) {
    if (step.navigate) {
      await send('Page.navigate', { url: step.navigate });
      await sleep(step.wait || 2500);
      continue;
    }
    if (step.click) {
      // step.click: expression returning {x, y} of the element to click.
      const pos = await evaluate(step.click);
      if (!pos || typeof pos.x !== 'number') { results.push({ click: step.click.slice(0, 60), error: 'element not found' }); continue; }
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
      }
      await sleep(step.wait || 800);
      continue;
    }
    if (step.clickCopy) {
      setClipboard('__SENTINEL__');
      const pos = await evaluate(step.clickCopy);
      if (!pos || typeof pos.x !== 'number') { results.push({ case: step.case, error: 'element not found' }); continue; }
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: pos.x, y: pos.y, button: 'left', clickCount: 1 });
      }
      await sleep(800);
      const clip = readClipboard();
      results.push({ case: step.case, clipboard: clip, expect: step.expect, ok: clip === step.expect });
      continue;
    }
    if (step.eval) { results.push({ eval: step.eval.slice(0, 60), value: await evaluate(step.eval) }); continue; }
    if (step.copy) {
      setClipboard('__SENTINEL__');
      if (step.select) await evaluate(step.select);
      if (step.run) {
        try { await evaluate(step.run); } catch (e) { results.push({ case: step.copy, error: String(e).slice(0, 200) }); continue; }
      } else {
        await ctrlC();
      }
      await sleep(400);
      const clip = readClipboard();
      results.push({ case: step.copy, clipboard: clip, expect: step.expect, ok: step.expect === undefined ? null : clip === step.expect });
    }
  }
  console.log(JSON.stringify(results, null, 1));
  page.ws.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
