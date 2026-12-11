/* 龍德幻境 — 桌面版外殼（Electron）
   - 視窗直接開 index.html，不需要另外開命令列視窗
   - 遊戲內「開設區網主機」：在這個程序裡跑 server.js（require 進來，不另開 CMD）
   - 區網大廳：聽 UDP 8378，收集其他主機每 2 秒發出的廣播
   啟動：雙擊遊戲資料夾裡的「龍德幻境.vbs」 */
'use strict';
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('path');
const os = require('os');
const dgram = require('dgram');

const ROOT = path.join(__dirname, '..');
const Server = require(path.join(ROOT, 'server.js'));

let win = null;

// ───────── 區網大廳（收廣播） ─────────
const found = new Map(); // key ip:port → { ...info, seen }
let ear = null;
function listenLan() {
  try {
    ear = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    ear.on('error', () => { try { ear.close(); } catch (e) { } ear = null; });
    ear.on('message', (buf, rinfo) => {
      let d; try { d = JSON.parse(buf.toString('utf8')); } catch (e) { return; }
      if (!d || d.g !== 'longde' || !(d.port > 0)) return;
      const ip = rinfo.address; // 以實際來源為準，避免多網卡時填錯
      const key = d.hid ? String(d.hid) + ':' + d.port : ip + ':' + d.port;
      const old = found.get(key);
      found.set(key, {
        ip: old && old.seen > Date.now() - 7000 ? old.ip : ip, // 同一台有多張網卡：沿用第一個收到的位址
        port: d.port | 0, name: String(d.name || ip).slice(0, 16),
        rooms: d.rooms | 0, open: d.open | 0, players: d.players | 0, online: d.online | 0, seen: Date.now()
      });
    });
    ear.bind(Server.BEACON_PORT);
  } catch (e) { ear = null; }
}
function lanList() {
  const now = Date.now(), mine = Server.status(), myIps = new Set(['127.0.0.1'].concat(Server.lanAddrs().map(a => a.ip)));
  const out = [];
  found.forEach((v, k) => {
    if (now - v.seen > 7000) { found.delete(k); return; }
    out.push(Object.assign({ self: mine.running && v.port === mine.port && myIps.has(v.ip) }, v));
  });
  out.sort((a, b) => (b.self - a.self) || a.name.localeCompare(b.name));
  return { listening: !!ear, hosts: out };
}

// ───────── IPC ─────────
ipcMain.handle('host:start', async (e, o) => {
  o = o || {};
  try {
    const r = await Server.start({ port: +o.port || 8377, tries: 10, name: o.name || os.hostname(), quiet: true });
    return { ok: true, port: r.port, addrs: r.addrs };
  } catch (err) {
    return { ok: false, err: err.message || String(err) };
  }
});
ipcMain.handle('host:stop', async () => { await Server.stop(); return { ok: true }; });
ipcMain.handle('host:status', () => Server.status());
ipcMain.handle('lan:list', () => lanList());
ipcMain.handle('open:url', (e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });

// ───────── 視窗 ─────────
function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1100, minHeight: 640,
    backgroundColor: '#0b0920', title: '龍德幻境', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.loadFile(path.join(ROOT, 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (input.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
    else if (input.key === 'F5') { win.webContents.reload(); e.preventDefault(); }
  });
  // 外部連結用系統瀏覽器開
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.on('closed', () => { win = null; });
}

if (!app.requestSingleInstanceLock({ k: 'longde' }) && !process.env.LD_MULTI) {
  // 已經開著了：把舊視窗叫到前面（設 LD_MULTI=1 可以同一台開兩個測試）
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { listenLan(); createWindow(); });
  app.on('window-all-closed', async () => {
    try { await Server.stop(); } catch (e) { }
    if (ear) try { ear.close(); } catch (e) { }
    app.quit();
  });
}
