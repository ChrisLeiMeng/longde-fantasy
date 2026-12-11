/* 無畫面對戰測試：電腦互打 N 場，檢查規則引擎不會丟例外、不會卡死，並印出平衡數據。
   用法：node tools/sim.js [場數=60] [模式=1v1|2v2] */
'use strict';
const path = require('path');
const C = require(path.join(__dirname, '..', 'js', 'cards.js'));
const E = require(path.join(__dirname, '..', 'js', 'engine.js'));
const AI = require(path.join(__dirname, '..', 'js', 'ai.js'));

const N = +process.argv[2] || 60;
const mode = process.argv[3] === '2v2' ? '2v2' : '1v1';
const seats = mode === '2v2' ? 4 : 2;

function checkState(st) {
  st.players.forEach(p => {
    ['hp', 'mana', 'manaMax', 'panic'].forEach(k => {
      if (typeof p[k] !== 'number' || isNaN(p[k])) throw new Error('NaN in player.' + k);
    });
    if (p.field.length > E.FIELD_MAX) throw new Error('field overflow');
    if (p.hand.length > E.HAND_MAX) throw new Error('hand overflow');
    if (p.traps.length > E.TRAP_MAX) throw new Error('trap overflow');
    p.field.forEach(u => {
      if (isNaN(u.atk) || isNaN(u.hp) || u.atk < 0) throw new Error('bad unit ' + u.id + ' ' + u.atk + '/' + u.hp);
      if (u.hp <= 0) throw new Error('dead unit left on field: ' + u.id);
      if (u.g < 1 || u.g > 3) throw new Error('bad grade');
    });
  });
}

// 牌組檢查
C.PRESETS.forEach(p => {
  const err = E.checkDeck(p.cards.map(id => ({ id, g: 1 })));
  if (err) throw new Error('預組「' + p.name + '」不合法：' + err + '（' + p.cards.length + ' 張）');
});
// 文字檢查
C.list.forEach(c => {
  for (let g = 1; g <= 3; g++) if (/\?|undefined|NaN/.test(C.text(c.id, g))) throw new Error('卡牌文字有誤：' + c.id);
  if (c.type === 'unit' && (!c.atk || !c.hp || c.atk.length !== 3 || c.hp.length !== 3)) throw new Error('單位數值有誤：' + c.id);
});

// 全卡池亂數牌組（把抽卡限定牌也測到）
function randomDeck(g) {
  const pool = [];
  C.collectible.forEach(c => { for (let i = 0; i < C.maxCopies(c.id); i++) pool.push(c.id); });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, C.DECK_SIZE).map(id => ({ id, g: g || 1 + Math.floor(Math.random() * 3) }));
}

const stat = { turns: 0, wins: {}, games: {}, draw: 0, why: { hp: 0, panic: 0 }, first: 0, maxTurns: 0, actions: 0 };
const t0 = Date.now();
for (let n = 0; n < N; n++) {
  const useRandom = n % 3 === 2;
  const picks = [];
  const players = [];
  for (let s = 0; s < seats; s++) {
    const pi = Math.floor(Math.random() * C.PRESETS.length);
    picks.push(useRandom ? '亂數全卡池' : C.PRESETS[pi].name);
    players.push({ name: 'AI' + s, isAI: true, deck: useRandom ? randomDeck() : AI.makeDeck(1 + (n % 3), pi).cards });
  }
  const st = E.create({ mode, players, seed: 1000 + n });
  const firstSeat = st.turn;
  delete st.boot;
  let guard = 0;
  while (!st.over) {
    if (++guard > 6000) throw new Error('對局沒有結束（第 ' + n + ' 場）');
    const seat = st.turn;
    const a = AI.choose(st, seat);
    const r = E.act(st, seat, a);
    if (!r.ok) throw new Error('AI 選了不合法的行動：' + JSON.stringify(a) + ' → ' + r.err);
    r.events.forEach(e => { if (e.e === 'out') stat.why[e.why]++; });
    checkState(st);
    // 視角資料也要能產生
    for (let s = 0; s < seats; s++) JSON.stringify(E.view(st, s));
    stat.actions++;
  }
  stat.turns += st.turnNo;
  stat.maxTurns = Math.max(stat.maxTurns, st.turnNo);
  if (st.winner === -1) stat.draw++;
  else {
    if (st.players[firstSeat].team === st.winner) stat.first++;
    st.players.forEach(p => {
      const k = picks[p.seat];
      stat.games[k] = (stat.games[k] || 0) + 1;
      if (p.team === st.winner) stat.wins[k] = (stat.wins[k] || 0) + 1;
    });
  }
}
console.log('模式 ' + mode + '，共 ' + N + ' 場，' + stat.actions + ' 個行動，耗時 ' + (Date.now() - t0) + ' ms');
console.log('平均回合數 ' + (stat.turns / N).toFixed(1) + '（最長 ' + stat.maxTurns + '），平手 ' + stat.draw + ' 場');
console.log('先手方勝率 ' + (stat.first / Math.max(1, N - stat.draw) * 100).toFixed(0) + '%');
console.log('出局原因：生命歸零 ' + stat.why.hp + '、恐慌歸零 ' + stat.why.panic);
Object.keys(stat.games).forEach(k => {
  console.log('  ' + k + '：' + (stat.wins[k] || 0) + '/' + stat.games[k] + ' 勝（' + ((stat.wins[k] || 0) / stat.games[k] * 100).toFixed(0) + '%）');
});
console.log('OK');
