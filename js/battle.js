/* 龍德幻境 — 對戰畫面：2.5D 戰場、操作、事件動畫 */
(function () {
  'use strict';
  var C = window.LDCards, V = window.LDView, h = V.h, Fx = window.LDFx;
  var S = null, root = null, els = {};

  function toast(m) { if (window.LDToast) window.LDToast(m); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms * (S ? S.speed : 1)); }); }

  // ───────── 啟動 / 結束 ─────────
  function start(o) {
    stop();
    root = document.getElementById('scr-battle');
    root.innerHTML = '';
    root.className = 'screen on board-' + (o.board || 'nebula');
    els = {};
    els.top = h('div', { class: 'bt-heroes top' });
    els.sideTop = h('div', { class: 'bt-side top' });
    els.sideBot = h('div', { class: 'bt-side bottom' });
    els.plane = h('div', { class: 'bt-plane' }, [h('div', { class: 'bt-felt' }), els.sideTop, els.sideBot]);
    els.table = h('div', { class: 'bt-table' }, els.plane);
    els.bot = h('div', { class: 'bt-heroes bottom' });
    els.hand = h('div', { class: 'bt-hand' });
    els.turn = h('div', { class: 'bt-turn' });
    els.timer = h('div', { class: 'bt-timer' });
    els.end = h('button', { class: 'btn gold bt-end', text: '結束回合', onclick: function () { endTurn(); } });
    els.log = h('div', { class: 'bt-log open' });
    els.ctrl = h('div', { class: 'bt-ctrl' }, [
      els.turn, els.timer, els.end,
      h('div', { class: 'bt-mini' }, [
        h('button', { class: 'btn tiny', text: '紀錄', title: '顯示 / 隱藏戰鬥紀錄', onclick: function () { els.log.classList.toggle('open'); } }),
        h('button', { class: 'btn tiny', text: '投降', onclick: function () { concede(); } })
      ])
    ]);
    els.banner = h('div', { class: 'bt-banner' });
    els.show = h('div', { class: 'bt-show' });
    els.preview = h('div', { class: 'bt-preview' });
    els.hint = h('div', { class: 'bt-hint' });
    els.vign = h('div', { class: 'bt-vignette' });
    els.aim = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    els.aim.setAttribute('class', 'bt-aim');
    els.aim.innerHTML = '<defs><marker id="ld-aim-head" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#ffe08a"/></marker></defs>' +
      '<path class="aim-line" d="" marker-end="url(#ld-aim-head)"/><circle class="aim-dot" r="6" cx="-50" cy="-50"/>';
    buildChat(o);
    [els.vign, els.table, els.top, els.bot, els.hand, els.ctrl, els.log, els.chat, els.hint, els.aim, els.show, els.preview, els.banner].forEach(function (e) { root.appendChild(e); });

    S = { session: o.session, onEnd: o.onEnd, view: null, sel: null, busy: false, queue: [], running: false, speed: 1, units: {}, ended: false, pending: false, deadlineAt: 0, mx: -1, my: -1, snap: null, drag: null, noClick: false };
    root.addEventListener('click', onClick);
    root.addEventListener('pointerdown', onDown);
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerup', onUp);
    root.addEventListener('contextmenu', onContext);
    root.addEventListener('mouseover', onHover);
    root.addEventListener('mouseleave', hidePreview);
    document.addEventListener('keydown', onKey);
    S.tick = setInterval(tickTimer, 500);
    o.session.onUpdate = function (view, events) { enqueue(view, events); };
    o.session.onError = function (m) { S.pending = false; toast(m); };
    o.session.onChat = chatIn;
    (o.chatHistory || []).forEach(function (m) { chatLine(m, true); });
    o.session.start();
  }
  function stop() {
    if (!S) return;
    clearInterval(S.tick);
    document.removeEventListener('keydown', onKey);
    if (root) {
      root.removeEventListener('click', onClick);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('contextmenu', onContext);
      root.removeEventListener('mouseover', onHover);
      root.removeEventListener('mouseleave', hidePreview);
    }
    try { S.session.leave(); } catch (e) { }
    S = null;
  }

  // ───────── 對話框 ─────────
  var QUICK = ['👍 好牌！', '😅 失誤了', '⏳ 等我一下', '🔥 看招！', '🤝 承讓'];
  function buildChat(o) {
    var online = !!o.session.online;
    els.chatList = h('div', { class: 'bt-chat-list' });
    els.chatIn = h('input', { class: 'input bt-chat-in', type: 'text', maxlength: 120, placeholder: online ? '說點什麼…（Enter 送出）' : '對電腦說點什麼…', onkeydown: function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { chatSend(els.chatIn.value); els.chatIn.value = ''; }
      else if (e.key === 'Escape') els.chatIn.blur();
    } });
    els.chatTeam = h('button', { class: 'btn tiny bt-chat-team', text: '全體', title: '切換：說給全體 / 只說給隊友', onclick: function () {
      S.chatTeam = !S.chatTeam;
      els.chatTeam.textContent = S.chatTeam ? '隊伍' : '全體';
      els.chatTeam.classList.toggle('on', S.chatTeam);
    } });
    els.chatBadge = h('span', { class: 'bt-chat-badge' });
    els.chat = h('div', { class: 'bt-chat open' + (online ? ' online' : '') }, [
      h('div', { class: 'bt-chat-head', onclick: function (e) { if (e.target.closest('.bt-chat-team')) return; toggleChat(); } }, [
        h('b', { text: '💬 對話' }), els.chatBadge, h('span', { class: 'grow' }), els.chatTeam, (els.chatFold = h('span', { class: 'bt-chat-fold', text: '－' }))
      ]),
      els.chatList,
      h('div', { class: 'bt-chat-quick' }, QUICK.map(function (q) { return h('button', { class: 'btn tiny', text: q, onclick: function () { chatSend(q); } }); })),
      h('div', { class: 'bt-chat-row' }, [els.chatIn, h('button', { class: 'btn tiny gold', text: '送出', onclick: function () { chatSend(els.chatIn.value); els.chatIn.value = ''; els.chatIn.focus(); } })])
    ]);
  }
  function toggleChat(open) {
    var on = open == null ? !els.chat.classList.contains('open') : open;
    els.chat.classList.toggle('open', on);
    els.chatFold.textContent = on ? '－' : '＋';
    if (on) { S.unread = 0; els.chatBadge.textContent = ''; els.chatList.scrollTop = els.chatList.scrollHeight; }
  }
  function chatSend(text) {
    text = String(text || '').trim();
    if (!S || !text) return;
    if (S.session.chat) S.session.chat(text.slice(0, 120), S.chatTeam);
  }
  function chatIn(m) {
    if (!S || !m) return;
    chatLine(m);
    if (!els.chat.classList.contains('open')) { S.unread = (S.unread || 0) + 1; els.chatBadge.textContent = S.unread; }
    if (!m.sys && m.seat != null) sayBubble(m.seat, m.text);
  }
  function chatLine(m, old) {
    if (!S) return;
    var v = S.next || S.view, cls = 'cl-line';
    var mine = v ? m.seat === v.you : m.seat === 0;
    if (m.sys) cls += ' cl-sys';
    else if (mine) cls += ' cl-me';
    else if (v && m.seat != null && v.players[m.seat]) cls += v.players[m.seat].team === v.players[v.you].team ? ' cl-ally' : ' cl-enemy';
    if (old) cls += ' cl-old';
    var row = m.sys
      ? h('div', { class: cls, text: '— ' + m.text + ' —' })
      : h('div', { class: cls }, [
          m.scope === 'team' ? h('i', { class: 'cl-tag', text: '隊' }) : null,
          h('b', { text: (m.from || '?') + '：' }), h('span', { text: m.text })
        ].filter(Boolean));
    els.chatList.appendChild(row);
    while (els.chatList.childNodes.length > 80) els.chatList.removeChild(els.chatList.firstChild);
    els.chatList.scrollTop = els.chatList.scrollHeight;
  }
  // 頭像上方冒出對話泡泡
  function sayBubble(seat, text) {
    var hero = heroOf(seat);
    if (!hero) return;
    var old = root.querySelector('.bt-say[data-seat="' + seat + '"]');
    if (old) old.remove();
    var r = hero.getBoundingClientRect(), rr = root.getBoundingClientRect();
    var top = r.top - rr.top < rr.height / 2;
    var b = h('div', { class: 'bt-say' + (top ? ' below' : ''), 'data-seat': seat, text: text.length > 40 ? text.slice(0, 40) + '…' : text });
    b.style.left = (r.left - rr.left + r.width / 2) + 'px';
    b.style.top = (top ? r.bottom - rr.top + 8 : r.top - rr.top - 8) + 'px';
    root.appendChild(b);
    setTimeout(function () { b.classList.add('out'); }, 3600);
    setTimeout(function () { b.remove(); }, 4100);
  }

  // ───────── 佇列 ─────────
  function enqueue(view, events) {
    if (!S) return;
    S.pending = false;
    S.queue.push({ view: view, events: events || [] });
    if (!S.running) pump();
  }
  async function pump() {
    var my = S;
    my.running = true;
    while (S === my && my.queue.length) {
      my.speed = my.queue.length > 2 ? 0.4 : my.queue.length > 1 ? 0.65 : 1;
      var item = my.queue.shift();
      my.next = item.view;
      if (!my.view) render(item.view);
      my.busy = true;
      for (var i = 0; i < item.events.length; i++) {
        if (S !== my) return;
        try { await animate(item.events[i]); } catch (e) { console.error('動畫錯誤', e); }
      }
      if (S !== my) return;
      my.busy = false;
      render(item.view);
    }
    my.running = false;
    if (S === my && my.view && my.view.over && !my.ended) {
      my.ended = true;
      var me = my.view.players[my.view.you];
      setTimeout(function () {
        if (S === my && my.onEnd) my.onEnd({ win: my.view.winner === me.team, draw: my.view.winner === -1, view: my.view });
      }, 700);
    }
  }

  // ───────── 畫面 ─────────
  function seatsOrder(v) {
    var n = v.players.length, me = v.you < 0 ? 0 : v.you;
    if (n === 2) return { bot: [me], top: [(me + 1) % 2] };
    return { bot: [me, (me + 2) % 4], top: [(me + 1) % 4, (me + 3) % 4] };
  }
  function heroEl(p, v) {
    var myTeam = v.players[v.you].team;
    var el = h('div', {
      class: 'hero' + (p.seat === v.turn && !v.over ? ' active' : '') + (p.alive ? '' : ' dead') + (p.team === myTeam ? ' ally' : ' enemy') + (p.seat === v.you ? ' me' : ''),
      'data-seat': p.seat, 'data-key': 'p:' + p.seat
    });
    var crystals = h('div', { class: 'h-mana' });
    for (var i = 0; i < 10; i++) crystals.appendChild(h('i', { class: i < p.mana ? 'on' : (i < p.manaMax ? 'used' : '') }));
    crystals.appendChild(h('b', { class: 'h-mana-n', text: p.mana + '/' + p.manaMax }));
    el.appendChild(h('div', { class: 'h-avatar' }, [h('span', { text: p.isAI ? '🤖' : '🧙' }), h('div', { class: 'h-turnmark' })]));
    el.appendChild(h('div', { class: 'h-body' }, [
      h('div', { class: 'h-name' }, [h('b', { text: p.name }), h('span', { class: 'h-tag', text: p.seat === v.you ? '你' : (p.team === myTeam ? '隊友' : '對手') })]),
      h('div', { class: 'bar hp', title: '生命值：歸零就會敗北' }, [h('i', { style: 'width:' + pct(p.hp, p.maxHp) + '%' }), h('b', { class: 'h-hp', text: '生命 ' + Math.max(0, p.hp) + '/' + p.maxHp })]),
      h('div', { class: 'bar panic' + (p.panic <= 3 ? ' low' : ''), title: '恐慌值：歸零就會直接敗北' }, [h('i', { style: 'width:' + pct(p.panic, p.maxPanic) + '%' }), h('b', { class: 'h-panic', text: '恐慌 ' + Math.max(0, p.panic) + '/' + p.maxPanic })]),
      crystals,
      h('div', { class: 'h-info' }, [
        h('span', { class: 'h-deck', text: '牌庫 ' + p.deckN, title: '牌庫抽完後，每次抽牌恐慌值 -2' }),
        h('span', { class: 'h-handn', text: '手牌 ' + p.handN })
      ])
    ]));
    if (!p.alive) el.appendChild(h('div', { class: 'h-out', text: '已敗北' }));
    return el;
  }
  function pct(a, b) { return Math.max(0, Math.min(100, a / b * 100)); }

  function slotEl(u) {
    return h('div', { class: 'slot', 'data-uid': u.uid }, [h('div', { class: 'shadow' }), V.unitEl(u)]);
  }
  function trapEl(t, p, mine) {
    if (!t) return h('div', { class: 'trap empty' });
    var el = h('div', { class: 'trap' + (mine ? ' mine' : '') + ' bk-' + (p.back || 'arcane'), 'data-trap': t.uid });
    if (mine && t.id) { el.setAttribute('data-id', t.id); el.setAttribute('data-g', t.g); el.appendChild(h('span', { text: C.get(t.id).icon })); }
    else el.appendChild(h('span', { class: 'q', text: '?' }));
    return el;
  }
  function laneEl(p, v, top) {
    var mine = p.seat === v.you;
    var traps = h('div', { class: 'traps' });
    for (var i = 0; i < 3; i++) traps.appendChild(trapEl(p.traps[i], p, mine));
    var field = h('div', { class: 'field' });
    p.field.forEach(function (u) { field.appendChild(slotEl(u)); });
    return h('div', { class: 'lane' + (p.alive ? '' : ' dead') + (p.seat === v.turn ? ' active' : ''), 'data-seat': p.seat }, top ? [traps, field] : [field, traps]);
  }

  function render(v) {
    if (!S) return;
    var prev = S.view;
    S.view = v;
    var ord = seatsOrder(v);
    root.classList.toggle('mode-2v2', v.players.length === 4);
    root.classList.toggle('sudden', !!v.sudden);
    var known = S.units;
    S.units = {};
    v.players.forEach(function (p) { p.field.forEach(function (u) { S.units[u.uid] = u; }); });

    els.top.innerHTML = ''; els.bot.innerHTML = ''; els.sideTop.innerHTML = ''; els.sideBot.innerHTML = '';
    ord.top.forEach(function (s) { els.top.appendChild(heroEl(v.players[s], v)); els.sideTop.appendChild(laneEl(v.players[s], v, true)); });
    ord.bot.forEach(function (s) { els.bot.appendChild(heroEl(v.players[s], v)); els.sideBot.appendChild(laneEl(v.players[s], v, false)); });
    if (prev) {
      // 新出現的單位給一個登場動畫
      Object.keys(S.units).forEach(function (uid) {
        if (!known[uid]) { var e = root.querySelector('.slot[data-uid="' + uid + '"]'); if (e) e.classList.add('appear'); }
      });
    }

    // 手牌
    var me = v.players[v.you], hand = me.hand || [], n = hand.length;
    els.hand.innerHTML = '';
    var ml = n <= 5 ? 0.6 : -((n - 5) * 1.7 + 0.4);
    hand.forEach(function (c, i) {
      var el = V.cardEl(c.id, c.g, { cls: 'hand-card' + (c.ok ? ' playable' : '') });
      el.setAttribute('data-uid', c.uid);
      var off = i - (n - 1) / 2;
      el.style.marginLeft = i ? ml + 'vh' : '0';
      el.style.setProperty('--rot', (off * 2.6) + 'deg');
      el.style.setProperty('--dy', (off * off * 0.35) + 'vh');
      els.hand.appendChild(el);
    });

    // 控制區
    var myTurn = isMyTurn();
    var cur = v.players[v.turn];
    els.turn.innerHTML = '';
    els.turn.appendChild(h('div', { class: 'bt-turn-no', text: '第 ' + v.turnNo + ' 回合' + (v.sudden ? '・幻境崩塌' : '') }));
    els.turn.appendChild(h('div', { class: 'bt-turn-who' + (myTurn ? ' mine' : ''), text: v.over ? '對戰結束' : (myTurn ? '你的回合' : cur.name + ' 的回合') }));
    els.end.disabled = !myTurn;
    els.end.textContent = myTurn ? '結束回合' : '等待中…';
    var canDo = myTurn && (hand.some(function (c) { return c.ok; }) || me.field.some(function (u) { return u.can && u.can.length; }));
    els.end.classList.toggle('pulse', myTurn && !canDo);
    if (typeof v.deadline === 'number') S.deadlineAt = v.deadline > 0 ? Date.now() + v.deadline : 0;
    tickTimer();

    if (S.sel) {
      // 選取的東西可能已經不存在
      var still = S.sel.kind === 'card' ? hand.some(function (c) { return c.uid === S.sel.uid && c.ok; }) : me.field.some(function (u) { return u.uid === S.sel.uid && u.can && u.can.length; });
      if (!still || !myTurn) S.sel = null;
    }
    applySel();
  }

  function tickTimer() {
    if (!S || !els.timer) return;
    if (!S.deadlineAt || !S.view || S.view.over) { els.timer.textContent = ''; return; }
    var s = Math.max(0, Math.ceil((S.deadlineAt - Date.now()) / 1000));
    els.timer.textContent = '⏳ ' + s + ' 秒';
    els.timer.classList.toggle('low', s <= 15);
  }

  function isMyTurn() { return S && S.view && !S.view.over && S.view.turn === S.view.you; }
  function myPlayer() { return S.view.players[S.view.you]; }

  // ───────── 選取與操作 ─────────
  function applySel() {
    if (!S) return;
    Array.prototype.forEach.call(root.querySelectorAll('.targetable,.selected,.snap'), function (e) { e.classList.remove('targetable'); e.classList.remove('selected'); e.classList.remove('snap'); });
    root.classList.remove('aiming'); root.classList.remove('placing');
    S.snap = null;
    var sel = S.sel, v = S.view;
    var hint = '';
    if (!v) { drawAim(); return; }
    if (v.over) hint = '';
    else if (!isMyTurn()) hint = '等待 ' + v.players[v.turn].name + ' 行動…';
    else if (!sel) hint = '點手牌出牌，點發亮的單位發動攻擊（也可以直接拖曳到目標）';
    else {
      var selEl;
      if (sel.kind === 'card') {
        selEl = els.hand.querySelector('.hand-card[data-uid="' + sel.uid + '"]');
        var cd = C.get(sel.id);
        hint = sel.need ? '選擇「' + cd.name + '」的目標：靠近目標就會自動鎖定（右鍵取消）' : '再點一次卡牌，或點戰場打出「' + cd.name + '」（右鍵取消）';
        root.classList.add(sel.need ? 'aiming' : 'placing');
      } else {
        selEl = root.querySelector('.unit[data-uid="' + sel.uid + '"]');
        hint = '選擇攻擊目標：靠近目標就會自動鎖定（右鍵取消）';
        root.classList.add('aiming');
      }
      if (selEl) selEl.classList.add('selected');
      (sel.targets || []).forEach(function (k) {
        var e = keyEl(k); if (e) e.classList.add('targetable');
      });
    }
    els.hint.textContent = hint;
    els.hint.classList.toggle('on', !!hint);
    updateSnap();
  }

  // ───────── 瞄準輔助：吸附最近的目標、拖曳出牌、瞄準箭頭 ─────────
  function aimingNow() { return !!(S && S.sel && S.sel.targets && S.sel.targets.length && (S.sel.kind === 'unit' || S.sel.need)); }
  function snapRange() { return Math.max(70, window.innerHeight * 0.09); }
  function nearestTarget(x, y) {
    if (!aimingNow()) return null;
    var best = null, bd = Infinity;
    S.sel.targets.forEach(function (k) {
      var e = keyEl(k); if (!e) return;
      var r = e.getBoundingClientRect();
      var dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom);
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; best = k; }
    });
    return bd <= snapRange() ? best : null;
  }
  function selCenter() {
    var sel = S.sel; if (!sel) return null;
    var e = sel.kind === 'card' ? els.hand.querySelector('.hand-card[data-uid="' + sel.uid + '"]') : unitOf(sel.uid);
    if (!e) return null;
    var r = e.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: sel.kind === 'card' ? r.top + r.height * 0.25 : r.top + r.height / 2 };
  }
  function updateSnap() {
    if (!S) return;
    var k = aimingNow() && S.mx >= 0 ? nearestTarget(S.mx, S.my) : null;
    if (k !== S.snap) {
      var old = keyEl(S.snap); if (old) old.classList.remove('snap');
      S.snap = k;
      var ne = keyEl(k); if (ne) ne.classList.add('snap');
    }
    drawAim();
  }
  function drawAim() {
    if (!els.aim) return;
    var line = els.aim.querySelector('.aim-line'), dot = els.aim.querySelector('.aim-dot');
    var a = S && aimingNow() && S.mx >= 0 ? selCenter() : null;
    if (!a) { els.aim.classList.remove('on'); return; }
    var b = { x: S.mx, y: S.my }, te = keyEl(S.snap);
    if (te) { var r = te.getBoundingClientRect(); b = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    var mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - Math.abs(a.x - b.x) * 0.15 - 40;
    line.setAttribute('d', 'M' + a.x + ',' + a.y + ' Q' + mx + ',' + my + ' ' + b.x + ',' + b.y);
    dot.setAttribute('cx', b.x); dot.setAttribute('cy', b.y);
    els.aim.classList.add('on');
    els.aim.classList.toggle('locked', !!te);
  }
  function onMove(e) {
    if (!S) return;
    S.mx = e.clientX; S.my = e.clientY;
    var dg = S.drag;
    if (dg && !dg.moved && Math.abs(e.clientX - dg.x) + Math.abs(e.clientY - dg.y) > 14) {
      dg.moved = true;
      hidePreview();
      if (dg.kind === 'card') S.sel = { kind: 'card', uid: dg.uid, id: dg.c.id, need: dg.c.need, targets: dg.c.need ? dg.c.targets : [] };
      else S.sel = { kind: 'unit', uid: dg.uid, targets: dg.u.can };
      applySel();
      root.classList.add('dragging');
    }
    if (aimingNow()) updateSnap();
  }
  function onDown(e) {
    if (!S || !S.view || e.button !== 0 || S.busy || S.pending || !isMyTurn()) return;
    var t = e.target, hc = t.closest('.hand-card'), ue = t.closest('.unit');
    if (hc) {
      var c = (myPlayer().hand || []).filter(function (x) { return x.uid === +hc.getAttribute('data-uid'); })[0];
      if (c && c.ok) S.drag = { kind: 'card', uid: c.uid, c: c, x: e.clientX, y: e.clientY, moved: false };
    } else if (ue && !ue.classList.contains('ghost')) {
      var u = S.units[+ue.getAttribute('data-uid')];
      if (u && u.owner === S.view.you && u.can && u.can.length) S.drag = { kind: 'unit', uid: u.uid, u: u, x: e.clientX, y: e.clientY, moved: false };
    }
  }
  function onUp(e) {
    if (!S) return;
    var dg = S.drag; S.drag = null;
    root.classList.remove('dragging');
    if (!dg || !dg.moved) return;
    S.noClick = true; // 這次放開不要再當成點擊
    setTimeout(function () { if (S) S.noClick = false; }, 0);
    var sel = S.sel;
    if (!sel || S.busy || S.pending) return;
    var k = null, under = document.elementFromPoint(e.clientX, e.clientY);
    var ke = under && under.closest && under.closest('[data-key]');
    if (ke && sel.targets.indexOf(ke.getAttribute('data-key')) >= 0) k = ke.getAttribute('data-key');
    if (!k) k = nearestTarget(e.clientX, e.clientY);
    if (k) return send(sel.kind === 'card' ? { t: 'play', uid: sel.uid, target: k } : { t: 'attack', uid: sel.uid, target: k });
    // 不用指定目標的牌：拖到戰場上就打出
    if (sel.kind === 'card' && !sel.need && under && under.closest && under.closest('.bt-table') && !under.closest('.bt-hand')) return send({ t: 'play', uid: sel.uid });
    // 沒放到目標上：保持選取，讓玩家再點一次
  }
  function keyEl(key) { return key ? root.querySelector('[data-key="' + key + '"]') : null; }
  function cancelSel() { if (S && S.sel) { S.sel = null; applySel(); } }

  function send(a) {
    if (!S || S.pending) return;
    S.sel = null;
    applySel();
    hidePreview();
    if (S.session.online) { S.pending = true; setTimeout(function () { if (S) S.pending = false; }, 2500); }
    S.session.send(a);
  }
  function endTurn() {
    if (!S || S.busy || !isMyTurn()) return;
    send({ t: 'end' });
  }
  function concede() {
    if (!S || !S.view || S.view.over) return;
    if (window.LDConfirm) window.LDConfirm('確定要投降嗎？', '這場對戰會直接算輸。', function () { if (S) S.session.send({ t: 'concede' }); });
  }

  function onKey(e) {
    if (!S) return;
    if (e.key === 'Escape') cancelSel();
    // 不在輸入框時按 Enter：打開對話框開始打字
    if (e.key === 'Enter' && els.chatIn && document.activeElement !== els.chatIn && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) {
      e.preventDefault(); toggleChat(true); els.chatIn.focus();
    }
  }
  function onContext(e) { e.preventDefault(); cancelSel(); }

  function onClick(e) {
    if (!S || !S.view) return;
    var t = e.target;
    if (t.closest('.bt-ctrl') || t.closest('.bt-log') || t.closest('.bt-chat')) return;
    if (S.noClick) { S.noClick = false; return; }
    if (S.busy || S.pending) return;
    var hc = t.closest('.hand-card');
    if (hc) return clickHand(+hc.getAttribute('data-uid'));
    var k = t.closest('[data-key]');
    var kk = k && k.getAttribute('data-key');
    // 瞄準中：直接點到合法目標就用它；沒點準就吸附最近的目標
    if (aimingNow()) {
      if (kk && S.sel.targets.indexOf(kk) >= 0) return clickKey(kk);
      var near = nearestTarget(e.clientX, e.clientY);
      if (near) return clickKey(near);
    }
    if (k) return clickKey(kk);
    if (t.closest('.bt-table')) return clickBoard();
    cancelSel();
  }
  function clickHand(uid) {
    var c = (myPlayer().hand || []).filter(function (x) { return x.uid === uid; })[0];
    if (!c) return;
    if (!isMyTurn()) return toast('還沒輪到你');
    if (!c.ok) return toast(c.why || '現在不能打出這張牌');
    var sel = S.sel;
    if (sel && sel.kind === 'card' && sel.uid === uid) {
      if (!sel.need) return send({ t: 'play', uid: uid });
      return cancelSel();
    }
    S.sel = { kind: 'card', uid: uid, id: c.id, need: c.need, targets: c.need ? c.targets : [] };
    applySel();
  }
  function clickKey(key) {
    var sel = S.sel;
    var u = key.charAt(0) === 'u' ? S.units[+key.slice(2)] : null;
    var mineReady = u && u.owner === S.view.you && u.can && u.can.length;
    if (sel) {
      if (sel.targets.indexOf(key) >= 0) {
        if (sel.kind === 'card') return send({ t: 'play', uid: sel.uid, target: key });
        return send({ t: 'attack', uid: sel.uid, target: key });
      }
      if (sel.kind === 'card' && !sel.need) return send({ t: 'play', uid: sel.uid });
      if (mineReady && !(sel.kind === 'unit' && sel.uid === u.uid)) { S.sel = { kind: 'unit', uid: u.uid, targets: u.can }; return applySel(); }
      if (sel.kind === 'unit' && u && sel.uid === u.uid) return cancelSel();
      return toast(sel.kind === 'unit' ? '不能攻擊這個目標（有守護單位時必須先攻擊它）' : '這不是合法的目標');
    }
    if (mineReady) { S.sel = { kind: 'unit', uid: u.uid, targets: u.can }; return applySel(); }
    if (u && u.owner === S.view.you && isMyTurn()) toast(u.frozen ? '這個單位被凍結了' : '這個單位這回合不能再攻擊');
  }
  function clickBoard() {
    var sel = S.sel;
    if (sel && sel.kind === 'card' && !sel.need) return send({ t: 'play', uid: sel.uid });
    cancelSel();
  }

  // ───────── 預覽 ─────────
  function onHover(e) {
    if (!S || !S.view) return;
    var t = e.target, el;
    if ((el = t.closest('.hand-card'))) {
      var c = (myPlayer().hand || []).filter(function (x) { return x.uid === +el.getAttribute('data-uid'); })[0];
      if (c) return showPreview(c.id, c.g, null);
    }
    if ((el = t.closest('.unit')) && !el.classList.contains('ghost')) {
      var u = S.units[+el.getAttribute('data-uid')];
      if (u) return showPreview(u.id, u.g, u);
    }
    if ((el = t.closest('.lc[data-cid]'))) return showPreview(el.getAttribute('data-cid'), +el.getAttribute('data-g'), null);
    if ((el = t.closest('.trap.mine')) && el.getAttribute('data-id')) return showPreview(el.getAttribute('data-id'), +el.getAttribute('data-g'), null);
    hidePreview();
  }
  var pvKey = '';
  function showPreview(id, g, unit) {
    var key = id + ':' + g + ':' + (unit ? unit.uid + ':' + unit.atk + ':' + unit.hp : '');
    if (key === pvKey) return;
    pvKey = key;
    els.preview.innerHTML = '';
    els.preview.appendChild(V.detailEl(id, g, unit));
    els.preview.classList.add('on');
  }
  function hidePreview() { pvKey = ''; if (els.preview) els.preview.classList.remove('on'); }

  // ───────── 紀錄 ─────────
  function log(html, cls) {
    // class 一律加 l- 前綴，避免和戰場元素（.trap、.card…）撞名而套到它們的樣式
    var d = h('div', { class: 'log-line' + (cls || '').split(/\s+/).filter(Boolean).map(function (c) { return ' l-' + c; }).join(''), html: html });
    els.log.appendChild(d);
    while (els.log.childNodes.length > 120) els.log.removeChild(els.log.firstChild);
    els.log.scrollTop = els.log.scrollHeight;
  }
  // 卡牌紀錄：小卡（圖示＋名稱＋階級＋效果文字），滑過可看大圖
  function logCard(head, id, g, target, cls) {
    var d = C.get(id); g = g || 1;
    var tx = C.text(id, g).replace(/\n/g, ' ');
    log(head +
      '<div class="lc lc-' + d.type + '" data-cid="' + esc(id) + '" data-g="' + g + '" style="--gc:' + C.GRADES[g - 1].c + '">' +
        '<span class="lc-ic">' + esc(d.icon || '') + '</span>' +
        '<span class="lc-body"><span class="lc-nm">' + esc(d.name) + '<i class="lc-g">' + V.stars(g) + '</i>' +
          '<i class="lc-ty">' + esc((C.TYPES[d.type] || {}).n || '') + '</i></span>' +
        (tx ? '<span class="lc-tx">' + esc(tx) + '</span>' : '') + '</span>' +
      '</div>' + (target ? '<div class="lc-to">→ ' + keyName(target) + '</div>' : ''), 'lcard ' + (cls || ''));
  }
  // 效果小字：接在剛剛那張卡下面
  function logFx(html, cls) { log('<span class="lf-dot">›</span> ' + html, 'fx ' + (cls || '')); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pn(seat) {
    var v = S.next || S.view, p = v.players[seat];
    return '<b class="' + (p.team === v.players[v.you].team ? 'ln-ally' : 'ln-enemy') + '">' + esc(p ? p.name : '?') + '</b>';
  }
  function un(uid) { var u = S.units[uid]; return u ? '「' + C.get(u.id).name + '」' : '單位'; }
  function keyName(key) {
    if (!key) return '';
    return key.charAt(0) === 'p' ? pn(+key.slice(2)) : un(+key.slice(2));
  }

  // ───────── 事件動畫 ─────────
  async function banner(text, cls, ms) {
    els.banner.textContent = text;
    els.banner.className = 'bt-banner on ' + (cls || '');
    await wait(ms || 800);
    els.banner.className = 'bt-banner';
  }
  function heroOf(seat) { return root.querySelector('.hero[data-seat="' + seat + '"]'); }
  function laneOf(seat) { return root.querySelector('.lane[data-seat="' + seat + '"]'); }
  function unitOf(uid) { return root.querySelector('.unit[data-uid="' + uid + '"]'); }
  function pos(el) { return el ? Fx.center(el) : { x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0 }; }

  async function lunge(fromEl, toEl) {
    var a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
    var g = fromEl.cloneNode(true);
    g.classList.add('ghost'); g.classList.remove('selected'); g.classList.remove('ready');
    var d = 170 * S.speed;
    g.style.cssText += ';position:fixed;left:' + a.left + 'px;top:' + a.top + 'px;width:' + a.width + 'px;height:' + a.height + 'px;font-size:' + (a.width / 8) + 'px;margin:0;z-index:60;transform:none;transition:transform ' + d + 'ms cubic-bezier(.6,0,.9,.5);pointer-events:none';
    root.appendChild(g);
    fromEl.style.visibility = 'hidden';
    var dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    void g.offsetWidth;
    g.style.transform = 'translate(' + dx * 0.82 + 'px,' + dy * 0.82 + 'px) scale(1.12)';
    await new Promise(function (r) { setTimeout(r, d); });
    // 回程不擋後續動畫
    g.style.transition = 'transform ' + (d * 1.3) + 'ms ease-out';
    g.style.transform = 'none';
    setTimeout(function () { g.remove(); fromEl.style.visibility = ''; }, d * 1.3);
  }

  function setBar(hero, kind, val, max, label) {
    if (!hero) return;
    var bar = hero.querySelector('.bar.' + kind);
    if (!bar) return;
    bar.querySelector('i').style.width = pct(val, max) + '%';
    bar.querySelector('b').textContent = label + ' ' + Math.max(0, val) + '/' + max;
    if (kind === 'panic') bar.classList.toggle('low', val <= 3);
  }

  async function animate(ev) {
    var v = S.next || S.view, me = v.you, el, p, c, u, d;
    switch (ev.e) {
      case 'start':
        log('對戰開始！由 ' + pn(ev.first) + ' 先攻', 'sys');
        await banner('對戰開始', 'gold', 900);
        break;
      case 'turn':
        log('── 第 ' + ev.no + ' 回合：' + pn(ev.seat) + ' ──', 'sys');
        Array.prototype.forEach.call(root.querySelectorAll('.hero.active,.lane.active'), function (x) { x.classList.remove('active'); });
        if ((el = heroOf(ev.seat))) el.classList.add('active');
        if ((el = laneOf(ev.seat))) el.classList.add('active');
        if (ev.seat === me) await banner('你的回合', 'mine', 850);
        else await banner(v.players[ev.seat].name + ' 的回合', 'small', 520);
        break;
      case 'draw':
        if ((el = heroOf(ev.seat))) { var hn = el.querySelector('.h-handn'); if (hn) hn.classList.add('bump'); }
        break;
      case 'burn':
        log(pn(ev.seat) + ' 手牌已滿，「' + C.get(ev.id).name + '」被燒毀', 'bad');
        break;
      case 'fatigue':
        log(pn(ev.seat) + ' 的牌庫空了！', 'bad');
        break;
      case 'play': {
        d = C.get(ev.id);
        logCard(pn(ev.seat) + ' 打出', ev.id, ev.g, ev.target);
        els.show.innerHTML = '';
        els.show.appendChild(h('div', { class: 'show-who', text: v.players[ev.seat].name }));
        els.show.appendChild(V.cardEl(ev.id, ev.g));
        els.show.className = 'bt-show on' + (ev.seat === me ? ' mine' : '');
        await wait(ev.seat === me ? 420 : 780);
        if (ev.target && d.type !== 'unit') {
          var from = pos(els.show.querySelector('.card')), to = pos(keyEl(ev.target));
          var colr = d.type === 'equip' ? 'gold' : /heal|ascend|hold|forge|tactic|rage/.test(d.id) ? 'heal' : /frost/.test(d.id) ? 'ice' : 'arcane';
          await Fx.bolt(from.x, from.y, to.x, to.y, colr, 260 * S.speed);
          Fx.burst(to.x, to.y, colr, 22);
        } else if (d.type !== 'unit') {
          var cc = pos(els.show.querySelector('.card'));
          Fx.ring(cc.x, cc.y, 'arcane', 220, 8);
        }
        els.show.className = 'bt-show';
        break;
      }
      case 'setTrap':
        log(pn(ev.seat) + ' 蓋放了一張陷阱');
        el = laneOf(ev.seat);
        if (el) {
          var empty = el.querySelector('.trap.empty');
          if (empty) {
            var nt = trapEl({ uid: ev.uid }, v.players[ev.seat], false);
            nt.classList.add('appear');
            empty.parentNode.replaceChild(nt, empty);
            c = pos(nt); Fx.burst(c.x, c.y, 'arcane', 12, 160);
          }
        }
        await wait(260);
        break;
      case 'summon':
        u = ev.unit; S.units[u.uid] = u;
        if (ev.reborn) log(un(u.uid) + ' 復生了！', 'good');
        else if (ev.revive) log(un(u.uid) + ' 從冥界歸來！', 'good');
        el = laneOf(ev.seat);
        if (el && !unitOf(u.uid)) {
          var sl = slotEl(u); sl.classList.add('appear');
          el.querySelector('.field').appendChild(sl);
          c = pos(sl); Fx.ring(c.x, c.y + c.h * 0.3, C.RACES[C.get(u.id).race].c === '#f0694a' ? 'fire' : 'gold', 80, 5);
          Fx.fountain(c.x, c.y + c.h * 0.4, 'gold', 16);
        }
        await wait(300);
        break;
      case 'attack': {
        log(un(ev.from) + ' 攻擊 ' + keyName(ev.to), 'atk');
        var fe = unitOf(ev.from), te = keyEl(ev.to);
        if (fe && te) {
          fe.classList.remove('stealth');
          await lunge(fe, te);
          c = pos(te); Fx.burst(c.x, c.y, 'fire', 20, 300);
        }
        break;
      }
      case 'dmg':
        if (ev.k === 'u') {
          el = unitOf(ev.uid);
          if (el) {
            c = pos(el);
            Fx.floatText(c.x, c.y - c.h * 0.2, '-' + ev.n, 'dmg');
            Fx.burst(c.x, c.y, 'blood', 10, 200);
            logFx(un(ev.uid) + ' 受到 ' + ev.n + ' 點傷害（剩 ' + ev.hp + '）', 'bad');
            var hpEl = el.querySelector('.u-hp'); hpEl.textContent = ev.hp; hpEl.classList.add('hurt');
            Fx.shake(el, 'hit');
          }
          await wait(110);
        } else {
          el = heroOf(ev.seat); p = v.players[ev.seat];
          log(pn(ev.seat) + (ev.cost ? ' 支付 ' : ' 受到 ') + ev.n + ' 點' + (ev.cost ? '生命' : '傷害'), ev.cost ? '' : 'bad');
          if (el) {
            c = pos(el);
            Fx.floatText(c.x, c.y, '-' + ev.n, 'dmg big');
            Fx.burst(c.x, c.y, 'blood', 24, 320);
            setBar(el, 'hp', ev.hp, p.maxHp, '生命');
            Fx.shake(el, 'hit');
            if (ev.seat === me && !ev.cost) Fx.shake(root, 'quake');
          }
          await wait(200);
        }
        break;
      case 'heal':
        el = ev.k === 'u' ? unitOf(ev.uid) : heroOf(ev.seat);
        if (el) {
          c = pos(el);
          Fx.floatText(c.x, c.y - c.h * 0.2, '+' + ev.n, 'heal');
          Fx.fountain(c.x, c.y, 'heal', 14);
          if (ev.k === 'u') el.querySelector('.u-hp').textContent = ev.hp;
          else setBar(el, 'hp', ev.hp, v.players[ev.seat].maxHp, '生命');
        }
        if (ev.k === 'p') log(pn(ev.seat) + ' 恢復 ' + ev.n + ' 點生命', 'good');
        else logFx(un(ev.uid) + ' 恢復 ' + ev.n + ' 點生命', 'good');
        await wait(140);
        break;
      case 'panic': {
        el = heroOf(ev.seat); p = v.players[ev.seat];
        var why = { open: '毫無防備地被直接攻擊', menace: '威嚇', fatigue: '牌庫耗盡', collapse: '幻境崩塌', fear: '恐懼', calm: '鼓舞' }[ev.why] || '';
        log(pn(ev.seat) + ' 恐慌值 ' + (ev.d > 0 ? '+' : '') + ev.d + (why ? '（' + why + '）' : '') + ' → ' + ev.v, ev.d < 0 ? 'fear' : 'good');
        if (el) {
          c = pos(el);
          Fx.floatText(c.x, c.y + 18, '恐慌 ' + (ev.d > 0 ? '+' : '') + ev.d, ev.d < 0 ? 'fear' : 'calm');
          setBar(el, 'panic', ev.v, p.maxPanic, '恐慌');
          if (ev.d < 0) { Fx.ring(c.x, c.y, 'fear', 130, 7); Fx.burst(c.x, c.y, 'fear', 16, 220); Fx.shake(el, 'hit'); }
          else Fx.fountain(c.x, c.y, 'gold', 12);
        }
        if (ev.d < 0 && ev.seat === me) { els.vign.classList.remove('pulse'); void els.vign.offsetWidth; els.vign.classList.add('pulse'); }
        await wait(280);
        break;
      }
      case 'die':
        log(un(ev.uid) + ' 陣亡', 'bad');
        el = root.querySelector('.slot[data-uid="' + ev.uid + '"]');
        if (el) {
          c = pos(el); Fx.burst(c.x, c.y, 'white', 22, 240);
          el.classList.add('dying');
          (function (x) { setTimeout(function () { x.remove(); }, 380); })(el);
        }
        await wait(240);
        break;
      case 'bounce':
        log(un(ev.uid) + (ev.back ? ' 被退回手牌' : ' 消失了'));
        el = root.querySelector('.slot[data-uid="' + ev.uid + '"]');
        if (el) { c = pos(el); Fx.fountain(c.x, c.y, 'ice', 16); el.classList.add('bouncing'); (function (x) { setTimeout(function () { x.remove(); }, 320); })(el); }
        await wait(240);
        break;
      case 'trap': {
        d = C.get(ev.id);
        logCard(pn(ev.seat) + ' 的陷阱發動！', ev.id, ev.g, null, 'trap');
        el = root.querySelector('.trap[data-trap="' + ev.uid + '"]');
        if (el) { c = pos(el); Fx.ring(c.x, c.y, 'fear', 160, 8); Fx.burst(c.x, c.y, 'arcane', 26, 300); el.classList.add('sprung'); }
        els.show.innerHTML = '';
        els.show.appendChild(h('div', { class: 'show-who trap', text: '陷阱發動！' }));
        els.show.appendChild(V.cardEl(ev.id, ev.g));
        els.show.className = 'bt-show on trap';
        await wait(900);
        els.show.className = 'bt-show';
        if (el) { var em = h('div', { class: 'trap empty' }); el.parentNode.replaceChild(em, el); }
        break;
      }
      case 'negate':
        c = ev.what === 'attack' ? pos(unitOf(ev.uid)) : pos(els.show);
        Fx.floatText(c.x, c.y, '無效！', 'negate');
        logFx(ev.what === 'attack' ? un(ev.uid) + ' 的攻擊被無效了' : '「' + esc(C.get(ev.id).name) + '」被反制了', 'trap');
        await wait(350);
        break;
      case 'up':
        el = unitOf(ev.uid); u = S.units[ev.uid];
        log(un(ev.uid) + ' 升階為 ' + C.GRADES[ev.g - 1].n, 'good');
        if (el && u) {
          u.g = ev.g; u.atk = ev.atk; u.hp = ev.hp;
          el.className = el.className.replace(/\bg[123]\b/, 'g' + ev.g);
          el.style.setProperty('--gc', C.GRADES[ev.g - 1].c);
          el.querySelector('.u-grade').textContent = V.stars(ev.g);
          el.querySelector('.u-atk').textContent = ev.atk; el.querySelector('.u-hp').textContent = ev.hp;
          c = pos(el); Fx.ring(c.x, c.y, 'gold', 110, 8); Fx.fountain(c.x, c.y + c.h * 0.3, 'gold', 26);
          Fx.floatText(c.x, c.y - c.h * 0.4, '升階！', 'up');
          Fx.shake(el, 'glow');
        }
        await wait(340);
        break;
      case 'buff':
        el = unitOf(ev.uid);
        if (el) {
          el.querySelector('.u-atk').textContent = ev.atk; el.querySelector('.u-hp').textContent = ev.hp;
          c = pos(el); Fx.fountain(c.x, c.y + c.h * 0.2, ev.bad ? 'fear' : 'heal', 8);
          if (ev.equip) { Fx.floatText(c.x, c.y - c.h * 0.3, C.get(ev.equip).icon + ' 裝備', 'up'); }
          logFx(un(ev.uid) + (ev.equip ? ' 裝備「' + esc(C.get(ev.equip).name) + '」，' : (ev.bad ? ' 被削弱為 ' : ' 強化為 ')) + ev.atk + '/' + ev.hp +
            ((ev.kw || []).filter(function (k) { return C.KW[k]; }).length ? '，獲得' + ev.kw.filter(function (k) { return C.KW[k]; }).map(function (k) { return C.KW[k].n; }).join('、') : ''), ev.bad ? 'bad' : 'good');
          var kws = el.querySelector('.u-kws');
          (ev.kw || []).forEach(function (k) {
            if (V.KW_CH[k] && !kws.querySelector('.kw-' + k)) kws.appendChild(h('i', { class: 'kw kw-' + k, text: V.KW_CH[k] }));
          });
          Fx.shake(el, 'glow');
        }
        await wait(110);
        break;
      case 'freeze':
        el = unitOf(ev.uid);
        if (el) { el.classList.add('frozen'); el.classList.remove('ready'); c = pos(el); Fx.burst(c.x, c.y, 'ice', 20, 200); Fx.floatText(c.x, c.y, '凍結', 'ice'); }
        logFx(un(ev.uid) + ' 被凍結', 'ice');
        await wait(160);
        break;
      case 'mana':
        el = heroOf(ev.seat);
        if (el) { c = pos(el); Fx.floatText(c.x, c.y + 30, '法力 +' + ev.n, 'mana'); }
        logFx(pn(ev.seat) + ' 獲得 ' + ev.n + ' 點法力', 'mana');
        break;
      case 'res':
        el = heroOf(ev.seat);
        log('共鳴！（' + C.RACES[ev.race].n + '）', 'good');
        if (el) { c = pos(el); Fx.floatText(c.x, c.y - 26, '共鳴！', 'up'); }
        await wait(160);
        break;
      case 'trig':
        el = unitOf(ev.uid);
        if (el) Fx.shake(el, 'glow');
        await wait(90);
        break;
      case 'out':
        log(pn(ev.seat) + (ev.why === 'panic' ? ' 陷入恐慌，精神崩潰了！' : ' 的生命歸零，倒下了！'), 'sys');
        el = heroOf(ev.seat);
        if (el) { el.classList.add('dead'); c = pos(el); Fx.burst(c.x, c.y, ev.why === 'panic' ? 'fear' : 'blood', 60, 420); }
        await banner(v.players[ev.seat].name + (ev.why === 'panic' ? ' 恐慌崩潰！' : ' 倒下了！'), ev.why === 'panic' ? 'fear' : 'red', 1000);
        break;
      case 'win':
        await wait(300);
        break;
      case 'msg':
        log(esc(ev.text), 'sys');
        if (!ev.quiet) await banner(ev.text, 'small', 900);
        break;
      case 'doom':
        log(un(ev.uid) + (ev.why === 'poison' ? ' 中了劇毒' : ' 被處決'), 'bad');
        el = unitOf(ev.uid);
        if (el) { c = pos(el); Fx.floatText(c.x, c.y, ev.why === 'poison' ? '劇毒！' : '處決！', 'fear'); Fx.burst(c.x, c.y, 'fear', 18, 220); }
        await wait(220);
        break;
      case 'trample':
        el = unitOf(ev.uid);
        if (el) { c = pos(el); Fx.floatText(c.x, c.y - c.h * 0.3, '踐踏！', 'up'); }
        log(un(ev.uid) + ' 踐踏！', 'atk');
        break;
    }
  }

  window.LDBattle = { start: start, stop: stop, active: function () { return !!S; } };
})();
