/* 龍德幻境 — 連線對戰伺服器（不需要安裝任何套件）
   用法：node server.js [埠號=8377]
   也可以被桌面版（desktop/main.js）直接載入：require('./server.js').start({ port, name })
   功能：提供遊戲網頁、房間配對（1v1 / 2v2）、聊天、區網廣播（UDP 8378）、以伺服器為準的對戰結算、空位由電腦補上。 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const dgram = require('dgram');

const C = require('./js/cards.js');
const E = require('./js/engine.js');
const AI = require('./js/ai.js');

const ROOT = __dirname;
const TURN_MS = 90 * 1000;
const AI_STEP_MS = +process.env.LD_AI_MS || 850; // 電腦每一步的間隔（測試時可調快）
const BEACON_PORT = 8378;                       // 區網大廳：主機每 2 秒廣播一次自己的位址
const IS_MAIN = require.main === module;
let QUIET = !IS_MAIN || process.argv.indexOf('--quiet') >= 0;
let PORT = 8377;
let HOST_NAME = os.hostname();
const HOST_ID = crypto.randomBytes(5).toString('hex'); // 多張網卡時，區網大廳靠這個合併成同一台

function log() { if (!QUIET) console.log.apply(console, arguments); }

// ───────── 靜態檔案 ─────────
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === '/info') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(beaconInfo()));
  }
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (file !== ROOT && file.indexOf(ROOT + path.sep) !== 0) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('找不到檔案'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ───────── 極簡 WebSocket ─────────
function wsSend(sock, obj) {
  if (!sock || sock.destroyed) return;
  const payload = Buffer.from(JSON.stringify(obj), 'utf8');
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x81, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  try { sock.write(Buffer.concat([head, payload])); } catch (e) { /* 連線已斷 */ }
}

let connSeq = 1;
const conns = new Set();
const rooms = new Map();

server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) { sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
  sock.setNoDelay(true);
  const conn = { id: connSeq++, sock: sock, name: '旅人', room: null, seat: -1, deck: null, back: 'arcane' };
  conns.add(conn);
  let buf = Buffer.alloc(0), frags = [];
  let closed = false;
  function close() {
    if (closed) return; closed = true;
    conns.delete(conn);
    try { onClose(conn); } catch (e) { console.error(e); }
    sock.destroy();
  }
  sock.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 262144) return close();
      const need = off + (masked ? 4 : 0) + len;
      if (buf.length < need) return;
      let payload = Buffer.from(buf.subarray(off + (masked ? 4 : 0), need));
      if (masked) { const m = buf.subarray(off, off + 4); for (let i = 0; i < payload.length; i++) payload[i] ^= m[i & 3]; }
      buf = buf.subarray(need);
      if (op === 8) return close();
      if (op === 9) { try { sock.write(Buffer.concat([Buffer.from([0x8a, payload.length]), payload])); } catch (e) { } continue; }
      if (op === 10) continue;
      frags.push(payload);
      if (!fin) continue;
      const text = Buffer.concat(frags).toString('utf8'); frags = [];
      let msg = null;
      try { msg = JSON.parse(text); } catch (e) { continue; }
      try { onMessage(conn, msg); } catch (e) { console.error('處理訊息時發生錯誤', e); wsSend(sock, { t: 'err', msg: '伺服器處理失敗' }); }
    }
  });
  sock.on('close', close);
  sock.on('error', close);
  wsSend(sock, { t: 'hello', id: conn.id });
  sendRooms(conn);
});

// ───────── 房間 ─────────
function roomInfo(r) {
  return {
    code: r.code, mode: r.mode, playing: !!r.state,
    host: r.host ? r.host.name : '',
    n: r.seats.filter(Boolean).length, max: r.seats.length, humans: humans(r).length
  };
}
function sendRooms(to) {
  const list = Array.from(rooms.values()).map(roomInfo);
  if (to) return wsSend(to.sock, { t: 'rooms', rooms: list });
  conns.forEach(c => { if (!c.room) wsSend(c.sock, { t: 'rooms', rooms: list }); });
}
function sendRoom(r) {
  r.seats.forEach(s => {
    if (!s || s.ai) return;
    wsSend(s.conn.sock, {
      t: 'room',
      room: {
        code: r.code, mode: r.mode, playing: !!r.state, you: s.conn.seat, isHost: r.host === s.conn,
        seats: r.seats.map(x => x ? { name: x.ai ? x.name : x.conn.name, ai: !!x.ai, level: x.level || 0, host: !x.ai && x.conn === r.host } : null)
      }
    });
  });
}
function humans(r) { return r.seats.filter(s => s && !s.ai).map(s => s.conn); }

// ───────── 聊天 ─────────
// 在房間（含對戰中）：送給同房的人；team=true 且是 2v2 時只送隊友。不在房間：送給大廳裡所有人。
function teamOf(r, seat) { return r.mode === '2v2' ? seat % 2 : seat; }
function chatTo(list, msg) { list.forEach(c => wsSend(c.sock, msg)); }
function roomSys(r, text) { chatTo(humans(r), { t: 'chat', sys: true, text: text, at: Date.now() }); }
function onChat(conn, m) {
  const text = String(m.text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 120);
  if (!text) return;
  const now = Date.now();
  conn.chatT = (conn.chatT || []).filter(t => now - t < 6000);
  if (conn.chatT.length >= 5) return wsSend(conn.sock, { t: 'err', msg: '講太快了，休息一下再說' });
  conn.chatT.push(now);
  const r = conn.room;
  const msg = { t: 'chat', from: conn.name, id: conn.id, text: text, at: now };
  if (!r) { msg.scope = 'lobby'; return chatTo(Array.from(conns).filter(c => !c.room), msg); }
  msg.seat = conn.seat;
  if (m.team && r.mode === '2v2') {
    msg.scope = 'team';
    const t = teamOf(r, conn.seat);
    return chatTo(humans(r).filter(c => teamOf(r, c.seat) === t), msg);
  }
  msg.scope = 'room';
  chatTo(humans(r), msg);
}

function newCode() {
  for (;;) {
    const c = String(1000 + Math.floor(Math.random() * 9000));
    if (!rooms.has(c)) return c;
  }
}
function setDeck(conn, msg) {
  const err = E.checkDeck(msg.deck);
  if (err) { wsSend(conn.sock, { t: 'err', msg: err }); return false; }
  conn.deck = msg.deck.map(c => ({ id: String(c.id), g: Math.max(1, Math.min(3, c.g | 0)) }));
  conn.back = typeof msg.back === 'string' ? msg.back.slice(0, 16) : 'arcane';
  return true;
}
function leaveRoom(conn) {
  const r = conn.room;
  if (!r) return;
  const seat = conn.seat;
  conn.room = null; conn.seat = -1;
  if (r.state && !r.state.over) {
    // 對戰中離開：改由電腦代打
    const p = r.state.players[seat];
    if (p) { p.isAI = true; p.name = p.name + '（離線）'; }
    r.seats[seat] = { ai: true, name: p ? p.name : '電腦', level: 2, temp: true };
  } else {
    r.seats[seat] = null;
  }
  const hs = humans(r);
  if (!hs.length) { destroyRoom(r); sendRooms(); return; }
  if (r.host === conn) r.host = hs[0];
  roomSys(r, conn.name + ' 離開了房間');
  sendRoom(r);
  if (r.state && !r.state.over) { pushGame(r, [{ e: 'msg', text: '有玩家離線，改由電腦代打' }]); tick(r); }
  sendRooms();
}
function destroyRoom(r) {
  clearTimeout(r.aiTimer); clearTimeout(r.turnTimer);
  rooms.delete(r.code);
  log('[房間 ' + r.code + '] 已關閉');
}
function onClose(conn) { leaveRoom(conn); }

// ───────── 對戰流程 ─────────
function pushGame(r, events) {
  const st = r.state;
  r.seats.forEach((s, i) => {
    if (!s || s.ai) return;
    const v = E.view(st, i);
    v.deadline = r.deadline ? Math.max(0, r.deadline - Date.now()) : 0;
    wsSend(s.conn.sock, { t: 'game', view: v, events: events });
  });
}
function startGame(r) {
  for (let i = 0; i < r.seats.length; i++) {
    if (!r.seats[i]) r.seats[i] = { ai: true, name: AI.randomName(), level: 2 };
  }
  const players = r.seats.map(s => s.ai
    ? { name: s.name, isAI: true, deck: AI.makeDeck(s.level || 2).cards }
    : { name: s.conn.name, deck: s.conn.deck, back: s.conn.back });
  r.state = E.create({ mode: r.mode, players: players });
  const boot = r.state.boot; delete r.state.boot;
  r.turnKey = -1; r.deadline = 0;
  log('[房間 ' + r.code + '] 對戰開始（' + r.mode + '）');
  sendRoom(r);
  armTimer(r);
  pushGame(r, boot);
  tick(r);
  sendRooms();
}
function armTimer(r) {
  const st = r.state;
  if (!st || st.over) return;
  if (r.turnKey === st.turnNo) return;
  r.turnKey = st.turnNo;
  clearTimeout(r.turnTimer);
  r.deadline = 0;
  if (st.players[st.turn].isAI) return;
  r.deadline = Date.now() + TURN_MS;
  const key = st.turnNo;
  r.turnTimer = setTimeout(() => {
    if (!r.state || r.state.over || r.state.turnNo !== key) return;
    const res = E.act(r.state, r.state.turn, { t: 'end' });
    if (res.ok) { res.events.unshift({ e: 'msg', text: '時間到，自動結束回合' }); armTimer(r); pushGame(r, res.events); tick(r); }
  }, TURN_MS);
}
function tick(r) {
  const st = r.state;
  if (!st) return;
  if (st.over) return finishGame(r);
  armTimer(r);
  clearTimeout(r.aiTimer);
  if (!st.players[st.turn].isAI) return;
  r.aiTimer = setTimeout(() => {
    if (!r.state || r.state.over) return;
    const seat = r.state.turn;
    if (!r.state.players[seat].isAI) return;
    r.aiCount = (r.aiTurnNo === r.state.turnNo ? r.aiCount : 0) + 1;
    r.aiTurnNo = r.state.turnNo;
    let a = r.aiCount > 40 ? { t: 'end' } : AI.choose(r.state, seat);
    let res = E.act(r.state, seat, a);
    if (!res.ok) res = E.act(r.state, seat, { t: 'end' });
    armTimer(r);
    pushGame(r, res.events);
    tick(r);
  }, AI_STEP_MS);
}
function finishGame(r) {
  clearTimeout(r.aiTimer); clearTimeout(r.turnTimer);
  log('[房間 ' + r.code + '] 對戰結束，勝方隊伍 ' + r.state.winner);
  r.state = null; r.deadline = 0;
  // 清掉離線後代打的電腦座位
  r.seats = r.seats.map(s => (s && s.temp) ? null : s);
  if (!humans(r).length) { destroyRoom(r); sendRooms(); return; }
  sendRoom(r);
  sendRooms();
}

// ───────── 訊息 ─────────
function onMessage(conn, m) {
  if (!m || typeof m.t !== 'string') return;
  const r = conn.room;
  switch (m.t) {
    case 'name':
      conn.name = String(m.name || '旅人').replace(/[\u0000-\u001f]/g, '').slice(0, 12) || '旅人';
      if (r) sendRoom(r);
      break;
    case 'list': sendRooms(conn); break;
    case 'create': {
      if (r) return;
      if (!setDeck(conn, m)) return;
      const mode = m.mode === '2v2' ? '2v2' : '1v1';
      const room = { code: newCode(), mode: mode, seats: new Array(mode === '2v2' ? 4 : 2).fill(null), host: conn, state: null };
      rooms.set(room.code, room);
      room.seats[0] = { conn: conn }; conn.room = room; conn.seat = 0;
      log('[房間 ' + room.code + '] ' + conn.name + ' 建立了 ' + mode + ' 房間');
      sendRoom(room); sendRooms();
      break;
    }
    case 'join': {
      if (r) return;
      const room = rooms.get(String(m.code || '').trim());
      if (!room) return wsSend(conn.sock, { t: 'err', msg: '找不到這個房間' });
      if (room.state) return wsSend(conn.sock, { t: 'err', msg: '這個房間正在對戰中' });
      let seat = room.seats.indexOf(null);
      if (seat < 0) {
        // 沒有空位時，可以頂掉一個電腦
        seat = room.seats.findIndex(s => s && s.ai);
        if (seat < 0) return wsSend(conn.sock, { t: 'err', msg: '房間已滿' });
      }
      if (!setDeck(conn, m)) return;
      room.seats[seat] = { conn: conn }; conn.room = room; conn.seat = seat;
      sendRoom(room); sendRooms();
      roomSys(room, conn.name + ' 加入了房間');
      break;
    }
    case 'chat': onChat(conn, m); break;
    case 'deck':
      if (r && !r.state && setDeck(conn, m)) wsSend(conn.sock, { t: 'ok', what: 'deck' });
      break;
    case 'leave': leaveRoom(conn); wsSend(conn.sock, { t: 'left' }); sendRooms(conn); break;
    case 'seat': {
      // 換座位（換隊）
      if (!r || r.state) return;
      const to = m.seat | 0;
      if (to < 0 || to >= r.seats.length || r.seats[to]) return;
      r.seats[to] = r.seats[conn.seat]; r.seats[conn.seat] = null; conn.seat = to;
      sendRoom(r);
      break;
    }
    case 'ai': {
      if (!r || r.state || r.host !== conn) return;
      const s = m.seat | 0;
      if (s < 0 || s >= r.seats.length) return;
      if (m.remove) { if (r.seats[s] && r.seats[s].ai) r.seats[s] = null; }
      else if (!r.seats[s]) r.seats[s] = { ai: true, name: AI.randomName(), level: Math.max(1, Math.min(3, m.level | 0 || 2)) };
      sendRoom(r); sendRooms();
      break;
    }
    case 'start':
      if (!r || r.state || r.host !== conn) return;
      startGame(r);
      break;
    case 'act': {
      if (!r || !r.state) return;
      const res = E.act(r.state, conn.seat, m.a);
      if (!res.ok) return wsSend(conn.sock, { t: 'err', msg: res.err });
      armTimer(r);
      pushGame(r, res.events);
      tick(r);
      break;
    }
  }
}

// ───────── 區網廣播 ─────────
function lanAddrs() {
  const out = [];
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach(k => (nets[k] || []).forEach(n => {
    if (n.family !== 'IPv4' && n.family !== 4) return;
    if (n.internal) return;
    if (/^169\.254\./.test(n.address)) return; // 沒拿到 IP 的網卡
    const a = n.address.split('.').map(Number), m = n.netmask.split('.').map(Number);
    out.push({ ip: n.address, bcast: a.map((x, i) => (x | (~m[i] & 255))).join('.'), nic: k });
  }));
  return out;
}
function beaconInfo() {
  let players = 0;
  rooms.forEach(r => { players += humans(r).length; });
  return {
    g: 'longde', v: 1, hid: HOST_ID, name: HOST_NAME, port: PORT,
    rooms: rooms.size, players: players, online: conns.size,
    open: Array.from(rooms.values()).filter(r => !r.state && r.seats.some(s => !s || s.ai)).length
  };
}
let beacon = null, beaconTimer = null;
function startBeacon() {
  stopBeacon();
  try {
    beacon = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    beacon.on('error', e => { log('區網廣播失敗：' + e.message); stopBeacon(); });
    beacon.bind(() => {
      try { beacon.setBroadcast(true); } catch (e) { }
      const shout = () => {
        if (!beacon) return;
        const info = beaconInfo();
        lanAddrs().forEach(a => {
          const buf = Buffer.from(JSON.stringify(Object.assign({ ip: a.ip }, info)), 'utf8');
          beacon.send(buf, BEACON_PORT, a.bcast, () => { });
        });
      };
      shout();
      beaconTimer = setInterval(shout, 2000);
    });
  } catch (e) { log('區網廣播失敗：' + e.message); beacon = null; }
}
function stopBeacon() {
  clearInterval(beaconTimer); beaconTimer = null;
  if (beacon) { try { beacon.close(); } catch (e) { } beacon = null; }
}

// ───────── 啟動 / 停止 ─────────
let running = false;
/** 開伺服器。o: { port=8377, name=電腦名稱, quiet, tries=1（埠號被占用時往後試幾個） } → Promise<{ port, addrs }> */
function start(o) {
  o = o || {};
  if (running) return Promise.resolve({ port: PORT, addrs: lanAddrs().map(a => a.ip) });
  if (o.quiet != null) QUIET = !!o.quiet;
  if (o.name) HOST_NAME = String(o.name).replace(/[\u0000-\u001f]/g, '').slice(0, 16) || HOST_NAME;
  const base = +o.port || 8377, tries = Math.max(1, o.tries | 0 || 1);
  return new Promise((resolve, reject) => {
    let i = 0;
    const attempt = () => {
      const port = base + i;
      const onErr = e => {
        server.removeListener('listening', onOk);
        if (e.code === 'EADDRINUSE' && ++i < tries) return attempt();
        reject(e.code === 'EADDRINUSE' ? new Error('埠號 ' + port + ' 已被使用（伺服器可能已經開著了）') : e);
      };
      const onOk = () => {
        server.removeListener('error', onErr);
        PORT = port; running = true;
        if (o.beacon !== false) startBeacon();
        resolve({ port: port, addrs: lanAddrs().map(a => a.ip) });
      };
      server.once('error', onErr);
      server.once('listening', onOk);
      server.listen(port, o.host || '0.0.0.0');
    };
    attempt();
  });
}
/** 關伺服器：踢掉所有連線、清掉房間 */
function stop() {
  stopBeacon();
  if (!running) return Promise.resolve();
  running = false;
  rooms.forEach(r => { clearTimeout(r.aiTimer); clearTimeout(r.turnTimer); });
  rooms.clear();
  conns.forEach(c => { try { c.sock.destroy(); } catch (e) { } });
  conns.clear();
  return new Promise(resolve => server.close(() => resolve()));
}
function status() { return { running: running, port: PORT, name: HOST_NAME, addrs: lanAddrs().map(a => a.ip), info: running ? beaconInfo() : null }; }

module.exports = { start: start, stop: stop, status: status, lanAddrs: lanAddrs, BEACON_PORT: BEACON_PORT };

if (IS_MAIN) {
  const port = +(process.argv[2] || process.env.PORT || 8377);
  start({ port: port }).then(res => {
    console.log('══════════════════════════════════════');
    console.log('  龍德幻境 伺服器已啟動（共 ' + C.collectible.length + ' 張卡牌）');
    console.log('  本機遊玩： http://localhost:' + res.port);
    res.addrs.forEach(ip => console.log('  給朋友連： http://' + ip + ':' + res.port));
    console.log('  關閉這個視窗就會停止伺服器');
    console.log('══════════════════════════════════════');
  }).catch(e => { console.error(e.message || e); process.exit(1); });
}
