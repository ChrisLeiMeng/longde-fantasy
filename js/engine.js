/* 龍德幻境 — 對戰規則引擎（純資料狀態，瀏覽器與 Node 共用；伺服器以此為準） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./cards.js'));
  else root.LDEngine = factory(root.LDCards);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  var FIELD_MAX = 5, TRAP_MAX = 3, HAND_MAX = 9, MANA_MAX = 10, MANA_CAP = 15, PANIC_MAX = 10;

  // ───────── 亂數（種子存在狀態裡，可重現） ─────────
  function rnd(st) {
    st.rs = (st.rs + 0x6D2B79F5) >>> 0;
    var t = st.rs;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rint(st, n) { return Math.floor(rnd(st) * n); }
  function shuffle(st, a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = rint(st, i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function clampG(g) { g = g | 0; return g < 1 ? 1 : g > 3 ? 3 : g; }

  // ───────── 建立對局 ─────────
  function create(opts) {
    var n = opts.mode === '2v2' ? 4 : 2;
    var st = {
      mode: n === 4 ? '2v2' : '1v1',
      rs: (opts.seed >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1,
      uid: 1, players: [], turn: 0, turnNo: 0, over: false, winner: null,
      suddenAt: n === 4 ? 56 : 40
    };
    for (var i = 0; i < n; i++) {
      var po = (opts.players && opts.players[i]) || {};
      var hp = n === 4 ? 25 : 30;
      var p = {
        seat: i, name: po.name || ('玩家' + (i + 1)), team: i % 2,
        hp: hp, maxHp: hp, mana: 0, manaMax: 0, panic: PANIC_MAX, maxPanic: PANIC_MAX,
        deck: [], hand: [], field: [], traps: [], alive: true, isAI: !!po.isAI,
        back: po.back || 'arcane', shaken: false, grave: 0, fatigue: 0, fallen: []
      };
      (po.deck || []).forEach(function (c) {
        var d = C.get(c.id);
        if (d && !d.token) p.deck.push({ uid: st.uid++, id: c.id, g: clampG(c.g) });
      });
      shuffle(st, p.deck);
      st.players.push(p);
    }
    var first = rint(st, n);
    st.turn = first;
    for (var k = 0; k < n; k++) {
      var pl = st.players[(first + k) % n];
      var cnt = 4 + (k >= n / 2 ? 1 : 0);
      for (var j = 0; j < cnt; j++) drawCard(st, pl, null);
    }
    var ev = [{ e: 'start', first: first }];
    beginTurn(st, ev);
    st.boot = ev;
    return st;
  }

  /** 檢查牌組是否合法；回傳錯誤訊息或 null */
  function checkDeck(cards) {
    if (!Array.isArray(cards) || cards.length !== C.DECK_SIZE) return '牌組必須剛好 ' + C.DECK_SIZE + ' 張';
    var cnt = {};
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], d = c && C.get(c.id);
      if (!d || d.token) return '牌組含有不存在的卡牌';
      cnt[c.id] = (cnt[c.id] || 0) + 1;
      if (cnt[c.id] > C.maxCopies(c.id)) return '「' + d.name + '」超過張數上限';
    }
    return null;
  }

  // ───────── 查詢工具 ─────────
  function enemiesOf(st, seat) {
    var t = st.players[seat].team;
    return st.players.filter(function (p) { return p.alive && p.team !== t; });
  }
  function teamOf(st, seat) {
    var t = st.players[seat].team;
    return st.players.filter(function (p) { return p.alive && p.team === t; });
  }
  function findUnit(st, uid) {
    for (var i = 0; i < st.players.length; i++) {
      var f = st.players[i].field;
      for (var j = 0; j < f.length; j++) if (f[j].uid === uid) return f[j];
    }
    return null;
  }
  function parseKey(st, key) {
    if (typeof key !== 'string') return null;
    var id = +key.slice(2);
    if (key.charAt(0) === 'u') { var u = findUnit(st, id); return u ? { u: u } : null; }
    if (key.charAt(0) === 'p') { var p = st.players[id]; return p && p.alive ? { p: p } : null; }
    return null;
  }
  function val(ctx, spec) {
    if (typeof spec === 'number') return spec;
    if (typeof spec === 'string') { var a = ctx.def.v[spec]; return a ? a[ctx.g - 1] : 0; }
    return 0;
  }

  // ───────── 基本變動 ─────────
  function makeUnit(st, owner, id, g) {
    var d = C.get(id);
    var kw = {}; for (var k in d.kw) if (d.kw[k]) kw[k] = d.kw[k];
    return {
      uid: st.uid++, id: id, g: g, owner: owner,
      atk: d.atk[g - 1], hp: d.hp[g - 1], maxHp: d.hp[g - 1], kw: kw,
      atkLeft: kw.charge ? (kw.double ? 2 : 1) : 0, frozen: 0, thaw: false, tAtk: 0, equips: []
    };
  }
  function pubUnit(u) {
    return {
      uid: u.uid, id: u.id, g: u.g, owner: u.owner, atk: u.atk, hp: u.hp, maxHp: u.maxHp,
      kw: u.kw, frozen: !!u.frozen, equips: u.equips.slice(), ready: u.atkLeft > 0 && !u.frozen && u.atk > 0
    };
  }
  function hurtUnit(st, u, n, ev) {
    if (n <= 0 || u.hp <= 0) return 0;
    if (u.kw.armor) n = Math.max(0, n - 1);
    u.hp -= n;
    ev.push({ e: 'dmg', k: 'u', uid: u.uid, n: n, hp: u.hp });
    return n;
  }
  function hurtPlayer(st, p, n, ev) {
    if (n <= 0 || !p.alive) return 0;
    p.hp -= n;
    ev.push({ e: 'dmg', k: 'p', seat: p.seat, n: n, hp: p.hp });
    return n;
  }
  function healPlayer(st, p, n, ev) {
    if (n <= 0 || !p.alive) return;
    var b = p.hp; p.hp = Math.min(p.maxHp, p.hp + n);
    if (p.hp > b) ev.push({ e: 'heal', k: 'p', seat: p.seat, n: p.hp - b, hp: p.hp });
  }
  function healUnit(st, u, n, ev) {
    var b = u.hp; u.hp = Math.min(u.maxHp, u.hp + n);
    if (u.hp > b) ev.push({ e: 'heal', k: 'u', uid: u.uid, n: u.hp - b, hp: u.hp });
  }
  function addPanic(st, p, d, ev, why) {
    if (!p.alive || !d) return;
    var b = p.panic;
    p.panic = Math.max(0, Math.min(p.maxPanic, p.panic + d));
    if (p.panic !== b) ev.push({ e: 'panic', seat: p.seat, d: p.panic - b, v: p.panic, why: why || '' });
  }
  function drawCard(st, p, ev, up) {
    if (!p.alive) return;
    if (!p.deck.length) {
      p.fatigue++;
      if (ev) { ev.push({ e: 'fatigue', seat: p.seat }); addPanic(st, p, -2, ev, 'fatigue'); }
      return;
    }
    var c = p.deck.pop();
    if (up && c.g < 3) c.g++;
    if (p.hand.length >= HAND_MAX) {
      p.grave++;
      if (ev) ev.push({ e: 'burn', seat: p.seat, id: c.id, g: c.g });
      return;
    }
    p.hand.push(c);
    if (ev) ev.push({ e: 'draw', seat: p.seat });
  }
  function upgradeUnit(st, u, ev) {
    if (u.g >= 3) return;
    var d = C.get(u.id);
    var da = d.atk[u.g] - d.atk[u.g - 1], dh = d.hp[u.g] - d.hp[u.g - 1];
    u.g++;
    u.atk += da; u.hp += dh; u.maxHp += dh;
    ev.push({ e: 'up', uid: u.uid, g: u.g, atk: u.atk, hp: u.hp });
  }
  function giveKw(u, kw) {
    for (var k in kw) {
      if (!kw[k]) continue;
      if (k === 'double' && !u.kw.double && u.atkLeft > 0) u.atkLeft++;
      u.kw[k] = kw[k];
    }
  }

  // ───────── 效果指令 ─────────
  function resolve(st, to, ctx) {
    var me = st.players[ctx.seat], out = [], r;
    function units(ps) { ps.forEach(function (p) { p.field.forEach(function (u) { out.push({ u: u }); }); }); }
    switch (to) {
      case 'target': r = parseKey(st, ctx.target); if (r) out.push(r); break;
      case 'self': if (ctx.self && findUnit(st, ctx.self.uid)) out.push({ u: ctx.self }); break;
      case 'owner': if (me.alive) out.push({ p: me }); break;
      case 'allies': units([me]); break;
      case 'otherAllies': units([me]); out = out.filter(function (x) { return !ctx.self || x.u.uid !== ctx.self.uid; }); break;
      case 'enemies': units(enemiesOf(st, ctx.seat)); break;
      case 'allUnits': units(st.players); break;
      case 'allOther': units(st.players); out = out.filter(function (x) { return !ctx.self || x.u.uid !== ctx.self.uid; }); break;
      case 'enemyPlayers': enemiesOf(st, ctx.seat).forEach(function (p) { out.push({ p: p }); }); break;
      case 'teamPlayers': case 'team': teamOf(st, ctx.seat).forEach(function (p) { out.push({ p: p }); }); break;
      case 'randEnemy': units(enemiesOf(st, ctx.seat)); out = out.length ? [out[rint(st, out.length)]] : []; break;
      case 'randEnemyAny':
        units(enemiesOf(st, ctx.seat));
        enemiesOf(st, ctx.seat).forEach(function (p) { out.push({ p: p }); });
        out = out.length ? [out[rint(st, out.length)]] : []; break;
      case 'randOtherAlly':
        units([me]); out = out.filter(function (x) { return !ctx.self || x.u.uid !== ctx.self.uid; });
        out = out.length ? [out[rint(st, out.length)]] : []; break;
      case 'trigger': if (ctx.trig && findUnit(st, ctx.trig.uid)) out.push({ u: ctx.trig }); break;
      case 'trigOwner': r = st.players[ctx.trigSeat]; if (r && r.alive) out.push({ p: r }); break;
      case 'targetOwner': r = st.players[ctx.tOwner]; if (r && r.alive) out.push({ p: r }); break;
    }
    return out;
  }

  function run(st, ops, ctx, ev) {
    if (!ops) return;
    for (var i = 0; i < ops.length; i++) exec(st, ops[i], ctx, ev);
  }

  function exec(st, op, ctx, ev) {
    var me = st.players[ctx.seat], n, ts, i;
    switch (op.op) {
      case 'dmg':
        n = val(ctx, op.n); ts = resolve(st, op.to, ctx);
        ts.forEach(function (t) { if (t.u) hurtUnit(st, t.u, n, ev); else hurtPlayer(st, t.p, n, ev); });
        break;
      case 'heal':
        n = val(ctx, op.n); ts = resolve(st, op.to, ctx);
        ts.forEach(function (t) { if (t.u) healUnit(st, t.u, n, ev); else healPlayer(st, t.p, n, ev); });
        break;
      case 'fullheal':
        resolve(st, op.to, ctx).forEach(function (t) { if (t.u) healUnit(st, t.u, 999, ev); });
        break;
      case 'fear':
        n = val(ctx, op.n);
        resolve(st, op.to, ctx).forEach(function (t) { if (t.p) addPanic(st, t.p, -n, ev, 'fear'); });
        break;
      case 'calm':
        n = val(ctx, op.n);
        resolve(st, op.to, ctx).forEach(function (t) { if (t.p) addPanic(st, t.p, n, ev, 'calm'); });
        break;
      case 'draw':
        n = val(ctx, op.n);
        for (i = 0; i < n; i++) drawCard(st, me, ev, op.up);
        break;
      case 'mana':
        n = val(ctx, op.n);
        if (me.alive && n > 0) { me.mana = Math.min(MANA_CAP, me.mana + n); ev.push({ e: 'mana', seat: me.seat, n: n, v: me.mana }); }
        break;
      case 'buff':
        var a = val(ctx, op.atk || 0), h = val(ctx, op.hp || 0);
        if (op.neg) { a = -a; h = -h; }
        resolve(st, op.to, ctx).forEach(function (t) {
          var u = t.u; if (!u) return;
          if (a) {
            var before = u.atk; u.atk = Math.max(0, u.atk + a);
            if (op.temp) u.tAtk += u.atk - before;
          }
          if (h) { u.hp += h; u.maxHp += h; }
          if (op.kw) giveKw(u, op.kw);
          ev.push({ e: 'buff', uid: u.uid, atk: u.atk, hp: u.hp, kw: op.kw ? Object.keys(op.kw) : [], bad: a < 0 || h < 0 });
        });
        break;
      case 'freeze':
        resolve(st, op.to, ctx).forEach(function (t) {
          if (!t.u) return;
          t.u.frozen = 1; t.u.thaw = false; t.u.atkLeft = 0;
          ev.push({ e: 'freeze', uid: t.u.uid });
        });
        break;
      case 'destroy':
        n = op.maxAtk != null ? val(ctx, op.maxAtk) : Infinity;
        resolve(st, op.to, ctx).forEach(function (t) {
          if (!t.u) return;
          if (t.u.atk <= n) { t.u.hp = 0; ev.push({ e: 'doom', uid: t.u.uid }); }
          else ev.push({ e: 'msg', text: '「' + C.get(t.u.id).name + '」攻擊力太高，處決失敗', quiet: 1 });
        });
        break;
      case 'revive':
        n = val(ctx, op.n);
        for (i = 0; i < n; i++) {
          if (!me.alive || !me.fallen.length || me.field.length >= FIELD_MAX) break;
          var f = me.fallen.splice(rint(st, me.fallen.length), 1)[0];
          var ru = makeUnit(st, me.seat, f.id, f.g);
          me.field.push(ru);
          ev.push({ e: 'summon', seat: me.seat, unit: pubUnit(ru), revive: 1 });
        }
        break;
      case 'bounce':
        resolve(st, op.to, ctx).forEach(function (t) {
          var u = t.u; if (!u) return;
          var o = st.players[u.owner], idx = o.field.indexOf(u);
          if (idx < 0) return;
          o.field.splice(idx, 1);
          var back = !C.get(u.id).token && o.hand.length < HAND_MAX;
          if (back) o.hand.push({ uid: st.uid++, id: u.id, g: u.g });
          ev.push({ e: 'bounce', uid: u.uid, seat: o.seat, back: back });
        });
        break;
      case 'up':
        resolve(st, op.to, ctx).forEach(function (t) { if (t.u) upgradeUnit(st, t.u, ev); });
        break;
      case 'token':
        n = val(ctx, op.n);
        for (i = 0; i < n; i++) {
          if (!me.alive || me.field.length >= FIELD_MAX) break;
          var tk = makeUnit(st, me.seat, op.id, 1);
          me.field.push(tk);
          ev.push({ e: 'summon', seat: me.seat, unit: pubUnit(tk) });
        }
        break;
      case 'ready':
        resolve(st, op.to, ctx).forEach(function (t) {
          if (t.u && !t.u.frozen && t.u.atkLeft < 1) t.u.atkLeft = 1;
        });
        break;
      case 'negate':
        ctx.negated = true;
        break;
    }
  }

  function fire(st, u, key, ev) {
    var d = C.get(u.id);
    if (!d[key]) return;
    if (!st.players[u.owner].alive) return;
    ev.push({ e: 'trig', uid: u.uid, key: key });
    run(st, d[key], { seat: u.owner, def: d, g: u.g, self: u }, ev);
  }

  // ───────── 死亡結算與勝負 ─────────
  function sweep(st, ev) {
    var loop = 0;
    while (loop++ < 60) {
      var dead = [];
      st.players.forEach(function (p) {
        for (var i = p.field.length - 1; i >= 0; i--) {
          if (p.field[i].hp <= 0) { dead.push(p.field[i]); p.field.splice(i, 1); }
        }
      });
      if (!dead.length) break;
      dead.forEach(function (u) {
        var o = st.players[u.owner];
        o.grave++;
        if (!u.kw.reborn && !C.get(u.id).token) o.fallen.push({ id: u.id, g: u.g });
        ev.push({ e: 'die', uid: u.uid, seat: u.owner });
      });
      dead.forEach(function (u) { fire(st, u, 'death', ev); });
      // 復生：第一次陣亡以 1 點生命回到戰場（不再有復生）
      dead.forEach(function (u) {
        var o = st.players[u.owner];
        if (!u.kw.reborn || !o.alive || o.field.length >= FIELD_MAX) return;
        var nu = makeUnit(st, o.seat, u.id, u.g);
        delete nu.kw.reborn;
        nu.hp = 1;
        o.field.push(nu);
        ev.push({ e: 'summon', seat: o.seat, unit: pubUnit(nu), reborn: 1 });
      });
    }
    var changed = false;
    st.players.forEach(function (p) {
      if (p.alive && (p.hp <= 0 || p.panic <= 0)) {
        p.alive = false; changed = true;
        ev.push({ e: 'out', seat: p.seat, why: p.panic <= 0 ? 'panic' : 'hp' });
        p.field = []; p.traps = []; p.hand = [];
      }
    });
    if (changed && !st.over) {
      var teams = {};
      st.players.forEach(function (p) { if (p.alive) teams[p.team] = 1; });
      var alive = Object.keys(teams);
      if (alive.length <= 1) {
        st.over = true;
        st.winner = alive.length ? +alive[0] : -1;
        ev.push({ e: 'win', team: st.winner });
      }
    }
  }

  // ───────── 回合 ─────────
  function beginTurn(st, ev) {
    st.turnNo++;
    var p = st.players[st.turn];
    st.players.forEach(function (q) { q.shaken = false; });
    ev.push({ e: 'turn', seat: p.seat, no: st.turnNo });
    if (st.turnNo > st.suddenAt) {
      ev.push({ e: 'msg', text: '幻境開始崩塌——所有玩家恐慌值 -1' });
      st.players.forEach(function (q) { addPanic(st, q, -1, ev, 'collapse'); });
      sweep(st, ev);
      if (st.over) return;
      if (!p.alive) return nextTurn(st, ev);
    }
    p.manaMax = Math.min(MANA_MAX, p.manaMax + 1);
    p.mana = p.manaMax;
    if (st.turnNo > 1) drawCard(st, p, ev); // 先攻的第一回合不抽牌
    p.field.forEach(function (u) {
      if (u.frozen) { u.atkLeft = 0; u.thaw = true; }
      else u.atkLeft = u.kw.double ? 2 : 1;
      if (u.kw.regen && u.hp < u.maxHp) healUnit(st, u, 999, ev);
    });
    p.field.slice().forEach(function (u) { fire(st, u, 'turnStart', ev); });
    sweep(st, ev);
    if (!st.over && !p.alive) nextTurn(st, ev);
  }
  function nextTurn(st, ev) {
    var n = st.players.length;
    for (var k = 1; k <= n; k++) {
      var s = (st.turn + k) % n;
      if (st.players[s].alive) { st.turn = s; beginTurn(st, ev); return; }
    }
  }
  function endTurn(st, ev) {
    var p = st.players[st.turn];
    p.field.slice().forEach(function (u) { fire(st, u, 'turnEnd', ev); });
    st.players.forEach(function (q) {
      q.field.forEach(function (u) {
        if (u.tAtk) { u.atk = Math.max(0, u.atk - u.tAtk); u.tAtk = 0; }
      });
    });
    p.field.forEach(function (u) { if (u.thaw) { u.frozen = 0; u.thaw = false; } });
    sweep(st, ev);
    if (st.over) return;
    nextTurn(st, ev);
  }

  // ───────── 目標 ─────────
  function listTargets(st, seat, kind) {
    var out = [];
    var foes = enemiesOf(st, seat), mates = teamOf(st, seat);
    function eu() { foes.forEach(function (p) { p.field.forEach(function (u) { if (!u.kw.stealth) out.push('u:' + u.uid); }); }); }
    function au() { mates.forEach(function (p) { p.field.forEach(function (u) { out.push('u:' + u.uid); }); }); }
    function ep() { foes.forEach(function (p) { out.push('p:' + p.seat); }); }
    function ap() { mates.forEach(function (p) { out.push('p:' + p.seat); }); }
    switch (kind) {
      case 'enemyUnit': eu(); break;
      case 'allyUnit': au(); break;
      case 'anyUnit': eu(); au(); break;
      case 'any': eu(); au(); ep(); ap(); break;
      case 'allyAny': au(); ap(); break;
      case 'enemyAny': eu(); ep(); break;
    }
    return out;
  }
  function attackTargets(st, u) {
    var out = [];
    if (u.atkLeft <= 0 || u.frozen || u.atk <= 0) return out;
    enemiesOf(st, u.owner).forEach(function (p) {
      var guards = p.field.filter(function (x) { return x.kw.guard && !x.kw.stealth; });
      if (guards.length && !u.kw.flying) guards.forEach(function (g) { out.push('u:' + g.uid); });
      else {
        p.field.forEach(function (x) { if (!x.kw.stealth) out.push('u:' + x.uid); });
        out.push('p:' + p.seat);
      }
    });
    return out;
  }
  /** 手牌能不能出、需不需要指定目標、有哪些目標 */
  function cardInfo(st, seat, c) {
    var d = C.get(c.id), p = st.players[seat];
    var ok = !st.over && st.turn === seat && p.alive;
    var why = '';
    if (d.ct === 'm' && p.mana < d.cost) { ok = false; why = '法力不足'; }
    if (d.ct === 'hp' && p.hp <= d.cost) { ok = false; why = '生命不足'; }
    if (d.type === 'unit' && p.field.length >= FIELD_MAX) { ok = false; why = '戰場已滿'; }
    if (d.type === 'trap' && p.traps.length >= TRAP_MAX) { ok = false; why = '陷阱區已滿'; }
    var targets = d.target ? listTargets(st, seat, d.target) : [];
    var need = !!d.target && (d.type !== 'unit' || targets.length > 0);
    if (need && !targets.length) { ok = false; why = why || '沒有可指定的目標'; }
    return { ok: ok, need: need, targets: targets, why: why };
  }

  // ───────── 陷阱 ─────────
  function fireTraps(st, seats, on, trig, trigSeat, ev) {
    for (var s = 0; s < seats.length; s++) {
      var p = st.players[seats[s]];
      if (!p.alive) continue;
      for (var i = 0; i < p.traps.length; i++) {
        var t = p.traps[i], d = C.get(t.id);
        if (d.on === on || (on === 'attackFace' && d.on === 'attack')) {
          p.traps.splice(i, 1); p.grave++;
          ev.push({ e: 'trap', seat: p.seat, id: t.id, g: t.g, uid: t.uid });
          var ctx = { seat: p.seat, def: d, g: t.g, trig: trig, trigSeat: trigSeat };
          run(st, d.play, ctx, ev);
          p.field.slice().forEach(function (u) { fire(st, u, 'onTrap', ev); });
          return { fired: true, negated: !!ctx.negated };
        }
      }
    }
    return { fired: false, negated: false };
  }

  // ───────── 行動 ─────────
  function playCard(st, seat, a, ev) {
    var p = st.players[seat], idx = -1;
    for (var i = 0; i < p.hand.length; i++) if (p.hand[i].uid === a.uid) { idx = i; break; }
    if (idx < 0) return '手上沒有這張牌';
    var c = p.hand[idx], d = C.get(c.id), info = cardInfo(st, seat, c);
    if (!info.ok) return info.why || '現在不能打出這張牌';
    var target = null;
    if (info.need) {
      if (info.targets.indexOf(a.target) < 0) return '請選擇正確的目標';
      target = a.target;
    }
    if (d.ct === 'm') p.mana -= d.cost;
    else if (d.ct === 'hp') { p.hp -= d.cost; ev.push({ e: 'dmg', k: 'p', seat: seat, n: d.cost, hp: p.hp, cost: 1 }); }
    p.hand.splice(idx, 1);
    var ctx = { seat: seat, def: d, g: c.g, target: target };
    var tk = target && parseKey(st, target);
    if (tk) ctx.tOwner = tk.u ? tk.u.owner : tk.p.seat;
    var foeSeats = enemiesOf(st, seat).map(function (q) { return q.seat; });

    if (d.type === 'trap') {
      p.traps.push({ uid: c.uid, id: c.id, g: c.g });
      ev.push({ e: 'setTrap', seat: seat, uid: c.uid });
      return null;
    }
    ev.push({ e: 'play', seat: seat, id: c.id, g: c.g, ctype: d.type, target: target });

    if (d.type === 'unit') {
      var u = makeUnit(st, seat, c.id, c.g);
      p.field.push(u);
      ev.push({ e: 'summon', seat: seat, unit: pubUnit(u) });
      ctx.self = u;
      run(st, d.summon, ctx, ev);
      sweep(st, ev);
      if (!st.over && findUnit(st, u.uid)) fireTraps(st, foeSeats, 'summon', u, seat, ev);
    } else if (d.type === 'equip') {
      var tu = parseKey(st, target); tu = tu && tu.u;
      if (tu) {
        var eq = d.equip || {};
        var ea = val(ctx, eq.atk || 0), eh = val(ctx, eq.hp || 0);
        tu.atk += ea; tu.hp += eh; tu.maxHp += eh;
        if (eq.kw) giveKw(tu, eq.kw);
        tu.equips.push(c.id);
        ev.push({ e: 'buff', uid: tu.uid, atk: tu.atk, hp: tu.hp, kw: eq.kw ? Object.keys(eq.kw) : [], equip: c.id });
        run(st, d.play, ctx, ev);
      }
    } else {
      // 技能 / 魔法 / 特殊
      var neg = false;
      if (d.type !== 'special') neg = fireTraps(st, foeSeats, 'spell', null, seat, ev).negated;
      if (neg) ev.push({ e: 'negate', what: 'card', id: c.id });
      else {
        var resOn = d.res && p.field.some(function (x) { return C.get(x.id).race === d.race; });
        run(st, d.play, ctx, ev);
        if (resOn) { ev.push({ e: 'res', seat: seat, race: d.race }); run(st, d.res, ctx, ev); }
        if (d.type === 'spell') p.field.slice().forEach(function (x) { fire(st, x, 'onSpell', ev); });
      }
      p.grave++;
    }
    sweep(st, ev);
    return null;
  }

  function attack(st, seat, a, ev) {
    var u = findUnit(st, a.uid);
    if (!u || u.owner !== seat) return '這不是你的單位';
    var legal = attackTargets(st, u);
    if (!legal.length) return '這個單位現在不能攻擊';
    if (legal.indexOf(a.target) < 0) return '不能攻擊這個目標';
    u.atkLeft--;
    if (u.kw.stealth) delete u.kw.stealth;
    ev.push({ e: 'attack', from: u.uid, to: a.target, seat: seat });
    var tg = parseKey(st, a.target);
    var defSeat = tg.u ? tg.u.owner : tg.p.seat;
    var tr = fireTraps(st, [defSeat], tg.p ? 'attackFace' : 'attack', u, seat, ev);
    if (tr.fired) {
      sweep(st, ev);
      if (tr.negated) { ev.push({ e: 'negate', what: 'attack', uid: u.uid }); return null; }
      if (st.over || !findUnit(st, u.uid)) return null;
      tg = parseKey(st, a.target);
      if (!tg) return null;
    }
    var owner = st.players[seat];
    if (tg.u) {
      var t = tg.u;
      var d1 = hurtUnit(st, t, u.atk, ev);
      var d3 = hurtUnit(st, u, t.atk, ev);
      if (u.kw.poison && d1 > 0 && t.hp > 0) { t.hp = 0; ev.push({ e: 'doom', uid: t.uid, why: 'poison' }); }
      if (t.kw.poison && d3 > 0 && u.hp > 0) { u.hp = 0; ev.push({ e: 'doom', uid: u.uid, why: 'poison' }); }
      if (u.kw.trample && t.hp < 0) {
        var to = st.players[t.owner], over = -t.hp;
        if (to.alive) { ev.push({ e: 'trample', uid: u.uid }); hurtPlayer(st, to, over, ev); }
      }
      if (u.kw.lifesteal && d1 > 0) healPlayer(st, owner, d1, ev);
      if (t.hp <= 0 && u.hp > 0) fire(st, u, 'kill', ev);
    } else {
      var tp = tg.p;
      if (!tp.field.length) addPanic(st, tp, -1, ev, 'open');
      var d2 = hurtPlayer(st, tp, u.atk, ev);
      if (u.kw.menace && d2 > 0) addPanic(st, tp, -1, ev, 'menace');
      if (u.kw.lifesteal && d2 > 0) healPlayer(st, owner, d2, ev);
    }
    sweep(st, ev);
    return null;
  }

  /** 執行一個行動。回傳 { ok, err, events }；不合法時狀態不變 */
  function act(st, seat, a) {
    var ev = [];
    function fail(m) { return { ok: false, err: m, events: [] }; }
    if (st.over) return fail('對戰已經結束');
    var p = st.players[seat];
    if (!p || !p.alive || !a) return fail('無法行動');
    if (a.t === 'concede') {
      ev.push({ e: 'msg', text: p.name + ' 投降了' });
      p.hp = 0;
      sweep(st, ev);
      if (!st.over && st.turn === seat) nextTurn(st, ev);
      return { ok: true, events: ev };
    }
    if (st.turn !== seat) return fail('還沒輪到你');
    var err = null;
    if (a.t === 'play') err = playCard(st, seat, a, ev);
    else if (a.t === 'attack') err = attack(st, seat, a, ev);
    else if (a.t === 'end') endTurn(st, ev);
    else err = '未知的行動';
    if (err) return fail(err);
    if (!st.over && !st.players[st.turn].alive) nextTurn(st, ev);
    return { ok: true, events: ev };
  }

  /** 所有合法行動（給 AI 用） */
  function legalActions(st, seat) {
    var out = [];
    if (st.over || st.turn !== seat) return out;
    var p = st.players[seat];
    p.hand.forEach(function (c) {
      var info = cardInfo(st, seat, c);
      if (!info.ok) return;
      if (info.need) info.targets.forEach(function (t) { out.push({ t: 'play', uid: c.uid, target: t }); });
      else out.push({ t: 'play', uid: c.uid });
    });
    p.field.forEach(function (u) {
      attackTargets(st, u).forEach(function (t) { out.push({ t: 'attack', uid: u.uid, target: t }); });
    });
    out.push({ t: 'end' });
    return out;
  }

  /** 某個座位看得到的畫面（隱藏對手手牌、牌庫與蓋放的陷阱） */
  function view(st, seat) {
    var myTurn = st.turn === seat && !st.over;
    return {
      mode: st.mode, you: seat, turn: st.turn, turnNo: st.turnNo, over: st.over, winner: st.winner,
      sudden: st.turnNo > st.suddenAt, suddenAt: st.suddenAt,
      players: st.players.map(function (p) {
        var mine = p.seat === seat;
        var o = {
          seat: p.seat, name: p.name, team: p.team, hp: p.hp, maxHp: p.maxHp,
          mana: p.mana, manaMax: p.manaMax, panic: p.panic, maxPanic: p.maxPanic,
          alive: p.alive, isAI: p.isAI, back: p.back, deckN: p.deck.length, handN: p.hand.length, grave: p.grave,
          field: p.field.map(function (u) {
            var pu = pubUnit(u);
            if (mine && myTurn) pu.can = attackTargets(st, u);
            return pu;
          }),
          traps: p.traps.map(function (t) { return mine ? { uid: t.uid, id: t.id, g: t.g } : { uid: t.uid }; })
        };
        if (mine) {
          o.hand = p.hand.map(function (c) {
            var info = cardInfo(st, seat, c);
            return { uid: c.uid, id: c.id, g: c.g, ok: info.ok, need: info.need, targets: info.targets, why: info.why };
          });
        }
        return o;
      })
    };
  }

  return {
    create: create, act: act, view: view, legalActions: legalActions, checkDeck: checkDeck,
    FIELD_MAX: FIELD_MAX, TRAP_MAX: TRAP_MAX, HAND_MAX: HAND_MAX, PANIC_MAX: PANIC_MAX
  };
});
