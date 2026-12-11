/* 龍德幻境 — 主程式：主選單、單人對戰、牌組、商店、連線大廳、規則 */
(function () {
  'use strict';
  var C = window.LDCards, V = window.LDView, h = V.h, P = window.LDProfile, Fx = window.LDFx, SS = window.LDSession;
  var $ = function (id) { return document.getElementById(id); };
  var cur = 'home';
  var TITLES = { home: '', decks: '牌組編輯', shop: '龍德商店', lobby: '連線對戰', rules: '遊戲規則', battle: '' };
  var LEVELS = [null, { n: '見習', d: '電腦使用一般等級的牌，偶爾會失誤' }, { n: '老練', d: '電腦有一半是稀有牌' }, { n: '傳說', d: '電腦全部是珍貴等級的牌' }];
  var REWARD = { win: [0, 60, 90, 130], lose: [0, 20, 25, 30], onlineWin: 150, onlineLose: 50 };

  // ───────── 共用 ─────────
  function toast(msg, cls) {
    var t = h('div', { class: 'toast ' + (cls || ''), text: msg });
    $('toasts').appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, 2200);
    setTimeout(function () { t.remove(); }, 2700);
  }
  window.LDToast = toast;

  function modal(content, o) {
    o = o || {};
    var m = $('modal');
    m.innerHTML = '';
    var box = h('div', { class: 'modal-box ' + (o.cls || '') }, content);
    m.appendChild(box);
    m.classList.remove('hidden');
    m.onclick = function (e) { if (e.target === m && o.closable !== false) closeModal(); };
    return box;
  }
  function closeModal() { $('modal').classList.add('hidden'); $('modal').innerHTML = ''; }
  function confirmBox(title, text, yes) {
    modal([
      h('h2', { text: title }), h('p', { class: 'muted', text: text }),
      h('div', { class: 'row end' }, [
        h('button', { class: 'btn', text: '取消', onclick: closeModal }),
        h('button', { class: 'btn gold', text: '確定', onclick: function () { closeModal(); yes(); } })
      ])
    ]);
  }
  window.LDConfirm = confirmBox;

  function refreshTop() {
    var p = P.get();
    $('tb-coin-n').textContent = p.coins;
    $('tb-name').textContent = '🧙 ' + p.name;
  }
  function show(name) {
    cur = name;
    Array.prototype.forEach.call(document.querySelectorAll('.screen'), function (s) { s.classList.toggle('on', s.id === 'scr-' + name); });
    document.body.classList.toggle('in-battle', name === 'battle');
    $('tb-back').style.visibility = name === 'home' ? 'hidden' : 'visible';
    $('tb-title').textContent = TITLES[name] || '';
    hideHover();
    refreshTop();
    if (name === 'home') renderHome();
    if (name === 'decks') renderDecks();
    if (name === 'shop') renderShop();
    if (name === 'lobby') renderLobby();
    if (name === 'rules') renderRules();
  }

  // 滑鼠移到卡片上的放大預覽（牌組、商店用）
  var hover = null;
  function bindHover(el, id, g) {
    el.addEventListener('mouseenter', function () {
      if (!hover) { hover = h('div', { class: 'hover-preview' }); document.body.appendChild(hover); }
      hover.innerHTML = '';
      hover.appendChild(V.detailEl(id, g));
      var r = el.getBoundingClientRect();
      hover.classList.toggle('left', r.left + r.width / 2 > window.innerWidth * 0.5);
      hover.classList.add('on');
    });
    el.addEventListener('mouseleave', hideHover);
  }
  function hideHover() { if (hover) hover.classList.remove('on'); }

  // ───────── 主選單 ─────────
  function renderHome() {
    var p = P.get(), root = $('scr-home');
    root.innerHTML = '';
    var orbit = h('div', { class: 'logo-orbit' });
    Object.keys(C.RACES).filter(function (k) { return k !== 'neutral'; }).forEach(function (k, i) {
      var r = C.RACES[k];
      orbit.appendChild(h('i', { style: '--i:' + i + ';--rc:' + r.c, title: r.n, text: r.icon }));
    });
    var deck = p.decks[p.deckSel];
    root.appendChild(h('div', { class: 'home' }, [
      h('div', { class: 'logo' }, [
        orbit,
        h('div', { class: 'logo-sub', text: 'LONGDE · REALM OF ILLUSION' }),
        h('h1', { text: '龍德幻境' }),
        h('div', { class: 'logo-tag', text: '生命 ・ 法力 ・ 恐慌　　十大種族的魔法卡牌對決' })
      ]),
      h('div', { class: 'menu' }, [
        menuBtn('⚔️', '單人對戰', '與電腦進行 1v1 或 2v2', openSolo, 'main'),
        menuBtn('🌐', '連線對戰', '區網大廳・開主機和朋友對戰', function () { show('lobby'); }),
        menuBtn('🃏', '牌組', '編輯你的 30 張牌組', function () { show('decks'); }),
        menuBtn('🏪', '商店', '用龍德幣召喚卡牌、購買外觀', function () { show('shop'); }),
        menuBtn('📖', '規則', '第一次玩先看這裡', function () { show('rules'); })
      ]),
      P.freeTen() > 0 ? h('button', { class: 'btn gold gift-btn', onclick: function () { show('shop'); doGacha(10, true); } }, [
        h('b', { text: '🎁 新手禮物：免費十連召喚' }), h('small', { text: '（剩 ' + P.freeTen() + ' 次）' })
      ]) : null,
      h('div', { class: 'home-foot' }, [
        h('span', { text: '出戰牌組：' + (deck ? deck.name : '（無）') }),
        h('span', { text: '戰績 ' + p.stats.w + ' 勝 ' + p.stats.l + ' 敗' })
      ])
    ]));
  }
  function menuBtn(icon, title, sub, fn, cls) {
    return h('button', { class: 'menu-btn ' + (cls || ''), onclick: fn }, [
      h('span', { class: 'mb-icon', text: icon }),
      h('span', { class: 'mb-text' }, [h('b', { text: title }), h('small', { text: sub })])
    ]);
  }

  // ───────── 單人對戰 ─────────
  var solo = { mode: '1v1', level: 1 };
  function openSolo() {
    var p = P.get();
    function draw() {
      var deckErr = P.deckError();
      modal([
        h('h2', { text: '單人對戰' }),
        h('div', { class: 'field-label', text: '模式' }),
        h('div', { class: 'seg' }, ['1v1', '2v2'].map(function (m) {
          return h('button', { class: 'seg-btn' + (solo.mode === m ? ' on' : ''), onclick: function () { solo.mode = m; draw(); } }, [
            h('b', { text: m === '1v1' ? '1 對 1' : '2 對 2' }), h('small', { text: m === '1v1' ? '單挑一名電腦' : '你和電腦隊友對抗兩名電腦' })
          ]);
        })),
        h('div', { class: 'field-label', text: '難度' }),
        h('div', { class: 'seg' }, [1, 2, 3].map(function (l) {
          return h('button', { class: 'seg-btn' + (solo.level === l ? ' on' : ''), onclick: function () { solo.level = l; draw(); } }, [
            h('b', { text: LEVELS[l].n }), h('small', { text: LEVELS[l].d + '　勝利 +' + reward(true, false, l, solo.mode) + ' 幣' })
          ]);
        })),
        h('div', { class: 'field-label', text: '出戰牌組' }),
        h('div', { class: 'deck-pick' }, p.decks.map(function (d, i) {
          return h('button', { class: 'deck-chip' + (i === p.deckSel ? ' on' : ''), text: d.name + '（' + d.cards.length + '）', onclick: function () { p.deckSel = i; P.save(); draw(); } });
        })),
        deckErr ? h('p', { class: 'warn', text: '⚠ ' + deckErr + '，請先到「牌組」調整。' }) : null,
        h('div', { class: 'row end' }, [
          h('button', { class: 'btn', text: '取消', onclick: closeModal }),
          h('button', { class: 'btn gold', text: '開始對戰', disabled: deckErr ? 'disabled' : null, onclick: function () { closeModal(); startLocal(solo.mode, solo.level); } })
        ])
      ], { cls: 'wide' });
    }
    draw();
  }
  function reward(win, online, level, mode) {
    var n = online ? (win ? REWARD.onlineWin : REWARD.onlineLose) : (win ? REWARD.win[level] : REWARD.lose[level]);
    if (mode === '2v2') n = Math.round(n * 1.2);
    return n;
  }
  function startLocal(mode, level, extra) {
    var p = P.get();
    var err = P.deckError();
    if (err) return toast(err);
    var o = { mode: mode, level: level, name: p.name, deck: P.deckCards(), back: p.skins.back };
    if (extra) for (var k in extra) o[k] = extra[k];
    var session = new SS.LocalSession(o);
    show('battle');
    window.LDBattle.start({
      session: session, board: p.skins.board,
      onEnd: function (res) { showResult(res, { online: false, level: level, mode: mode }); }
    });
  }
  function showResult(res, ctx) {
    var p = P.get();
    var coins = res.draw ? reward(false, ctx.online, ctx.level, ctx.mode) : reward(res.win, ctx.online, ctx.level, ctx.mode);
    p.coins += coins;
    if (res.win) p.stats.w++; else if (!res.draw) p.stats.l++;
    P.save();
    var title = res.draw ? '平手' : res.win ? '勝利' : '敗北';
    var me = res.view.players[res.view.you];
    var why = res.draw ? '雙方同時倒下' : res.win ? '你守住了心神，擊敗了對手！' : (me.panic <= 0 ? '你的恐慌值歸零，精神崩潰了……' : me.hp <= 0 ? '你的生命值歸零了……' : '隊伍被擊敗了……');
    var c = { x: window.innerWidth / 2, y: window.innerHeight * 0.4 };
    if (res.win) { Fx.burst(c.x, c.y, 'gold', 90, 620); Fx.ring(c.x, c.y, 'gold', 360, 12); }
    modal([
      h('div', { class: 'result ' + (res.draw ? 'draw' : res.win ? 'win' : 'lose') }, [
        h('div', { class: 'result-title', text: title }),
        h('p', { class: 'muted', text: why }),
        h('div', { class: 'result-coins' }, [h('span', { class: 'coin big' }), h('b', { text: '+' + coins }), h('small', { text: ' 龍德幣' })]),
        h('div', { class: 'row center' }, [
          ctx.online
            ? h('button', { class: 'btn gold', text: '回到房間', onclick: function () { closeModal(); window.LDBattle.stop(); show('lobby'); } })
            : h('button', { class: 'btn gold', text: '再來一場', onclick: function () { closeModal(); startLocal(ctx.mode, ctx.level); } }),
          ctx.online ? null : h('button', { class: 'btn', text: '回主選單', onclick: function () { closeModal(); window.LDBattle.stop(); show('home'); } })
        ])
      ])
    ], { closable: false, cls: 'result-box' });
    refreshTop();
  }

  // ───────── 牌組 ─────────
  var dk = { race: 'all', type: 'all' };
  function renderDecks() {
    var p = P.get(), root = $('scr-decks');
    root.innerHTML = '';
    var deck = p.decks[p.deckSel];
    var cnt = {};
    if (deck) deck.cards.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; });

    // 左：牌組清單
    var left = h('div', { class: 'dk-left panel' }, [
      h('h3', { text: '我的牌組' }),
      h('div', { class: 'dk-list' }, p.decks.map(function (d, i) {
        return h('button', { class: 'dk-item' + (i === p.deckSel ? ' on' : ''), onclick: function () { p.deckSel = i; P.save(); renderDecks(); } }, [
          h('b', { text: d.name }),
          h('small', { class: d.cards.length === C.DECK_SIZE ? '' : 'warn', text: d.cards.length + ' / ' + C.DECK_SIZE + (i === p.deckSel ? '　出戰中' : '') })
        ]);
      })),
      h('div', { class: 'dk-actions' }, [
        h('button', { class: 'btn small', text: '＋ 新牌組', onclick: function () {
          if (p.decks.length >= 8) return toast('最多 8 副牌組');
          p.decks.push({ name: '新牌組 ' + (p.decks.length + 1), cards: [] }); p.deckSel = p.decks.length - 1; P.save(); renderDecks();
        } }),
        h('button', { class: 'btn small', text: '改名', onclick: function () { if (deck) askText('牌組名稱', deck.name, 10, function (v) { deck.name = v; P.save(); renderDecks(); }); } }),
        h('button', { class: 'btn small', text: '複製', onclick: function () {
          if (!deck) return;
          if (p.decks.length >= 8) return toast('最多 8 副牌組');
          p.decks.push({ name: deck.name + ' 複本', cards: deck.cards.slice() }); p.deckSel = p.decks.length - 1; P.save(); renderDecks();
        } }),
        h('button', { class: 'btn small danger', text: '刪除', onclick: function () {
          if (!deck) return;
          if (p.decks.length <= 1) return toast('至少要保留一副牌組');
          confirmBox('刪除牌組', '確定要刪除「' + deck.name + '」嗎？', function () { p.decks.splice(p.deckSel, 1); p.deckSel = 0; P.save(); renderDecks(); });
        } })
      ]),
      h('p', { class: 'muted small', text: '左鍵加入牌組，右鍵或點右側清單移除。每種牌最多 2 張，特殊牌 1 張。' })
    ]);

    // 中：收藏
    var chips = h('div', { class: 'dk-filters' });
    var raceRow = h('div', { class: 'chips' }, [chip('全部', dk.race === 'all', function () { dk.race = 'all'; renderDecks(); })]);
    Object.keys(C.RACES).forEach(function (k) {
      var b = chip(C.RACES[k].icon + ' ' + C.RACES[k].n, dk.race === k, function () { dk.race = k; renderDecks(); });
      b.style.setProperty('--rc', C.RACES[k].c);
      raceRow.appendChild(b);
    });
    var typeRow = h('div', { class: 'chips' }, [chip('全部類型', dk.type === 'all', function () { dk.type = 'all'; renderDecks(); })]);
    Object.keys(C.TYPES).forEach(function (k) { typeRow.appendChild(chip(C.TYPES[k].n, dk.type === k, function () { dk.type = k; renderDecks(); })); });
    chips.appendChild(raceRow); chips.appendChild(typeRow);

    var grid = h('div', { class: 'dk-grid' });
    var cards = C.collectible.filter(function (c) { return (dk.race === 'all' || c.race === dk.race) && (dk.type === 'all' || c.type === dk.type); });
    var typeOrder = { unit: 0, skill: 1, spell: 2, equip: 3, trap: 4, special: 5 };
    cards.sort(function (a, b) { return (typeOrder[a.type] - typeOrder[b.type]) || (a.cost - b.cost); });
    cards.forEach(function (c) {
      var own = P.owned(c.id), g = P.grade(c.id) || 1, used = cnt[c.id] || 0;
      var cell = h('div', { class: 'dk-cell' + (own ? '' : ' locked') + (used ? ' used' : '') });
      var el = V.cardEl(c.id, g);
      cell.appendChild(el);
      cell.appendChild(h('div', { class: 'dk-count', text: own ? ('已放 ' + used + ' / 擁有 ' + own) : '尚未取得（商店召喚）' }));
      bindHover(cell, c.id, g);
      cell.addEventListener('click', function () { addToDeck(c.id); });
      cell.addEventListener('contextmenu', function (e) { e.preventDefault(); removeFromDeck(c.id); });
      grid.appendChild(cell);
    });
    var mid = h('div', { class: 'dk-mid' }, [chips, grid]);

    // 右：目前牌組
    var right = h('div', { class: 'dk-right panel' });
    if (deck) {
      var err = P.deckError();
      right.appendChild(h('h3', {}, [deck.name, h('span', { class: 'dk-n' + (deck.cards.length === C.DECK_SIZE ? ' ok' : ''), text: ' ' + deck.cards.length + ' / ' + C.DECK_SIZE })]));
      // 費用曲線
      var curve = [0, 0, 0, 0, 0, 0, 0, 0];
      deck.cards.forEach(function (id) { var d = C.get(id); curve[Math.min(7, d.ct === 'm' ? d.cost : 0)]++; });
      var mx = Math.max.apply(null, curve.concat([1]));
      right.appendChild(h('div', { class: 'dk-curve', title: '法力費用分布' }, curve.map(function (n, i) {
        return h('div', { class: 'cv' }, [h('i', { style: 'height:' + (n / mx * 100) + '%' }), h('small', { text: i === 7 ? '7+' : String(i) })]);
      })));
      var ids = Object.keys(cnt).sort(function (a, b) {
        var da = C.get(a), db = C.get(b);
        return (typeOrder[da.type] - typeOrder[db.type]) || (da.cost - db.cost);
      });
      var list = h('div', { class: 'dk-rows' });
      ids.forEach(function (id) {
        var d = C.get(id), g = P.grade(id) || 1;
        var row = h('button', { class: 'dk-row g' + g, title: '點一下移除一張', onclick: function () { removeFromDeck(id); } }, [
          h('span', { class: 'r-cost ct-' + d.ct, text: C.costLabel(d) }),
          h('span', { class: 'r-icon', text: d.icon }),
          h('span', { class: 'r-name', text: d.name }),
          h('span', { class: 'r-type', text: C.TYPES[d.type].n.charAt(0) }),
          h('span', { class: 'r-n', text: '×' + cnt[id] })
        ]);
        row.style.setProperty('--rc', C.RACES[d.race].c);
        row.style.setProperty('--gc', C.GRADES[g - 1].c);
        bindHover(row, id, g);
        list.appendChild(row);
      });
      if (!ids.length) list.appendChild(h('p', { class: 'muted', text: '牌組是空的，從左邊點卡牌加入。' }));
      right.appendChild(list);
      right.appendChild(h('div', { class: 'dk-actions' }, [
        h('button', { class: 'btn small', text: '自動補滿', onclick: autoFill }),
        h('button', { class: 'btn small danger', text: '清空', onclick: function () { deck.cards = []; P.save(); renderDecks(); } })
      ]));
      right.appendChild(h('p', { class: err ? 'warn small' : 'ok small', text: err ? '⚠ ' + err : '✓ 牌組可以出戰' }));
    }
    root.appendChild(h('div', { class: 'dk-wrap' }, [left, mid, right]));
  }
  function chip(text, on, fn) { return h('button', { class: 'chip' + (on ? ' on' : ''), text: text, onclick: fn }); }
  function addToDeck(id) {
    var p = P.get(), deck = p.decks[p.deckSel], d = C.get(id);
    if (!deck) return;
    var own = P.owned(id);
    if (!own) return toast('還沒有這張牌，到商店召喚看看');
    if (deck.cards.length >= C.DECK_SIZE) return toast('牌組已經 ' + C.DECK_SIZE + ' 張了');
    var n = deck.cards.filter(function (x) { return x === id; }).length;
    if (n >= Math.min(own, C.maxCopies(id))) return toast(d.type === 'special' ? '特殊牌每種只能放 1 張' : '已達這張牌的上限');
    deck.cards.push(id); P.save(); keepScroll(renderDecks);
  }
  function removeFromDeck(id) {
    var p = P.get(), deck = p.decks[p.deckSel];
    if (!deck) return;
    var i = deck.cards.lastIndexOf(id);
    if (i < 0) return;
    deck.cards.splice(i, 1); P.save(); keepScroll(renderDecks);
  }
  function keepScroll(fn) {
    var g = document.querySelector('.dk-grid'), r = document.querySelector('.dk-rows');
    var a = g ? g.scrollTop : 0, b = r ? r.scrollTop : 0;
    fn();
    g = document.querySelector('.dk-grid'); r = document.querySelector('.dk-rows');
    if (g) g.scrollTop = a; if (r) r.scrollTop = b;
    hideHover();
  }
  function autoFill() {
    var p = P.get(), deck = p.decks[p.deckSel];
    if (!deck) return;
    // 以牌組裡最多的兩個種族為主，不足就挑收藏最多的
    var rc = {};
    deck.cards.forEach(function (id) { var r = C.get(id).race; if (r !== 'neutral') rc[r] = (rc[r] || 0) + 1; });
    var races = Object.keys(rc).sort(function (a, b) { return rc[b] - rc[a]; }).slice(0, 2);
    var all = Object.keys(C.RACES).filter(function (r) { return r !== 'neutral'; });
    while (races.length < 2) { var pick = all[Math.floor(Math.random() * all.length)]; if (races.indexOf(pick) < 0) races.push(pick); }
    var pool = C.collectible.filter(function (c) { return P.owned(c.id) && (c.race === 'neutral' || races.indexOf(c.race) >= 0); });
    // 種族牌優先，其次中立；費用低的先放
    pool.sort(function (a, b) { return ((a.race === 'neutral') - (b.race === 'neutral')) || (a.type === 'unit' ? 0 : 1) - (b.type === 'unit' ? 0 : 1) || Math.random() - 0.5; });
    var guard = 0;
    while (deck.cards.length < C.DECK_SIZE && guard++ < 400) {
      var added = false;
      for (var i = 0; i < pool.length && deck.cards.length < C.DECK_SIZE; i++) {
        var c = pool[i], n = deck.cards.filter(function (x) { return x === c.id; }).length;
        if (n < Math.min(P.owned(c.id), C.maxCopies(c.id)) && n < guard) { deck.cards.push(c.id); added = true; }
      }
      if (!added && guard > 3) break;
    }
    P.save(); renderDecks();
    toast('已用' + races.map(function (r) { return C.RACES[r].n; }).join('＋') + '補滿牌組');
  }
  function askText(title, value, max, done) {
    var inp = h('input', { class: 'input', type: 'text', maxlength: max, value: value });
    function ok() { var v = inp.value.trim(); if (!v) return; closeModal(); done(v); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') ok(); });
    modal([h('h2', { text: title }), inp, h('div', { class: 'row end' }, [
      h('button', { class: 'btn', text: '取消', onclick: closeModal }), h('button', { class: 'btn gold', text: '確定', onclick: ok })
    ])]);
    setTimeout(function () { inp.focus(); inp.select(); }, 30);
  }

  // ───────── 商店 ─────────
  var shopTab = 'gacha';
  function renderShop() {
    var p = P.get(), root = $('scr-shop');
    root.innerHTML = '';
    var G = P.GACHA;
    var tabs = h('div', { class: 'tabs' }, [
      h('button', { class: 'tab' + (shopTab === 'gacha' ? ' on' : ''), text: '✨ 卡牌召喚', onclick: function () { shopTab = 'gacha'; renderShop(); } }),
      h('button', { class: 'tab' + (shopTab === 'skin' ? ' on' : ''), text: '🎨 外觀', onclick: function () { shopTab = 'skin'; renderShop(); } })
    ]);
    var body;
    if (shopTab === 'gacha') {
      var total = C.collectible.length, have = C.collectible.filter(function (c) { return P.owned(c.id); }).length;
      var g3 = C.collectible.filter(function (c) { return P.grade(c.id) === 3; }).length;
      body = h('div', { class: 'shop-gacha' }, [
        h('div', { class: 'altar' }, [h('div', { class: 'altar-ring r1' }), h('div', { class: 'altar-ring r2' }), h('div', { class: 'altar-ring r3' }), h('div', { class: 'altar-core', text: '🐉' })]),
        h('div', { class: 'gacha-side panel' }, [
          h('h3', { text: '龍德召喚陣' }),
          h('p', { class: 'muted', text: '投入龍德幣，從幻境中召喚卡牌。抽到更高等級會讓該卡升階；重複且已滿的卡會退還龍德幣。' }),
          h('div', { class: 'rates' }, [
            rateRow(0, G.rates[0]), rateRow(1, G.rates[1]), rateRow(2, G.rates[2])
          ]),
          h('p', { class: 'muted small', text: '十連召喚最後一張保證稀有以上。部分傳說卡牌只能從這裡取得。' }),
          P.freeTen() > 0 ? h('button', { class: 'btn gold big gift-btn', onclick: function () { doGacha(10, true); } }, [
            h('b', { text: '🎁 免費十連召喚' }), h('small', { text: '新手禮物，剩 ' + P.freeTen() + ' 次' })
          ]) : null,
          h('div', { class: 'row' }, [
            h('button', { class: 'btn gold big', onclick: function () { doGacha(1); } }, [h('b', { text: '召喚 1 次' }), h('small', {}, [h('span', { class: 'coin' }), ' ' + G.one])]),
            h('button', { class: 'btn gold big', onclick: function () { doGacha(10); } }, [h('b', { text: '召喚 10 次' }), h('small', {}, [h('span', { class: 'coin' }), ' ' + G.ten])])
          ]),
          h('div', { class: 'coll-stat' }, [
            h('span', { text: '收藏 ' + have + ' / ' + total }),
            h('span', { text: '珍貴等級 ' + g3 + ' 張' })
          ])
        ])
      ]);
    } else {
      body = h('div', { class: 'shop-skins' }, [
        h('h3', { text: '卡背' }),
        h('div', { class: 'skin-row' }, P.SKINS.back.map(function (s) { return skinCell('back', s); })),
        h('h3', { text: '戰場' }),
        h('div', { class: 'skin-row' }, P.SKINS.board.map(function (s) { return skinCell('board', s); }))
      ]);
    }
    root.appendChild(h('div', { class: 'shop-wrap' }, [tabs, body]));
  }
  function rateRow(i, r) {
    var g = C.GRADES[i];
    return h('div', { class: 'rate' }, [h('i', { style: 'background:' + g.c }), h('b', { text: g.n, style: 'color:' + g.c }), h('span', { text: Math.round(r * 100) + '%' })]);
  }
  function skinCell(kind, s) {
    var p = P.get(), has = P.hasSkin(s.id), using = p.skins[kind] === s.id;
    var pv = kind === 'back' ? V.backEl(s.id) : h('div', { class: 'board-swatch board-' + s.id }, h('div', { class: 'bt-felt' }));
    var btn;
    if (using) btn = h('button', { class: 'btn small', text: '使用中', disabled: 'disabled' });
    else if (has) btn = h('button', { class: 'btn small gold', text: '使用', onclick: function () { P.useSkin(kind, s.id); renderShop(); } });
    else btn = h('button', { class: 'btn small gold', onclick: function () {
      if (p.coins < s.price) return toast('龍德幣不足（需要 ' + s.price + '）');
      confirmBox('購買外觀', '花費 ' + s.price + ' 龍德幣購買「' + s.name + '」？', function () {
        if (P.buySkin(kind, s.id)) { toast('已購買並換上「' + s.name + '」', 'good'); renderShop(); refreshTop(); }
      });
    } }, [h('span', { class: 'coin' }), ' ' + s.price]);
    return h('div', { class: 'skin-cell' + (using ? ' on' : '') }, [pv, h('b', { text: s.name }), btn]);
  }
  function doGacha(times, free) {
    var res = P.gacha(times, free);
    if (!res) return toast(free ? '免費召喚已經用完了' : '龍德幣不足，去對戰賺一些吧');
    if (free) times = 10;
    refreshTop();
    var grid = h('div', { class: 'gacha-grid n' + res.length });
    var best = 1;
    res.forEach(function (r, i) {
      best = Math.max(best, r.g);
      var label = r.kind === 'new' ? 'NEW' : r.kind === 'up' ? '升階！' : r.kind === 'copy' ? '+1 張' : '重複 +' + r.refund;
      var cell = h('div', { class: 'gacha-cell k-' + r.kind + ' g' + r.g, style: '--d:' + (i * 0.13) + 's' }, [
        h('div', { class: 'flip' }, [V.backEl(P.get().skins.back, 'face-back'), V.cardEl(r.id, r.g, { cls: 'face-front' })]),
        h('div', { class: 'gacha-tag', text: label })
      ]);
      bindHover(cell, r.id, r.g);
      grid.appendChild(cell);
    });
    modal([
      h('h2', { text: '召喚結果' }),
      grid,
      h('div', { class: 'row center' }, [
        P.freeTen() > 0
          ? h('button', { class: 'btn', text: '再免費召喚 10 次', onclick: function () { closeModal(); doGacha(10, true); } })
          : h('button', { class: 'btn', text: '再召喚 ' + times + ' 次', onclick: function () { closeModal(); doGacha(times); } }),
        h('button', { class: 'btn gold', text: '收下', onclick: function () { closeModal(); hideHover(); if (cur === 'shop') renderShop(); else show(cur); } })
      ])
    ], { cls: 'gacha-box', closable: false });
    var c = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    Fx.ring(c.x, c.y, best === 3 ? 'gold' : best === 2 ? 'mana' : 'white', 420, 12);
    Fx.burst(c.x, c.y, best === 3 ? 'gold' : 'arcane', best === 3 ? 120 : 50, 620);
  }

  // ───────── 連線大廳 ─────────
  var net = null, netSession = null, room = null, roomList = [], connecting = false;
  var addr = '';
  var HOST = window.LDHost || null;          // 桌面版才有：遊戲內開主機 + 區網大廳
  var hosting = null, hostBusy = false;      // hosting = { port, addrs }
  var lan = { listening: false, hosts: [] }, lanBox = null, lanTimer = null;
  var chatLog = [], lbChat = null;
  function defaultAddr() {
    if (addr) return addr;
    try { var saved = localStorage.getItem('longde-server'); if (saved) return saved; } catch (e) { }
    return /^https?:$/.test(location.protocol) ? location.host : 'localhost:8377';
  }
  function connect(to) {
    var p = P.get();
    if (net || connecting) return;
    var a = typeof to === 'string' ? to : (document.querySelector('#lb-addr') || {}).value || defaultAddr();
    a = a.trim().replace(/^(ws|http)s?:\/\//, '').replace(/\/+$/, '');
    if (!a) return;
    addr = a;
    connecting = true; renderLobby();
    var n = new SS.Net();
    n.connect('ws://' + a, p.name).then(function () {
      net = n; connecting = false;
      try { localStorage.setItem('longde-server', a); } catch (e) { }
      netSession = new SS.NetSession(net);
      netSession.onIncoming = startNetBattle;
      net.onRooms = function (l) { roomList = l; if (cur === 'lobby' && !room) renderLobby(); };
      net.onRoom = function (r) { if (!room) chatLog = []; room = r; if (cur === 'lobby') renderLobby(); };
      net.onLeft = function () { room = null; chatLog = []; if (cur === 'lobby') renderLobby(); };
      net.onErr = function (m) { if (window.LDBattle.active() && netSession.onError) netSession.onError(m); else toast(m); };
      net.onChat = function (m) {
        chatLog.push(m);
        if (chatLog.length > 100) chatLog.shift();
        if (lbChat) chatRow(lbChat.list, m);
        if (window.LDBattle.active() && netSession && netSession.onChat) netSession.onChat(m);
        else if (cur !== 'lobby' && !m.sys) toast('💬 ' + m.from + '：' + m.text);
      };
      chatLog = [];
      net.onClose = function () {
        net = null; netSession = null; room = null; roomList = []; chatLog = [];
        toast('與伺服器的連線中斷了');
        if (cur === 'battle') { window.LDBattle.stop(); closeModal(); show('lobby'); }
        else if (cur === 'lobby') renderLobby();
      };
      toast('已連線到伺服器', 'good');
      renderLobby();
    }).catch(function (e) {
      connecting = false;
      toast(e.message + '：請確認伺服器已啟動、位址正確');
      renderLobby();
    });
  }
  function startNetBattle() {
    var p = P.get();
    closeModal();
    show('battle');
    var mode = room ? room.mode : '1v1';
    window.LDBattle.start({
      session: netSession, board: p.skins.board, chatHistory: chatLog.slice(-8),
      onEnd: function (res) { showResult(res, { online: true, mode: mode }); }
    });
  }
  function netDeckMsg(t, extra) {
    var err = P.deckError();
    if (err) { toast(err); return null; }
    var m = { t: t, deck: P.deckCards(), back: P.get().skins.back };
    if (extra) for (var k in extra) m[k] = extra[k];
    return m;
  }
  function renderLobby() {
    var p = P.get(), root = $('scr-lobby');
    root.innerHTML = '';
    var wrap = h('div', { class: net ? 'lb-main' : 'lobby' });
    lanBox = null;
    if (HOST && (hosting || !net)) wrap.appendChild(hostPanel());
    if (HOST && !net) {
      lanBox = h('div', { class: 'panel lb-rooms lb-lan' });
      renderLan();
      wrap.appendChild(lanBox);
    }
    if (!net) {
      wrap.appendChild(h('div', { class: 'panel lb-connect' }, [
        h('h3', { text: HOST ? '手動輸入位址' : '連線到對戰伺服器' }),
        h('p', { class: 'muted', text: HOST
          ? '區網大廳找不到主機時（例如不同網段），可以直接輸入主機畫面上顯示的「IP:埠號」。'
          : '想在遊戲裡直接開主機，請改用遊戲資料夾裡的「龍德幻境.vbs」開啟桌面版。也可以由一位玩家執行「啟動伺服器.bat」，其他人在下面輸入「IP:埠號」連線。' }),
        h('div', { class: 'row' }, [
          h('input', { id: 'lb-addr', class: 'input grow', type: 'text', value: defaultAddr(), placeholder: '例如 192.168.1.20:8377', onkeydown: function (e) { if (e.key === 'Enter') connect(); } }),
          h('button', { class: 'btn gold', text: connecting ? '連線中…' : '連線', disabled: connecting ? 'disabled' : null, onclick: connect })
        ]),
        h('p', { class: 'muted small', text: '連線對戰勝利可獲得 ' + REWARD.onlineWin + ' 龍德幣（2v2 再多兩成）。空的座位會由電腦補上。' })
      ]));
    } else if (!room) {
      var deck = p.decks[p.deckSel];
      var code = h('input', { class: 'input', type: 'text', maxlength: 4, placeholder: '房號', style: 'width:7em' });
      wrap.appendChild(h('div', { class: 'panel lb-head' }, [
        h('div', {}, [h('b', { text: '出戰牌組：' }), deck ? deck.name : '（無）', h('button', { class: 'btn tiny', text: '更換', style: 'margin-left:1em', onclick: function () { show('decks'); } })]),
        h('div', { class: 'row' }, [
          h('button', { class: 'btn gold', text: '建立 1v1 房間', onclick: function () { var m = netDeckMsg('create', { mode: '1v1' }); if (m) net.send(m); } }),
          h('button', { class: 'btn gold', text: '建立 2v2 房間', onclick: function () { var m = netDeckMsg('create', { mode: '2v2' }); if (m) net.send(m); } }),
          h('span', { class: 'grow' }),
          code,
          h('button', { class: 'btn', text: '用房號加入', onclick: function () { var m = netDeckMsg('join', { code: code.value }); if (m) net.send(m); } }),
          h('button', { class: 'btn', text: '中斷連線', onclick: function () { var n = net; net.onClose = null; n.close(); net = null; netSession = null; roomList = []; renderLobby(); } })
        ])
      ]));
      var list = h('div', { class: 'panel lb-rooms' }, [h('h3', { text: '房間列表' })]);
      if (!roomList.length) list.appendChild(h('p', { class: 'muted', text: '目前沒有房間，建立一個吧。' }));
      roomList.forEach(function (r) {
        list.appendChild(h('div', { class: 'lb-room' }, [
          h('b', { class: 'lb-code', text: r.code }),
          h('span', { class: 'lb-mode', text: r.mode }),
          h('span', { class: 'grow', text: r.host + ' 的房間' }),
          h('span', { text: r.n + ' / ' + r.max + (r.playing ? '　對戰中' : '') }),
          h('button', { class: 'btn small gold', text: '加入', disabled: r.playing ? 'disabled' : null, onclick: function () { var m = netDeckMsg('join', { code: r.code }); if (m) net.send(m); } })
        ]));
      });
      wrap.appendChild(list);
    } else {
      var teams = room.mode === '2v2' ? [[0, 2], [1, 3]] : [[0], [1]];
      var seats = h('div', { class: 'lb-seats' });
      teams.forEach(function (t, ti) {
        var col = h('div', { class: 'lb-team t' + ti }, [h('h4', { text: ti === 0 ? '曦光陣營' : '暮影陣營' })]);
        t.forEach(function (s) {
          var x = room.seats[s], me = s === room.you;
          var cell = h('div', { class: 'lb-seat' + (x ? '' : ' empty') + (me ? ' me' : '') });
          if (x) {
            cell.appendChild(h('span', { class: 'lb-avatar', text: x.ai ? '🤖' : '🧙' }));
            cell.appendChild(h('b', { text: x.name + (me ? '（你）' : '') }));
            if (x.host) cell.appendChild(h('span', { class: 'lb-tag', text: '房主' }));
            if (x.ai) cell.appendChild(h('span', { class: 'lb-tag', text: '電腦' }));
            if (x.ai && room.isHost) cell.appendChild(h('button', { class: 'btn tiny', text: '移除', onclick: function () { net.send({ t: 'ai', seat: s, remove: 1 }); } }));
          } else {
            cell.appendChild(h('span', { class: 'muted', text: '空位（開始時由電腦補上）' }));
            cell.appendChild(h('button', { class: 'btn tiny', text: '換到這', onclick: function () { net.send({ t: 'seat', seat: s }); } }));
            if (room.isHost) cell.appendChild(h('button', { class: 'btn tiny', text: '＋電腦', onclick: function () { net.send({ t: 'ai', seat: s, level: 2 }); } }));
          }
          col.appendChild(cell);
        });
        seats.appendChild(col);
        if (ti === 0) seats.appendChild(h('div', { class: 'lb-vs', text: 'VS' }));
      });
      wrap.appendChild(h('div', { class: 'panel lb-room-view' }, [
        h('div', { class: 'lb-room-head' }, [
          h('div', {}, [h('small', { class: 'muted', text: '房號（告訴朋友）' }), h('div', { class: 'lb-bigcode', text: room.code })]),
          h('div', { class: 'lb-mode big', text: room.mode })
        ]),
        seats,
        h('div', { class: 'row end' }, [
          h('button', { class: 'btn', text: '離開房間', onclick: function () { net.send({ t: 'leave' }); } }),
          room.isHost
            ? h('button', { class: 'btn gold', text: '開始對戰', onclick: function () { net.send({ t: 'start' }); } })
            : h('span', { class: 'muted', text: '等待房主開始…' })
        ])
      ]));
    }
    if (net) root.appendChild(h('div', { class: 'lobby wide' }, [wrap, lobbyChat()]));
    else root.appendChild(wrap);
  }

  // ── 遊戲內開主機（桌面版） ──
  function hostPanel() {
    if (hosting) {
      var urls = hosting.addrs.length ? hosting.addrs : ['localhost'];
      return h('div', { class: 'panel lb-host on' }, [
        h('h3', {}, [h('span', { class: 'dot' }), '這台電腦正在當主機']),
        h('p', { class: 'muted small', text: '同一個網路的朋友打開遊戲 →「連線對戰」，就會在區網大廳看到你；沒有遊戲的朋友，用瀏覽器開下面的網址也能玩（點一下複製）：' }),
        h('div', { class: 'lb-urls' }, urls.map(function (ip) {
          var u = 'http://' + ip + ':' + hosting.port;
          return h('span', { class: 'lb-url', text: u, title: '點一下複製', onclick: function () { copyText(u); } });
        })),
        h('div', { class: 'row' }, [
          h('span', { class: 'muted small grow', text: '第一次開主機時 Windows 可能會問要不要允許網路存取，請選「允許」（私人網路）。' }),
          !net ? h('button', { class: 'btn', text: '回到我的主機', onclick: function () { connect('localhost:' + hosting.port); } }) : null,
          h('button', { class: 'btn', text: hostBusy ? '關閉中…' : '關閉主機', disabled: hostBusy ? 'disabled' : null, onclick: stopHost })
        ].filter(Boolean))
      ]);
    }
    return h('div', { class: 'panel lb-host' }, [
      h('h3', { text: '🏰 開設區網主機' }),
      h('p', { class: 'muted', text: '讓這台電腦當主機，同一個網路（公司、家裡 Wi-Fi）的朋友就能在區網大廳看到你、加入你的房間。不用另外開命令列視窗。' }),
      h('div', { class: 'row end' }, [
        h('button', { class: 'btn gold', text: hostBusy ? '開啟中…' : '開設主機', disabled: hostBusy ? 'disabled' : null, onclick: startHost })
      ])
    ]);
  }
  function startHost() {
    if (!HOST || hostBusy) return;
    hostBusy = true; renderLobby();
    HOST.start({ name: P.get().name }).then(function (r) {
      hostBusy = false;
      if (!r || !r.ok) { toast('開主機失敗：' + ((r && r.err) || '未知錯誤')); renderLobby(); return; }
      hosting = { port: r.port, addrs: r.addrs || [] };
      toast('主機已開啟（埠號 ' + r.port + '）', 'good');
      if (net) { net.onClose = null; net.close(); net = null; netSession = null; room = null; roomList = []; }
      connect('localhost:' + r.port);
    }, function (e) { hostBusy = false; toast('開主機失敗：' + e.message); renderLobby(); });
  }
  function stopHost() {
    if (!HOST || !hosting || hostBusy) return;
    var others = 0;
    roomList.forEach(function (r) { others += r.humans == null ? r.n : r.humans; });
    if (room) others -= 1; // 自己
    function go() {
      hostBusy = true;
      var isMine = net && /^(localhost|127\.0\.0\.1):/.test(addr);
      if (isMine) { net.onClose = null; net.close(); net = null; netSession = null; room = null; roomList = []; }
      renderLobby();
      HOST.stop().then(function () { hosting = null; hostBusy = false; toast('主機已關閉'); renderLobby(); },
        function () { hostBusy = false; renderLobby(); });
    }
    if (others > 0) confirmBox('要關閉主機嗎？', '還有其他玩家在房間裡，關閉後他們會被斷線。', go);
    else go();
  }
  function copyText(s) {
    function done() { toast('已複製：' + s, 'good'); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(done, fallback);
    else fallback();
    function fallback() {
      var t = h('textarea', { style: 'position:fixed;left:-999px' }); t.value = s; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); done(); } catch (e) { } t.remove();
    }
  }

  // ── 區網大廳：列出同網路的主機 ──
  function renderLan() {
    if (!lanBox) return;
    lanBox.innerHTML = '';
    lanBox.appendChild(h('div', { class: 'row' }, [
      h('h3', { class: 'grow', text: '📡 區網大廳' }),
      h('span', { class: 'lb-scan', text: lan.listening ? '正在搜尋同網路的主機…' : '無法監聽區網廣播（埠 8378 被占用？）' })
    ]));
    if (!lan.hosts.length) {
      lanBox.appendChild(h('p', { class: 'muted', text: '目前沒有找到主機。可以自己「開設主機」，或請朋友開一個。' }));
      return;
    }
    lan.hosts.forEach(function (x) {
      var a = (x.self ? 'localhost' : x.ip) + ':' + x.port;
      lanBox.appendChild(h('div', { class: 'lb-room' + (x.self ? ' lb-self' : '') }, [
        h('span', { class: 'lb-avatar', text: x.self ? '🏰' : '🧙' }),
        h('span', { class: 'grow' }, [h('b', { text: x.name + ' 的主機' + (x.self ? '（你）' : '') }), ' ', h('span', { class: 'lb-ip', text: x.ip + ':' + x.port })]),
        h('span', { class: 'muted small', text: x.rooms + ' 個房間' + (x.open ? '（' + x.open + ' 個可加入）' : '') + '・' + x.online + ' 人在線' }),
        h('button', { class: 'btn small gold', text: connecting ? '連線中…' : '進入', disabled: connecting ? 'disabled' : null, onclick: function () { connect(a); } })
      ]));
    });
  }
  function pollLan() {
    if (!HOST) return;
    clearTimeout(lanTimer);
    lanTimer = setTimeout(pollLan, 2000);
    if (cur !== 'lobby' || net) return;
    HOST.lan().then(function (l) {
      var sig = JSON.stringify(l.hosts.map(function (x) { return [x.ip, x.port, x.name, x.rooms, x.open, x.online, x.self]; })) + l.listening;
      if (sig === lan.sig) return;
      lan = l; lan.sig = sig;
      renderLan();
    }, function () { });
  }

  // ── 大廳 / 房間聊天 ──
  function chatRow(list, m) {
    var mine = net && m.id === net.id;
    var row = m.sys
      ? h('div', { class: 'cl-line cl-sys', text: '— ' + m.text + ' —' })
      : h('div', { class: 'cl-line' + (mine ? ' cl-me' : '') }, [
          m.scope === 'team' ? h('i', { class: 'cl-tag', text: '隊' }) : null,
          h('b', { text: m.from + '：' }), h('span', { text: m.text })
        ].filter(Boolean));
    list.appendChild(row);
    while (list.childNodes.length > 100) list.removeChild(list.firstChild);
    list.scrollTop = list.scrollHeight;
  }
  function lobbyChat() {
    if (!lbChat) {
      var list = h('div', { class: 'lb-chat-list' });
      var inp = h('input', { class: 'input bt-chat-in', type: 'text', maxlength: 120, placeholder: '說點什麼…（Enter 送出）', onkeydown: function (e) { if (e.key === 'Enter') send(); } });
      var title = h('h3', {});
      function send() {
        var t = inp.value.trim();
        if (!t || !net) return;
        net.send({ t: 'chat', text: t });
        inp.value = '';
      }
      lbChat = { list: list, title: title, el: h('div', { class: 'panel lb-chat' }, [title, list, h('div', { class: 'bt-chat-row' }, [inp, h('button', { class: 'btn small gold', text: '送出', onclick: send })])]) };
    }
    lbChat.title.textContent = room ? '💬 房間聊天（房號 ' + room.code + '）' : '💬 大廳聊天';
    // 依目前的紀錄重建（換房間時會清空）
    if (lbChat.shown !== chatLog.length + ':' + (room ? room.code : '')) {
      lbChat.list.innerHTML = '';
      if (!chatLog.length) lbChat.list.appendChild(h('div', { class: 'cl-line cl-sys', text: room ? '— 在這裡和同房間的人聊天 —' : '— 還沒在任何房間的人都看得到這裡 —' }));
      chatLog.forEach(function (m) { chatRow(lbChat.list, m); });
    }
    lbChat.shown = chatLog.length + ':' + (room ? room.code : '');
    setTimeout(function () { lbChat.list.scrollTop = lbChat.list.scrollHeight; }, 0);
    return lbChat.el;
  }

  // ───────── 規則 ─────────
  function renderRules() {
    var root = $('scr-rules');
    root.innerHTML = '';
    function sec(title, kids) { return h('div', { class: 'panel rule-sec' }, [h('h3', { text: title })].concat(kids)); }
    function li(b, t) { return h('div', { class: 'rule-li' }, [h('b', { text: b }), h('span', { text: t })]); }
    var wrap = h('div', { class: 'rules' }, [
      sec('勝負與三大數值', [
        li('生命值', '1v1 為 30、2v2 為 25。歸零就敗北。有些牌要消耗生命才能打出（血祭）。'),
        li('法力值', '每回合上限 +1（最多 10）並回滿，用來打出大部分的牌。也有不需消耗的牌。'),
        li('恐慌值', '從 10 開始，只要降到 0 就直接敗北，不管生命還剩多少！'),
        li('恐慌會下降', '場上沒有單位時被直接攻擊（每次 -1）、被「威嚇」單位打到、恐懼類卡牌、牌庫抽完（每次 -2）。'),
        li('恐慌可恢復', '人族的鼓舞、「寧神祈禱」、「黎明聖歌」等卡牌可以恢復。'),
        li('2v2', '兩隊各 2 人輪流行動，一隊全員倒下即敗北。治療與強化可以對隊友使用。')
      ]),
      sec('回合怎麼進行', [
        li('1', '回合開始：法力回滿、抽 1 張牌，你的單位恢復攻擊。'),
        li('2', '點手牌打出：需要目標的牌會讓你選目標；不需要目標的牌再點一次（或點戰場）就會打出。'),
        li('3', '點發亮的單位，再點敵方單位或敵方玩家發動攻擊。單位互打會互相造成傷害。'),
        li('瞄準', '選目標時不用點得很準：滑鼠靠近目標就會自動鎖定（紅色箭頭）。也可以直接把手牌或單位拖曳到目標上。'),
        li('4', '按「結束回合」。手牌上限 9 張，每位玩家最多 5 個單位、3 張陷阱。'),
        li('幻境崩塌', '對戰拖太久時，所有玩家每回合恐慌值 -1，直到分出勝負。')
      ]),
      sec('六種卡牌', Object.keys(C.TYPES).map(function (k) { return li(C.TYPES[k].n, C.TYPES[k].d); })),
      sec('十大種族', Object.keys(C.RACES).filter(function (k) { return k !== 'neutral'; }).map(function (k) { return li(C.RACES[k].icon + ' ' + C.RACES[k].n, C.RACES[k].d); })),
      sec('關鍵字', Object.keys(C.KW).map(function (k) { return li(C.KW[k].n, C.KW[k].d); })),
      sec('卡牌等級與升階', [
        li('三個等級', '一般 ◆、稀有 ◆◆、珍貴 ◆◆◆。等級越高，數值與效果越強。'),
        li('取得', '在商店召喚時決定等級；抽到更高等級會讓你收藏中的那張牌升級。'),
        li('戰時升階', '「符文鐵匠」「緊急鍛造」「靈光升華」「升階儀式」「山嶺之王」等效果，可以在對戰中把卡牌暫時提升一個等級。')
      ]),
      sec('復活與冥界', [
        li('陣亡紀錄', '每位玩家陣亡的單位（不含衍生物、不含已觸發的復生）會記在冥界裡。'),
        li('復活', '「收魂者」「亡者甦醒」「輪迴之門」等效果會從冥界隨機喚回陣亡的友方單位，以原本的等級滿血回到戰場。')
      ]),
      sec('龍德幣', [
        li('取得', '對戰結束就有，勝利更多；難度越高、連線對戰獎勵越多。'),
        li('用途', '在商店召喚卡牌（抽獎），或購買卡背與戰場外觀。')
      ])
    ]);
    root.appendChild(wrap);
  }

  // ───────── 啟動 ─────────
  function boot() {
    P.load();
    Fx.init();
    $('tb-back').addEventListener('click', function () { show('home'); });
    $('tb-name').addEventListener('click', function () {
      askText('你的名字', P.get().name, 10, function (v) { P.get().name = v; P.save(); refreshTop(); if (net) net.send({ t: 'name', name: v }); if (cur === 'home') renderHome(); });
    });
    $('tb-coins').addEventListener('click', function () { if (cur !== 'battle') show('shop'); });
    document.addEventListener('contextmenu', function (e) { if (e.target.closest('.card,.unit,.screen')) e.preventDefault(); });
    show('home');
    if (HOST) {
      // 桌面版：重新整理後主機可能還開著
      HOST.status().then(function (s) { if (s && s.running) { hosting = { port: s.port, addrs: s.addrs || [] }; if (cur === 'lobby') renderLobby(); } }, function () { });
      pollLan();
    }
    // 測試用網址參數：?demo=1v1 / ?demo=2v2 直接開打；?screen=shop 直接開某個畫面
    var q = new URLSearchParams(location.search);
    if (q.get('demo')) startLocal(q.get('demo') === '2v2' ? '2v2' : '1v1', +q.get('level') || 1, { seed: +q.get('seed') || undefined, aiDelay: q.get('fast') ? 120 : undefined, autoMe: !!q.get('auto') });
    else if (q.get('screen')) show(q.get('screen'));
    else if (P.freeTen() > 0) welcomeGift();
  }
  function welcomeGift() {
    modal([
      h('h2', { text: '🎁 歡迎來到龍德幻境！' }),
      h('p', { class: 'muted', text: '基本卡牌已經放進你的收藏。另外送你一次「免費十連召喚」，有機會抽到只能召喚取得的傳說卡牌！' }),
      h('p', { class: 'muted small', text: '這次更新加入了德魯伊、暗精靈、鬼魂、巨人四個新種族，卡牌數量也翻倍了。' }),
      h('div', { class: 'row end' }, [
        h('button', { class: 'btn', text: '稍後再抽', onclick: closeModal }),
        h('button', { class: 'btn gold', text: '立即召喚', onclick: function () { closeModal(); show('shop'); doGacha(10, true); } })
      ])
    ], { cls: 'wide' });
  }
  window.LDApp = { show: show, startLocal: startLocal, toast: toast, doGacha: doGacha, openSolo: openSolo };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
