/* 平衡分析：把某副預組裡的每一種牌換成中性填充牌，看勝率掉多少（掉越多 = 越強）。
   用法：node tools/ablate.js <預組序號> [每組場數=80] */
'use strict';
const C = require('../js/cards.js');
const E = require('../js/engine.js');
const AI = require('../js/ai.js');
const PI = +process.argv[2] || 0, N = +process.argv[3] || 80, FILL = 'm_scry';
const foes = C.PRESETS.map((p, i) => i).filter(i => i !== PI);

function rate(cards) {
  let w = 0;
  for (let n = 0; n < N; n++) {
    const fi = foes[n % foes.length];
    const me = n % 2;
    const players = [0, 1].map(s => ({ isAI: true, deck: (s === me ? cards : C.PRESETS[fi].cards).map(id => ({ id, g: 1 })) }));
    const st = E.create({ mode: '1v1', players, seed: 7000 + n });
    let guard = 0;
    while (!st.over && guard++ < 6000) { const a = AI.choose(st, st.turn); E.act(st, st.turn, a); }
    if (st.winner === me) w++;
  }
  return w / N;
}
const base = C.PRESETS[PI].cards;
const b = rate(base);
console.log(C.PRESETS[PI].name + ' 基準勝率 ' + (b * 100).toFixed(0) + '%');
const out = [];
Array.from(new Set(base)).forEach(id => {
  const r = rate(base.map(x => x === id ? FILL : x));
  out.push([id, C.get(id).name, b - r]);
});
out.sort((a, b) => b[2] - a[2]).forEach(o => console.log('  ' + o[1] + '（' + o[0] + '）貢獻 ' + (o[2] * 100).toFixed(0) + '%'));
