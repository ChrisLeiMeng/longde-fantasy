/* 連線實測：啟動伺服器，用多個 WebSocket 假玩家開房、加入、打完整場。
   用法：node tools/nettest.js */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const C = require(path.join(__dirname, '..', 'js', 'cards.js'));

const PORT = 8392;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const deck = i => C.PRESETS[i % C.PRESETS.length].cards.map(id => ({ id, g: 1 + (i % 3) }));

function client(name) {
  const ws = new WebSocket('ws://localhost:' + PORT);
  const c = { name, ws, room: null, view: null, errs: [], acts: 0, over: null, auto: true, rooms: [], chats: [] };
  c.heard = (txt) => c.chats.some(x => x.text === txt);
  c.send = o => ws.send(JSON.stringify(o));
  c.ready = new Promise((res, rej) => { ws.addEventListener('open', () => { c.send({ t: 'name', name }); res(); }); ws.addEventListener('error', rej); });
  ws.addEventListener('message', m => {
    const d = JSON.parse(m.data);
    if (d.t === 'room') c.room = d.room;
    if (d.t === 'rooms') c.rooms = d.rooms;
    if (d.t === 'err') c.errs.push(d.msg);
    if (d.t === 'chat') c.chats.push(d);
    if (d.t === 'game') {
      const v = c.view = d.view;
      // 檢查不該看到的資訊
      v.players.forEach(p => {
        if (p.seat !== v.you && p.hand) throw new Error('洩漏了對手手牌');
        if (p.seat !== v.you && p.traps.some(t => t.id)) throw new Error('洩漏了對手陷阱');
      });
      if (v.over) { c.over = v.winner; return; }
      if (!c.auto || v.turn !== v.you) return;
      const me = v.players[v.you];
      const playable = me.hand.filter(h => h.ok);
      const attackers = me.field.filter(u => u.can && u.can.length);
      let a = { t: 'end' };
      if (playable.length && Math.random() < 0.85) {
        const h = playable[Math.floor(Math.random() * playable.length)];
        a = { t: 'play', uid: h.uid };
        if (h.need) a.target = h.targets[Math.floor(Math.random() * h.targets.length)];
      } else if (attackers.length) {
        const u = attackers[Math.floor(Math.random() * attackers.length)];
        // 優先打玩家
        const face = u.can.filter(k => k[0] === 'p');
        a = { t: 'attack', uid: u.uid, target: face.length ? face[0] : u.can[Math.floor(Math.random() * u.can.length)] };
      }
      c.acts++;
      c.send({ t: 'act', a });
    }
  });
  return c;
}
async function until(fn, ms, what) {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('逾時：' + what); await sleep(50); }
}

(async () => {
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), String(PORT), '--quiet'], { stdio: ['ignore', 'ignore', 'inherit'], env: Object.assign({}, process.env, { LD_AI_MS: '15' }) });
  await sleep(900);
  let ok = false;
  try {
    // ── 1v1：兩個真人 ──
    const a = client('甲'), b = client('乙');
    await a.ready; await b.ready;
    // 大廳聊天
    a.send({ t: 'chat', text: '大廳有人嗎' });
    await until(() => b.heard('大廳有人嗎') && a.heard('大廳有人嗎'), 2000, '大廳聊天');
    if (b.chats[0].scope !== 'lobby' || b.chats[0].from !== '甲') throw new Error('大廳聊天格式錯誤');
    console.log('大廳聊天 OK');
    a.send({ t: 'create', mode: '1v1', deck: [{ id: 'h_recruit', g: 1 }] });
    await until(() => a.errs.length, 2000, '不合法牌組應被拒絕');
    console.log('不合法牌組被拒絕：' + a.errs.pop());
    a.send({ t: 'create', mode: '1v1', deck: deck(0), back: 'dragon' });
    await until(() => a.room, 2000, '建立房間');
    await until(() => b.rooms.length === 1, 2000, '房間列表');
    b.send({ t: 'join', code: a.room.code, deck: deck(1) });
    await until(() => b.room && a.room.seats.filter(Boolean).length === 2, 2000, '加入房間');
    await until(() => a.chats.some(x => x.sys && /乙 加入/.test(x.text)), 2000, '加入房間的系統訊息');
    b.send({ t: 'chat', text: '請多指教\u0007' + 'x'.repeat(300) });
    await until(() => a.chats.some(x => x.from === '乙' && x.scope === 'room'), 2000, '房間聊天');
    const said = a.chats.filter(x => x.from === '乙').pop();
    if (said.text.length > 120 || /\u0007/.test(said.text)) throw new Error('聊天沒有過濾長度 / 控制字元');
    for (let i = 0; i < 7; i++) b.send({ t: 'chat', text: '洗頻' + i });
    await until(() => b.errs.length, 2000, '洗頻限制');
    console.log('房間聊天 OK，洗頻被擋：' + b.errs.pop());
    b.send({ t: 'start' });
    await sleep(200);
    if (a.view) throw new Error('非房主不應該能開始');
    a.auto = b.auto = false;
    a.send({ t: 'start' });
    await until(() => a.view && b.view, 2000, '對戰開始');
    // 非自己回合出手要被擋
    const idle = a.view.turn === a.view.you ? b : a, active = idle === a ? b : a;
    idle.send({ t: 'act', a: { t: 'end' } });
    await until(() => idle.errs.length, 2000, '非回合行動應被拒絕');
    console.log('非回合行動被拒絕：' + idle.errs.pop());
    a.auto = b.auto = true;
    active.send({ t: 'act', a: { t: 'end' } });
    await until(() => a.over !== null && b.over !== null, 60000, '1v1 對戰結束');
    console.log('1v1 結束：勝方隊伍 ' + a.over + '，甲 ' + a.acts + ' 步、乙 ' + b.acts + ' 步，回合 ' + a.view.turnNo);
    if (a.over !== b.over) throw new Error('雙方看到的勝負不一致');
    await until(() => a.room && !a.room.playing, 2000, '回到房間');

    // ── 2v2：兩個真人 + 兩個電腦，途中一人斷線 ──
    a.send({ t: 'leave' }); b.send({ t: 'leave' });
    await sleep(200);
    a.view = b.view = null; a.over = b.over = null; a.room = b.room = null;
    a.send({ t: 'create', mode: '2v2', deck: deck(2) });
    await until(() => a.room, 2000, '建立 2v2');
    b.send({ t: 'join', code: a.room.code, deck: deck(0) });
    await until(() => b.room, 2000, '加入 2v2');
    b.send({ t: 'seat', seat: 2 });
    await until(() => b.room.you === 2, 2000, '換座位');
    a.send({ t: 'ai', seat: 1, level: 3 });
    await until(() => a.room.seats[1] && a.room.seats[1].ai, 2000, '加入電腦');
    a.send({ t: 'start' });
    await until(() => a.view && b.view, 3000, '2v2 開始');
    if (a.view.players.length !== 4) throw new Error('2v2 應該有 4 位玩家');
    if (a.view.players[0].team !== a.view.players[2].team) throw new Error('隊伍分配錯誤');
    // 對戰中隊伍聊天：甲（座位 0）和乙（座位 2）同隊
    const c3 = client('丙');
    await c3.ready;
    await sleep(6200); // 等乙的洗頻限制過去
    a.send({ t: 'chat', text: '集火左邊', team: true });
    b.send({ t: 'chat', text: '大家好' });
    await until(() => b.heard('集火左邊') && a.heard('大家好'), 2000, '對戰中聊天');
    if (b.chats.filter(x => x.text === '集火左邊')[0].scope !== 'team') throw new Error('隊伍聊天 scope 錯誤');
    await sleep(200);
    if (c3.heard('集火左邊') || c3.heard('大家好')) throw new Error('房間外的人聽到了房間聊天');
    c3.ws.close();
    console.log('對戰中聊天 / 隊伍聊天 OK');
    await until(() => a.view.turnNo >= 6 || a.over !== null, 30000, '2v2 進行中');
    b.ws.close();
    await until(() => a.over !== null || a.view.players[2].isAI, 5000, '斷線後由電腦代打');
    console.log('乙斷線 → 座位 2 改由電腦代打：' + a.view.players[2].name);
    await until(() => a.over !== null, 90000, '2v2 對戰結束');
    console.log('2v2 結束：勝方隊伍 ' + a.over + '，回合 ' + a.view.turnNo);
    a.ws.close();

    // ── 遊戲內開主機（桌面版走的路）：模組 start / 廣播 / stop ──
    const S = require(path.join(__dirname, '..', 'server.js'));
    const dgram = require('dgram');
    const ear = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    let heard = null;
    ear.on('message', (buf) => { try { const d = JSON.parse(buf); if (d.g === 'longde' && d.port === 8393) heard = d; } catch (e) { } });
    await new Promise(r => ear.bind(S.BEACON_PORT, r));
    const st = await S.start({ port: 8393, name: '測試主機', quiet: true });
    if (!S.status().running) throw new Error('start 後 status 應為 running');
    const info = await (await fetch('http://localhost:8393/info')).json();
    if (info.g !== 'longde' || info.name !== '測試主機') throw new Error('/info 回傳錯誤');
    if (st.addrs.length) {
      await until(() => heard, 5000, '收到區網廣播');
      console.log('區網廣播 OK：' + heard.name + ' @ ' + heard.ip + ':' + heard.port);
    } else console.log('（這台電腦沒有區網 IP，略過廣播測試）');
    const e2 = new WebSocket('ws://localhost:8393');
    await new Promise((res, rej) => { e2.onopen = res; e2.onerror = rej; });
    await S.stop();
    await until(() => e2.readyState === 3, 3000, 'stop 後連線要被關閉');
    if (S.status().running) throw new Error('stop 後 status 應為停止');
    await S.start({ port: 8393, quiet: true }); await S.stop(); // 可以重開
    ear.close();
    console.log('遊戲內開 / 關主機 OK');
    ok = true;
  } finally {
    server.kill();
  }
  console.log(ok ? 'OK' : 'FAILED');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
