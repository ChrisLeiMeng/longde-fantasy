/* 龍德幻境 — 玩家存檔：龍德幣、收藏、牌組、外觀（存在瀏覽器 localStorage） */
(function () {
  'use strict';
  var C = window.LDCards;
  var KEY = 'longde-huanjing-v1';

  var SKINS = {
    back: [
      { id: 'arcane', name: '奧術星紋', price: 0 },
      { id: 'forest', name: '翠林葉脈', price: 400 },
      { id: 'dragon', name: '赤龍之鱗', price: 400 },
      { id: 'abyss', name: '深淵之眼', price: 600 },
      { id: 'royal', name: '龍德王權', price: 900 }
    ],
    board: [
      { id: 'nebula', name: '星雲祭壇', price: 0 },
      { id: 'grove', name: '月光幽林', price: 500 },
      { id: 'ember', name: '熔岩龍巢', price: 500 },
      { id: 'frost', name: '冰晶聖殿', price: 500 }
    ]
  };
  var GACHA = { one: 100, ten: 900, rates: [0.72, 0.23, 0.05], refund: [20, 50, 150] };

  var P = null;

  function fresh() {
    var p = {
      v: 1, name: '旅人' + (100 + Math.floor(Math.random() * 900)), coins: 600,
      coll: {}, decks: [], deckSel: 0,
      skins: { owned: ['arcane', 'nebula'], back: 'arcane', board: 'nebula' },
      stats: { w: 0, l: 0 },
      freeTen: 1, gift2: 1   // 第一次登入送一次免費十連召喚
    };
    C.collectible.forEach(function (c) { if (!c.gacha) p.coll[c.id] = { n: C.maxCopies(c.id), g: 1 }; });
    C.PRESETS.forEach(function (d) { p.decks.push({ name: d.name, cards: d.cards.slice() }); });
    return p;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && p.v === 1 && p.coll && Array.isArray(p.decks)) {
          // 之後新增的卡牌：基本卡自動補進收藏
          C.collectible.forEach(function (c) { if (!c.gacha && !p.coll[c.id]) p.coll[c.id] = { n: C.maxCopies(c.id), g: 1 }; });
          p.decks.forEach(function (d) { d.cards = d.cards.filter(function (id) { return C.get(id) && !C.get(id).token; }); });
          if (!p.decks.length) C.PRESETS.forEach(function (d) { p.decks.push({ name: d.name, cards: d.cards.slice() }); });
          if (p.deckSel >= p.decks.length) p.deckSel = 0;
          // 第二彈更新：舊存檔也送一次免費十連，並補上新種族的預組
          if (!p.gift2) {
            p.gift2 = 1;
            p.freeTen = (p.freeTen || 0) + 1;
            C.PRESETS.forEach(function (d) {
              if (p.decks.length < 8 && !p.decks.some(function (x) { return x.name === d.name; })) p.decks.push({ name: d.name, cards: d.cards.slice() });
            });
            save0(p);
          }
          P = p;
          return P;
        }
      }
    } catch (e) { /* 存檔壞了就重開 */ }
    P = fresh();
    save();
    return P;
  }
  function save0(p) {
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* 無法寫入（隱私模式）就只留在記憶體 */ }
  }
  function save() { save0(P); }
  function get() { return P || load(); }

  function freeTen() { return get().freeTen || 0; }
  function owned(id) { var e = get().coll[id]; return e ? e.n : 0; }
  function grade(id) { var e = get().coll[id]; return e ? e.g : 0; }

  function addCoins(n) { get().coins = Math.max(0, P.coins + n); save(); }

  /** 牌組轉成對戰用的 [{id,g}]（等級取收藏中的等級） */
  function deckCards(idx) {
    var d = get().decks[idx == null ? P.deckSel : idx];
    if (!d) return [];
    return d.cards.map(function (id) { return { id: id, g: grade(id) || 1 }; });
  }
  function deckError(idx) {
    var d = get().decks[idx == null ? P.deckSel : idx];
    if (!d) return '沒有牌組';
    if (d.cards.length !== C.DECK_SIZE) return '牌組需要 ' + C.DECK_SIZE + ' 張（目前 ' + d.cards.length + ' 張）';
    var cnt = {};
    for (var i = 0; i < d.cards.length; i++) {
      var id = d.cards[i];
      cnt[id] = (cnt[id] || 0) + 1;
      if (cnt[id] > Math.min(C.maxCopies(id), owned(id))) return '「' + C.get(id).name + '」張數超過你擁有的數量';
    }
    return null;
  }

  /** 抽一張；回傳 { id, g, kind: new|up|copy|dup, refund } */
  function rollOne(minGrade) {
    var p = get();
    var pool = C.collectible, total = 0, i;
    for (i = 0; i < pool.length; i++) total += pool[i].gacha ? 0.6 : 1;
    var r = Math.random() * total, pick = pool[0];
    for (i = 0; i < pool.length; i++) { r -= pool[i].gacha ? 0.6 : 1; if (r <= 0) { pick = pool[i]; break; } }
    var x = Math.random(), g = x < GACHA.rates[2] ? 3 : x < GACHA.rates[2] + GACHA.rates[1] ? 2 : 1;
    if (minGrade && g < minGrade) g = minGrade;
    var e = p.coll[pick.id], max = C.maxCopies(pick.id), out = { id: pick.id, g: g, kind: 'dup', refund: 0 };
    if (!e) { p.coll[pick.id] = { n: 1, g: g }; out.kind = 'new'; }
    else if (g > e.g) { e.g = g; if (e.n < max) e.n++; out.kind = 'up'; }
    else if (e.n < max) { e.n++; out.kind = 'copy'; }
    else { out.refund = GACHA.refund[g - 1]; p.coins += out.refund; }
    return out;
  }
  function gacha(times, free) {
    var p = get(), cost = times >= 10 ? GACHA.ten : GACHA.one * times;
    if (free) {
      if (!(p.freeTen > 0)) return null;
      p.freeTen--; times = 10;
    } else {
      if (p.coins < cost) return null;
      p.coins -= cost;
    }
    var res = [];
    for (var i = 0; i < times; i++) res.push(rollOne(times >= 10 && i === times - 1 ? 2 : 0));
    save();
    return res;
  }

  function hasSkin(id) { return get().skins.owned.indexOf(id) >= 0; }
  function buySkin(kind, id) {
    var p = get(), s = SKINS[kind].filter(function (x) { return x.id === id; })[0];
    if (!s || hasSkin(id)) return false;
    if (p.coins < s.price) return false;
    p.coins -= s.price; p.skins.owned.push(id); p.skins[kind] = id; save();
    return true;
  }
  function useSkin(kind, id) { if (hasSkin(id)) { get().skins[kind] = id; save(); } }

  function reset() { P = fresh(); save(); }

  window.LDProfile = {
    SKINS: SKINS, GACHA: GACHA, load: load, save: save, get: get, owned: owned, grade: grade,
    addCoins: addCoins, deckCards: deckCards, deckError: deckError, gacha: gacha, freeTen: freeTen,
    hasSkin: hasSkin, buySkin: buySkin, useSkin: useSkin, reset: reset
  };
})();
