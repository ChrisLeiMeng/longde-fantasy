/* 卡牌資料檢查：數值陣列、效果指令、衍生物、預組合法性。用法：node tools/check.js */
'use strict';
const C = require('../js/cards.js');
const E = require('../js/engine.js');
const OPS = ['dmg', 'heal', 'fullheal', 'fear', 'calm', 'draw', 'mana', 'buff', 'freeze', 'destroy', 'revive', 'bounce', 'up', 'token', 'ready', 'negate'];
const TOS = ['target', 'self', 'owner', 'allies', 'otherAllies', 'enemies', 'allUnits', 'allOther', 'enemyPlayers', 'teamPlayers', 'team', 'randEnemy', 'randEnemyAny', 'randOtherAlly', 'trigger', 'trigOwner', 'targetOwner'];
const errs = [];
const ids = new Set();
C.list.forEach(d => {
  if (ids.has(d.id)) errs.push('重複 id ' + d.id); ids.add(d.id);
  if (!C.RACES[d.race]) errs.push(d.id + ' 種族錯誤');
  if (!C.TYPES[d.type]) errs.push(d.id + ' 類型錯誤');
  Object.keys(d.kw).forEach(k => { if (!C.KW[k]) errs.push(d.id + ' 關鍵字錯誤 ' + k); });
  if (d.type === 'unit') ['atk', 'hp'].forEach(k => { if (!Array.isArray(d[k]) || d[k].length !== 3) errs.push(d.id + ' ' + k + ' 不是三段'); });
  (d.text || '').replace(/\{(\w+)\}/g, (_, k) => { if (!d.v[k] || d.v[k].length !== 3) errs.push(d.id + ' 缺少數值 ' + k); });
  Object.keys(d.v).forEach(k => { if (d.v[k].length !== 3) errs.push(d.id + ' 數值不是三段 ' + k); });
  if (d.type === 'trap' && !C.TRAP_ON[d.on]) errs.push(d.id + ' 陷阱條件錯誤');
  ['summon', 'play', 'res', 'death', 'turnEnd', 'turnStart', 'kill', 'onSpell', 'onTrap'].forEach(key => {
    (d[key] || []).forEach(op => {
      if (OPS.indexOf(op.op) < 0) errs.push(d.id + ' 未知指令 ' + op.op);
      if (op.to && TOS.indexOf(op.to) < 0) errs.push(d.id + ' 未知對象 ' + op.to);
      if ((op.to === 'target' || op.to === 'targetOwner') && !d.target) errs.push(d.id + ' 用了 target 卻沒有 target 設定');
      if (op.op === 'token' && !(C.get(op.id) && C.get(op.id).token)) errs.push(d.id + ' 衍生物不存在 ' + op.id);
      ['n', 'atk', 'hp', 'maxAtk'].forEach(f => { if (typeof op[f] === 'string' && !d.v[op[f]]) errs.push(d.id + ' 指令數值缺少 ' + op[f]); });
    });
  });
});
C.PRESETS.forEach(p => {
  const e = E.checkDeck(p.cards.map(id => ({ id, g: 1 })));
  if (e) errs.push('預組 ' + p.name + '：' + e);
  p.cards.forEach(id => { if (C.get(id).gacha) errs.push('預組 ' + p.name + ' 含召喚限定卡 ' + id); });
});
const by = {};
C.collectible.forEach(c => { const k = c.race; by[k] = by[k] || { all: 0, gacha: 0 }; by[k].all++; if (c.gacha) by[k].gacha++; });
console.log('可收藏卡牌 ' + C.collectible.length + ' 張（召喚限定 ' + C.collectible.filter(c => c.gacha).length + '）');
Object.keys(by).forEach(k => console.log('  ' + C.RACES[k].n + ' ' + by[k].all + '（限定 ' + by[k].gacha + '）'));
console.log('預組 ' + C.PRESETS.length + ' 副');
if (errs.length) { console.log('錯誤：'); errs.forEach(e => console.log('  ' + e)); process.exit(1); }
console.log('OK');
