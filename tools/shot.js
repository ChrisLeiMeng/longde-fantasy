/* 畫面實測：啟動伺服器 + 無頭 Edge，逐一開啟各畫面截圖，並回報頁面上的錯誤。
   用法：node tools/shot.js <輸出資料夾> [只跑哪幾個，例如 home,1v1] */
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const OUT = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'longde-shots'));
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const PORT = 8391, DBG = 9339;
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(p => fs.existsSync(p));
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

let msgId = 0;
function cdp(ws) {
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', m => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); }
    if (d.method === 'Runtime.exceptionThrown') errors.push('例外：' + (d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description || d.params.exceptionDetails.text));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console.error：' + d.params.args.map(a => a.value || a.description).join(' '));
  });
  return {
    errors,
    send(method, params) {
      return new Promise((res, rej) => { const id = ++msgId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); });
    }
  };
}

(async () => {
  if (!EDGE) throw new Error('找不到 Edge');
  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js'), String(PORT), '--quiet'], { stdio: 'ignore' });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'longde-edge-'));
  const edge = spawn(EDGE, ['--headless=new', '--remote-debugging-port=' + DBG, '--no-first-run', '--no-proxy-server', '--disable-extensions',
    '--user-data-dir=' + profile, '--window-size=1600,900', 'about:blank'], { stdio: 'ignore' });
  let failed = false;
  try {
    let target = null;
    for (let i = 0; i < 40 && !target; i++) {
      await sleep(300);
      try { const l = await (await fetch('http://127.0.0.1:' + DBG + '/json')).json(); target = l.find(t => t.type === 'page'); } catch (e) { }
    }
    if (!target) throw new Error('連不上 Edge 的除錯埠');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
    const c = cdp(ws);
    await c.send('Page.enable'); await c.send('Runtime.enable');
    await c.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
    const base = 'http://localhost:' + PORT + '/';
    const ev = async expr => (await c.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.value;
    const shot = async name => {
      const r = await c.send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
      console.log('  截圖 ' + name + '.png');
    };
    const go = async (q, wait) => { await c.send('Page.navigate', { url: base + q }); await sleep(wait || 1200); };
    const want = n => !ONLY || ONLY.indexOf(n) >= 0;

    if (want('home')) { await go('', 1500); await shot('01-home'); }
    if (want('rules')) { await go('?screen=rules'); await shot('02-rules'); }
    if (want('decks')) { await go('?screen=decks'); await shot('03-decks'); }
    if (want('shop')) {
      await go('?screen=shop'); await shot('04-shop');
      await ev('LDProfile.addCoins(3000);LDApp.doGacha(10)'); await sleep(2600); await shot('05-gacha10');
      await go('?screen=shop'); await ev("document.querySelectorAll('.tab')[1].click()"); await sleep(500); await shot('06-skins');
    }
    if (want('solo')) { await go(''); await ev('LDApp.openSolo()'); await sleep(500); await shot('07-solo-setup'); }
    if (want('1v1')) {
      await go('?demo=1v1&seed=11', 4200); await shot('10-1v1-start');
      // 自己的回合：選一張能出的牌
      const info = await ev(`(function(){var c=document.querySelector('.hand-card.playable');if(c){c.click();}return {hand:document.querySelectorAll('.hand-card').length,playable:document.querySelectorAll('.hand-card.playable').length,hint:document.querySelector('.bt-hint').textContent};})()`);
      console.log('  1v1 手牌', JSON.stringify(info));
      await sleep(500); await shot('11-1v1-selected');
      await go('?demo=1v1&seed=11&fast=1&auto=1', 9000); await shot('12-1v1-mid');
      const fin = await ev(`new Promise(function(res){var t0=Date.now();(function w(){var m=document.querySelector('.result-title');if(m)return res(m.textContent);if(Date.now()-t0>150000)return res('逾時');setTimeout(w,500);})();})`);
      console.log('  1v1 自動對戰結果：' + fin);
      if (fin === '逾時') failed = true;
      await sleep(600); await shot('13-1v1-result');
    }
    if (want('click')) {
      // 用真正的滑鼠點擊流程打完一場：選牌 → 選目標 / 再點一次 → 攻擊 → 結束回合
      await go('?demo=1v1&seed=23&fast=1', 3500);
      await ev(`(function(){var c=document.querySelector('.hand-card');if(c)c.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));})()`);
      await sleep(400); await shot('14-preview');
      const res = await ev(`new Promise(function(res){var t0=Date.now(),n=0,shots=0;(function step(){
        var r=document.querySelector('.result-title');
        if(r)return res('結果「'+r.textContent+'」，共點擊 '+n+' 次');
        if(Date.now()-t0>200000)return res('逾時');
        var end=document.querySelector('.bt-end');
        if(end&&!end.disabled){
          var tg=document.querySelector('.targetable'),sel=document.querySelector('.hand-card.selected');
          if(tg){tg.click();n++;}
          else if(sel){sel.click();n++;}
          else{var c=document.querySelector('.hand-card.playable'),u=document.querySelector('.unit.ready');
            if(c){c.click();n++;}else if(u){u.click();n++;}else{end.click();n++;}}
        }
        setTimeout(step,90);})();})`);
      console.log('  點擊流程：' + res);
      if (/逾時/.test(res)) failed = true;
      await shot('15-click-result');
    }
    if (want('aim')) {
      // 瞄準吸附：故意點在目標「旁邊」（往下偏 25px），以及用拖曳的方式出牌 / 攻擊
      await go('?demo=1v1&seed=31&fast=1', 3500);
      const res = await ev(`new Promise(function(res){var t0=Date.now(),near=0,drag=0,shot=false;
        function at(x,y,type,extra){var el=document.elementFromPoint(x,y)||document.getElementById('scr-battle');var o={bubbles:true,clientX:x,clientY:y,button:0};for(var k in extra)o[k]=extra[k];
          el.dispatchEvent(type.indexOf('pointer')===0?new PointerEvent(type,o):new MouseEvent(type,o));}
        (function step(){
          var r=document.querySelector('.result-title');
          if(r)return res('結果「'+r.textContent+'」，偏移點擊命中 '+near+' 次、拖曳 '+drag+' 次');
          if(Date.now()-t0>200000)return res('逾時');
          var end=document.querySelector('.bt-end');
          if(end&&!end.disabled){
            var tg=document.querySelector('.targetable');
            if(tg){var b=tg.getBoundingClientRect(),x=b.left+b.width/2,y=b.bottom+25;
              at(x,y,'pointermove');
              if(!shot&&document.querySelector('.snap')){shot=true;window.__aimShot=1;return setTimeout(function(){window.__aimShot=2;setTimeout(step,1500);},50);}
              at(x,y,'click');near++;}
            else{var c=document.querySelector('.hand-card.playable'),u=document.querySelector('.unit.ready');
              var src=c||u;
              if(src&&drag<6){var a=src.getBoundingClientRect(),sx=a.left+a.width/2,sy=a.top+a.height/2;
                at(sx,sy,'pointerdown');at(sx,sy-60,'pointermove');
                var t2=document.querySelector('.targetable');
                if(t2){var b2=t2.getBoundingClientRect();at(b2.left+b2.width/2,b2.top+b2.height/2,'pointermove');at(b2.left+b2.width/2,b2.top+b2.height/2,'pointerup');drag++;}
                else{at(sx,window.innerHeight*0.4,'pointermove');at(sx,window.innerHeight*0.4,'pointerup');drag++;}
                at(0,0,'click');}
              else if(c){c.click();}else if(u){u.click();}else{end.click();}}
          }
          setTimeout(step,90);})();})`);
      console.log('  瞄準流程：' + res);
      if (/逾時/.test(res)) failed = true;
      await shot('16-aim-result');
    }
    if (want('aimshot')) {
      await go('?demo=1v1&seed=31&fast=1', 4200);
      const ok = await ev(`new Promise(function(res){var t0=Date.now();(function w(){
        var end=document.querySelector('.bt-end');
        if(end&&!end.disabled){var c=Array.prototype.filter.call(document.querySelectorAll('.hand-card.playable'),function(x){return true;});
          for(var i=0;i<c.length;i++){c[i].click();if(document.querySelector('.targetable'))break;if(document.querySelector('.hand-card.selected'))c[i].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));}
          if(!document.querySelector('.targetable')){var u=document.querySelector('.unit.ready');if(u)u.click();}
          var tg=document.querySelector('.targetable');
          if(tg){var b=tg.getBoundingClientRect();document.getElementById('scr-battle').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:b.left+b.width/2+20,clientY:b.bottom+30}));return res('ok');}
          end.click();}
        if(Date.now()-t0>90000)return res('逾時');setTimeout(w,400);})();})`);
      console.log('  瞄準截圖：' + ok);
      await sleep(400); await shot('17-aim-snap');
    }
    if (want('logfx')) {
      // 自動對戰，等到陷阱發動且出現「無效！」飄字時截圖；檢查飄字與紀錄沒有超出畫面
      let info, got = false;
      for (let seed = 1; seed <= 10 && !got; seed++) {
      await go('?demo=1v1&seed=' + seed + '&auto=1&fast=1', 2500);
      await ev(`(function(){window.__neg=0;window.__bad=[];new MutationObserver(function(ms){ms.forEach(function(m){Array.prototype.forEach.call(m.addedNodes,function(n){
        if(n.classList&&n.classList.contains('float-text')){setTimeout(function(){var r=n.getBoundingClientRect();
          if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)window.__bad.push(n.textContent+' '+Math.round(r.left)+','+Math.round(r.top)+','+Math.round(r.right)+','+Math.round(r.bottom));},200);
          if(n.classList.contains('negate'))window.__neg++;}});});}).observe(document.body,{childList:true});})()`);
      let t0 = Date.now();
      while (Date.now() - t0 < 150000) {
        const st = await ev(`({neg:window.__neg,end:!!document.querySelector('.result-title')})`);
        if (st.neg && !got) { got = true; await sleep(120); await shot('18-negate'); await ev(`(function(){var l=document.querySelector('.bt-log');l.scrollTop=l.scrollHeight;})()`); await sleep(500); await shot('18b-negate-log'); }
        if (st.end) break;
        await sleep(100);
      }
      console.log('  seed ' + seed + ' 無效次數 ' + (await ev('window.__neg')));
      info = await ev(`({neg:window.__neg,bad:window.__bad,lc:document.querySelectorAll('.lc').length,fx:document.querySelectorAll('.log-line.l-fx').length,
        logOver:Array.prototype.filter.call(document.querySelectorAll('.log-line'),function(l){return l.scrollWidth>l.clientWidth+1;}).map(function(l){return l.className+' '+l.textContent.slice(0,30);})})`);
      console.log('  紀錄/飄字', JSON.stringify(info));
      if (info.bad.length || info.logOver.length) failed = true;
      }
      await go('?demo=1v1&seed=7&auto=1', 14000); await shot('19-log-cards');
    }
    if (want('overflow')) {
      // 每張卡在各種尺寸下，文字是否超出卡框；以及飄字在畫面邊緣是否被夾回畫面內
      await go('?screen=decks', 1500);
      const r = await ev(`(function(){var out=[],box=document.createElement('div');box.style.cssText='position:fixed;left:0;top:0;display:flex;flex-wrap:wrap;gap:4px;z-index:999;background:#000';document.body.appendChild(box);
        var C=window.LDCards,V=window.LDView;
        ['25vh','18vh','13vh'].forEach(function(cw){C.list.forEach(function(d){[1,2,3].forEach(function(g){var el=V.cardEl(d.id,g);el.style.setProperty('--cw',cw);box.appendChild(el);
          var t=el.querySelector('.c-text'),cr=el.getBoundingClientRect();
          if(t){var tr=t.getBoundingClientRect();if(t.scrollHeight>t.clientHeight+2||tr.bottom>cr.bottom+1||t.scrollWidth>t.clientWidth+2)out.push(cw+' '+d.id+' g'+g+' '+d.name);}
          box.removeChild(el);});});});
        box.remove();
        ['negate','dmg big','up'].forEach(function(k){[[2,2],[innerWidth-2,innerHeight-2],[innerWidth-2,5]].forEach(function(p){window.LDFx.floatText(p[0],p[1],k==='up'?'🗡️ 裝備 一段很長的字':'無效！',k);});});
        return new Promise(function(res){setTimeout(function(){var bad=[];Array.prototype.forEach.call(document.querySelectorAll('.float-text'),function(n){var b=n.getBoundingClientRect();if(b.left<0||b.top<0||b.right>innerWidth||b.bottom>innerHeight)bad.push(n.textContent);});res({cards:out,floatBad:bad});},200);});})()`);
      console.log('  文字超框', r.cards.length, JSON.stringify(r.cards.slice(0, 40)));
      console.log('  飄字出界', JSON.stringify(r.floatBad));
      if (r.floatBad.length) failed = true;
    }
    if (want('traps')) {
      await go('?screen=decks'); await ev("Array.prototype.filter.call(document.querySelectorAll('.chip'),function(b){return b.textContent==='陷阱牌'})[0].click()"); await sleep(500); await shot('08-decks-traps');
      await ev("Array.prototype.filter.call(document.querySelectorAll('.chip'),function(b){return /鬼魂/.test(b.textContent)})[0].click();Array.prototype.filter.call(document.querySelectorAll('.chip'),function(b){return b.textContent==='全部類型'})[0].click()"); await sleep(500); await shot('09-decks-ghost');
    }
    if (want('2v2')) {
      await go('?demo=2v2&seed=5&fast=1&auto=1', 16000); await shot('20-2v2-mid');
      const st = await ev(`(function(){return {units:document.querySelectorAll('.slot').length,heroes:document.querySelectorAll('.hero').length,log:document.querySelectorAll('.log-line').length};})()`);
      console.log('  2v2 狀態', JSON.stringify(st));
    }
    if (want('lobby')) {
      await go('?screen=lobby'); await shot('30-lobby');
      await ev("document.querySelector('.lb-connect .btn.gold').click()"); await sleep(1200);
      // 大廳聊天
      await ev("(function(){var i=document.querySelector('.lb-chat .bt-chat-in');i.value='有人要打 2v2 嗎？';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()"); await sleep(500);
      await shot('30b-lobby-chat');
      await ev("document.querySelectorAll('.lb-head .btn.gold')[1].click()"); await sleep(800);
      await ev("(function(){var i=document.querySelector('.lb-chat .bt-chat-in');i.value='等我換一下牌組';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()"); await sleep(500);
      await shot('31-room-2v2');
      const lc = await ev(`Array.prototype.map.call(document.querySelectorAll('.lb-chat-list .cl-line'),function(l){return l.textContent;})`);
      console.log('  房間聊天', JSON.stringify(lc));
      if (!lc.some(t => /等我換一下牌組/.test(t))) failed = true;
      await ev("Array.prototype.filter.call(document.querySelectorAll('.lb-room-view .btn.gold'),function(b){return b.textContent==='開始對戰'})[0].click()");
      await sleep(5000);
      await ev("(function(){document.querySelector('.bt-chat-team').click();var i=document.querySelector('.bt-chat .bt-chat-in');i.value='我先守住左路';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()");
      await sleep(1500); await shot('32-online-2v2');
      const on = await ev(`(function(){return {battle:document.body.classList.contains('in-battle'),heroes:document.querySelectorAll('.hero').length,timer:document.querySelector('.bt-timer')?document.querySelector('.bt-timer').textContent:'',
        chat:Array.prototype.map.call(document.querySelectorAll('.bt-chat-list .cl-line'),function(l){return l.textContent;}),bubble:!!document.querySelector('.bt-say')};})()`);
      console.log('  連線對戰狀態', JSON.stringify(on));
      if (!on.battle || on.heroes !== 4 || !on.chat.some(t => /隊.*我先守住左路/.test(t))) failed = true;
    }
    if (want('chat')) {
      // 單機對戰的對話框：送出快捷語、Enter 開啟輸入、收合 / 未讀
      await go('?demo=1v1&seed=11', 3500);
      await ev("document.querySelector('.bt-chat-quick .btn').click()"); await sleep(300);
      await ev("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
      const foc = await ev("document.activeElement===document.querySelector('.bt-chat .bt-chat-in')");
      await ev("(function(){var i=document.querySelector('.bt-chat .bt-chat-in');i.value='這局我贏定了';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()");
      await sleep(300); await shot('40-chat-solo');
      await sleep(2800);
      const st = await ev(`({lines:Array.prototype.map.call(document.querySelectorAll('.bt-chat-list .cl-line'),function(l){return l.textContent;}),bubbles:document.querySelectorAll('.bt-say').length})`);
      console.log('  單機對話', JSON.stringify(st), 'Enter 聚焦輸入框：' + foc);
      if (!foc || st.lines.length < 2) failed = true;
      await ev("document.querySelector('.bt-chat-head').click()"); await sleep(300); await shot('41-chat-folded');
      await go('?demo=2v2&seed=5', 3500);
      await ev("(function(){var i=document.querySelector('.bt-chat .bt-chat-in');i.value='隊友加油！';i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()");
      await sleep(400); await shot('42-chat-2v2');
    }
    if (want('host')) {
      // 模擬桌面版的 window.LDHost（真的伺服器就是 shot.js 開的那個）
      const mock = `window.LDHost={desktop:true,_on:false,
        start:function(){this._on=true;return Promise.resolve({ok:true,port:${PORT},addrs:['192.168.1.23','10.0.0.5']});},
        stop:function(){this._on=false;return Promise.resolve({ok:true});},
        status:function(){return Promise.resolve({running:this._on,port:${PORT},addrs:['192.168.1.23']});},
        lan:function(){var h=[{ip:'192.168.1.40',port:8377,name:'阿明',rooms:2,open:1,players:3,online:4,self:false},{ip:'192.168.1.77',port:8377,name:'小芸',rooms:0,open:0,players:0,online:1,self:false}];
          if(this._on)h.unshift({ip:'192.168.1.23',port:${PORT},name:'旅人',rooms:0,open:0,players:0,online:1,self:true});return Promise.resolve({listening:true,hosts:h});},
        openUrl:function(){return Promise.resolve();}};`;
      const sc = await c.send('Page.addScriptToEvaluateOnNewDocument', { source: mock });
      await go('?screen=lobby', 3000); await shot('50-host-lan');
      await ev("Array.prototype.filter.call(document.querySelectorAll('.lb-host .btn'),function(b){return b.textContent==='開設主機'})[0].click()");
      await sleep(1500); await shot('51-hosting');
      const hs = await ev(`({on:!!document.querySelector('.lb-host.on'),urls:Array.prototype.map.call(document.querySelectorAll('.lb-url'),function(u){return u.textContent;}),connected:!!document.querySelector('.lb-chat'),rooms:Array.prototype.map.call(document.querySelectorAll('.lb-rooms:not(.lb-lan) .lb-room'),function(u){return u.textContent;})})`);
      console.log('  開主機', JSON.stringify(hs));
      if (!hs.on || !hs.connected) failed = true;
      await ev("Array.prototype.filter.call(document.querySelectorAll('.lb-host .btn'),function(b){return b.textContent==='關閉主機'})[0].click()");
      await sleep(3000); await shot('52-host-closed');
      const off = await ev(`({on:!!document.querySelector('.lb-host.on'),lan:document.querySelectorAll('.lb-lan .lb-room').length})`);
      console.log('  關主機', JSON.stringify(off));
      if (off.on || off.lan !== 2) failed = true;
      await c.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: sc.identifier });
    }
    if (c.errors.length) { failed = true; console.log('頁面錯誤：'); Array.from(new Set(c.errors)).forEach(e => console.log('  ' + e)); }
    else console.log('頁面沒有任何錯誤');
    ws.close();
  } finally {
    edge.kill(); server.kill();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { }
  }
  console.log(failed ? 'FAILED' : 'OK → ' + OUT);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
