/* 龍德幻境 — 卡牌資料表（瀏覽器與 Node 共用） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LDCards = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var RACES = {
    human:   { n: '人族', c: '#f0cf78', icon: '👑', d: '團結與士氣：鼓舞同伴、恢復恐慌值，隊伍越完整越強。' },
    elf:     { n: '精靈', c: '#74e29a', icon: '🌙', d: '法力親和：加速法力、抽牌，並與魔法牌產生連動。' },
    orc:     { n: '獸人', c: '#f0694a', icon: '🔥', d: '狂暴血祭：以生命為代價換取爆發，擅長衝鋒搶攻。' },
    dwarf:   { n: '矮人', c: '#d59a5a', icon: '⚒️', d: '鍛造工藝：護甲、守護與裝備，能在戰鬥中替卡牌升階。' },
    dragon:  { n: '龍族', c: '#b784ff', icon: '🐉', d: '龍威震懾：高費的強大單位，直接削減敵人的恐慌值。' },
    fairy:   { n: '妖精', c: '#ff9bd6', icon: '🧚', d: '詭計幻術：陷阱、潛行與回手，玩弄對手的心神。' },
    druid:   { n: '德魯伊', c: '#8fd14f', icon: '🍃', d: '自然循環：再生、治療、召喚樹人與野獸，單位會隨回合成長。' },
    darkelf: { n: '暗精靈', c: '#7b83ff', icon: '🗡️', d: '暗影刺殺：劇毒與潛行，削弱敵人，以自身生命換取致命一擊。' },
    ghost:   { n: '鬼魂', c: '#9fe3ee', icon: '👻', d: '亡魂不散：復生、遺言與恐懼，還能把陣亡的同伴從冥界喚回。' },
    giant:   { n: '巨人', c: '#e0b070', icon: '⛰️', d: '巨力無雙：極高的生命與踐踏重擊，許多巨人以生命為代價登場。' },
    neutral: { n: '中立', c: '#a9bde0', icon: '✨', d: '不屬於任何種族，所有牌組都能使用。' }
  };

  var TYPES = {
    unit:    { n: '基礎牌', d: '召喚到戰場上的種族單位，擁有攻擊力與生命，是戰鬥的主力。' },
    skill:   { n: '技能牌', d: '種族的招式。若你場上有同種族單位，會觸發額外的「共鳴」效果。' },
    spell:   { n: '魔法牌', d: '打出後立刻生效的法術：傷害、治療、抽牌、操控恐慌。' },
    equip:   { n: '裝備牌', d: '裝在一個友方單位身上，永久提升能力或賦予關鍵字。' },
    trap:    { n: '陷阱牌', d: '蓋放在場上，對手看不到內容；條件達成時自動發動。' },
    special: { n: '特殊牌', d: '每副牌每種限 1 張的王牌，無法被陷阱反制。' }
  };

  var KW = {
    charge:    { n: '衝鋒', d: '召喚的回合就能攻擊。' },
    guard:     { n: '守護', d: '敵人必須先攻擊具有守護的單位。' },
    armor:     { n: '護甲', d: '每次受到的傷害 -1。' },
    menace:    { n: '威嚇', d: '對玩家造成傷害時，該玩家恐慌值 -1。' },
    lifesteal: { n: '吸血', d: '攻擊造成傷害時，為你恢復等量生命。' },
    flying:    { n: '飛行', d: '攻擊時無視守護。' },
    double:    { n: '連擊', d: '每回合可以攻擊兩次。' },
    stealth:   { n: '潛行', d: '在自己攻擊之前，無法被敵方指定為目標。' },
    poison:    { n: '劇毒', d: '在戰鬥中對單位造成傷害時，直接消滅該單位。' },
    reborn:    { n: '復生', d: '第一次陣亡時，以 1 點生命回到戰場。' },
    regen:     { n: '再生', d: '你的回合開始時，恢復全部生命。' },
    trample:   { n: '踐踏', d: '攻擊單位時，超出對方生命的傷害會打到它的主人身上。' }
  };

  var GRADES = [
    { n: '一般', c: '#c3cede' },
    { n: '稀有', c: '#58b4ff' },
    { n: '珍貴', c: '#ffd166' }
  ];

  var TRAP_ON = {
    attack: '敵方單位攻擊時',
    attackFace: '敵方單位直接攻擊你時',
    summon: '敵方召喚單位時',
    spell: '敵方打出魔法牌或技能牌時'
  };

  var list = [];
  var map = {};
  function add(c) {
    c.ct = c.ct || (c.cost > 0 ? 'm' : 'free');
    c.kw = c.kw || {};
    c.v = c.v || {};
    c.race = c.race || 'neutral';
    list.push(c);
    map[c.id] = c;
  }

  // ───────── 基礎牌：人族 ─────────
  add({ id: 'h_recruit', name: '見習劍士', type: 'unit', race: 'human', cost: 1, atk: [1, 2, 2], hp: [2, 2, 3], icon: '💂',
    text: '王城新募的年輕劍士。' });
  add({ id: 'h_shield', name: '王城盾衛', type: 'unit', race: 'human', cost: 2, atk: [1, 1, 2], hp: [4, 5, 6], icon: '🛡️', kw: { guard: 1 } });
  add({ id: 'h_bard', name: '戰地詩人', type: 'unit', race: 'human', cost: 2, atk: [2, 2, 3], hp: [2, 3, 3], icon: '🎺',
    text: '召喚：恢復 {a} 點恐慌值。', v: { a: [1, 1, 2] },
    summon: [{ op: 'calm', to: 'owner', n: 'a' }] });
  add({ id: 'h_knight', name: '聖輝騎士', type: 'unit', race: 'human', cost: 4, atk: [3, 4, 5], hp: [5, 5, 6], icon: '🐎',
    text: '召喚：其他友方單位 +{a}/+{a}。', v: { a: [1, 1, 2] },
    summon: [{ op: 'buff', to: 'otherAllies', atk: 'a', hp: 'a' }] });
  add({ id: 'h_king', name: '光輝王 雷恩哈特', type: 'unit', race: 'human', cost: 6, atk: [5, 6, 7], hp: [6, 7, 8], icon: '🤴', kw: { guard: 1 }, gacha: 1,
    text: '回合結束：恢復 1 點恐慌值，並使隨機一個其他友方單位 +{a}/+{a}。', v: { a: [1, 1, 2] },
    turnEnd: [{ op: 'calm', to: 'owner', n: 1 }, { op: 'buff', to: 'randOtherAlly', atk: 'a', hp: 'a' }] });

  // ───────── 基礎牌：精靈 ─────────
  add({ id: 'e_sentinel', name: '林間哨鴞', type: 'unit', race: 'elf', cost: 1, atk: [1, 2, 2], hp: [2, 2, 3], icon: '🦉', kw: { flying: 1 } });
  add({ id: 'e_archer', name: '月弓手', type: 'unit', race: 'elf', cost: 2, atk: [2, 2, 3], hp: [2, 3, 3], icon: '🧝',
    text: '召喚：對一個敵方單位造成 {a} 點傷害。', v: { a: [1, 2, 2] }, target: 'enemyUnit',
    summon: [{ op: 'dmg', to: 'target', n: 'a' }] });
  add({ id: 'e_sage', name: '星語賢者', type: 'unit', race: 'elf', cost: 3, atk: [2, 2, 3], hp: [3, 4, 4], icon: '🔮',
    text: '召喚：抽 {a} 張牌。', v: { a: [1, 1, 2] },
    summon: [{ op: 'draw', n: 'a' }] });
  add({ id: 'e_druid', name: '翠影星術師', type: 'unit', race: 'elf', cost: 4, atk: [3, 3, 4], hp: [4, 5, 6], icon: '🌿',
    text: '你的回合開始：額外獲得 {a} 點法力。', v: { a: [1, 1, 2] },
    turnStart: [{ op: 'mana', n: 'a' }] });
  add({ id: 'e_queen', name: '月詠女王 瑟蕾娜', type: 'unit', race: 'elf', cost: 6, atk: [4, 5, 6], hp: [6, 6, 7], icon: '🌙', kw: { flying: 1 }, gacha: 1,
    text: '每當你打出魔法牌：對隨機一個敵人造成 {a} 點傷害。', v: { a: [2, 3, 3] },
    onSpell: [{ op: 'dmg', to: 'randEnemyAny', n: 'a' }] });

  // ───────── 基礎牌：獸人 ─────────
  add({ id: 'o_grunt', name: '狂斧步兵', type: 'unit', race: 'orc', cost: 1, atk: [2, 3, 3], hp: [1, 1, 2], icon: '👹',
    text: '先砍了再說。' });
  add({ id: 'o_rider', name: '狼騎兵', type: 'unit', race: 'orc', cost: 3, atk: [3, 4, 4], hp: [2, 2, 3], icon: '🐺', kw: { charge: 1 } });
  add({ id: 'o_shaman', name: '血祭薩滿', type: 'unit', race: 'orc', cost: 3, ct: 'hp', atk: [3, 3, 4], hp: [3, 4, 4], icon: '💀',
    text: '召喚：抽 1 張牌。', summon: [{ op: 'draw', n: 1 }] });
  add({ id: 'o_berserk', name: '裂顱狂戰士', type: 'unit', race: 'orc', cost: 4, atk: [5, 6, 6], hp: [4, 4, 5], icon: '👺',
    text: '攻擊並擊殺單位後：+{a}/+{a}。', v: { a: [1, 2, 2] },
    kill: [{ op: 'buff', to: 'self', atk: 'a', hp: 'a' }] });
  add({ id: 'o_warlord', name: '戰爭酋長 葛洛克', type: 'unit', race: 'orc', cost: 6, atk: [6, 7, 8], hp: [6, 6, 7], icon: '🔥', kw: { charge: 1 }, gacha: 1,
    text: '召喚：其他友方單位本回合 +{a} 攻擊。', v: { a: [1, 2, 2] },
    summon: [{ op: 'buff', to: 'otherAllies', atk: 'a', temp: 1 }] });

  // ───────── 基礎牌：矮人 ─────────
  add({ id: 'd_miner', name: '礦坑工兵', type: 'unit', race: 'dwarf', cost: 1, atk: [1, 1, 1], hp: [3, 3, 4], icon: '⛏️', kw: { guard: 1 } });
  add({ id: 'd_guard', name: '鐵壁衛士', type: 'unit', race: 'dwarf', cost: 2, atk: [2, 2, 3], hp: [3, 4, 4], icon: '🏰', kw: { armor: 1 } });
  add({ id: 'd_smith', name: '符文鐵匠', type: 'unit', race: 'dwarf', cost: 3, atk: [2, 3, 3], hp: [4, 4, 5], icon: '⚒️',
    text: '召喚：使一個友方單位升階。', target: 'allyUnit',
    summon: [{ op: 'up', to: 'target' }] });
  add({ id: 'd_cannon', name: '火砲手', type: 'unit', race: 'dwarf', cost: 4, atk: [3, 3, 4], hp: [4, 5, 5], icon: '💣',
    text: '回合結束：對隨機一個敵方單位造成 {a} 點傷害。', v: { a: [2, 2, 3] },
    turnEnd: [{ op: 'dmg', to: 'randEnemy', n: 'a' }] });
  add({ id: 'd_thane', name: '熔爐領主 布羅姆', type: 'unit', race: 'dwarf', cost: 6, atk: [4, 5, 6], hp: [8, 9, 10], icon: '🌋', kw: { guard: 1, armor: 1 }, gacha: 1,
    text: '召喚：使所有其他友方單位升階。',
    summon: [{ op: 'up', to: 'otherAllies' }] });

  // ───────── 基礎牌：龍族 ─────────
  add({ id: 'g_cultist', name: '龍裔信徒', type: 'unit', race: 'dragon', cost: 1, atk: [1, 1, 2], hp: [2, 3, 3], icon: '🕯️',
    text: '遺言：對所有敵方玩家造成 {a} 點傷害。', v: { a: [1, 2, 2] },
    death: [{ op: 'dmg', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'g_whelp', name: '幼龍', type: 'unit', race: 'dragon', cost: 2, atk: [2, 3, 3], hp: [2, 2, 3], icon: '🦎', kw: { flying: 1 } });
  add({ id: 'g_drake', name: '赤焰亞龍', type: 'unit', race: 'dragon', cost: 4, atk: [4, 5, 5], hp: [4, 4, 5], icon: '🐲',
    text: '召喚：對所有敵方單位造成 {a} 點傷害。', v: { a: [1, 1, 2] },
    summon: [{ op: 'dmg', to: 'enemies', n: 'a' }] });
  add({ id: 'g_wyrm', name: '霜鱗飛龍', type: 'unit', race: 'dragon', cost: 5, atk: [4, 5, 6], hp: [6, 6, 7], icon: '🌨️', kw: { flying: 1 },
    text: '召喚：凍結一個敵方單位。', target: 'enemyUnit',
    summon: [{ op: 'freeze', to: 'target' }] });
  add({ id: 'g_elder', name: '古龍長老', type: 'unit', race: 'dragon', cost: 7, atk: [7, 8, 9], hp: [7, 8, 9], icon: '🦖', kw: { menace: 1 }, gacha: 1,
    text: '召喚：所有敵方玩家恐慌值 -{a}。', v: { a: [1, 1, 2] },
    summon: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'g_emperor', name: '龍德始祖 瓦瑟隆', type: 'unit', race: 'dragon', cost: 9, atk: [9, 10, 12], hp: [9, 10, 12], icon: '🐉', kw: { flying: 1, menace: 1 }, gacha: 1,
    text: '召喚：對所有其他單位造成 {a} 點傷害。', v: { a: [3, 4, 5] },
    summon: [{ op: 'dmg', to: 'allOther', n: 'a' }] });

  // ───────── 基礎牌：妖精 ─────────
  add({ id: 'f_pixie', name: '花粉小妖', type: 'unit', race: 'fairy', cost: 1, atk: [2, 2, 3], hp: [1, 2, 2], icon: '🌸', kw: { stealth: 1 } });
  add({ id: 'f_lumi', name: '螢光舞者', type: 'unit', race: 'fairy', cost: 2, atk: [1, 2, 2], hp: [3, 3, 4], icon: '🦋',
    text: '回合結束：為你恢復 {a} 點生命。', v: { a: [1, 2, 2] },
    turnEnd: [{ op: 'heal', to: 'owner', n: 'a' }] });
  add({ id: 'f_trick', name: '惡作劇妖精', type: 'unit', race: 'fairy', cost: 3, atk: [2, 3, 3], hp: [2, 2, 3], icon: '🃏',
    text: '召喚：將一個單位退回擁有者的手牌。', target: 'anyUnit',
    summon: [{ op: 'bounce', to: 'target' }] });
  add({ id: 'f_weaver', name: '夢魘織者', type: 'unit', race: 'fairy', cost: 4, atk: [3, 3, 4], hp: [3, 4, 4], icon: '🕸️',
    text: '召喚：所有敵方玩家恐慌值 -{a}。', v: { a: [1, 1, 2] },
    summon: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'f_queen', name: '幻夢女王 妮芙蕾', type: 'unit', race: 'fairy', cost: 5, atk: [4, 4, 5], hp: [5, 6, 6], icon: '🧚', kw: { stealth: 1 }, gacha: 1,
    text: '每當你的陷阱發動：敵方恐慌值 -1，並抽 {a} 張牌。', v: { a: [1, 1, 2] },
    onTrap: [{ op: 'fear', to: 'enemyPlayers', n: 1 }, { op: 'draw', n: 'a' }] });

  // ───────── 技能牌 ─────────
  add({ id: 's_rally', name: '集結號令', type: 'skill', race: 'human', cost: 2, icon: '📯',
    text: '所有友方單位 +1/+1。\n共鳴：恢復 {a} 點恐慌值。', v: { a: [1, 1, 2] },
    play: [{ op: 'buff', to: 'allies', atk: 1, hp: 1 }], res: [{ op: 'calm', to: 'owner', n: 'a' }] });
  add({ id: 's_arrow', name: '精準射擊', type: 'skill', race: 'elf', cost: 1, icon: '🎯',
    text: '對一個單位造成 {a} 點傷害。\n共鳴：抽 1 張牌。', v: { a: [2, 3, 4] }, target: 'anyUnit',
    play: [{ op: 'dmg', to: 'target', n: 'a' }], res: [{ op: 'draw', n: 1 }] });
  add({ id: 's_rage', name: '血怒', type: 'skill', race: 'orc', cost: 2, ct: 'hp', icon: '💢',
    text: '一個友方單位 +{a} 攻擊，並可立即（再次）攻擊。\n共鳴：獲得吸血。', v: { a: [3, 4, 5] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a' }, { op: 'ready', to: 'target' }], res: [{ op: 'buff', to: 'target', kw: { lifesteal: 1 } }] });
  add({ id: 's_forge', name: '緊急鍛造', type: 'skill', race: 'dwarf', cost: 2, icon: '🔨',
    text: '使一個友方單位升階，並 +0/+{a}。\n共鳴：獲得護甲。', v: { a: [1, 2, 3] }, target: 'allyUnit',
    play: [{ op: 'up', to: 'target' }, { op: 'buff', to: 'target', hp: 'a' }], res: [{ op: 'buff', to: 'target', kw: { armor: 1 } }] });
  add({ id: 's_roar', name: '龍吼', type: 'skill', race: 'dragon', cost: 3, icon: '🗯️',
    text: '所有敵方玩家恐慌值 -{a}。\n共鳴：對所有敵方單位造成 1 點傷害。', v: { a: [1, 1, 2] },
    play: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }], res: [{ op: 'dmg', to: 'enemies', n: 1 }] });
  add({ id: 's_vanish', name: '幻影遁走', type: 'skill', race: 'fairy', cost: 1, icon: '💨',
    text: '將一個友方單位退回手牌，並抽 {a} 張牌。\n共鳴：獲得 1 點法力。', v: { a: [1, 1, 2] }, target: 'allyUnit',
    play: [{ op: 'bounce', to: 'target' }, { op: 'draw', n: 'a' }], res: [{ op: 'mana', n: 1 }] });
  add({ id: 's_hold', name: '堅守陣地', type: 'skill', cost: 0, icon: '✊',
    text: '一個友方單位 +0/+{a} 並獲得守護。', v: { a: [2, 3, 4] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', hp: 'a', kw: { guard: 1 } }] });
  add({ id: 's_tactic', name: '戰術調度', type: 'skill', cost: 0, icon: '📜',
    text: '一個友方單位本回合 +{a} 攻擊。', v: { a: [2, 3, 4] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a', temp: 1 }] });

  // ───────── 魔法牌 ─────────
  add({ id: 'm_bolt', name: '星火彈', type: 'spell', cost: 2, icon: '☄️',
    text: '對任意目標造成 {a} 點傷害。', v: { a: [3, 4, 5] }, target: 'any',
    play: [{ op: 'dmg', to: 'target', n: 'a' }] });
  add({ id: 'm_storm', name: '流星雨', type: 'spell', cost: 5, icon: '🌠',
    text: '對所有敵方單位造成 {a} 點傷害。', v: { a: [2, 3, 4] },
    play: [{ op: 'dmg', to: 'enemies', n: 'a' }] });
  add({ id: 'm_heal', name: '聖泉之癒', type: 'spell', cost: 2, icon: '⛲',
    text: '為一個友方目標恢復 {a} 點生命。', v: { a: [4, 6, 8] }, target: 'allyAny',
    play: [{ op: 'heal', to: 'target', n: 'a' }] });
  add({ id: 'm_insight', name: '魔導洞悉', type: 'spell', cost: 3, icon: '📖',
    text: '抽 {a} 張牌。', v: { a: [2, 2, 3] },
    play: [{ op: 'draw', n: 'a' }] });
  add({ id: 'm_frost', name: '冰封結界', type: 'spell', cost: 2, icon: '❄️',
    text: '凍結一個敵方單位，並對它造成 {a} 點傷害。', v: { a: [1, 2, 3] }, target: 'enemyUnit',
    play: [{ op: 'freeze', to: 'target' }, { op: 'dmg', to: 'target', n: 'a' }] });
  add({ id: 'm_calm', name: '寧神祈禱', type: 'spell', cost: 1, icon: '🕊️',
    text: '恢復 {a} 點恐慌值。', v: { a: [2, 2, 3] },
    play: [{ op: 'calm', to: 'owner', n: 'a' }] });
  add({ id: 'm_terror', name: '噩夢低語', type: 'spell', cost: 3, icon: '👁️',
    text: '所有敵方玩家恐慌值 -{a}。', v: { a: [1, 1, 2] },
    play: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'm_blood', name: '鮮血契約', type: 'spell', cost: 4, ct: 'hp', icon: '💔',
    text: '抽 2 張牌，並獲得 {a} 點法力。', v: { a: [1, 2, 3] },
    play: [{ op: 'draw', n: 2 }, { op: 'mana', n: 'a' }] });
  add({ id: 'm_void', name: '虛空崩解', type: 'spell', cost: 4, icon: '🌀',
    text: '對一個單位造成 {a} 點傷害。', v: { a: [6, 8, 10] }, target: 'anyUnit',
    play: [{ op: 'dmg', to: 'target', n: 'a' }] });
  add({ id: 'm_ascend', name: '靈光升華', type: 'spell', cost: 2, icon: '🌟',
    text: '使一個友方單位升階，並恢復它的全部生命。', target: 'allyUnit',
    play: [{ op: 'up', to: 'target' }, { op: 'fullheal', to: 'target' }] });

  // ───────── 裝備牌 ─────────
  add({ id: 'q_sword', name: '騎士長劍', type: 'equip', cost: 2, icon: '🗡️',
    text: '裝備單位 +{a} 攻擊。', v: { a: [2, 3, 4] }, target: 'allyUnit', equip: { atk: 'a' } });
  add({ id: 'q_shield', name: '符文塔盾', type: 'equip', cost: 2, icon: '🔰',
    text: '裝備單位 +0/+{a} 並獲得守護。', v: { a: [3, 4, 5] }, target: 'allyUnit', equip: { hp: 'a', kw: { guard: 1 } } });
  add({ id: 'q_bow', name: '風語長弓', type: 'equip', cost: 3, icon: '🏹',
    text: '裝備單位 +{a} 攻擊並獲得飛行。', v: { a: [2, 2, 3] }, target: 'allyUnit', equip: { atk: 'a', kw: { flying: 1 } } });
  add({ id: 'q_mail', name: '祕銀鎧甲', type: 'equip', cost: 3, icon: '⛓️',
    text: '裝備單位 +1/+{a} 並獲得護甲。', v: { a: [2, 3, 4] }, target: 'allyUnit', equip: { atk: 1, hp: 'a', kw: { armor: 1 } } });
  add({ id: 'q_fang', name: '嗜血獠牙', type: 'equip', cost: 2, ct: 'hp', icon: '🦷',
    text: '裝備單位 +{a} 攻擊並獲得吸血。', v: { a: [2, 3, 3] }, target: 'allyUnit', equip: { atk: 'a', kw: { lifesteal: 1 } } });
  add({ id: 'q_boots', name: '疾風之靴', type: 'equip', cost: 1, icon: '👢',
    text: '裝備單位 +{a} 攻擊，並可立即攻擊。', v: { a: [1, 1, 2] }, target: 'allyUnit', equip: { atk: 'a' },
    play: [{ op: 'ready', to: 'target' }] });
  add({ id: 'q_twin', name: '雙生彎刀', type: 'equip', cost: 3, icon: '⚔️',
    text: '裝備單位 +{a} 攻擊並獲得連擊。', v: { a: [1, 1, 2] }, target: 'allyUnit', equip: { atk: 'a', kw: { double: 1 } } });
  add({ id: 'q_crown', name: '龍德王冠', type: 'equip', cost: 4, icon: '👑', gacha: 1,
    text: '裝備單位 +{a}/+{a} 並獲得威嚇。', v: { a: [2, 3, 4] }, target: 'allyUnit', equip: { atk: 'a', hp: 'a', kw: { menace: 1 } } });

  // ───────── 陷阱牌 ─────────
  add({ id: 't_spike', name: '荊棘陷阱', type: 'trap', cost: 1, icon: '🌵', on: 'attack',
    text: '對攻擊者造成 {a} 點傷害。', v: { a: [2, 3, 4] },
    play: [{ op: 'dmg', to: 'trigger', n: 'a' }] });
  add({ id: 't_mirror', name: '鏡像護盾', type: 'trap', cost: 2, icon: '💠', on: 'attackFace',
    text: '使該攻擊無效，並對攻擊者的主人造成 {a} 點傷害。', v: { a: [2, 3, 4] },
    play: [{ op: 'negate' }, { op: 'dmg', to: 'trigOwner', n: 'a' }] });
  add({ id: 't_pit', name: '無底坑洞', type: 'trap', cost: 3, icon: '🕳️', on: 'summon',
    text: '對被召喚的單位造成 {a} 點傷害。', v: { a: [3, 5, 7] },
    play: [{ op: 'dmg', to: 'trigger', n: 'a' }] });
  add({ id: 't_counter', name: '魔力反制', type: 'trap', cost: 2, icon: '🚫', on: 'spell',
    text: '使該牌無效，並對施放者造成 {a} 點傷害。', v: { a: [1, 2, 3] },
    play: [{ op: 'negate' }, { op: 'dmg', to: 'trigOwner', n: 'a' }] });
  add({ id: 't_fear', name: '驚懼幻象', type: 'trap', cost: 2, icon: '😱', on: 'attack',
    text: '使該攻擊無效，攻擊者的主人恐慌值 -{a}。', v: { a: [1, 1, 2] },
    play: [{ op: 'negate' }, { op: 'fear', to: 'trigOwner', n: 'a' }] });
  add({ id: 't_frost', name: '寒霜符文', type: 'trap', cost: 1, icon: '🌬️', on: 'summon',
    text: '凍結被召喚的單位，並使它 -{a} 攻擊。', v: { a: [1, 1, 2] },
    play: [{ op: 'freeze', to: 'trigger' }, { op: 'buff', to: 'trigger', atk: 'a', neg: 1 }] });
  add({ id: 't_ambush', name: '森林伏兵', type: 'trap', cost: 3, icon: '👥', on: 'attackFace',
    text: '使該攻擊無效，並召喚 {a} 個 2/2 守護「伏兵」。', v: { a: [1, 2, 2] },
    play: [{ op: 'negate' }, { op: 'token', id: 'tk_ambush', n: 'a' }] });

  // ───────── 特殊牌 ─────────
  add({ id: 'x_ritual', name: '升階儀式', type: 'special', cost: 3, icon: '🔯',
    text: '使你所有的單位升階。', play: [{ op: 'up', to: 'allies' }] });
  add({ id: 'x_dawn', name: '黎明聖歌', type: 'special', cost: 4, icon: '🌅',
    text: '我方所有玩家恢復 {a} 點生命與 2 點恐慌值。', v: { a: [4, 6, 8] },
    play: [{ op: 'heal', to: 'teamPlayers', n: 'a' }, { op: 'calm', to: 'team', n: 2 }] });
  add({ id: 'x_heart', name: '龍德之心', type: 'special', cost: 0, icon: '💎', gacha: 1,
    text: '本回合獲得 {a} 點法力。', v: { a: [2, 3, 4] },
    play: [{ op: 'mana', n: 'a' }] });
  add({ id: 'x_judge', name: '終焉審判', type: 'special', cost: 7, icon: '⚖️', gacha: 1,
    text: '消滅場上所有單位，你恢復 {a} 點恐慌值。', v: { a: [1, 2, 3] },
    play: [{ op: 'destroy', to: 'allUnits' }, { op: 'calm', to: 'owner', n: 'a' }] });
  add({ id: 'x_pact', name: '靈魂契約', type: 'special', cost: 6, ct: 'hp', icon: '✒️', gacha: 1,
    text: '抽 {a} 張牌，並使它們升階。', v: { a: [2, 3, 3] },
    play: [{ op: 'draw', n: 'a', up: 1 }] });
  add({ id: 'x_abyss', name: '深淵凝視', type: 'special', cost: 5, icon: '🌑', gacha: 1,
    text: '所有敵方玩家恐慌值 -{a}，你自己恐慌值 -1。', v: { a: [2, 3, 3] },
    play: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }, { op: 'fear', to: 'owner', n: 1 }] });
  add({ id: 'x_legion', name: '幻境軍勢', type: 'special', cost: 5, icon: '👻', gacha: 1,
    text: '召喚 {a} 個 2/2 衝鋒「幻影戰士」。', v: { a: [2, 3, 4] },
    play: [{ op: 'token', id: 'tk_phantom', n: 'a' }] });

  // ═════════ 第二彈：既有種族擴充 ═════════
  // 人族
  add({ id: 'h_medic', name: '隨軍醫官', type: 'unit', race: 'human', cost: 2, atk: [1, 2, 2], hp: [3, 3, 4], icon: '⚕️',
    text: '召喚：為你恢復 {a} 點生命。', v: { a: [2, 3, 4] },
    summon: [{ op: 'heal', to: 'owner', n: 'a' }] });
  add({ id: 'h_crossbow', name: '王城弩手', type: 'unit', race: 'human', cost: 3, atk: [2, 3, 3], hp: [3, 3, 4], icon: '🏹',
    text: '召喚：對一個敵方單位造成 {a} 點傷害。', v: { a: [2, 2, 3] }, target: 'enemyUnit',
    summon: [{ op: 'dmg', to: 'target', n: 'a' }] });
  add({ id: 'h_captain', name: '城防隊長', type: 'unit', race: 'human', cost: 3, atk: [3, 3, 4], hp: [3, 4, 5], icon: '🎖️',
    text: '召喚：其他友方單位 +0/+{a}。', v: { a: [1, 2, 2] },
    summon: [{ op: 'buff', to: 'otherAllies', hp: 'a' }] });
  add({ id: 'h_paladin', name: '誓約聖騎', type: 'unit', race: 'human', cost: 5, atk: [4, 5, 6], hp: [6, 6, 7], icon: '⚜️', kw: { guard: 1, lifesteal: 1 } });
  add({ id: 'h_saint', name: '曙光聖女 艾莉希雅', type: 'unit', race: 'human', cost: 5, atk: [3, 4, 5], hp: [5, 6, 7], icon: '😇', gacha: 1,
    text: '召喚：我方所有玩家恢復 {a} 點生命與 2 點恐慌值。', v: { a: [3, 4, 5] },
    summon: [{ op: 'heal', to: 'teamPlayers', n: 'a' }, { op: 'calm', to: 'team', n: 2 }] });
  add({ id: 's_oath', name: '騎士誓言', type: 'skill', race: 'human', cost: 1, icon: '🤝',
    text: '一個友方單位 +{a}/+{a}。\n共鳴：並獲得守護。', v: { a: [1, 2, 2] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a', hp: 'a' }], res: [{ op: 'buff', to: 'target', kw: { guard: 1 } }] });

  // 精靈
  add({ id: 'e_scout', name: '葉隱斥候', type: 'unit', race: 'elf', cost: 2, atk: [2, 3, 3], hp: [2, 2, 3], icon: '🍂', kw: { stealth: 1 },
    text: '攻擊並擊殺單位後：抽 1 張牌。', kill: [{ op: 'draw', n: 1 }] });
  add({ id: 'e_mage', name: '星輝法師', type: 'unit', race: 'elf', cost: 3, atk: [2, 3, 3], hp: [3, 3, 4], icon: '✨',
    text: '每當你打出魔法牌：本單位 +{a}/+{a}。', v: { a: [1, 1, 2] },
    onSpell: [{ op: 'buff', to: 'self', atk: 'a', hp: 'a' }] });
  add({ id: 'e_ranger', name: '遊俠隊長', type: 'unit', race: 'elf', cost: 4, atk: [4, 4, 5], hp: [4, 5, 5], icon: '🦅', kw: { flying: 1 },
    text: '召喚：對隨機一個敵方單位造成 {a} 點傷害。', v: { a: [2, 2, 3] },
    summon: [{ op: 'dmg', to: 'randEnemy', n: 'a' }] });
  add({ id: 'e_ancient', name: '古樹守望者', type: 'unit', race: 'elf', cost: 5, atk: [3, 4, 4], hp: [7, 8, 9], icon: '🌳', kw: { guard: 1 },
    text: '回合結束：為你恢復 {a} 點生命。', v: { a: [2, 2, 3] },
    turnEnd: [{ op: 'heal', to: 'owner', n: 'a' }] });
  add({ id: 'e_oracle', name: '星辰神諭 艾希諾', type: 'unit', race: 'elf', cost: 7, atk: [5, 6, 7], hp: [6, 7, 8], icon: '🌌', kw: { flying: 1 }, gacha: 1,
    text: '召喚：抽 {a} 張牌，並獲得 2 點法力。', v: { a: [2, 2, 3] },
    summon: [{ op: 'draw', n: 'a' }, { op: 'mana', n: 2 }] });
  add({ id: 's_moon', name: '月光祝福', type: 'skill', race: 'elf', cost: 2, icon: '🌕',
    text: '為你恢復 {a} 點生命並抽 1 張牌。\n共鳴：獲得 1 點法力。', v: { a: [3, 4, 5] },
    play: [{ op: 'heal', to: 'owner', n: 'a' }, { op: 'draw', n: 1 }], res: [{ op: 'mana', n: 1 }] });

  // 獸人
  add({ id: 'o_drummer', name: '戰鼓手', type: 'unit', race: 'orc', cost: 2, atk: [2, 2, 3], hp: [2, 3, 3], icon: '🥁',
    text: '召喚：其他友方單位本回合 +{a} 攻擊。', v: { a: [1, 1, 2] },
    summon: [{ op: 'buff', to: 'otherAllies', atk: 'a', temp: 1 }] });
  add({ id: 'o_brute', name: '鐵顎蠻兵', type: 'unit', race: 'orc', cost: 2, ct: 'hp', atk: [3, 4, 4], hp: [2, 2, 3], icon: '🦏', kw: { charge: 1 } });
  add({ id: 'o_hexer', name: '骨咒巫醫', type: 'unit', race: 'orc', cost: 3, atk: [2, 2, 3], hp: [3, 4, 4], icon: '🦴',
    text: '回合結束：對所有敵方玩家造成 {a} 點傷害。', v: { a: [1, 1, 2] },
    turnEnd: [{ op: 'dmg', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'o_tusk', name: '血牙騎手', type: 'unit', race: 'orc', cost: 5, atk: [4, 5, 6], hp: [4, 4, 5], icon: '🐗', kw: { charge: 1, lifesteal: 1 } });
  add({ id: 'o_magra', name: '血吼督軍 瑪格拉', type: 'unit', race: 'orc', cost: 7, atk: [7, 8, 9], hp: [6, 7, 8], icon: '🐂', kw: { charge: 1, menace: 1 }, gacha: 1,
    text: '攻擊並擊殺單位後：可以再攻擊一次。', kill: [{ op: 'ready', to: 'self' }] });
  add({ id: 's_warcry', name: '震天戰吼', type: 'skill', race: 'orc', cost: 1, icon: '📢',
    text: '所有友方單位本回合 +{a} 攻擊。\n共鳴：抽 1 張牌。', v: { a: [1, 1, 2] },
    play: [{ op: 'buff', to: 'allies', atk: 'a', temp: 1 }], res: [{ op: 'draw', n: 1 }] });

  // 矮人
  add({ id: 'd_brewer', name: '麥酒釀匠', type: 'unit', race: 'dwarf', cost: 2, atk: [1, 2, 2], hp: [3, 3, 4], icon: '🍺',
    text: '召喚：恢復 {a} 點恐慌值與 2 點生命。', v: { a: [1, 1, 2] },
    summon: [{ op: 'calm', to: 'owner', n: 'a' }, { op: 'heal', to: 'owner', n: 2 }] });
  add({ id: 'd_engineer', name: '齒輪工程師', type: 'unit', race: 'dwarf', cost: 3, atk: [2, 2, 3], hp: [3, 4, 4], icon: '⚙️',
    text: '召喚：使一個友方單位 +0/+{a} 並獲得護甲。', v: { a: [1, 2, 3] }, target: 'allyUnit',
    summon: [{ op: 'buff', to: 'target', hp: 'a', kw: { armor: 1 } }] });
  add({ id: 'd_bomber', name: '雷管擲彈兵', type: 'unit', race: 'dwarf', cost: 3, atk: [3, 3, 4], hp: [2, 3, 3], icon: '🧨',
    text: '遺言：對所有敵方單位造成 {a} 點傷害。', v: { a: [1, 1, 2] },
    death: [{ op: 'dmg', to: 'enemies', n: 'a' }] });
  add({ id: 'd_golem', name: '符文石像', type: 'unit', race: 'dwarf', cost: 5, atk: [3, 4, 5], hp: [7, 8, 9], icon: '🤖', kw: { guard: 1, armor: 1 } });
  add({ id: 'd_thorin', name: '山嶺之王 索林德', type: 'unit', race: 'dwarf', cost: 7, atk: [5, 6, 7], hp: [9, 10, 11], icon: '🏔️', kw: { guard: 1, armor: 1 }, gacha: 1,
    text: '回合結束：使隨機一個其他友方單位升階。', turnEnd: [{ op: 'up', to: 'randOtherAlly' }] });
  add({ id: 's_wall', name: '鋼鐵盾牆', type: 'skill', race: 'dwarf', cost: 2, icon: '🧱',
    text: '所有友方單位 +0/+{a}。\n共鳴：恢復 1 點恐慌值。', v: { a: [2, 2, 3] },
    play: [{ op: 'buff', to: 'allies', hp: 'a' }], res: [{ op: 'calm', to: 'owner', n: 1 }] });

  // 龍族
  add({ id: 'g_egg', name: '龍蛋', type: 'unit', race: 'dragon', cost: 1, atk: [0, 0, 0], hp: [3, 3, 4], icon: '🥚',
    text: '遺言：召喚 {a} 隻 3/3 飛行「孵化幼龍」。', v: { a: [1, 1, 2] },
    death: [{ op: 'token', id: 'tk_hatchling', n: 'a' }] });
  add({ id: 'g_tamer', name: '馴龍師', type: 'unit', race: 'dragon', cost: 3, atk: [2, 3, 3], hp: [3, 3, 4], icon: '🤠',
    text: '召喚：使一個友方單位 +{a}/+{a}。', v: { a: [1, 2, 2] }, target: 'allyUnit',
    summon: [{ op: 'buff', to: 'target', atk: 'a', hp: 'a' }] });
  add({ id: 'g_thunder', name: '雷霆翼龍', type: 'unit', race: 'dragon', cost: 5, atk: [4, 5, 5], hp: [4, 4, 5], icon: '⚡', kw: { flying: 1, charge: 1 } });
  add({ id: 'g_lava', name: '熔岩飛龍', type: 'unit', race: 'dragon', cost: 6, atk: [5, 6, 7], hp: [5, 6, 6], icon: '🌋', kw: { flying: 1 },
    text: '召喚：對所有敵方玩家造成 {a} 點傷害。', v: { a: [2, 3, 3] },
    summon: [{ op: 'dmg', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'g_bone', name: '骸骨冥龍 諾斯', type: 'unit', race: 'dragon', cost: 8, atk: [7, 8, 9], hp: [7, 8, 9], icon: '☠️', kw: { flying: 1, lifesteal: 1 }, gacha: 1,
    text: '遺言：所有敵方玩家恐慌值 -{a}。', v: { a: [2, 2, 3] },
    death: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 's_breath', name: '龍息', type: 'skill', race: 'dragon', cost: 3, icon: '🔥',
    text: '對一個敵方單位造成 {a} 點傷害。\n共鳴：再對它的主人造成 2 點傷害。', v: { a: [3, 4, 5] }, target: 'enemyUnit',
    play: [{ op: 'dmg', to: 'target', n: 'a' }], res: [{ op: 'dmg', to: 'targetOwner', n: 2 }] });

  // 妖精
  add({ id: 'f_dew', name: '露珠精靈', type: 'unit', race: 'fairy', cost: 1, atk: [1, 1, 2], hp: [2, 2, 3], icon: '💧',
    text: '召喚：為你恢復 {a} 點生命。', v: { a: [2, 2, 3] },
    summon: [{ op: 'heal', to: 'owner', n: 'a' }] });
  add({ id: 'f_mimic', name: '擬態妖精', type: 'unit', race: 'fairy', cost: 2, atk: [2, 2, 3], hp: [2, 3, 3], icon: '🎭', kw: { stealth: 1 },
    text: '遺言：抽 1 張牌。', death: [{ op: 'draw', n: 1 }] });
  add({ id: 'f_jester', name: '小丑妖精', type: 'unit', race: 'fairy', cost: 3, atk: [3, 3, 4], hp: [2, 3, 3], icon: '🤡',
    text: '召喚：凍結一個敵方單位。', target: 'enemyUnit',
    summon: [{ op: 'freeze', to: 'target' }] });
  add({ id: 'f_moth', name: '月蛾群', type: 'unit', race: 'fairy', cost: 4, atk: [2, 2, 3], hp: [3, 3, 4], icon: '🦋',
    text: '召喚：召喚 {a} 隻 1/1 飛行「月蛾」。', v: { a: [2, 2, 3] },
    summon: [{ op: 'token', id: 'tk_moth', n: 'a' }] });
  add({ id: 'f_oberon', name: '夢境之主 歐貝倫', type: 'unit', race: 'fairy', cost: 6, atk: [4, 5, 6], hp: [6, 6, 7], icon: '🎪', kw: { stealth: 1 }, gacha: 1,
    text: '召喚：將一個敵方單位退回手牌，它的主人恐慌值 -{a}。', v: { a: [1, 1, 2] }, target: 'enemyUnit',
    summon: [{ op: 'fear', to: 'targetOwner', n: 'a' }, { op: 'bounce', to: 'target' }] });
  add({ id: 's_glamour', name: '迷魅幻光', type: 'skill', race: 'fairy', cost: 2, icon: '🌈',
    text: '凍結一個敵方單位，並抽 {a} 張牌。\n共鳴：它的主人恐慌值 -1。', v: { a: [1, 1, 2] }, target: 'enemyUnit',
    play: [{ op: 'freeze', to: 'target' }, { op: 'draw', n: 'a' }], res: [{ op: 'fear', to: 'targetOwner', n: 1 }] });

  // ═════════ 新種族：德魯伊 ═════════
  add({ id: 'r_sprout', name: '新芽樹苗', type: 'unit', race: 'druid', cost: 1, atk: [0, 1, 1], hp: [3, 3, 4], icon: '🌱', kw: { guard: 1 },
    text: '回合結束：+{a}/+1。', v: { a: [0, 0, 1] }, turnEnd: [{ op: 'buff', to: 'self', atk: 'a', hp: 1 }] });
  add({ id: 'r_fawn', name: '林間幼鹿', type: 'unit', race: 'druid', cost: 2, atk: [2, 2, 3], hp: [2, 3, 3], icon: '🦌', kw: { regen: 1 } });
  add({ id: 'r_wolf', name: '灰狼伴獸', type: 'unit', race: 'druid', cost: 2, atk: [3, 3, 4], hp: [2, 2, 3], icon: '🐺', kw: { charge: 1 } });
  add({ id: 'r_herbal', name: '草藥師', type: 'unit', race: 'druid', cost: 3, atk: [2, 2, 3], hp: [3, 4, 4], icon: '🌿',
    text: '召喚：為一個友方目標恢復 {a} 點生命。', v: { a: [3, 4, 5] }, target: 'allyAny',
    summon: [{ op: 'heal', to: 'target', n: 'a' }] });
  add({ id: 'r_shifter', name: '月夜變形者', type: 'unit', race: 'druid', cost: 3, atk: [2, 3, 3], hp: [2, 3, 3], icon: '🐾',
    text: '回合結束：+1/+1。', turnEnd: [{ op: 'buff', to: 'self', atk: 1, hp: 1 }] });
  add({ id: 'r_bear', name: '巨熊化身', type: 'unit', race: 'druid', cost: 5, atk: [4, 4, 5], hp: [5, 6, 6], icon: '🐻', kw: { guard: 1, regen: 1 } });
  add({ id: 'r_caller', name: '樹語召喚師', type: 'unit', race: 'druid', cost: 4, atk: [2, 3, 3], hp: [3, 3, 4], icon: '🧙',
    text: '召喚：召喚 {a} 個 2/3 守護「樹人」。', v: { a: [1, 1, 2] },
    summon: [{ op: 'token', id: 'tk_treant', n: 'a' }] });
  add({ id: 'r_grove', name: '林地守護者', type: 'unit', race: 'druid', cost: 5, atk: [3, 4, 4], hp: [6, 7, 8], icon: '🏞️', kw: { guard: 1 },
    text: '回合結束：所有友方單位恢復 {a} 點生命。', v: { a: [2, 2, 3] },
    turnEnd: [{ op: 'heal', to: 'allies', n: 'a' }] });
  add({ id: 'r_stag', name: '星角神鹿', type: 'unit', race: 'druid', cost: 6, atk: [5, 6, 7], hp: [6, 7, 8], icon: '🦄', kw: { regen: 1 }, gacha: 1,
    text: '召喚：為你恢復 {a} 點生命與 2 點恐慌值。', v: { a: [4, 5, 6] },
    summon: [{ op: 'heal', to: 'owner', n: 'a' }, { op: 'calm', to: 'owner', n: 2 }] });
  add({ id: 'r_oak', name: '萬古樹父 歐克萊', type: 'unit', race: 'druid', cost: 8, atk: [6, 7, 8], hp: [10, 11, 12], icon: '🌲', kw: { guard: 1, regen: 1 }, gacha: 1,
    text: '召喚：召喚 {a} 個 2/3 守護「樹人」。\n回合結束：所有友方單位 +0/+1。', v: { a: [2, 2, 3] },
    summon: [{ op: 'token', id: 'tk_treant', n: 'a' }], turnEnd: [{ op: 'buff', to: 'allies', hp: 1 }] });
  add({ id: 's_bloom', name: '萬物生長', type: 'skill', race: 'druid', cost: 3, icon: '🌺',
    text: '所有友方單位 +0/+{a}，並恢復全部生命。\n共鳴：抽 1 張牌。', v: { a: [1, 2, 2] },
    play: [{ op: 'buff', to: 'allies', hp: 'a' }, { op: 'fullheal', to: 'allies' }], res: [{ op: 'draw', n: 1 }] });
  add({ id: 's_wild', name: '野性呼喚', type: 'skill', race: 'druid', cost: 3, icon: '🐆',
    text: '召喚 {a} 隻 3/2 衝鋒「野狼」。\n共鳴：所有友方單位本回合 +1 攻擊。', v: { a: [1, 2, 2] },
    play: [{ op: 'token', id: 'tk_wolf', n: 'a' }], res: [{ op: 'buff', to: 'allies', atk: 1, temp: 1 }] });

  // ═════════ 新種族：暗精靈 ═════════
  add({ id: 'k_cutthroat', name: '暗巷刺客', type: 'unit', race: 'darkelf', cost: 3, atk: [1, 1, 2], hp: [1, 2, 2], icon: '🔪', kw: { stealth: 1, poison: 1 } });
  add({ id: 'k_acolyte', name: '影誓侍祭', type: 'unit', race: 'darkelf', cost: 3, ct: 'hp', atk: [2, 2, 3], hp: [2, 3, 3], icon: '🕯️',
    text: '召喚：抽 1 張牌。', summon: [{ op: 'draw', n: 1 }] });
  add({ id: 'k_spider', name: '蛛后巡守', type: 'unit', race: 'darkelf', cost: 4, atk: [1, 1, 2], hp: [3, 4, 5], icon: '🕷️', kw: { guard: 1, poison: 1 } });
  add({ id: 'k_blade', name: '血刃舞者', type: 'unit', race: 'darkelf', cost: 3, atk: [3, 4, 4], hp: [2, 3, 3], icon: '💃', kw: { stealth: 1, lifesteal: 1 } });
  add({ id: 'k_hexer', name: '咒縛術士', type: 'unit', race: 'darkelf', cost: 3, atk: [2, 3, 3], hp: [3, 3, 4], icon: '🎴',
    text: '召喚：使一個敵方單位 -{a} 攻擊。', v: { a: [2, 2, 3] }, target: 'enemyUnit',
    summon: [{ op: 'buff', to: 'target', atk: 'a', neg: 1 }] });
  add({ id: 'k_warlock', name: '虛影咒師', type: 'unit', race: 'darkelf', cost: 4, atk: [3, 3, 4], hp: [4, 5, 5], icon: '📿',
    text: '每當你打出魔法牌：對所有敵方玩家造成 {a} 點傷害。', v: { a: [1, 1, 2] },
    onSpell: [{ op: 'dmg', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'k_widow', name: '黑寡婦', type: 'unit', race: 'darkelf', cost: 5, atk: [4, 5, 5], hp: [4, 5, 6], icon: '🖤', kw: { poison: 1 },
    text: '攻擊並擊殺單位後：所有敵方玩家恐慌值 -1。', kill: [{ op: 'fear', to: 'enemyPlayers', n: 1 }] });
  add({ id: 'k_executioner', name: '夜幕處刑者', type: 'unit', race: 'darkelf', cost: 4, atk: [3, 4, 5], hp: [3, 3, 4], icon: '⚔️', kw: { stealth: 1 }, gacha: 1,
    text: '召喚：消滅一個攻擊力 {a} 以下的敵方單位。', v: { a: [3, 4, 5] }, target: 'enemyUnit',
    summon: [{ op: 'destroy', to: 'target', maxAtk: 'a' }] });
  add({ id: 'k_matron', name: '暗影主母', type: 'unit', race: 'darkelf', cost: 6, atk: [5, 5, 6], hp: [6, 7, 8], icon: '🦇',
    text: '召喚：對所有敵方單位造成 {a} 點傷害，你受到 2 點傷害。', v: { a: [2, 2, 3] },
    summon: [{ op: 'dmg', to: 'enemies', n: 'a' }, { op: 'dmg', to: 'owner', n: 2 }] });
  add({ id: 'k_viola', name: '深淵女王 薇奧菈', type: 'unit', race: 'darkelf', cost: 7, atk: [6, 7, 8], hp: [6, 7, 8], icon: '👸', kw: { stealth: 1, poison: 1, lifesteal: 1 }, gacha: 1 });
  add({ id: 's_venom', name: '淬毒', type: 'skill', race: 'darkelf', cost: 2, icon: '🧪',
    text: '一個友方單位 +{a} 攻擊並獲得劇毒。\n共鳴：並獲得潛行。', v: { a: [1, 1, 2] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a', kw: { poison: 1 } }], res: [{ op: 'buff', to: 'target', kw: { stealth: 1 } }] });
  add({ id: 's_shadow', name: '暗影突襲', type: 'skill', race: 'darkelf', cost: 3, ct: 'hp', icon: '🌘',
    text: '對一個單位造成 {a} 點傷害。\n共鳴：抽 1 張牌。', v: { a: [3, 4, 5] }, target: 'anyUnit',
    play: [{ op: 'dmg', to: 'target', n: 'a' }], res: [{ op: 'draw', n: 1 }] });

  // ═════════ 新種族：鬼魂 ═════════
  add({ id: 'w_wisp', name: '遊魂燈火', type: 'unit', race: 'ghost', cost: 1, atk: [1, 1, 2], hp: [1, 2, 2], icon: '🏮', kw: { reborn: 1 } });
  add({ id: 'w_poltergeist', name: '騷靈', type: 'unit', race: 'ghost', cost: 2, atk: [2, 2, 3], hp: [2, 2, 3], icon: '🏚️',
    text: '遺言：對隨機一個敵人造成 {a} 點傷害。', v: { a: [2, 2, 3] },
    death: [{ op: 'dmg', to: 'randEnemyAny', n: 'a' }] });
  add({ id: 'w_chain', name: '鎖鏈亡靈', type: 'unit', race: 'ghost', cost: 3, atk: [2, 2, 3], hp: [2, 3, 3], icon: '⛓️', kw: { guard: 1, reborn: 1 } });
  add({ id: 'w_wail', name: '哀泣女妖', type: 'unit', race: 'ghost', cost: 3, atk: [1, 2, 2], hp: [2, 3, 3], icon: '😭',
    text: '召喚：所有敵方玩家恐慌值 -{a}。', v: { a: [1, 1, 2] },
    summon: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 'w_shade', name: '驚魂幽影', type: 'unit', race: 'ghost', cost: 3, atk: [3, 3, 4], hp: [2, 2, 3], icon: '🌫️', kw: { stealth: 1 },
    text: '遺言：所有敵方玩家恐慌值 -1。', death: [{ op: 'fear', to: 'enemyPlayers', n: 1 }] });
  add({ id: 'w_knight', name: '亡國騎士', type: 'unit', race: 'ghost', cost: 4, atk: [3, 4, 4], hp: [3, 3, 4], icon: '🏇', kw: { reborn: 1 } });
  add({ id: 'w_crypt', name: '墓穴看守', type: 'unit', race: 'ghost', cost: 4, atk: [2, 3, 3], hp: [6, 6, 7], icon: '⚰️', kw: { guard: 1 },
    text: '遺言：召喚 {a} 個 1/1 復生「殘魂」。', v: { a: [2, 2, 3] },
    death: [{ op: 'token', id: 'tk_spirit', n: 'a' }] });
  add({ id: 'w_banshee', name: '尖嘯靈', type: 'unit', race: 'ghost', cost: 5, atk: [4, 4, 5], hp: [5, 5, 6], icon: '🎃', kw: { flying: 1, menace: 1 } });
  add({ id: 'w_reaper', name: '收魂者', type: 'unit', race: 'ghost', cost: 5, atk: [4, 5, 5], hp: [4, 5, 6], icon: '💀', gacha: 1,
    text: '召喚：讓 {a} 個本局陣亡的友方單位復活。', v: { a: [1, 1, 2] },
    summon: [{ op: 'revive', n: 'a' }] });
  add({ id: 'w_mordis', name: '冥府領主 莫爾迪斯', type: 'unit', race: 'ghost', cost: 8, atk: [6, 7, 8], hp: [7, 8, 9], icon: '🕸️', kw: { menace: 1, reborn: 1 }, gacha: 1,
    text: '召喚：讓 {a} 個陣亡的友方單位復活，所有敵方玩家恐慌值 -1。', v: { a: [2, 2, 3] },
    summon: [{ op: 'revive', n: 'a' }, { op: 'fear', to: 'enemyPlayers', n: 1 }] });
  add({ id: 's_possess', name: '附身詛咒', type: 'skill', race: 'ghost', cost: 2, icon: '👤',
    text: '凍結一個敵方單位，並使它 -{a} 攻擊。\n共鳴：它的主人恐慌值 -1。', v: { a: [1, 2, 3] }, target: 'enemyUnit',
    play: [{ op: 'freeze', to: 'target' }, { op: 'buff', to: 'target', atk: 'a', neg: 1 }], res: [{ op: 'fear', to: 'targetOwner', n: 1 }] });
  add({ id: 's_rise', name: '亡者甦醒', type: 'skill', race: 'ghost', cost: 3, icon: '⚱️',
    text: '讓 {a} 個本局陣亡的友方單位復活。\n共鳴：抽 1 張牌。', v: { a: [1, 1, 2] },
    play: [{ op: 'revive', n: 'a' }], res: [{ op: 'draw', n: 1 }] });

  // ═════════ 新種族：巨人 ═════════
  add({ id: 'j_child', name: '巨人幼童', type: 'unit', race: 'giant', cost: 2, atk: [1, 2, 2], hp: [4, 4, 5], icon: '👶' });
  add({ id: 'j_hurler', name: '擲石巨人', type: 'unit', race: 'giant', cost: 3, atk: [1, 2, 2], hp: [4, 5, 5], icon: '🥌',
    text: '回合結束：對隨機一個敵人造成 {a} 點傷害。', v: { a: [1, 1, 2] },
    turnEnd: [{ op: 'dmg', to: 'randEnemyAny', n: 'a' }] });
  add({ id: 'j_hill', name: '丘陵巨人', type: 'unit', race: 'giant', cost: 5, atk: [4, 5, 6], hp: [5, 6, 6], icon: '⛰️', kw: { trample: 1 } });
  add({ id: 'j_cyclops', name: '獨眼巨人', type: 'unit', race: 'giant', cost: 4, atk: [5, 6, 7], hp: [5, 5, 6], icon: '👁️', kw: { trample: 1 },
    text: '召喚：你受到 2 點傷害。', summon: [{ op: 'dmg', to: 'owner', n: 2 }] });
  add({ id: 'j_frost', name: '霜巨人', type: 'unit', race: 'giant', cost: 6, atk: [4, 4, 5], hp: [6, 7, 7], icon: '☃️', kw: { armor: 1 },
    text: '召喚：凍結一個敵方單位。', target: 'enemyUnit',
    summon: [{ op: 'freeze', to: 'target' }] });
  add({ id: 'j_fire', name: '炎巨人', type: 'unit', race: 'giant', cost: 5, atk: [5, 6, 6], hp: [6, 6, 7], icon: '🔥', kw: { trample: 1 },
    text: '召喚：對所有敵方單位造成 {a} 點傷害。', v: { a: [1, 1, 2] },
    summon: [{ op: 'dmg', to: 'enemies', n: 'a' }] });
  add({ id: 'j_stone', name: '石膚巨人', type: 'unit', race: 'giant', cost: 6, atk: [4, 5, 5], hp: [8, 9, 10], icon: '🗿', kw: { guard: 1, armor: 1 } });
  add({ id: 'j_storm', name: '風暴巨人', type: 'unit', race: 'giant', cost: 7, atk: [6, 7, 8], hp: [8, 8, 9], icon: '🌪️', kw: { trample: 1 }, gacha: 1,
    text: '召喚：隨機對敵人造成 {a} 點傷害，共 3 次。', v: { a: [2, 2, 3] },
    summon: [{ op: 'dmg', to: 'randEnemyAny', n: 'a' }, { op: 'dmg', to: 'randEnemyAny', n: 'a' }, { op: 'dmg', to: 'randEnemyAny', n: 'a' }] });
  add({ id: 'j_mountain', name: '山岳巨人', type: 'unit', race: 'giant', cost: 7, ct: 'hp', atk: [7, 8, 9], hp: [10, 11, 12], icon: '🗻', kw: { guard: 1, trample: 1 } });
  add({ id: 'j_goliath', name: '遠古泰坦 歌利亞', type: 'unit', race: 'giant', cost: 9, atk: [10, 11, 12], hp: [10, 11, 12], icon: '🗽', kw: { trample: 1, menace: 1, armor: 1 }, gacha: 1,
    text: '召喚：所有敵方玩家恐慌值 -{a}。', v: { a: [1, 1, 2] },
    summon: [{ op: 'fear', to: 'enemyPlayers', n: 'a' }] });
  add({ id: 's_stomp', name: '大地踐踏', type: 'skill', race: 'giant', cost: 3, icon: '🦶',
    text: '對所有敵方單位造成 {a} 點傷害。\n共鳴：對所有敵方玩家造成 2 點傷害。', v: { a: [1, 2, 2] },
    play: [{ op: 'dmg', to: 'enemies', n: 'a' }], res: [{ op: 'dmg', to: 'enemyPlayers', n: 2 }] });
  add({ id: 's_might', name: '巨力覺醒', type: 'skill', race: 'giant', cost: 1, icon: '💪',
    text: '一個友方單位 +{a}/+{a}。\n共鳴：並獲得踐踏。', v: { a: [2, 2, 3] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a', hp: 'a' }], res: [{ op: 'buff', to: 'target', kw: { trample: 1 } }] });

  // ═════════ 中立擴充 ═════════
  add({ id: 's_regroup', name: '重整旗鼓', type: 'skill', cost: 1, icon: '🚩',
    text: '恢復 {a} 點恐慌值並抽 1 張牌。', v: { a: [1, 1, 2] },
    play: [{ op: 'calm', to: 'owner', n: 'a' }, { op: 'draw', n: 1 }] });
  add({ id: 's_raid', name: '奇襲', type: 'skill', cost: 2, icon: '🏃',
    text: '一個友方單位本回合 +{a} 攻擊，並可立即攻擊。', v: { a: [1, 2, 3] }, target: 'allyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a', temp: 1 }, { op: 'ready', to: 'target' }] });
  add({ id: 'm_chain', name: '連鎖閃電', type: 'spell', cost: 3, icon: '🌩️',
    text: '隨機對敵人造成 {a} 點傷害，共 3 次。', v: { a: [1, 2, 2] },
    play: [{ op: 'dmg', to: 'randEnemyAny', n: 'a' }, { op: 'dmg', to: 'randEnemyAny', n: 'a' }, { op: 'dmg', to: 'randEnemyAny', n: 'a' }] });
  add({ id: 'm_drain', name: '生命汲取', type: 'spell', cost: 3, icon: '💉',
    text: '對一個敵方單位造成 {a} 點傷害，並為你恢復 {a} 點生命。', v: { a: [3, 4, 5] }, target: 'enemyUnit',
    play: [{ op: 'dmg', to: 'target', n: 'a' }, { op: 'heal', to: 'owner', n: 'a' }] });
  add({ id: 'm_purify', name: '淨化之光', type: 'spell', cost: 2, icon: '🔆',
    text: '所有友方單位恢復 {a} 點生命，並恢復 1 點恐慌值。', v: { a: [3, 4, 6] },
    play: [{ op: 'heal', to: 'allies', n: 'a' }, { op: 'calm', to: 'owner', n: 1 }] });
  add({ id: 'm_quake', name: '天崩地裂', type: 'spell', cost: 6, icon: '💥',
    text: '對所有單位造成 {a} 點傷害。', v: { a: [3, 4, 5] },
    play: [{ op: 'dmg', to: 'allUnits', n: 'a' }] });
  add({ id: 'm_scry', name: '星象占卜', type: 'spell', cost: 1, icon: '🔭',
    text: '抽 {a} 張牌。', v: { a: [1, 1, 2] },
    play: [{ op: 'draw', n: 'a' }] });
  add({ id: 'm_weaken', name: '衰弱詛咒', type: 'spell', cost: 1, icon: '🥀',
    text: '使一個敵方單位 -{a} 攻擊。', v: { a: [2, 3, 4] }, target: 'enemyUnit',
    play: [{ op: 'buff', to: 'target', atk: 'a', neg: 1 }] });
  add({ id: 'q_amulet', name: '寧神護符', type: 'equip', cost: 2, icon: '🧿',
    text: '裝備單位 +0/+{a}，並恢復 2 點恐慌值。', v: { a: [1, 2, 3] }, target: 'allyUnit', equip: { hp: 'a' },
    play: [{ op: 'calm', to: 'owner', n: 2 }] });
  add({ id: 'q_staff', name: '星辰法杖', type: 'equip', cost: 3, icon: '🔱',
    text: '裝備單位 +{a} 攻擊，並抽 1 張牌。', v: { a: [1, 2, 2] }, target: 'allyUnit', equip: { atk: 'a' },
    play: [{ op: 'draw', n: 1 }] });
  add({ id: 'q_dagger', name: '淬毒匕首', type: 'equip', cost: 2, icon: '🗡️',
    text: '裝備單位 +{a} 攻擊並獲得劇毒。', v: { a: [1, 1, 2] }, target: 'allyUnit', equip: { atk: 'a', kw: { poison: 1 } } });
  add({ id: 'q_cloak', name: '暗影斗篷', type: 'equip', cost: 1, icon: '🧥',
    text: '裝備單位 +{a} 攻擊並獲得潛行。', v: { a: [1, 1, 2] }, target: 'allyUnit', equip: { atk: 'a', kw: { stealth: 1 } } });
  add({ id: 't_snare', name: '捕獸夾', type: 'trap', cost: 1, icon: '🎣', on: 'attack',
    text: '使該攻擊無效，凍結攻擊者並造成 {a} 點傷害。', v: { a: [1, 2, 3] },
    play: [{ op: 'negate' }, { op: 'freeze', to: 'trigger' }, { op: 'dmg', to: 'trigger', n: 'a' }] });
  add({ id: 't_chain', name: '靈魂枷鎖', type: 'trap', cost: 2, icon: '🔗', on: 'summon',
    text: '將被召喚的單位退回手牌，並對它的主人造成 {a} 點傷害。', v: { a: [1, 2, 3] },
    play: [{ op: 'bounce', to: 'trigger' }, { op: 'dmg', to: 'trigOwner', n: 'a' }] });
  add({ id: 't_reflect', name: '法術反射', type: 'trap', cost: 3, icon: '💫', on: 'spell',
    text: '使該牌無效，你恢復 {a} 點恐慌值。', v: { a: [1, 2, 2] },
    play: [{ op: 'negate' }, { op: 'calm', to: 'owner', n: 'a' }] });
  add({ id: 't_ward', name: '守護結界', type: 'trap', cost: 2, icon: '🛡️', on: 'attackFace',
    text: '使該攻擊無效，你恢復 {a} 點生命。', v: { a: [3, 4, 5] },
    play: [{ op: 'negate' }, { op: 'heal', to: 'owner', n: 'a' }] });
  add({ id: 't_blast', name: '爆裂符文', type: 'trap', cost: 2, icon: '🎆', on: 'summon',
    text: '對敵方所有單位造成 {a} 點傷害。', v: { a: [1, 2, 2] },
    play: [{ op: 'dmg', to: 'enemies', n: 'a' }] });
  add({ id: 'x_pact2', name: '萬族盟約', type: 'special', cost: 3, icon: '🕊️',
    text: '所有友方單位 +{a}/+{a}，恢復 1 點恐慌值。', v: { a: [1, 2, 2] },
    play: [{ op: 'buff', to: 'allies', atk: 'a', hp: 'a' }, { op: 'calm', to: 'owner', n: 1 }] });
  add({ id: 'x_rewind', name: '時光倒流', type: 'special', cost: 4, icon: '⏳',
    text: '我方所有玩家恢復 {a} 點生命，你抽 2 張牌。', v: { a: [5, 7, 9] },
    play: [{ op: 'heal', to: 'teamPlayers', n: 'a' }, { op: 'draw', n: 2 }] });
  add({ id: 'x_eclipse', name: '日蝕', type: 'special', cost: 6, icon: '🌒', gacha: 1,
    text: '對所有敵方單位造成 {a} 點傷害，並凍結它們。', v: { a: [3, 4, 5] },
    play: [{ op: 'dmg', to: 'enemies', n: 'a' }, { op: 'freeze', to: 'enemies' }] });
  add({ id: 'x_samsara', name: '輪迴之門', type: 'special', cost: 5, icon: '⛩️', gacha: 1,
    text: '讓 {a} 個本局陣亡的友方單位復活。', v: { a: [2, 3, 4] },
    play: [{ op: 'revive', n: 'a' }] });

  // ───────── 衍生物 ─────────
  add({ id: 'tk_hatchling', name: '孵化幼龍', type: 'unit', race: 'dragon', cost: 0, atk: [3, 3, 3], hp: [3, 3, 3], icon: '🐣', kw: { flying: 1 }, token: 1 });
  add({ id: 'tk_moth', name: '月蛾', type: 'unit', race: 'fairy', cost: 0, atk: [1, 1, 1], hp: [1, 1, 1], icon: '🦋', kw: { flying: 1 }, token: 1 });
  add({ id: 'tk_treant', name: '樹人', type: 'unit', race: 'druid', cost: 0, atk: [2, 2, 2], hp: [3, 3, 3], icon: '🌳', kw: { guard: 1 }, token: 1 });
  add({ id: 'tk_wolf', name: '野狼', type: 'unit', race: 'druid', cost: 0, atk: [3, 3, 3], hp: [2, 2, 2], icon: '🐺', kw: { charge: 1 }, token: 1 });
  add({ id: 'tk_spirit', name: '殘魂', type: 'unit', race: 'ghost', cost: 0, atk: [1, 1, 1], hp: [1, 1, 1], icon: '👻', kw: { reborn: 1 }, token: 1 });
  add({ id: 'tk_ambush', name: '伏兵', type: 'unit', cost: 0, atk: [2, 2, 2], hp: [2, 2, 2], icon: '🌲', kw: { guard: 1 }, token: 1 });
  add({ id: 'tk_phantom', name: '幻影戰士', type: 'unit', cost: 0, atk: [2, 2, 2], hp: [2, 2, 2], icon: '👻', kw: { charge: 1 }, token: 1 });

  function get(id) { return map[id]; }

  /** 卡牌說明文字（依等級代入數值；關鍵字、陷阱條件自動補上） */
  function text(id, g) {
    var d = map[id];
    if (!d) return '';
    g = Math.max(1, Math.min(3, g || 1));
    var parts = [];
    var kws = Object.keys(d.kw).filter(function (k) { return d.kw[k]; }).map(function (k) { return KW[k].n; });
    if (kws.length) parts.push(kws.join('・'));
    if (d.type === 'trap') parts.push('【' + TRAP_ON[d.on] + '】');
    if (d.text) {
      parts.push(d.text.replace(/\{(\w+)\}/g, function (_, k) {
        return d.v[k] ? d.v[k][g - 1] : '?';
      }));
    }
    return parts.join('\n');
  }

  function costLabel(d) {
    if (d.ct === 'hp') return '♥' + d.cost;
    return String(d.cost);
  }

  var collectible = list.filter(function (c) { return !c.token; });

  var DECK_SIZE = 30;
  function maxCopies(id) { return map[id] && map[id].type === 'special' ? 1 : 2; }

  var PRESETS = [
    { name: '王國鐵壁', races: ['human', 'dwarf'], icon: '🛡️',
      cards: 'h_recruit*2 h_shield*2 h_bard*2 h_knight*2 d_miner*2 d_guard*2 d_smith*2 d_cannon*2 s_rally*2 s_forge*2 q_sword*2 q_shield q_mail m_bolt*2 m_heal m_ascend t_spike x_ritual' },
    { name: '狂焰龍吼', races: ['orc', 'dragon'], icon: '🔥',
      cards: 'o_grunt*2 o_rider*2 o_shaman*2 o_berserk*2 o_drummer*2 g_cultist*2 g_whelp*2 g_drake*2 g_wyrm*2 g_tamer s_rage*2 s_breath*2 s_warcry q_fang*2 m_bolt*2 m_terror s_tactic' },
    { name: '月影詭計', races: ['elf', 'fairy'], icon: '🌙',
      cards: 'e_sentinel*2 e_archer*2 e_sage*2 e_druid*2 e_ranger*2 f_pixie*2 f_lumi f_jester*2 f_weaver*2 s_arrow*2 s_moon s_glamour t_spike t_fear*2 m_frost*2 m_void m_bolt*2 x_dawn' },
    { name: '萬林巨岳', races: ['druid', 'giant'], icon: '🌲',
      cards: 'r_sprout*2 r_fawn*2 r_wolf*2 r_herbal*2 r_shifter*2 r_bear*2 r_caller j_child*2 j_hurler*2 j_hill*2 j_frost*2 j_stone s_bloom s_wild*2 s_stomp*2 m_bolt*2 x_pact2' },
    { name: '冥影夜宴', races: ['darkelf', 'ghost'], icon: '🦇',
      cards: 'k_cutthroat*2 k_acolyte*2 k_spider*2 k_blade*2 k_hexer*2 k_widow w_wisp*2 w_chain*2 w_knight*2 w_poltergeist*2 w_shade*2 w_crypt s_venom*2 s_shadow*2 s_rise m_drain*2 t_chain' }
  ];
  PRESETS.forEach(function (p) {
    var out = [];
    p.cards.split(/\s+/).forEach(function (tok) {
      var m = tok.split('*');
      for (var i = 0; i < (m[1] ? +m[1] : 1); i++) out.push(m[0]);
    });
    p.cards = out;
  });

  return {
    RACES: RACES, TYPES: TYPES, KW: KW, GRADES: GRADES, TRAP_ON: TRAP_ON,
    list: list, collectible: collectible, get: get, text: text, costLabel: costLabel,
    DECK_SIZE: DECK_SIZE, maxCopies: maxCopies, PRESETS: PRESETS
  };
});
