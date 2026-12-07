// 动画版：整块键盘画成简洁的矢量线条图（照 clamshell-assistant / MG75 菜单栏图标的画法：
// 规整的圆角形状、统一粗细的圆头墨线、实心墨色块、细线光环；动画是分段缓动 + 依次弹出，没有手绘抖动）。
// 状态、按键功能、切换动画全部和写实版共用 app.js 的 AgentKeys.view；这里只负责“画”和对齐点击区域。

(() => {
  const view = AgentKeys.view;
  const device = $('#device'), cv = $('#line'), ctx = cv.getContext('2d');
  const INK = '#2b2e35', PAPER = '#f6f5f1';
  const P = 19.05, S = 3.75;                       // 键距（毫米）、每毫米多少像素
  const colX = c => (c - 1.5) * P, rowZ = r => (r - 1.5) * P - 3.2;
  const items = [];
  const add = (el, kind, c, r, w, d, extra = {}) => items.push({ el, kind, x: colX(c), z: rowZ(r), w, d, ...extra });
  add($('#dial'), 'dial', 0, 0, 16.5, 16.5);
  add($('[data-key="1"]'), 'agent', 1, 0, P - 1.6, P - 1.6, { n: 1 });
  add($('[data-key="2"]'), 'agent', 2, 0, P - 1.6, P - 1.6, { n: 2 });
  add($('#stick'), 'stick', 3, 0, 15.5, 15.5);
  [3, 4, 5, 6].forEach((n, i) => add($(`[data-key="${n}"]`), 'agent', i, 1, P - 1.6, P - 1.6, { n }));
  ['fast', 'approve', 'decline', 'continue'].forEach((cmd, i) => add($(`[data-cmd="${cmd}"]`), 'cmd', i, 2, P - 1.6, P - 1.6, { cmd }));
  add($('#touch'), 'touch', 0, 3, 13, 13);
  items.push({ el: $('[data-cmd="mic"]'), kind: 'cmd', cmd: 'mic', x: (colX(1) + colX(2)) / 2, z: rowZ(3), w: 2 * P - 1.8, d: P - 1.6 });
  add($('[data-cmd="send"]'), 'cmd', 3, 3, P - 1.6, P - 1.6, { cmd: 'send' });
  const key1 = items.find(i => i.n === 1);

  const ICONS = {
    fast: ['M13 3L5.5 13.5H12L11 21l7.5-10.5H12z'],
    approve: ['M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z', 'M8.5 12.2l2.4 2.4 4.6-4.9'],
    decline: ['M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16z', 'M9.3 9.3l5.4 5.4M14.7 9.3l-5.4 5.4'],
    continue: ['M4.5 16.5h5a3 3 0 0 0 2.3-1.1l5.2-6.4', 'M13.5 8h4v4'],
    mic: ['M12 3.5a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3z', 'M6 11.5a6 6 0 0 0 12 0M12 17.5V20.5'],
    send: ['M8 19a4 4 0 0 1-1.2-7.8A5.6 5.6 0 0 1 17.4 9a4.2 4.2 0 0 1-.3 10z', 'M8.8 12.3l2 1.7-2 1.7M12.3 16h2.6'],
  };

  // ---------- 小工具 ----------
  const clamp = v => Math.min(Math.max(v, 0), 1);
  const smooth = t => { const u = clamp(t); return u * u * (3 - 2 * u); };
  const spring = (x, z = 0.7, w = 10) => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const wd = w * Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * w * x) * (Math.cos(wd * x) + z * w / wd * Math.sin(wd * x));
  };
  // clamshell-assistant 的缓动：cubicBezier(0.32, 0, 0.22, 1)（接口依次弹出）
  const bez = (x1, y1, x2, y2) => x => {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let lo = 0, hi = 1, u = x;
    for (let i = 0; i < 24; i++) { u = (lo + hi) / 2; const bx = 3 * x1 * u * (1 - u) ** 2 + 3 * x2 * u * u * (1 - u) + u ** 3; if (bx < x) lo = u; else hi = u; }
    return 3 * y1 * u * (1 - u) ** 2 + 3 * y2 * u * u * (1 - u) + u ** 3;
  };
  const easePortPop = bez(0.32, 0, 0.22, 1);
  const rgb = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
  let W = 0, H = 0, cx = 0, cy = 0;
  const px = (x, z) => [cx + x * S, cy + z * S];

  // 圆角矩形采样成一圈点（描一段、沿边跑光时要用弧长）
  function rrPts(x, y, w, h, r) {
    const pts = [], step = 3.2;
    const seg = (ax, ay, bx, by) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / step)); for (let i = 0; i < n; i++) pts.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n]); };
    const arc = (ox, oy, a0) => { const n = Math.max(3, Math.round(r * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI / 2; pts.push([ox + r * Math.cos(a), oy + r * Math.sin(a)]); } };
    // 起笔在左上角，顺时针
    seg(x + r, y, x + w - r, y); arc(x + w - r, y + r, -Math.PI / 2);
    seg(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0);
    seg(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2);
    seg(x, y + h - r, x, y + r); arc(x + r, y + r, Math.PI);
    return pts;
  }
  // 描一段折线：from/to 是 0…1 的弧长区间（描线生长 / 擦除用），closed 时首尾相接
  function strokePts(pts, from = 0, to = 1, closed = true) {
    const P2 = closed ? [...pts, pts[0]] : pts;
    const len = []; let L = 0;
    for (let i = 1; i < P2.length; i++) { L += Math.hypot(P2[i][0] - P2[i - 1][0], P2[i][1] - P2[i - 1][1]); len.push(L); }
    const a = from * L, b = to * L;
    if (b - a < 0.5) return;
    ctx.beginPath();
    let started = false, acc = 0;
    for (let i = 1; i < P2.length; i++) {
      const p0 = P2[i - 1], p1 = P2[i], l0 = acc, l1 = len[i - 1]; acc = l1;
      if (l1 < a || l0 > b) continue;
      const u0 = Math.max(0, (a - l0) / (l1 - l0 || 1)), u1 = Math.min(1, (b - l0) / (l1 - l0 || 1));
      const q0 = [p0[0] + (p1[0] - p0[0]) * u0, p0[1] + (p1[1] - p0[1]) * u0], q1 = [p0[0] + (p1[0] - p0[0]) * u1, p0[1] + (p1[1] - p0[1]) * u1];
      if (!started) { ctx.moveTo(q0[0], q0[1]); started = true; }
      ctx.lineTo(q1[0], q1[1]);
    }
    if (closed && from <= 0 && to >= 1) ctx.closePath();
    ctx.stroke();
  }
  function fillPts(pts) { ctx.beginPath(); pts.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.fill(); }

  function pressDepth(el, t) {
    const p = view.press.get(el);
    if (!p) return 0;
    const e = t - p.at;
    if (p.down) return Math.min(1, e / 0.07) ** 0.6;
    return 1 - spring(e / 0.52);
  }

  // ---------- 切换时的线条效果 ----------
  const handled = new WeakSet();
  const waves = [], rings = [];
  let sweep = null;
  function takeFx() {
    for (const f of view.fx) {
      if (handled.has(f)) continue;
      handled.add(f);
      if (f.type === 'wave') { waves.push(f); sweep = { c: f.c, at: f.at }; }
      else if (f.type === 'ring') rings.push(f);
    }
  }

  // ---------- 画 ----------
  function resize() {
    const r = device.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2; cy = H / 2 - 4;
  }
  resize();
  window.addEventListener('resize', resize);

  function drawCase(t) {
    const G = view.glow, flash = Math.max(0, 1 - (t - (G.flash || -10)) / 0.9);
    const a = Math.min(1, G.a * 0.9 + flash * 0.5);
    const [x0, y0] = px(-54, -54), w = 108 * S;
    // 底光：外壳外面一圈柔和的光晕，录音时变成绕圈跑的一段
    ctx.save();
    ctx.filter = 'blur(14px)';
    ctx.lineWidth = 22;
    if (G.moving) {
      const cg = ctx.createConicGradient(t * 4, cx, cy);
      cg.addColorStop(0, rgb(G.c, a * 0.12)); cg.addColorStop(0.55, rgb(G.c, a * 0.12)); cg.addColorStop(0.8, rgb(G.c, a)); cg.addColorStop(1, rgb(G.c, a * 0.12));
      ctx.strokeStyle = cg;
    } else ctx.strokeStyle = rgb(G.c, a * (G.c[0] + G.c[1] + G.c[2] > 700 ? 0.5 : 0.85));
    ctx.beginPath(); ctx.roundRect(x0 + 4, y0 + 4, w - 8, w - 8, 60); ctx.stroke();
    ctx.restore();
    // 外壳：一块往下错开的底板露出厚度，上面盖顶面；铝板是浅灰实块。线宽统一
    const slab = rrPts(x0, y0 + 8, w, w, 62);
    ctx.fillStyle = '#e4e6e9'; fillPts(slab);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; strokePts(slab);
    const outer = rrPts(x0, y0, w, w, 62);
    ctx.fillStyle = '#ffffff'; fillPts(outer);
    strokePts(outer);
    const [px0, py0] = px(-45.5, -46.5);
    ctx.fillStyle = '#eef0f2'; ctx.beginPath(); ctx.roundRect(px0, py0, 91 * S, 89 * S, 12); ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(43,46,53,.35)'; ctx.stroke();
    // 沿外壳跑一圈的光（切换时）
    if (sweep) {
      const e = (t - sweep.at) / 1.5;
      if (e >= 1) sweep = null;
      else {
        ctx.save(); ctx.strokeStyle = rgb(sweep.c, Math.sin(Math.PI * e)); ctx.lineWidth = 4.5; ctx.shadowColor = rgb(sweep.c, 0.9); ctx.shadowBlur = 10;
        const head = smooth(e) * 1.1;
        strokePts(outer, Math.max(0, head - 0.22), Math.min(1, head), false);
        ctx.restore();
      }
    }
    // 螺丝：实心小圆点
    ctx.fillStyle = 'rgba(43,46,53,.28)';
    for (const [sx, sz] of [[-41.5, -42.5], [41.5, -42.5], [-41.5, 38], [41.5, 38]]) { const [x, y] = px(sx, sz); ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
    // 铝板印字
    ctx.fillStyle = '#8b9099'; ctx.font = '600 10px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
    const [tx, ty] = px(0, 43.5); ctx.fillText('开工', tx, ty);
    ctx.save(); const [lx, ly] = px(-43.2, 0); ctx.translate(lx, ly); ctx.rotate(-Math.PI / 2); ctx.font = '500 9px "Segoe UI", system-ui, sans-serif'; ctx.fillText('Agent Keys  |  2026', 0, 0); ctx.restore();
  }

  // 一颗键帽（2.5D，和外壳同一套画法）：底下一块往下错开的“厚度”，上面是裙边和顶面。
  // 按下：裙边和顶面一起往下走、厚度变薄，顶面再略缩一点；松手按弹簧回弹（略冲过头）。
  // 鼠标移上去：键帽抬起一点、轮廓略加粗。切换波浪扫到时整颗键按 easePortPop 轻轻弹一下。
  const DEPTH = 3.2;   // 键帽露出来的厚度（像素）
  function capGeom(it, t) {
    const p = pressDepth(it.el, t), hv = it.hv || 0;
    const [x, y] = px(it.x - it.w / 2, it.z - it.d / 2), w = it.w * S, h = it.d * S;
    const sink = DEPTH * 0.85 * p - 1.2 * hv * (1 - p);
    const inset = 2.0 * S + 0.5 * S * p;
    return { p, hv, x, y, w, h, sink,
      top: { x: x + inset, y: y + sink + inset * 0.62 - 1.0 * S, w: w - 2 * inset, h: h - 2 * inset } };
  }
  function popBegin(it, wave) {
    if (!wave) return;
    const [mx, my] = px(it.x, it.z), k = 1 + 0.07 * wave.pop;
    ctx.save(); ctx.translate(mx, my); ctx.scale(k, k); ctx.translate(-mx, -my);
  }
  function drawCap(it, t, topFill, wave) {
    const g = capGeom(it, t);
    ctx.strokeStyle = INK;
    // 厚度
    ctx.fillStyle = '#e3e5e8'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(g.x, g.y + DEPTH, g.w, g.h, 11); ctx.fill(); ctx.stroke();
    // 裙边
    ctx.fillStyle = '#ffffff'; ctx.lineWidth = 1.6 + 0.4 * g.hv;
    ctx.beginPath(); ctx.roundRect(g.x, g.y + g.sink, g.w, g.h, 11); ctx.fill(); ctx.stroke();
    // 顶面
    ctx.beginPath(); ctx.roundRect(g.top.x, g.top.y, g.top.w, g.top.h, 8);
    if (topFill) { ctx.fillStyle = topFill; ctx.fill(); }
    ctx.lineWidth = 1.2; ctx.stroke();
    // 波浪扫过：一圈 agent 色细线描边，跟着弹出淡掉
    if (wave && wave.ring > 0.01) {
      ctx.save(); ctx.strokeStyle = wave.c; ctx.globalAlpha = wave.ring; ctx.lineWidth = 2;
      const gr = 2 + 4 * wave.grow;
      ctx.beginPath(); ctx.roundRect(g.x - gr, g.y - gr, g.w + 2 * gr, g.h + DEPTH + 2 * gr, 11 + gr); ctx.stroke(); ctx.restore();
    }
    return g;
  }

  function drawAgent(it, t, trace) {
    const L = view.keys[it.n] || { c: [255, 255, 255], a: 0 };
    if (it.n === 1) return drawKey1(it, t, trace);
    const lit = L.a > 0.03;
    const g = drawCap(it, t, lit ? rgb(L.c, 0.25 + 0.65 * L.a) : null, trace);
    // 未点亮：中间一颗蓝紫色圆点（官方磨砂键里透出来的那颗 LED）
    const [mx, my] = [g.top.x + g.top.w / 2, g.top.y + g.top.h / 2];
    ctx.fillStyle = lit ? rgb(L.c.map(v => v * 0.85), 1) : '#6d72e0';
    if (!lit) { ctx.beginPath(); ctx.arc(mx, my, 2.5 * S, 0, Math.PI * 2); ctx.fill(); }
  }

  function drawKey1(it, t, trace) {
    const K = view.key1;
    const g = drawCap(it, t, null, trace);
    const top = g.top;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(top.x - 2, top.y - 2, top.w + 4, top.h + 4, 9); ctx.clip();
    // agent 色从中心铺开（弹簧），平涂 + Gemini 极光
    if (K.fill > 0.001) {
      const b = 0.62 + 0.38 * K.a;
      ctx.fillStyle = rgb(K.color.map(v => v * b));
      ctx.beginPath(); { const f = Math.max(0, K.fill), hw = f * top.w * 0.56, hh = f * top.h * 0.56; ctx.roundRect(top.x + top.w / 2 - hw, top.y + top.h / 2 - hh, 2 * hw, 2 * hh, Math.min(8 + 10 * (1 - Math.min(1, f)), hw, hh)); } ctx.fill();
      if (K.aurora > 0.01) {
        const cg = ctx.createConicGradient(t * 1.3, top.x + top.w / 2, top.y + top.h / 2);
        ['#4285f4', '#9b72cb', '#d96570', '#f6c344', '#4285f4'].forEach((c, i) => cg.addColorStop(i / 4, c));
        ctx.globalAlpha = K.aurora * Math.min(1, K.fill) * (0.8 + 0.2 * K.a); ctx.filter = 'blur(8px)';
        ctx.fillStyle = cg; ctx.fillRect(top.x - 10, top.y - 10, top.w + 20, top.h + 20);
        ctx.filter = 'none'; ctx.globalAlpha = 1;
      }
    }
    if (K.fill < 1 && !K.swapping) {   // 默认态的圆点随颜色铺开淡出（agent 之间切换时不出现）
      ctx.globalAlpha = (1 - Math.max(0, K.fill)) * (K.dotA ?? 1);
      ctx.fillStyle = '#6d72e0'; ctx.beginPath(); ctx.arc(top.x + top.w / 2, top.y + top.h / 2, 2.5 * S, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // 线条图标（app.js 画在 #sketch 上：切换时旧图标收笔、新图标描线）
    const sz = top.w * 1.04;
    ctx.drawImage($('#sketch'), top.x + top.w / 2 - sz / 2, top.y + top.h / 2 - sz * 0.52, sz, sz);
    if (K.fill > 0.86 && K.label) {   // 名字只在颜色铺满后出现（切换中颜色收回时先隐去）
      ctx.globalAlpha = Math.min(1, (K.fill - 0.86) / 0.12);
      ctx.fillStyle = '#fff'; ctx.font = '700 8.5px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(K.label, top.x + top.w / 2, top.y + top.h - 3);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    // 墨线再压一遍顶面，色块不会盖住轮廓
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(top.x, top.y, top.w, top.h, 8); ctx.stroke();
  }

  function drawCmd(it, t, trace) {
    const on = (it.cmd === 'fast' && view.fast) || (it.cmd === 'mic' && view.mic);
    const color = it.cmd === 'fast' ? [255, 180, 0] : [24, 200, 160];
    const g = drawCap(it, t, on ? rgb(color, 0.3) : null, trace);
    const s = g.top.h * 0.62 / 24 * (1 - 0.06 * g.p);
    ctx.save();
    ctx.translate(g.top.x + g.top.w / 2 - 12 * s, g.top.y + g.top.h / 2 - 12 * s); ctx.scale(s, s);
    ctx.strokeStyle = on ? rgb(color.map(v => v * 0.7)) : INK; ctx.lineWidth = 1.7; ctx.lineCap = ctx.lineJoin = 'round';
    for (const d of ICONS[it.cmd]) ctx.stroke(new Path2D(d));
    ctx.restore();
    if (it.cmd === 'fast' && on) { ctx.fillStyle = rgb(color); ctx.beginPath(); ctx.roundRect(g.top.x + g.top.w / 2 - 7, g.top.y + g.top.h - 6, 14, 3, 1.5); ctx.fill(); }
  }

  function drawDial(it, t) {
    const p = pressDepth(it.el, t), hv = it.hv || 0;
    const [x, y0] = px(it.x, it.z), r = it.w / 2 * S;
    // 旋钮：一个带厚度的圆柱，顶面斜切的半边用浅墨色实块（同 clamshell 屏幕的半透明填充），刻度线跟着转
    const ang = view.knob * Math.PI / 180, y = y0 + 1.5 * p - 1.2 * hv * (1 - p);
    ctx.strokeStyle = INK;
    ctx.fillStyle = '#e3e5e8'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y0 + 4.5, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.lineWidth = 1.6 + 0.4 * hv;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.fillStyle = 'rgba(43,46,53,.14)'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke();
    ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -r + 3.5); ctx.lineTo(0, -r + 9); ctx.stroke();
    ctx.restore();
    ctx.lineWidth = 1.6 + 0.4 * hv; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  }

  function drawStick(it, t) {
    const [x, y] = px(it.x, it.z), hw = it.w / 2 * S;
    ctx.strokeStyle = 'rgba(43,46,53,.35)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.roundRect(x - hw, y - hw, hw * 2, hw * 2, 9); ctx.stroke();
    const [sx, sy] = view.stick, cx2 = x + sx * 9, cy2 = y + sy * 9, r = hw * (0.76 + 0.04 * (it.hv || 0));
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(cx2, cy2, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.2; const q = r * 0.3;
    ctx.beginPath(); ctx.moveTo(cx2 - q, cy2 - q); ctx.lineTo(cx2 + q, cy2 + q); ctx.moveTo(cx2 + q, cy2 - q); ctx.lineTo(cx2 - q, cy2 + q); ctx.stroke();
  }

  function drawTouch(it, t) {
    const [x, y] = px(it.x + 1.5, it.z), r = it.w / 2 * S;
    const flash = Math.max(0, 1 - (t - (view.glow.flash || -10)) / 0.9);
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    if (flash > 0) { ctx.strokeStyle = rgb(view.conn ? [91, 140, 255] : [140, 140, 150], flash); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, r + 4 + 6 * (1 - flash), 0, Math.PI * 2); ctx.stroke(); }
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const [lx, ly] = px(it.x - 8.8, it.z - 2.6 + i * 2.6), on = view.conn === i + 1;
      ctx.fillStyle = on ? '#3d6dff' : '#fff';
      ctx.beginPath(); ctx.arc(lx, ly, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
  }

  // 每个键按到 1 号键的距离，算出切换波浪什么时候扫到它：扫到时弹一下（easePortPop 上去、回落），外面亮一圈 agent 色细线
  function waveTrace(it, t) {
    let best = null;
    for (const f of waves) {
      const d = Math.hypot(it.x - key1.x, it.z - key1.z);
      const start = f.at + 0.10 + d / 140, e = (t - start) / 0.6;
      if (e < 0 || e > 1) continue;
      const up = easePortPop(e / 0.35), down = 1 - smooth((e - 0.35) / 0.65);
      best = { c: rgb(f.c), pop: Math.min(up, down), ring: 0.9 * Math.min(up, down), grow: e };
    }
    return best;
  }

  // 悬停：每颗键一个 0…1 的值，按时间缓动（约 0.12 秒）
  for (const it of items) {
    it.hv = 0; it.hover = 0;
    it.el.addEventListener('pointerenter', () => { it.hover = 1; });
    it.el.addEventListener('pointerleave', () => { it.hover = 0; });
  }
  let lastMs = performance.now();
  function frame() {
    const t = window.akNow();
    const nowMs = performance.now(), dt = Math.min(0.1, (nowMs - lastMs) / 1000); lastMs = nowMs;
    for (const it of items) it.hv += (it.hover - it.hv) * (1 - Math.exp(-dt / 0.12));
    takeFx();
    for (let i = waves.length - 1; i >= 0; i--) if (t - waves[i].at > 2.6) waves.splice(i, 1);
    for (let i = rings.length - 1; i >= 0; i--) if (t - rings[i].at > 0.9) rings.splice(i, 1);

    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = ctx.lineJoin = 'round';
    drawCase(t);
    // 扩散的那一圈：细线圆从 1 号键往外长，边走边淡
    for (const f of waves) {
      const e = (t - f.at) / 1.3;
      if (e > 1) continue;
      const [x, y] = px(key1.x, key1.z);
      // 细线光环（同 clamshell 的 drawHalo）：半径按 1-(1-u)^3 长大，透明度 (1-u)^2 淡出
      const u = 1 - (1 - e) ** 3;
      ctx.save(); ctx.strokeStyle = rgb(f.c, 0.8 * (1 - e) ** 2 * smooth(e / 0.08)); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.roundRect(cx - 54 * S, cy - 54 * S, 108 * S, 108 * S, 62); ctx.clip();
      ctx.beginPath(); ctx.arc(x, y, 10 + u * 160, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    for (const it of items) {
      const tr = waveTrace(it, t);
      popBegin(it, tr);
      if (it.kind === 'agent') drawAgent(it, t, tr);
      else if (it.kind === 'cmd') drawCmd(it, t, tr);
      else if (it.kind === 'dial') drawDial(it, t);
      else if (it.kind === 'stick') drawStick(it, t);
      else if (it.kind === 'touch') drawTouch(it, t);
      if (tr) ctx.restore();
    }
    // 按下松手的一圈细线光环
    for (const f of rings) {
      const it = items.find(i => i.el === f.el); if (!it) continue;
      const e = (t - f.at) / 0.9, [x, y] = px(it.x - it.w / 2, it.z - it.d / 2), g = 3 + smooth(e) * 9;
      ctx.strokeStyle = rgb(f.c, 0.8 * (1 - e) ** 2); ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.roundRect(x - g, y - g, it.w * S + 2 * g, it.d * S + 2 * g, 12 + g); ctx.stroke();
    }
    // 点击区域对齐到 2D 位置
    for (const it of items) {
      const [x, y] = px(it.x - it.w / 2, it.z - it.d / 2);
      it.el.style.cssText = `left:${x}px;top:${y}px;width:${it.w * S}px;height:${it.d * S}px`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
