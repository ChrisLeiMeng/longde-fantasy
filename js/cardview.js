/* 龍德幻境 — 卡牌與單位的畫面元件 */
(function () {
  'use strict';
  var C = window.LDCards;

  function h(tag, a, kids) {
    var el = document.createElement(tag);
    if (a) {
      for (var k in a) {
        var v = a[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'style') el.style.cssText = v;
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v);
      }
    }
    if (kids != null) {
      (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c == null || c === false) return;
        el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
      });
    }
    return el;
  }

  var KW_CH = { charge: '衝', guard: '守', armor: '甲', menace: '威', lifesteal: '吸', flying: '飛', double: '連', stealth: '潛', poison: '毒', reborn: '魂', regen: '再', trample: '踐' };

  function stars(g) { return '◆◆◆'.slice(0, g); }

  /** 完整卡面 */
  function cardEl(id, g, o) {
    o = o || {};
    var d = C.get(id);
    g = g || 1;
    var race = C.RACES[d.race];
    var el = h('div', { class: 'card t-' + d.type + ' r-' + d.race + ' g' + g + (o.cls ? ' ' + o.cls : '') });
    el.style.setProperty('--rc', race.c);
    el.style.setProperty('--gc', C.GRADES[g - 1].c);
    el.appendChild(h('div', { class: 'c-shine' }));
    el.appendChild(h('div', { class: 'c-cost ct-' + d.ct, text: C.costLabel(d) }));
    el.appendChild(h('div', { class: 'c-grade', text: stars(g), title: C.GRADES[g - 1].n }));
    el.appendChild(h('div', { class: 'c-art' }, [h('div', { class: 'c-ring' }), h('span', { text: d.icon })]));
    el.appendChild(h('div', { class: 'c-name', text: d.name }));
    el.appendChild(h('div', { class: 'c-sub', text: race.n + '・' + C.TYPES[d.type].n }));
    // 文字較長（例如陷阱牌多了觸發條件）就自動縮小字級，避免被切掉
    var tx = C.text(id, g), tl = tx.replace(/\s/g, '').length + (tx.split('\n').length - 1) * 6;
    if (d.type === 'unit') tl += 10;
    el.appendChild(h('div', { class: 'c-text' + (tl > 52 ? ' tx-xl' : tl > 38 ? ' tx-l' : ''), text: tx }));
    if (d.type === 'unit') {
      el.appendChild(h('div', { class: 'c-atk', text: d.atk[g - 1] }));
      el.appendChild(h('div', { class: 'c-hp', text: d.hp[g - 1] }));
    }
    return el;
  }

  function backEl(back, cls) {
    return h('div', { class: 'card back bk-' + (back || 'arcane') + (cls ? ' ' + cls : '') }, h('div', { class: 'bk-sigil' }));
  }

  /** 戰場上的單位（精簡版，會立起來） */
  function unitEl(u) {
    var d = C.get(u.id), race = C.RACES[d.race];
    var el = h('div', { class: 'unit r-' + d.race + ' g' + u.g, 'data-uid': u.uid, 'data-key': 'u:' + u.uid });
    el.style.setProperty('--rc', race.c);
    el.style.setProperty('--gc', C.GRADES[u.g - 1].c);
    el.appendChild(h('div', { class: 'u-grade', text: stars(u.g) }));
    el.appendChild(h('div', { class: 'u-art' }, h('span', { text: d.icon })));
    el.appendChild(h('div', { class: 'u-name', text: d.name.split(' ')[0] }));
    el.appendChild(h('div', { class: 'u-kws' }));
    el.appendChild(h('div', { class: 'u-atk', text: u.atk }));
    el.appendChild(h('div', { class: 'u-hp', text: u.hp }));
    el.appendChild(h('div', { class: 'u-ice' }));
    patchUnit(el, u);
    return el;
  }

  /** 依最新資料更新單位元件 */
  function patchUnit(el, u) {
    var d = C.get(u.id);
    el.className = el.className.replace(/\bg[123]\b/, 'g' + u.g);
    el.style.setProperty('--gc', C.GRADES[u.g - 1].c);
    el.querySelector('.u-grade').textContent = stars(u.g);
    var a = el.querySelector('.u-atk'), hp = el.querySelector('.u-hp');
    a.textContent = u.atk; hp.textContent = u.hp;
    a.classList.toggle('up', u.atk > d.atk[u.g - 1]);
    a.classList.toggle('down', u.atk < d.atk[u.g - 1]);
    hp.classList.toggle('hurt', u.hp < u.maxHp);
    hp.classList.toggle('up', u.hp >= u.maxHp && u.maxHp > d.hp[u.g - 1]);
    var kws = el.querySelector('.u-kws');
    kws.innerHTML = '';
    Object.keys(u.kw || {}).forEach(function (k) {
      if (u.kw[k] && KW_CH[k]) kws.appendChild(h('i', { class: 'kw kw-' + k, text: KW_CH[k], title: C.KW[k].n }));
    });
    if (u.equips && u.equips.length) kws.appendChild(h('i', { class: 'kw kw-eq', text: '裝' + (u.equips.length > 1 ? u.equips.length : '') }));
    el.classList.toggle('frozen', !!u.frozen);
    el.classList.toggle('stealth', !!(u.kw && u.kw.stealth));
    el.classList.toggle('guard', !!(u.kw && u.kw.guard));
    el.classList.toggle('ready', !!(u.can && u.can.length));
  }

  /** 放大預覽：卡面 + 關鍵字與等級說明 */
  function detailEl(id, g, unit) {
    var d = C.get(id);
    var wrap = h('div', { class: 'detail' });
    wrap.appendChild(cardEl(id, g));
    var notes = h('div', { class: 'd-notes' });
    if (unit) {
      notes.appendChild(h('div', { class: 'd-note now' }, [h('b', { text: '目前 ' }), '攻擊 ' + unit.atk + '　生命 ' + unit.hp + '/' + unit.maxHp + (unit.frozen ? '　❄ 凍結中' : '')]));
      (unit.equips || []).forEach(function (eid) {
        var ed = C.get(eid);
        notes.appendChild(h('div', { class: 'd-note' }, [h('b', { text: '裝備 ' }), ed.icon + ' ' + ed.name]));
      });
    }
    var kw = {};
    Object.keys(d.kw).forEach(function (k) { kw[k] = 1; });
    if (unit) Object.keys(unit.kw || {}).forEach(function (k) { if (unit.kw[k]) kw[k] = 1; });
    if (d.equip && d.equip.kw) Object.keys(d.equip.kw).forEach(function (k) { kw[k] = 1; });
    Object.keys(kw).forEach(function (k) {
      if (C.KW[k]) notes.appendChild(h('div', { class: 'd-note' }, [h('b', { text: C.KW[k].n + ' ' }), C.KW[k].d]));
    });
    if (d.res) notes.appendChild(h('div', { class: 'd-note' }, [h('b', { text: '共鳴 ' }), '你場上有' + C.RACES[d.race].n + '單位時才會觸發。']));
    if (d.ct === 'hp') notes.appendChild(h('div', { class: 'd-note' }, [h('b', { text: '血祭 ' }), '消耗 ' + d.cost + ' 點生命而不是法力。']));
    if (d.ct === 'free') notes.appendChild(h('div', { class: 'd-note' }, [h('b', { text: '無消耗 ' }), '不需要法力或生命。']));
    if (d.type === 'special') notes.appendChild(h('div', { class: 'd-note' }, [h('b', { text: '特殊牌 ' }), '每副牌限 1 張，無法被陷阱反制。']));
    if (g < 3 && !d.token) {
      var nx = [];
      if (d.type === 'unit') nx.push(d.atk[g] + '/' + d.hp[g]);
      var t1 = C.text(id, g), t2 = C.text(id, g + 1);
      if (t1 !== t2) nx.push(t2.replace(/\n/g, ' '));
      if (nx.length) notes.appendChild(h('div', { class: 'd-note next' }, [h('b', { text: '升階後（' + C.GRADES[g].n + '） ' }), nx.join('　')]));
    }
    wrap.appendChild(notes);
    return wrap;
  }

  window.LDView = { h: h, cardEl: cardEl, backEl: backEl, unitEl: unitEl, patchUnit: patchUnit, detailEl: detailEl, KW_CH: KW_CH, stars: stars };
})();
