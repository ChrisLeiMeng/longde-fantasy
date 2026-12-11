/* 龍德幻境 — 特效：粒子、光束、飄字、震動 */
(function () {
  'use strict';
  var cv, ctx, W = 0, H = 0, parts = [], motes = [], running = false, last = 0, ambient = true;

  function init() {
    cv = document.getElementById('fx');
    ctx = cv.getContext('2d');
    resize();
    window.addEventListener('resize', resize);
    for (var i = 0; i < 46; i++) motes.push(newMote(true));
    if (!running) { running = true; requestAnimationFrame(loop); }
  }
  function resize() {
    W = cv.width = window.innerWidth; H = cv.height = window.innerHeight;
  }
  function newMote(any) {
    return {
      x: Math.random() * W, y: any ? Math.random() * H : H + 10,
      vx: (Math.random() - 0.5) * 8, vy: -(6 + Math.random() * 16),
      r: 0.6 + Math.random() * 1.8, a: 0.15 + Math.random() * 0.45, ph: Math.random() * 6.28,
      c: Math.random() < 0.3 ? '255,214,130' : (Math.random() < 0.5 ? '170,140,255' : '120,200,255')
    };
  }
  function loop(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    var i, p;
    if (ambient) {
      for (i = 0; i < motes.length; i++) {
        p = motes[i];
        p.x += p.vx * dt; p.y += p.vy * dt; p.ph += dt * 1.5;
        if (p.y < -10 || p.x < -10 || p.x > W + 10) motes[i] = newMote(false);
        ctx.fillStyle = 'rgba(' + p.c + ',' + (p.a * (0.6 + 0.4 * Math.sin(p.ph))).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }
    }
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      var k = p.life / p.max;
      if (p.ring) {
        ctx.strokeStyle = 'rgba(' + p.c + ',' + (k * 0.9).toFixed(3) + ')';
        ctx.lineWidth = p.w * k + 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - k), 0, 6.283); ctx.stroke();
        continue;
      }
      p.vy += p.g * dt; p.vx *= p.drag; p.vy *= p.drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.fillStyle = 'rgba(' + p.c + ',' + k.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.3, p.r * (0.4 + 0.6 * k)), 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  }

  var COLORS = {
    fire: '255,140,60', gold: '255,214,120', blood: '255,70,80', heal: '120,255,160', ice: '150,220,255',
    arcane: '180,140,255', fear: '200,90,255', white: '255,255,255', mana: '90,170,255'
  };
  function col(c) { return COLORS[c] || c || COLORS.white; }

  function burst(x, y, c, n, sp) {
    c = col(c); n = n || 18; sp = sp || 260;
    if (parts.length > 900) return;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.283, v = sp * (0.25 + Math.random() * 0.75), life = 0.35 + Math.random() * 0.45;
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 240, drag: 0.94, r: 1.5 + Math.random() * 3, c: c, life: life, max: life });
    }
  }
  function ring(x, y, c, r1, w) {
    parts.push({ ring: 1, x: x, y: y, c: col(c), r0: 6, r1: r1 || 90, w: w || 5, life: 0.5, max: 0.5 });
  }
  function fountain(x, y, c, n) {
    c = col(c);
    for (var i = 0; i < (n || 20); i++) {
      var life = 0.6 + Math.random() * 0.6;
      parts.push({ x: x + (Math.random() - 0.5) * 60, y: y + (Math.random() - 0.5) * 20, vx: (Math.random() - 0.5) * 40, vy: -(80 + Math.random() * 160), g: -40, drag: 0.97, r: 1.2 + Math.random() * 2.6, c: c, life: life, max: life });
    }
  }
  /** 從 A 飛到 B 的光彈，抵達時 resolve */
  function bolt(x1, y1, x2, y2, c, ms) {
    c = col(c); ms = ms || 280;
    return new Promise(function (res) {
      var t0 = performance.now();
      (function step() {
        var k = Math.min(1, (performance.now() - t0) / ms);
        var e = k * k * (3 - 2 * k);
        var x = x1 + (x2 - x1) * e, y = y1 + (y2 - y1) * e - Math.sin(k * 3.1416) * 50;
        for (var i = 0; i < 4; i++) {
          var life = 0.25 + Math.random() * 0.25;
          parts.push({ x: x + (Math.random() - 0.5) * 8, y: y + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, g: 0, drag: 0.9, r: 2 + Math.random() * 3.5, c: c, life: life, max: life });
        }
        if (k < 1) requestAnimationFrame(step);
        else res();
      })();
    });
  }

  function floatText(x, y, str, cls) {
    var el = document.createElement('div');
    el.className = 'float-text ' + (cls || '');
    el.textContent = str;
    document.body.appendChild(el);
    // 不要飄出畫面：依實際大小（含放大 1.25 倍）夾在視窗內
    // （用 offsetWidth：getBoundingClientRect 會算到動畫起始的縮小，量不準）
    var w = el.offsetWidth, hgt = el.offsetHeight, hw = w * 0.65 + 8, hh = hgt * 0.65 + 8;
    var W = window.innerWidth, H = window.innerHeight;
    x = Math.max(hw, Math.min(W - hw, x)); y = Math.max(hh + hgt * 1.5, Math.min(H - hh, y));
    el.style.left = x + 'px'; el.style.top = y + 'px';
    setTimeout(function () { el.remove(); }, 1300);
  }
  function shake(el, cls) {
    if (!el) return;
    cls = cls || 'shake';
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(function () { el.classList.remove(cls); }, 500);
  }
  function center(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  }

  window.LDFx = {
    init: init, burst: burst, ring: ring, fountain: fountain, bolt: bolt, floatText: floatText, shake: shake, center: center,
    setAmbient: function (v) { ambient = v; }
  };
})();
