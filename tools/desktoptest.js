/* 桌面版實測：用 Electron 開 desktop/，透過 CDP 在遊戲裡按「開設主機」，
   確認區網大廳收得到自己的廣播、瀏覽器可以從區網 IP 打開遊戲、關閉主機後埠號釋放。
   用法：node tools/desktoptest.js [截圖資料夾] */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] ? path.resolve(process.argv[2]) : null;
const DBG = 9441;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const EXE = [path.join(ROOT, 'desktop', 'electron', 'electron.exe'),
  path.join(ROOT, '..', '..', 'Code', 'vrchat', 'app', 'node_modules', 'electron', 'dist', 'electron.exe')].find(p => fs.existsSync(p));

(async () => {
  if (!EXE) throw new Error('找不到 electron.exe');
  const env = Object.assign({}, process.env, { LD_MULTI: '1' });
  delete env.ELECTRON_RUN_AS_NODE;
  const app = spawn(EXE, [path.join(ROOT, 'desktop'), '--remote-debugging-port=' + DBG], { env, stdio: 'ignore' });
  let ok = false;
  try {
    let target = null;
    for (let i = 0; i < 60 && !target; i++) {
      await sleep(300);
      try { const l = await (await fetch('http://127.0.0.1:' + DBG + '/json')).json(); target = l.find(t => t.type === 'page' && /index\.html/.test(t.url)); } catch (e) { }
    }
    if (!target) throw new Error('Electron 視窗沒有出現');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    let id = 0; const pend = new Map(), errors = [];
    ws.onmessage = m => {
      const d = JSON.parse(m.data);
      if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
      if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception ? d.params.exceptionDetails.exception.description : d.params.exceptionDetails.text);
    };
    const send = (method, params) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
    const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description); return r.result.result.value; };
    const shot = async n => { if (!OUT) return; fs.mkdirSync(OUT, { recursive: true }); const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, n + '.png'), Buffer.from(r.result.data, 'base64')); console.log('  截圖 ' + n); };
    await send('Runtime.enable');
    await sleep(1500);

    console.log('LDHost：' + await ev('typeof window.LDHost + " / desktop=" + (window.LDHost && window.LDHost.desktop)'));
    await ev("LDApp.show('lobby')"); await sleep(600);
    await ev("Array.prototype.filter.call(document.querySelectorAll('.lb-host .btn'),function(b){return b.textContent==='開設主機'})[0].click()");
    let st = null;
    for (let i = 0; i < 30; i++) { await sleep(300); st = await ev("({on:!!document.querySelector('.lb-host.on'),chat:!!document.querySelector('.lb-chat'),urls:Array.prototype.map.call(document.querySelectorAll('.lb-url'),function(u){return u.textContent;})})"); if (st.on && st.chat) break; }
    console.log('開主機：' + JSON.stringify(st));
    if (!st.on || !st.chat) throw new Error('遊戲內開主機失敗');
    await shot('60-desktop-hosting');

    // 區網大廳要收得到自己的廣播
    const lan = await ev("new Promise(function(res){var t0=Date.now();(function w(){LDHost.lan().then(function(l){if(l.hosts.some(function(x){return x.self;})||Date.now()-t0>8000)return res(l);setTimeout(w,500);});})();})");
    console.log('區網大廳：' + JSON.stringify(lan));
    const self = lan.hosts.find(x => x.self);
    if (!self) throw new Error('區網大廳沒有收到自己的廣播');

    // 朋友用瀏覽器從區網 IP 開
    const url = st.urls[0];
    const html = await (await fetch(url + '/')).text();
    if (!/龍德幻境/.test(html)) throw new Error('從 ' + url + ' 拿不到遊戲網頁');
    const info = await (await fetch(url + '/info')).json();
    console.log('從區網 IP 連入 OK：' + url + ' → ' + JSON.stringify(info));

    // 關主機
    await ev("Array.prototype.filter.call(document.querySelectorAll('.lb-host .btn'),function(b){return b.textContent==='關閉主機'})[0].click()");
    await sleep(1200);
    const off = await ev("({on:!!document.querySelector('.lb-host.on')})");
    let refused = false;
    try { await fetch(url + '/info', { signal: AbortSignal.timeout(2000) }); } catch (e) { refused = true; }
    console.log('關主機：' + JSON.stringify(off) + '，埠號已釋放：' + refused);
    if (off.on || !refused) throw new Error('關主機失敗');
    await shot('61-desktop-closed');
    if (errors.length) throw new Error('頁面錯誤：' + errors.join(' | '));
    ws.close();
    ok = true;
  } finally {
    app.kill();
  }
  console.log(ok ? 'OK' : 'FAILED');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e.message || e); process.exit(1); });
