/* 龍德幻境 — 對局來源：單機（本機引擎 + 電腦）或連線（WebSocket） */
(function () {
  'use strict';
  var C = window.LDCards, E = window.LDEngine, AI = window.LDAI;

  // ───────── 單機 ─────────
  function LocalSession(o) {
    this.o = o;
    this.onUpdate = null; this.onError = null;
    this.timer = null; this.dead = false; this.aiCount = 0; this.aiTurn = -1;
    this.online = false;
  }
  LocalSession.prototype.start = function () {
    var o = this.o, n = o.mode === '2v2' ? 4 : 2, players = [];
    var sloppy = o.level === 1 ? 0.35 : 0;
    this.sloppy = sloppy;
    for (var i = 0; i < n; i++) {
      if (i === 0) players.push({ name: o.name, deck: o.deck, back: o.back });
      else {
        // 2v2 的隊友用跟對手同等級的電腦
        var dk = AI.makeDeck(o.level);
        players.push({ name: AI.randomName() + (i === 2 ? '（隊友）' : ''), isAI: true, deck: dk.cards, back: ['forest', 'dragon', 'abyss'][i % 3] });
      }
    }
    this.st = E.create({ mode: o.mode, players: players, seed: o.seed });
    var boot = this.st.boot; delete this.st.boot;
    this.emit(boot);
    this.pump();
  };
  LocalSession.prototype.emit = function (events) {
    if (this.dead || !this.onUpdate) return;
    this.onUpdate(E.view(this.st, 0), events);
  };
  LocalSession.prototype.pump = function () {
    var self = this, st = this.st;
    clearTimeout(this.timer);
    if (this.dead || st.over) return;
    // autoMe：測試用，連玩家自己也交給電腦打
    function auto(seat) { return st.players[seat].isAI || (self.o.autoMe && seat === 0); }
    if (!auto(st.turn)) return;
    this.timer = setTimeout(function () {
      if (self.dead || st.over) return;
      var seat = st.turn;
      if (!auto(seat)) return;
      self.aiCount = (self.aiTurn === st.turnNo ? self.aiCount : 0) + 1;
      self.aiTurn = st.turnNo;
      var a = self.aiCount > 40 ? { t: 'end' } : AI.choose(st, seat, { sloppy: st.players[seat].team === 0 ? 0 : self.sloppy });
      var r = E.act(st, seat, a);
      if (!r.ok) r = E.act(st, seat, { t: 'end' });
      self.emit(r.events);
      self.pump();
    }, this.o.aiDelay == null ? 800 : this.o.aiDelay);
  };
  LocalSession.prototype.send = function (a) {
    if (this.dead) return;
    var r = E.act(this.st, 0, a);
    if (!r.ok) { if (this.onError) this.onError(r.err); return; }
    this.emit(r.events);
    this.pump();
  };
  LocalSession.prototype.leave = function () { this.dead = true; clearTimeout(this.timer); clearTimeout(this.chatTimer); };

  // 單機聊天：自己說的話直接顯示，電腦有機會回一句
  var FOE_LINES = ['哼，這點程度而已？', '好牌！不過還沒結束。', '我感覺到法力在躁動……', '你的恐慌值還撐得住嗎？', '有意思，再來！', '別太得意了。', '……（陷入沉思）', '這回合我要認真了。', '龍德的星辰站在我這邊。', '呵，我早就料到了。'];
  var MATE_LINES = ['收到，我來掩護你！', '交給我吧。', '一起上！', '我這邊還撐得住。', '下一回合我們集中火力。'];
  LocalSession.prototype.chat = function (text) {
    var self = this;
    if (this.dead || !this.onChat) return;
    this.onChat({ from: this.st.players[0].name, seat: 0, text: text, scope: 'room' });
    if (Math.random() > 0.65) return;
    var n = this.st.players.length, mates = n === 4 ? [2] : [], foes = n === 4 ? [1, 3] : [1];
    var mate = mates.length && Math.random() < 0.4;
    var seat = mate ? 2 : foes[Math.floor(Math.random() * foes.length)];
    var lines = mate ? MATE_LINES : FOE_LINES;
    clearTimeout(this.chatTimer);
    this.chatTimer = setTimeout(function () {
      if (self.dead || !self.onChat || self.st.over) return;
      self.onChat({ from: self.st.players[seat].name, seat: seat, text: lines[Math.floor(Math.random() * lines.length)], scope: 'room' });
    }, 900 + Math.random() * 1600);
  };

  // ───────── 連線 ─────────
  function Net() {
    this.ws = null; this.connected = false;
    this.onRooms = null; this.onRoom = null; this.onGame = null; this.onErr = null; this.onClose = null; this.onLeft = null;
  }
  Net.prototype.connect = function (url, name) {
    var self = this;
    return new Promise(function (resolve, reject) {
      var ws;
      try { ws = new WebSocket(url); } catch (e) { return reject(new Error('位址格式不正確')); }
      self.ws = ws;
      var done = false;
      var to = setTimeout(function () { if (!done) { done = true; try { ws.close(); } catch (e) { } reject(new Error('連線逾時')); } }, 6000);
      ws.onopen = function () {
        if (done) return; done = true; clearTimeout(to);
        self.connected = true;
        self.send({ t: 'name', name: name });
        resolve();
      };
      ws.onerror = function () { if (!done) { done = true; clearTimeout(to); reject(new Error('連不上伺服器')); } };
      ws.onclose = function () {
        var was = self.connected; self.connected = false;
        if (was && self.onClose) self.onClose();
      };
      ws.onmessage = function (m) {
        var d; try { d = JSON.parse(m.data); } catch (e) { return; }
        if (d.t === 'hello') self.id = d.id;
        else if (d.t === 'chat') { if (self.onChat) self.onChat(d); }
        else if (d.t === 'rooms' && self.onRooms) self.onRooms(d.rooms);
        else if (d.t === 'room' && self.onRoom) self.onRoom(d.room);
        else if (d.t === 'game' && self.onGame) self.onGame(d.view, d.events);
        else if (d.t === 'err' && self.onErr) self.onErr(d.msg);
        else if (d.t === 'left' && self.onLeft) self.onLeft();
      };
    });
  };
  Net.prototype.send = function (o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); };
  Net.prototype.close = function () { this.connected = false; if (this.ws) try { this.ws.close(); } catch (e) { } };

  /** 把 Net 包成跟 LocalSession 一樣的介面給戰鬥畫面用 */
  function NetSession(net) {
    var self = this;
    this.net = net; this.onUpdate = null; this.onError = null; this.online = true; this.buffer = [];
    this.onIncoming = null; // 對戰開始（收到第一包畫面）時通知
    net.onGame = function (view, events) {
      if (self.onUpdate) return self.onUpdate(view, events);
      self.buffer.push([view, events]);
      if (self.buffer.length === 1 && self.onIncoming) self.onIncoming();
    };
  }
  NetSession.prototype.start = function () {
    var self = this, b = this.buffer;
    this.buffer = [];
    b.forEach(function (x) { self.onUpdate(x[0], x[1]); });
  };
  NetSession.prototype.send = function (a) { this.net.send({ t: 'act', a: a }); };
  NetSession.prototype.chat = function (text, team) { this.net.send({ t: 'chat', text: text, team: !!team }); };
  // 離開戰鬥畫面：連線保留，下一場的畫面先存起來
  NetSession.prototype.leave = function () { this.onUpdate = null; this.onError = null; this.onChat = null; this.buffer = []; };

  window.LDSession = { LocalSession: LocalSession, Net: Net, NetSession: NetSession };
})();
