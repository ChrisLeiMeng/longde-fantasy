/* 龍德幻境 — 電腦對手（一步貪婪：模擬每個合法行動，挑盤面評分最高的） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'), require('./engine.js'));
  else root.LDAI = factory(root.LDCards, root.LDEngine);
})(typeof self !== 'undefined' ? self : this, function (C, E) {
  'use strict';

  function unitVal(u, st) {
    var base = u.atk - (u.tAtk || 0);
    var atk = base + ((u.tAtk || 0) && u.atkLeft > 0 && st.turn === u.owner ? u.tAtk * 1.3 : 0);
    var v = atk * 1.3 + u.hp + 1;
    if (u.kw.guard) v += 1;
    if (u.kw.armor) v += 1.5;
    if (u.kw.menace) v += 1.5;
    if (u.kw.lifesteal) v += 1;
    if (u.kw.flying) v += 1;
    if (u.kw.double) v += base * 0.8;
    if (u.kw.stealth) v += 0.5;
    if (u.kw.poison) v += 2;
    if (u.kw.reborn) v += 2;
    if (u.kw.regen) v += 1.5;
    if (u.kw.trample) v += 1;
    if (u.frozen) v -= base * 0.6;
    v += (u.g - 1) * 0.3;
    return v;
  }

  function playerVal(p, st) {
    var v = p.hp + (p.hp <= 10 ? -(10 - p.hp) * 0.8 : 0);
    v += p.panic * 2.2 + (p.panic <= 3 ? -(4 - p.panic) * 4 : 0);
    v += p.hand.length * 1.6 + p.traps.length * 2.2;
    for (var i = 0; i < p.field.length; i++) v += unitVal(p.field[i], st);
    return v;
  }

  function evaluate(st, team) {
    if (st.over) return st.winner === team ? 1e6 : (st.winner === -1 ? 0 : -1e6);
    var s = 0;
    st.players.forEach(function (p) {
      if (!p.alive) { s += p.team === team ? -400 : 400; return; }
      var v = playerVal(p, st);
      s += p.team === team ? v : -v;
    });
    return s;
  }

  /** 回傳這個座位下一步要做的行動 */
  function choose(st, seat, opts) {
    opts = opts || {};
    var acts = E.legalActions(st, seat);
    if (acts.length <= 1) return { t: 'end' };
    var team = st.players[seat].team;
    var snap = JSON.stringify(st);
    var base = evaluate(st, team);
    var best = null, bestV = base + 0.05;
    var good = [];
    for (var i = 0; i < acts.length; i++) {
      var a = acts[i];
      if (a.t === 'end') continue;
      var sim = JSON.parse(snap);
      // 電腦不偷看：模擬時當作對手沒有蓋牌
      sim.players.forEach(function (p) { if (p.team !== team) p.traps = []; });
      var r = E.act(sim, seat, a);
      if (!r.ok) continue;
      var v = evaluate(sim, team);
      if (v > base + 0.05) good.push(a);
      if (v > bestV) { bestV = v; best = a; }
    }
    if (!best) return { t: 'end' };
    // 低難度：偶爾隨便挑一個還算有利的行動
    if (opts.sloppy && good.length > 1 && Math.random() < opts.sloppy) return good[Math.floor(Math.random() * good.length)];
    return best;
  }

  /** 電腦用的牌組：隨機一副預組，等級依難度 */
  function makeDeck(level, pick) {
    var presets = C.PRESETS;
    var p = presets[typeof pick === 'number' ? pick % presets.length : Math.floor(Math.random() * presets.length)];
    var g = level >= 3 ? 3 : level === 2 ? 2 : 1;
    return {
      name: p.name,
      cards: p.cards.map(function (id) {
        // 中等難度：一半的牌是稀有
        var gg = level === 2 ? (Math.random() < 0.5 ? 2 : 1) : g;
        return { id: id, g: gg };
      })
    };
  }

  var NAMES = ['灰袍學徒', '流浪劍客', '林中隱者', '鐵鬚老匠', '紅鱗使者', '月下旅人', '暮光祭司', '符文學者'];
  function randomName() { return NAMES[Math.floor(Math.random() * NAMES.length)]; }

  return { choose: choose, evaluate: evaluate, makeDeck: makeDeck, randomName: randomName };
});
